// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// "Hoje" (protótipo v6): logótipo, data · local, saudação e avatar com avisos; cartão do dia com o anel de horas
// à volta do botão de picar, linha das picagens e o mapa centrado na sua posição (raio da obra, distância, morada).
// A posição só é lida com este ecrã aberto (atualiza-se a cada ~20 s) e no toque de picar, nunca em segundo plano.
// 2.3.0 (doc 49 §14, doc 52): longe da obra com bloqueio o botão avisa antes do toque; vibra ao registar; GPS falso
// segue marcado para o servidor; sino das mensagens; aviso urgente no topo. O servidor decide o tipo (doc 43 §3).
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Animated, Easing, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text, t } from '../../i18n';
import { confirmBiometric, getBiometricEnabled } from '../biometric';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { CalendarIcon, ChartIcon, PauseIcon, PenIcon, PinIcon, RecenterIcon } from '../../components/icons';
import { Logo } from '../../components/ui';
import { HojeSkeleton } from '../../components/Skeleton';
import PunchButton, { PunchKind } from '../../components/PunchButton';
import RepeatSheet from '../../components/RepeatSheet';
import ResultSheet, { ResultadoPicar } from '../../components/ResultSheet';
import { ApiError, NetworkError } from '../../http';
import { LastPunch, RepeatPunch, repeatFromError, repeatFromMemory, repeatTexts } from '../../repeatPunch';
import { colors, fonts, painel, painelForma, punchButton, punchFooterHeight, tabBarHeight } from '../../theme';
import { BankBalance, DayPunch, Dashboard, Me, Notice, PlaceCheck, PunchPayload, PunchType, TeamRef, TomorrowShift, WeekSummary, employeeApi } from '../api';
import { LanguageFlagButton, LanguageNotice, LanguageScreen } from './LanguageScreens';
import { TeamHomeCards } from './TeamHomeCards';
import { FIX_ERROR_MESSAGES, Fix, addressOf, isFreshFix, readPosition, watchPosition } from '../location';
import { enqueueEmployeePunch } from '../queue';
import { CorrectionCard } from './RecordsScreen';
import { Avatar, AvatarPhoto, Button, Chip, ChipTone } from '../ui';

/** O relógio mostra os segundos (pedido do Jhonatan, 25/11): atualiza a cada segundo. */
const CLOCK_TICK_MS = 1000;
const PUNCH_FEEDBACK_MS = 1100;
/** Volta a perguntar ao servidor se está no local quando se moveu isto (ou passou este tempo). */
const RECHECK_METERS = 15;
const RECHECK_MS = 60 * 1000;
const ADDRESS_METERS = 30;

const metersBetween = (a: Fix, b: Fix) => {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
};

export { formatHours, parseHours } from '../hours';
import { parseHours } from '../hours';

const clock = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const distanceLabel = (meters: number) => (meters >= 1000 ? `${(meters / 1000).toFixed(1).replace('.', ',')} km` : `${meters} m`);

/** Entrada e saída do turno em curso (ou do último): a entrada mais recente e a saída que veio depois dela, se veio. */
export function dayEntryExit(punches: DayPunch[]): { entrada: string | null; saida: string | null } {
  const lastEntry = punches.map((p) => p.tipo).lastIndexOf('entrada');
  if (lastEntry < 0) return { entrada: null, saida: null };
  const exit = punches.slice(lastEntry + 1).find((p) => p.tipo === 'saida');
  return { entrada: punches[lastEntry].hora, saida: exit ? exit.hora : null };
}

/** «+2 h 15» / «−1 h 30» (o saldo do banco de horas). */
export function formatBank(minutes: number): string {
  const abs = Math.abs(minutes);
  return `${minutes < 0 ? '−' : '+'}${Math.floor(abs / 60)} h ${String(abs % 60).padStart(2, '0')}`;
}

/** Título e texto do turno de amanhã: «Amanhã · sex 27» e «08:00–17:00», «Folga», «Férias»… */
export function tomorrowText(shift: TomorrowShift): { title: string; value: string } {
  const title = `Amanhã · ${shift.dia} ${Number(shift.data.slice(8, 10))}`;
  const value = shift.tipo === 'trabalho' ? `${shift.inicio}–${shift.fim}`
    : shift.tipo === 'ferias' ? 'Férias'
    : shift.tipo === 'baixa' ? 'Baixa'
    : shift.tipo === 'feriado' ? (shift.feriado ?? 'Feriado')
    : 'Folga';
  return { title, value };
}

const LABELS: Record<string, string> = { entrada: 'Entrada', saida: 'Saída', pausa_inicio: 'Pausa', pausa_fim: 'Fim pausa' };

/** Última picagem feita neste telemóvel, só em memória: serve para perguntar sem rede (doc 339). */
let lastPunch: (LastPunch & { employeeId: string }) | null = null;

type PunchState = 'idle' | 'locating' | 'sending' | 'done' | 'queued';

interface Props {
  token: string;
  me: Me;
  dashboard: Dashboard | null;
  online: boolean;
  pending: number;
  notices: number;
  /** Primeiro aviso urgente (saída em falta, horas por confirmar, contrato): mostrado no topo. */
  urgent: Notice | null;
  onNotice: (notice: Notice) => void;
  photo: AvatarPhoto | null;
  onRefresh: () => Promise<void>;
  onProfile: () => void;
  onQueued: () => void;
  onAuthError: (error: unknown) => boolean;
  /** Atalhos do Hoje (doc 252): «Pedir férias ou baixa» abre os Pedidos e «Relatórios» abre os Relatórios. */
  onGoRequests: () => void;
  onReports: () => void;
  /** «Ver horário» do cartão do Hoje: abre Registos › Horário. */
  onSchedule: () => void;
  toast: (message: { tone: 'ok' | 'queued' | 'err'; title: string; text?: string; icon?: React.ReactNode }) => void;
  /** Só para chefes de equipa: a equipa a mostrar no Hoje (artboard AppChefeHoje) e a prova do PIN do separador Equipa. */
  team?: { teams: TeamRef[]; pinToken: string | null; onOpen: () => void };
}

export function TodayScreen({ token, me, dashboard, online, pending, notices, urgent, onNotice, photo, onRefresh, onProfile, onQueued, onAuthError, onGoRequests, onReports, onSchedule, toast, team }: Props) {
  const insets = useSafeAreaInsets();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [state, setState] = useState<PunchState>('idle');
  const [resultado, setResultado] = useState<ResultadoPicar | null>(null);
  const fecharResultado = useCallback(() => setResultado(null), []);
  /** Picagem seguida à espera de resposta; `go` repete-a já confirmada. */
  const [repeat, setRepeat] = useState<{ ask: RepeatPunch; go: () => void } | null>(null);
  const [place, setPlace] = useState<PlaceCheck | null>(null);
  /** O servidor não respondeu ao confirmar o local: mostra-o em vez de «A confirmar…» para sempre. */
  const [placeUnreachable, setPlaceUnreachable] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const [fixError, setFixError] = useState<'' | 'denied' | 'disabled' | 'unavailable'>('');
  const [address, setAddress] = useState<string | null>(null);
  const lastCheck = useRef<{ fix: Fix; at: number } | null>(null);
  const lastAddress = useRef<Fix | null>(null);

  /** Nova posição: mapa, morada (se andou ADDRESS_METERS) e, se andou ou passou tempo, "está no local?". */
  const applyFix = useCallback(async (next: Fix, force = false) => {
    setFixError('');
    setFix(next);
    if (!lastAddress.current || metersBetween(lastAddress.current, next) > ADDRESS_METERS) {
      lastAddress.current = next;
      addressOf(next).then(setAddress);
    }
    const previous = lastCheck.current;
    if (!online || (!force && previous && metersBetween(previous.fix, next) < RECHECK_METERS && Date.now() - previous.at < RECHECK_MS)) return;
    lastCheck.current = { fix: next, at: Date.now() };
    try {
      setPlace(await employeeApi.checkPlace(token, next.lat, next.lon));
      setPlaceUnreachable(false);
    } catch (error) {
      if (onAuthError(error)) return;
      lastCheck.current = null; // tenta outra vez na próxima posição, sem esperar que a pessoa ande
      if (error instanceof NetworkError) setPlaceUnreachable(true);
    }
  }, [online, token, onAuthError]);

  const locate = useCallback(async () => {
    const result = await readPosition();
    if ('error' in result) {
      setFixError(result.error);
      return null;
    }
    await applyFix(result.fix, true);
    return result.fix;
  }, [applyFix]);

  useEffect(() => {
    locate();
  }, [locate]);

  // Só com a app aberta neste ecrã: segue a posição; em segundo plano para (AppState) e nunca corre.
  useEffect(() => {
    let stop: () => void = () => undefined;
    let active = true;
    const start = async () => {
      stop();
      stop = await watchPosition((next) => active && applyFix(next));
    };
    start();
    const subscription = AppState.addEventListener('change', (appState) => (appState === 'active' ? start() : stop()));
    return () => {
      active = false;
      stop();
      subscription.remove();
    };
  }, [applyFix]);

  // Cada picagem na fila ainda não está no «Hoje» do servidor: um número ímpar delas troca entrada/saída.
  const lastKnown = dashboard?.proximo_tipo ?? 'entrada';
  const next = pending % 2 ? (lastKnown === 'saida' ? 'entrada' : 'saida') : lastKnown;
  const onBreak = next === 'pausa_fim';
  const canBreak = next === 'pausa_inicio'; // pausa à mão: depois da entrada pode-se iniciar a pausa ou sair direto
  const isExit = next === 'saida' || canBreak || onBreak; // em serviço (inclui a pausa)
  const [confirmBreak, setConfirmBreak] = useState(false);
  const [mapOpen, setMapOpen] = useState(false); // «Ver mapa»: o mapa grande saiu do Hoje e abre numa folha
  const [missing, setMissing] = useState(false); // «Esqueci-me de picar»: pedido de correção do dia de hoje, sem sair do Hoje
  const minutes = parseHours(dashboard?.horas_hoje ?? '0h00');
  const punches = dashboard?.picagens_hoje ?? [];
  const dayClosed = punches.length > 0 && !isExit;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  function finish(kind: 'done' | 'queued') {
    setState(kind);
    setTimeout(() => setState('idle'), PUNCH_FEEDBACK_MS);
  }

  const blocked = place?.dentro === false && place.bloqueio;

  /** `toque` = hora em que se tocou no botão (antes da contagem de «Desfazer»): é a hora da picagem guardada sem rede. */
  async function punch(wanted?: PunchType, toque?: string, confirmed = false) {
    if (state !== 'idle') return;
    if (blocked) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setResultado({ tone: 'err', title: 'Não foi possível picar', text: `Está a ${distanceLabel(place?.distancia ?? 0)} do posto${place?.raio ? `. Tem de estar a menos de ${place.raio} metros` : ''}. Aproxime-se e tente de novo.` });
      return;
    }
    if (!confirmed && await getBiometricEnabled() && !(await confirmBiometric(t('Confirme que é você para picar')))) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setResultado({ tone: 'err', title: 'Picagem não confirmada', text: 'A confirmação do telemóvel foi cancelada. Toque no botão para tentar outra vez.' });
      return;
    }
    const tappedAt = toque ?? new Date().toISOString();
    setState('locating');
    const position = isFreshFix(fix) ? { fix } : await readPosition();
    let payload: PunchPayload = { chave: Crypto.randomUUID(), ...(wanted ? { tipo: wanted } : {}), ...(confirmed ? {} : { confirmar_seguida: true }) };
    if ('fix' in position) {
      const taken = position.fix;
      setFix(taken);
      setFixError('');
      payload = { ...payload, lat: taken.lat, lon: taken.lon, precisao: Math.round(taken.accuracy), loc_idade_ms: Math.max(0, Date.now() - taken.takenAt), simulado: taken.mocked };
    } else if (me.opcoes.localizacao_obrigatoria) {
      setState('idle');
      setFixError(position.error);
      setResultado({ tone: 'err', title: 'Ligue a localização para picar', text: FIX_ERROR_MESSAGES[position.error] });
      return;
    }
    payload.colaborador_id = me.colaborador.id;

    const employeeId = me.colaborador.id;
    const ask = (request: RepeatPunch) => {
      setState('idle');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setRepeat({ ask: request, go: () => punch(wanted, undefined, true) });
    };
    const kind = wanted ?? next;

    const queue = () => {
      const repeated = confirmed ? null : repeatFromMemory(lastPunch?.employeeId === employeeId ? lastPunch : null, kind, Date.parse(tappedAt));
      if (repeated) return ask(repeated);
      lastPunch = { tipo: kind, hora: clock(new Date(tappedAt)), at: Date.parse(tappedAt), employeeId };
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      enqueueEmployeePunch(payload, tappedAt);
      onQueued();
      finish('queued');
      setResultado({ tone: 'queued', title: `Picagem guardada às ${clock(new Date())}`, text: 'Sem rede. A picagem fica neste telemóvel e é enviada sozinha quando houver ligação.', pendentes: pending + 1 });
    };

    if (!online) return queue();
    setState('sending');
    try {
      const result = await employeeApi.punch(token, payload);
      lastPunch = { tipo: result.tipo, hora: result.hora, at: Date.now(), employeeId };
      finish('done');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const where = place?.dentro === true
        ? `Está no local${place.distancia !== undefined ? `, a ${distanceLabel(place.distancia)} do posto` : ''}. Bom trabalho.`
        : place?.dentro === false ? 'Registada fora do local.' : undefined;
      setResultado({ tone: 'ok', title: `${LABELS[result.tipo] ?? 'Picagem'} registada`, hora: `às ${result.hora}`, text: where });
      await onRefresh();
    } catch (error) {
      if (error instanceof NetworkError) return queue();
      const repeated = error instanceof ApiError ? repeatFromError(error.status, error.data) : null;
      if (repeated) return ask(repeated);
      setState('idle');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (!onAuthError(error)) {
        setResultado({ tone: 'err', title: 'Picagem não registada', text: error instanceof ApiError ? error.message : 'Tente de novo.' });
      }
    }
  }

  if (me.licenca?.estado === 'suspensa') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
        <Logo height={36} />
        <Text style={{ fontFamily: fonts.display, fontSize: 22, color: colors.ink, marginTop: 8 }}>Picagem indisponível</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.ink2, textAlign: 'center' }}>O acesso da sua empresa ao Picagens está suspenso. As suas picagens anteriores estão guardadas. Fale com o responsável da empresa.</Text>
      </View>
    );
  }

  // Enquanto o primeiro «Painel» não chega: skeleton do artboard (nunca uma página em branco).
  if (online && !dashboard) return <HojeSkeleton />;

  const week = dashboard?.semana;
  const firstEntry = punches.find((p) => p.tipo === 'entrada');
  const punchKind: PunchKind = next === 'saida' || canBreak ? 'saida' : next === 'pausa_fim' ? 'retomar' : 'entrada';
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const breakSince = [...punches].reverse().find((p) => p.tipo === 'pausa_inicio')?.hora;
  const workedText = `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
  const subline = isExit ? `${firstEntry ? `entrou às ${firstEntry.hora} · ` : ''}${workedText} hoje` : `agora${me.local ? ` · ${me.local}` : ''}`;
  const placeStatus: { text: string; color: string } | null = !online ? { text: 'Sem rede · a picagem fica guardada', color: colors.warnInk }
    : blocked ? { text: `Está a ${distanceLabel(place?.distancia ?? 0)} do local`, color: colors.danger }
    : onBreak ? { text: `Em pausa${breakSince ? ` desde ${breakSince}` : ''}`, color: colors.warnInk }
    : isExit ? { text: 'Em serviço', color: colors.ok }
    : dayClosed ? { text: 'Dia terminado. Bom descanso.', color: colors.ink2 }
    : place?.dentro === true ? { text: 'Está no local de trabalho', color: colors.ink2 }
    : place?.dentro === false ? { text: 'Fora do local de trabalho', color: colors.warnInk }
    : null;

  const progress = week?.carga_texto ? Math.min(parseHours(week.total_texto) / (parseHours(week.carga_texto) || 1), 1) : null;
  const where: { text: string; warn: boolean } = fixError && fixError !== 'denied' && fixError !== 'disabled'
    ? { text: FIX_ERROR_MESSAGES[fixError], warn: true }
    : place?.dentro === true ? { text: `No raio do posto${place.distancia !== undefined ? ` · ${distanceLabel(place.distancia)}` : ''}`, warn: false }
    : place?.dentro === false ? { text: `Está a ${distanceLabel(place.distancia ?? 0)} do local`, warn: true }
    : placeUnreachable ? { text: 'Sem ligação para confirmar o local', warn: true }
    : { text: 'A confirmar a sua posição…', warn: false };

  return (
    <View style={{ flex: 1, backgroundColor: painel.papel }}>
      {/* Topo plano (V4HojeSimples): logótipo e perfil, sem faixa nem gradiente. Mesmas medidas da 1.ª linha do Header
          «faixaLogo» dos outros separadores (topo +12, logótipo 26, fundo 14), para o logótipo e a foto não saltarem. */}
      <View style={{ backgroundColor: painel.superficie, paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: painel.linha, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Logo height={26} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <LanguageFlagButton onPress={() => setLanguageOpen(true)} />
          <Text noTranslate numberOfLines={1} style={{ maxWidth: 90, fontFamily: fonts.bodyBold, fontSize: 14, color: painel.texto }}>{me.colaborador.nome.split(/\s+/)[0]}</Text>
          <Avatar name={me.colaborador.nome} count={notices} onPress={onProfile} photo={photo} size={36} />
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: tabBarHeight(insets.bottom) + punchFooterHeight + 12, gap: 12 }}
      >
        <View style={{ alignItems: 'center' }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 56, lineHeight: 62, letterSpacing: -1.5, color: painel.texto, fontVariant: ['tabular-nums'] }}>{clock(now)}<Text style={{ fontSize: 30, color: painel.texto3, letterSpacing: -0.5 }}>:{String(now.getSeconds()).padStart(2, '0')}</Text></Text>
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: painel.texto2, marginTop: 4, textAlign: 'center' }}>{subline}</Text>
          {placeStatus ? <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: placeStatus.color, marginTop: 6, textAlign: 'center' }}>{placeStatus.text}</Text> : null}
          {pending ? <View style={{ marginTop: 8 }}><Chip tone="warn" label={`${pending} por enviar`} /></View> : null}
        </View>

        <LanguageNotice onOpen={() => setLanguageOpen(true)} />

        {dashboard ? <DayCard punches={punches} week={week} progress={progress} bank={dashboard.banco_horas ?? null} tomorrow={dashboard.amanha ?? null} onSchedule={onSchedule} /> : null}

        {fixError === 'denied' || fixError === 'disabled' ? (
          <View style={{ gap: 10, padding: 14, borderRadius: painelForma.cartao, backgroundColor: painel.faltaFundo, borderWidth: 1, borderColor: painel.linha }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <PinIcon size={20} color={colors.warnInk} />
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.warnInk }}>Localização desligada</Text>
            </View>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: painel.texto2 }}>
              {me.opcoes.localizacao_obrigatoria ? 'A sua empresa pede a localização para picar.' : 'Sem localização, o gestor não vê se estava no local.'} Só é lida com este ecrã aberto e só fica guardada quando pica.
            </Text>
            <View style={{ alignSelf: 'flex-start' }}>
              <Button
                title="Ligar localização"
                onPress={async () => {
                  const permission = await Location.requestForegroundPermissionsAsync();
                  if (!permission.granted && !permission.canAskAgain) Linking.openSettings();
                  else locate();
                }}
              />
            </View>
          </View>
        ) : (
          // O mapa grande saiu do Hoje: uma linha com o local e «Ver mapa» (o mapa abre numa folha).
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: painelForma.cartao, borderWidth: 1, borderColor: painel.linha, backgroundColor: where.warn ? painel.faltaFundo : painel.superficie }}>
            <PinIcon size={20} color={where.warn ? colors.warnInk : colors.okInk} />
            <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: where.warn ? colors.warnInk : painel.texto }}>{where.text}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Ver mapa')} onPress={() => setMapOpen(true)} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: colors.band }}>Ver mapa</Text>
            </Pressable>
          </View>
        )}

        {team ? <TeamHomeCards token={token} pinToken={team.pinToken} teams={team.teams} onOpenTeam={team.onOpen} onAuthError={onAuthError} /> : null}

        {urgent ? (
          <Pressable accessibilityRole="button" onPress={() => onNotice(urgent)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 56, paddingVertical: 12, paddingHorizontal: 14, borderRadius: painelForma.cartao, borderWidth: 1, borderColor: painel.linha, backgroundColor: painel.superficie, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: painel.texto }}>{urgent.titulo}</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 12.5, color: painel.texto3, marginTop: 2 }}>{urgent.detalhe}</Text>
            </View>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: colors.band }}>
              {urgent.acao === 'contrato' ? 'Assinar' : urgent.acao === 'correcao' ? 'Corrigir' : 'Ver'}
            </Text>
          </Pressable>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Shortcut icon={<PenIcon size={22} color={colors.band} />} label="Esqueci-me de picar" onPress={() => setMissing(true)} />
          <Shortcut icon={<CalendarIcon size={22} color={colors.band} />} label="Pedir férias ou baixa" onPress={onGoRequests} />
          {canBreak ? (
            <Shortcut icon={<PauseIcon size={22} color={colors.band} />} label="Iniciar pausa" disabled={Boolean(blocked) || state !== 'idle'} onPress={() => setConfirmBreak(true)} />
          ) : (
            <Shortcut icon={<ChartIcon size={22} color={colors.band} />} label="Relatórios" onPress={onReports} />
          )}
        </View>
        <Modal visible={confirmBreak} transparent animationType="fade" onRequestClose={() => setConfirmBreak(false)}>
          <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', padding: 24 }}>
            <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 6, padding: 22, gap: 12 }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink }}>Iniciar pausa agora?</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink2 }}>A pausa começa às {clock(now)}. Pode retomar quando quiser. A pausa não entra nas horas trabalhadas.</Text>
              <Button ghost tone="faixa" title="Cancelar" onPress={() => setConfirmBreak(false)} />
              <Button primary tone="verde" title="Iniciar pausa" onPress={() => { setConfirmBreak(false); punch('pausa_inicio'); }} />
            </View>
          </View>
        </Modal>

        <RepeatSheet
          repeat={repeat?.ask ?? null}
          onConfirm={() => { const go = repeat?.go; setRepeat(null); go?.(); }}
          onKeep={() => {
            if (!repeat) return;
            setRepeat(null);
            setResultado({ tone: 'ok', title: repeatTexts(repeat.ask).kept, hora: `às ${repeat.ask.hora}`, text: 'Não foi registada mais nenhuma picagem.' });
          }}
        />
        <ResultSheet resultado={resultado} onClose={fecharResultado} />
      </ScrollView>

      {/* Botão de picar fixo (pedido do Jhonatan, 26/11): por cima do menu, fora da área que rola, sempre no mesmo sítio e com a mesma altura. */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: tabBarHeight(insets.bottom), paddingHorizontal: punchButton.margin, paddingVertical: punchButton.padding, backgroundColor: painel.papel, borderTopWidth: 1, borderTopColor: painel.linha }}>
        <PunchButton
          kind={punchKind}
          disabled={Boolean(blocked) || (online && !dashboard)}
          busy={state !== 'idle'}
          reason={blocked ? 'indisponível aqui' : undefined}
          onConfirm={(tappedAt) => punch(canBreak ? 'saida' : undefined, tappedAt)}
        />
      </View>

      <Modal visible={missing} transparent animationType="slide" onRequestClose={() => setMissing(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: '90%' }} contentContainerStyle={{ padding: 16 }}>
            <CorrectionCard
              token={token}
              day={{ data: todayIso, completo: false }}
              initialType={next === 'entrada' ? 'entrada' : 'saida'}
              onClose={() => setMissing(false)}
              onAuthError={onAuthError}
              onSent={(message) => { setMissing(false); toast({ tone: 'ok', title: 'Pedido enviado', text: message }); }}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* «Ver mapa»: o mapa de antes, agora numa folha. */}
      <Modal visible={mapOpen} animationType="slide" onRequestClose={() => setMapOpen(false)}>
        <View style={{ flex: 1, backgroundColor: painel.papel, paddingTop: insets.top + 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 10 }}>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 18, color: painel.texto }}>Mapa</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Fechar o mapa')} onPress={() => setMapOpen(false)} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.band }}>Fechar</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20 }}>
            <PlaceMap place={place} fix={fix} address={address} error={fixError ? FIX_ERROR_MESSAGES[fixError] : ''} onRecenter={locate} />
          </ScrollView>
        </View>
      </Modal>

      {/* Por cima, sem fechar o Hoje: a contagem de «Desfazer» e as perguntas sobre a picagem continuam. */}
      {languageOpen ? (
        <View accessibilityViewIsModal style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 10, elevation: 10 }}>
          <LanguageScreen onBack={() => setLanguageOpen(false)} />
        </View>
      ) : null}
    </View>
  );
}

/** Atalho do dia a dia (doc 252): ícone e texto, alvo de pelo menos 64 px. */
function Shortcut({ icon, label, onPress, disabled = false }: { icon: React.ReactNode; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6, borderRadius: painelForma.cartao, borderWidth: 1, borderColor: painel.linha, backgroundColor: painel.superficie, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      {icon}
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.band, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

/** «21h33» → «21 h 33»; «40h00» → «40 h» (artboard v9). */
const humanHours = (text: string) => {
  const match = /^(\d+)h(\d{2})$/.exec(text);
  return match ? (match[2] === '00' ? `${match[1]} h` : `${match[1]} h ${match[2]}`) : text;
};

/** «Esta semana»: barras por dia, o dia de hoje a escuro, os futuros vazios e a meta diária a tracejado (artboard v9). */
/** Cartão «Hoje» (artboard V4HojeSimples, doc 252): o que já picou hoje, o banco de horas e o turno de amanhã. O saldo é só do próprio. */
function DayCard({ punches, week, progress, bank, tomorrow, onSchedule }: { punches: DayPunch[]; week: WeekSummary | undefined; progress: number | null; bank: BankBalance | null; tomorrow: TomorrowShift | null; onSchedule: () => void }) {
  const { entrada, saida } = dayEntryExit(punches);
  const next = tomorrow ? tomorrowText(tomorrow) : null;
  const weekText = week ? `${humanHours(week.total_texto)}${week.carga_texto ? ` de ${humanHours(week.carga_texto)}` : ''}` : null;
  // Frase a frase, para cada uma se poder traduzir inteira.
  const label = [
    t(`Hoje: entrada ${entrada ?? t('por registar')}, saída ${saida ?? t('por registar')}.`),
    weekText ? t(`Esta semana ${weekText}.`) : '',
    bank ? t(`Banco de horas ${formatBank(bank.saldo_minutos)}.`) : '',
    next ? `${t(next.title)}: ${t(next.value)}.` : '',
  ].filter(Boolean).join(' ');
  const small = { fontFamily: fonts.bodyMedium, fontSize: 12, color: painel.texto3 } as const;
  const big = (muted: boolean) => ({ fontFamily: fonts.bodyBold, fontSize: 20, color: muted ? painel.texto3 : painel.texto, fontVariant: ['tabular-nums' as const], marginTop: 2 });
  const divider = { borderTopWidth: 1, borderTopColor: painel.linha, paddingTop: 10 };
  return (
    <View accessibilityLabel={t(label)} style={{ backgroundColor: painel.superficie, borderRadius: painelForma.cartao, borderWidth: 1, borderColor: painel.linha, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={small}>Entrada</Text>
          <Text style={big(!entrada)}>{entrada ?? 'a seguir'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={small}>Saída</Text>
          <Text style={big(!saida)}>{saida ?? '--:--'}</Text>
        </View>
      </View>
      {weekText ? (
        <View style={divider}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: painel.texto }}>Esta semana</Text>
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: painel.texto2, fontVariant: ['tabular-nums'] }}>{weekText}</Text>
          </View>
          {progress !== null ? (
            <View style={{ height: 6, borderRadius: 3, backgroundColor: painel.linha, marginTop: 8, overflow: 'hidden' }}>
              <View style={{ height: 6, width: `${Math.round(progress * 100)}%`, backgroundColor: colors.band }} />
            </View>
          ) : null}
        </View>
      ) : null}
      {bank || next ? (
        <View style={{ flexDirection: 'row', gap: 10, ...divider }}>
          {bank ? (
            <View style={{ flex: 1 }}>
              <Text style={small}>Banco de horas</Text>
              <Text style={{ ...big(false), fontSize: 16, color: bank.saldo_minutos < 0 ? colors.dangerInk : colors.okInk }}>{formatBank(bank.saldo_minutos)}</Text>
            </View>
          ) : null}
          {next ? (
            <View style={{ flex: 1 }}>
              <Text style={small}>{next.title}</Text>
              <Text style={{ ...big(false), fontSize: 16 }}>{next.value}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Ver horário')} onPress={onSchedule} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: colors.band }}>Ver horário</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}


const MAP_HEIGHT = 112;
const TILE_PX = 256;
const MAP_TILES_URL = 'https://picagens.pt/mapa';
const METERS_PER_PIXEL_Z0 = 156_543.033_92;
const MIN_ZOOM = 3;
const MAX_ZOOM = 18;
const MIN_VIEW_METERS = 60;
const EDGE_PX = 14;

/** Pixel no mapa-múndi (Web Mercator) ao zoom z. */
function worldPixel(lat: number, lon: number, zoom: number) {
  const scale = TILE_PX * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}

/** Mapa real: mosaicos do OpenStreetMap através da cache de picagens.pt/mapa, **centrado na sua posição** (ponto a
 * pulsar, 2.3.0) com a obra e o raio à escala; o zoom ajusta-se para caberem os dois. Sem posição, centra na obra. */
function PlaceMap({ place, fix, address: currentAddress, error, onRecenter }: { place: PlaceCheck | null; fix: Fix | null; address: string | null; error: string; onRecenter: () => void }) {
  const [width, setWidth] = useState(340);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const radiusMeters = place?.raio ?? 0;
  const site = place?.local_lat !== undefined && place?.local_lon !== undefined ? { lat: place.local_lat, lon: place.local_lon } : null;
  const center = fix ? { lat: fix.lat, lon: fix.lon } : site;
  let zoom = MAX_ZOOM - 1;
  let tiles: { key: string; uri: string; left: number; top: number }[] = [];
  let user: { x: number; y: number } | null = null;
  let radiusPx = 0;
  let sitePx: { x: number; y: number } | null = null;
  if (center) {
    const centerPx0 = worldPixel(center.lat, center.lon, 0);
    const userDistance = site && fix ? Math.hypot(
      (worldPixel(fix.lat, fix.lon, 0).x - centerPx0.x) * METERS_PER_PIXEL_Z0 * Math.cos((center.lat * Math.PI) / 180),
      (worldPixel(fix.lat, fix.lon, 0).y - centerPx0.y) * METERS_PER_PIXEL_Z0 * Math.cos((center.lat * Math.PI) / 180),
    ) : 0;
    const halfPx = Math.min(width, MAP_HEIGHT) / 2 - EDGE_PX;
    const needed = Math.max(radiusMeters * 1.3, userDistance * 1.15, MIN_VIEW_METERS);
    const metersPerPixel = (z: number) => (METERS_PER_PIXEL_Z0 * Math.cos((center.lat * Math.PI) / 180)) / 2 ** z;
    zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.floor(Math.log2((METERS_PER_PIXEL_Z0 * Math.cos((center.lat * Math.PI) / 180) * halfPx) / needed))));
    const c = worldPixel(center.lat, center.lon, zoom);
    const left = c.x - width / 2;
    const top = c.y - MAP_HEIGHT / 2;
    const count = 2 ** zoom;
    for (let x = Math.floor(left / TILE_PX); x <= Math.floor((left + width) / TILE_PX); x += 1) {
      for (let y = Math.floor(top / TILE_PX); y <= Math.floor((top + MAP_HEIGHT) / TILE_PX); y += 1) {
        if (y < 0 || y >= count) continue;
        const wrapped = ((x % count) + count) % count;
        tiles.push({ key: `${zoom}/${x}/${y}`, uri: `${MAP_TILES_URL}/${zoom}/${wrapped}/${y}.png`, left: x * TILE_PX - left, top: y * TILE_PX - top });
      }
    }
    if (site) {
      const s = worldPixel(site.lat, site.lon, zoom);
      sitePx = {
        x: Math.min(Math.max(s.x - left, EDGE_PX), width - EDGE_PX),
        y: Math.min(Math.max(s.y - top, EDGE_PX), MAP_HEIGHT - EDGE_PX),
      };
      radiusPx = Math.max(radiusMeters / metersPerPixel(zoom), 6);
    }
    if (fix) {
      const u = worldPixel(fix.lat, fix.lon, zoom);
      user = {
        x: Math.min(Math.max(u.x - left, EDGE_PX), width - EDGE_PX),
        y: Math.min(Math.max(u.y - top, EDGE_PX), MAP_HEIGHT - EDGE_PX),
      };
    }
  } else {
    tiles = [];
  }

  const chip: { tone: ChipTone; label: string } = error ? { tone: 'danger', label: 'Sem posição' }
    : place?.dentro === true ? { tone: 'ok', label: 'Dentro do local' }
    : place?.dentro === false ? { tone: place.bloqueio ? 'danger' : 'warn', label: 'Fora do local' }
    : { tone: 'neutral', label: fix ? 'Posição obtida' : 'A obter posição…' };
  const tagDetails = [radiusMeters ? `raio ${radiusMeters} m` : null, fix ? `GPS ±${Math.round(fix.accuracy)} m` : null].filter(Boolean).join(' · ');
  const distance = place?.distancia !== undefined ? `está a ${distanceLabel(place.distancia)}` : '';
  const address = error || place?.mensagem || [place?.local_morada, distance].filter(Boolean).join(' · ') || 'A confirmar a sua posição';
  const here = !error && currentAddress ? `Está em ${currentAddress}` : null;

  return (
    <View style={{ gap: 6 }}>
    <View
      accessibilityLabel={t(`Mapa: ${chip.label}${place?.distancia !== undefined ? `, a ${distanceLabel(place.distancia)}` : ''}`)}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: MAP_HEIGHT, borderRadius: 6, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.mapLand }}
    >
      {tiles.map((tile) => (
        <Image key={tile.key} source={{ uri: tile.uri }} style={{ position: 'absolute', left: tile.left, top: tile.top, width: TILE_PX, height: TILE_PX }} fadeDuration={0} />
      ))}
      <Svg width={width} height={MAP_HEIGHT} style={{ position: 'absolute', left: 0, top: 0 }}>
        {sitePx ? (
          <>
            <Circle cx={sitePx.x} cy={sitePx.y} r={radiusPx} fill={colors.okSoft} fillOpacity={0.7} stroke={colors.ok} strokeWidth={1.5} strokeDasharray="4 4" />
            <G x={sitePx.x} y={sitePx.y}>
              <Path d="M0 0 C-9 -12 -12 -16 -12 -22 a12 12 0 0 1 24 0 c0 6 -3 10 -12 22z" fill={colors.band} />
              <Rect x={-5} y={-27} width={10} height={9} rx={1.5} fill={colors.surface} />
            </G>
          </>
        ) : null}
        {user ? <Circle cx={user.x} cy={user.y} r={6} fill={colors.ok} stroke={colors.surface} strokeWidth={2.5} /> : null}
      </Svg>
      <Text style={{ position: 'absolute', right: 4, bottom: 2, fontFamily: fonts.body, fontSize: 9, color: colors.ink2, backgroundColor: 'rgba(255,255,255,.75)', paddingHorizontal: 3, borderRadius: 3 }}>© OpenStreetMap</Text>
      {user ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', left: user.x - 9, top: user.y - 9, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.okSoft,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
          }}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Atualizar a minha posição')}
        onPress={onRecenter}
        style={({ pressed }) => ({ position: 'absolute', right: 10, top: 10, width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}
      >
        <RecenterIcon size={18} color={colors.band} />
      </Pressable>
      <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, flexDirection: 'row', justifyContent: 'space-between', gap: 8, backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 7, paddingHorizontal: 12 }}>
        <Text style={{ flexShrink: 1, fontFamily: fonts.bodyBold, fontSize: 12, color: chip.tone === 'danger' ? colors.danger : chip.tone === 'warn' ? colors.warnInk : colors.ok }} numberOfLines={1}>
          {error ? 'Sem posição' : place?.dentro === true ? 'No raio do posto' : place?.dentro === false ? 'Fora do raio do posto' : chip.label}
        </Text>
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 }} numberOfLines={1}>{place?.distancia !== undefined ? distanceLabel(place.distancia) : tagDetails}</Text>
      </View>
    </View>
    {here ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
        <PinIcon size={14} color={colors.brand} />
        <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 12.5, color: colors.ink2 }} numberOfLines={1}>{here}</Text>
      </View>
    ) : null}
    </View>
  );
}

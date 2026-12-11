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
import { AppState, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { confirmBiometric, getBiometricEnabled } from '../biometric';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarIcon, ChartIcon, PauseIcon, PenIcon, PinIcon } from '../../components/icons';
import { Logo } from '../../components/ui';
import { HojeSkeleton } from '../../components/Skeleton';
import PunchButton, { PunchKind } from '../../components/PunchButton';
import ResultSheet, { ResultadoPicar } from '../../components/ResultSheet';
import { ApiError, NetworkError } from '../../http';
import { colors, fonts, painel, painelForma, punchButton, punchFooterHeight, tabBarHeight } from '../../theme';
import { BankBalance, DayPunch, Dashboard, Me, Notice, PlaceCheck, PunchPayload, PunchType, TeamRef, TomorrowShift, WeekSummary, employeeApi } from '../api';
import { TeamHomeCards } from './TeamHomeCards';
import { PlaceMap, distanceLabel } from '../PlaceMap';
import { FIX_ERROR_MESSAGES, Fix, addressOf, isFreshFix, readPosition, watchPosition } from '../location';
import { enqueueEmployeePunch } from '../queue';
import { CorrectionCard } from './RecordsScreen';
import { Avatar, AvatarPhoto, Button, Chip } from '../ui';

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
  const [state, setState] = useState<PunchState>('idle');
  const [resultado, setResultado] = useState<ResultadoPicar | null>(null);
  const fecharResultado = useCallback(() => setResultado(null), []);
  const [place, setPlace] = useState<PlaceCheck | null>(null);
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
    } catch (error) {
      onAuthError(error);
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
  async function punch(wanted?: PunchType, toque?: string) {
    if (state !== 'idle') return;
    if (blocked) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setResultado({ tone: 'err', title: 'Não foi possível picar', text: `Está a ${distanceLabel(place?.distancia ?? 0)} do posto${place?.raio ? `. Tem de estar a menos de ${place.raio} metros` : ''}. Aproxime-se e tente de novo.` });
      return;
    }
    if (await getBiometricEnabled() && !(await confirmBiometric('Confirme que é você para picar'))) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setResultado({ tone: 'err', title: 'Picagem não confirmada', text: 'A confirmação do telemóvel foi cancelada. Toque no botão para tentar outra vez.' });
      return;
    }
    const tappedAt = toque ?? new Date().toISOString();
    setState('locating');
    const position = isFreshFix(fix) ? { fix } : await readPosition();
    let payload: PunchPayload = { chave: Crypto.randomUUID(), ...(wanted ? { tipo: wanted } : {}) };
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

    const queue = () => {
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
      finish('done');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const where = place?.dentro === true
        ? `Está no local${place.distancia !== undefined ? `, a ${distanceLabel(place.distancia)} do posto` : ''}. Bom trabalho.`
        : place?.dentro === false ? 'Registada fora do local.' : undefined;
      setResultado({ tone: 'ok', title: `${LABELS[result.tipo] ?? 'Picagem'} registada`, hora: `às ${result.hora}`, text: where });
      await onRefresh();
    } catch (error) {
      if (error instanceof NetworkError) return queue();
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
    : { text: 'A confirmar a sua posição…', warn: false };

  return (
    <View style={{ flex: 1, backgroundColor: painel.papel }}>
      {/* Topo plano (V4HojeSimples): logótipo e perfil, sem faixa nem gradiente. */}
      <View style={{ backgroundColor: painel.superficie, paddingTop: insets.top + 10, paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: painel.linha, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Logo height={24} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: painel.texto }}>{me.colaborador.nome.split(/\s+/)[0]}</Text>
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

        {dashboard ? <DayCard punches={punches} week={week} progress={progress} bank={dashboard.banco_horas ?? null} tomorrow={dashboard.amanha ?? null} onSchedule={onSchedule} /> : null}

        {fixError === 'denied' || fixError === 'disabled' ? (
          <View style={{ gap: 10, padding: 14, borderRadius: painelForma.cartao, backgroundColor: painel.faltaFundo, borderWidth: 1, borderColor: painel.linha }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <PinIcon size={20} color={colors.warnInk} />
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.warnInk }}>Localização desligada</Text>
            </View>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: painel.texto2 }}>
              {me.opcoes.localizacao_obrigatoria ? 'A sua empresa pede a localização para picar.' : 'Sem localização, o gestor não vê se estava no local.'} Só é lida no momento em que toca em Picar.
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
            <Pressable accessibilityRole="button" accessibilityLabel="Ver mapa" onPress={() => setMapOpen(true)} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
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
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar o mapa" onPress={() => setMapOpen(false)} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.band }}>Fechar</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20 }}>
            <PlaceMap place={place} fix={fix} address={address} error={fixError ? FIX_ERROR_MESSAGES[fixError] : ''} onRecenter={locate} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/** Atalho do dia a dia (doc 252): ícone e texto, alvo de pelo menos 64 px. */
function Shortcut({ icon, label, onPress, disabled = false }: { icon: React.ReactNode; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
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
  const label = `Hoje: entrada ${entrada ?? 'por registar'}, saída ${saida ?? 'por registar'}.${weekText ? ` Esta semana ${weekText}.` : ''}${bank ? ` Banco de horas ${formatBank(bank.saldo_minutos)}.` : ''}${next ? ` ${next.title}: ${next.value}.` : ''}`;
  const small = { fontFamily: fonts.bodyMedium, fontSize: 12, color: painel.texto3 } as const;
  const big = (muted: boolean) => ({ fontFamily: fonts.bodyBold, fontSize: 20, color: muted ? painel.texto3 : painel.texto, fontVariant: ['tabular-nums' as const], marginTop: 2 });
  const divider = { borderTopWidth: 1, borderTopColor: painel.linha, paddingTop: 10 };
  return (
    <View accessibilityLabel={label} style={{ backgroundColor: painel.superficie, borderRadius: painelForma.cartao, borderWidth: 1, borderColor: painel.linha, padding: 14, gap: 12 }}>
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
              <Pressable accessibilityRole="button" accessibilityLabel="Ver horário" onPress={onSchedule} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: colors.band }}>Ver horário</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

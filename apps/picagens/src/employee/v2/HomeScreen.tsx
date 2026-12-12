// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Início do novo layout (canvas 1, 1b, G, 1c, 1d, 1e; regras do Jhonatan de 11/12): saudação, relógio grande com segundos,
// cartão do local com mapa pequeno e «Ver mapa», entrada · saída · total, e o botão circular de picar com anel de progresso.
// Tocar abre a folha de confirmação: entrada com faixa AMARELA «Arraste para confirmar entrada», saída com faixa VERMELHA.
// Nada vermelho no botão de picar. Sem rede: aviso e «N picagens por enviar». Localização bloqueada: aviso e o botão continua.
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Image, Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import ResultSheet, { ResultadoPicar } from '../../components/ResultSheet';
import { fonts } from '../../theme';
import { Dashboard, Me, ScheduleDay, employeeApi } from '../api';
import { FIX_ERROR_MESSAGES } from '../location';
import { PlaceMap, distanceLabel } from '../PlaceMap';
import { RefusedPunch } from '../queue';
import { dayEntryExit } from '../screens/TodayScreen';
import { AvatarPhoto } from '../ui';
import { clockText, hoursAsClock, longDate, secondsText } from './dates';
import { ClockOutIcon, ClockTotalIcon, EntryArrowIcon, HandTouchIcon } from './icons';
import { AppButton, InfoBox } from './kit';
import { look, nav, navSpace, punchCircle, shape } from './look';
import { SlideToConfirm } from './SlideToConfirm';
import { PunchMode, nextPunch, punchLabel, usePunch } from './usePunch';

const CLOCK_TICK_MS = 1000;
/** Altura do mapa do Início: 128 → 168 → 150 px (12/12, para o botão de picar não tapar «Saída»). */
const MAP_CARD_HEIGHT = 150;
/** Jornada de referência quando o horário de hoje ainda não chegou (8 h). */
const JORNADA_REFERENCIA_MINUTOS = 480;

/** Minutos desde «HH:MM» até à hora dada (0 se a hora não for válida). */
function minutesSince(hhmm: string, now: Date) {
  const [hours, minutes] = hhmm.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return 0;
  return Math.max(0, now.getHours() * 60 + now.getMinutes() - (hours * 60 + minutes));
}

interface Props {
  token: string;
  me: Me;
  dashboard: Dashboard | null;
  online: boolean;
  pending: number;
  photo: AvatarPhoto | null;
  /** Picagens recusadas pelo servidor que o colaborador ainda não viu (nunca se apagam). */
  refused: RefusedPunch[];
  onRefusedSeen: (id: string) => void;
  onRefresh: () => Promise<void>;
  onQueued: () => void;
  onAuthError: (error: unknown) => boolean;
  /** Só chefes de equipa: «Gerenciar equipa» (canvas 1c). */
  onManageTeam?: () => void;
  onCorrection: () => void;
}

/** Duração de uma pulsação do botão «Picar entrada», em ms. */
const PULSE_MS = 1600;
const BUTTON_TEXT: Record<PunchMode, string> = { entrada: 'Picar entrada', saida: 'Picar saída', retoma: 'Picar retoma' };

export function HomeScreen({ token, me, dashboard, online, pending, photo, refused, onRefusedSeen, onRefresh, onQueued, onAuthError, onManageTeam, onCorrection }: Props) {
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => new Date());
  const [confirming, setConfirming] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [result, setResult] = useState<ResultadoPicar | null>(null);
  const [todaySchedule, setTodaySchedule] = useState<ScheduleDay | null>(null);
  const { place, placeUnavailable, fix, fixProblem, address, busy, blocked, locate, punch } = usePunch({ token, me, online, onQueued, onSent: onRefresh, onAuthError });

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  // «Voltar» do Android fecha a folha de confirmação antes de sair do Início.
  useEffect(() => {
    if (!confirming) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setConfirming(false); return true; });
    return () => subscription.remove();
  }, [confirming]);

  const { mode, canBreak } = nextPunch(dashboard, pending);
  // Pulso de sinalização: só quando o próximo passo é «Picar entrada» e o botão está ativo.
  const pulseActive = mode === 'entrada' && !blocked && !busy;
  const pulse = useRef(new Animated.Value(0)).current;
  // Recarrega a jornada de hoje ao atualizar o painel (depois de picar, o dia pode ter mudado).
  useEffect(() => {
    let ativo = true;
    employeeApi.schedule(token)
      .then((week) => { if (ativo) setTodaySchedule(week.semana.dias.find((day) => day.hoje) ?? null); })
      .catch(() => { if (ativo) setTodaySchedule(null); });
    return () => { ativo = false; };
  }, [token, dashboard]);

  useEffect(() => {
    if (!pulseActive) return undefined;
    pulse.setValue(0);
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: PULSE_MS, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulseActive, pulse]);
  const punches = dashboard?.picagens_hoje ?? [];
  const { entrada, saida } = dayEntryExit(punches);
  const today = dashboard?.semana?.dias.find((day) => day.hoje);
  // Anel: horas de hoje contra a jornada planeada de hoje (horário do próprio, GET /horario). Dia sem trabalho = anel vazio.
  // Sem horário carregado usa a jornada de referência; dia sem trabalho = anel vazio. Com a entrada aberta conta o tempo desde essa entrada
  // (fica o maior de: minutos do servidor ou tempo desde a entrada, para não contar duas vezes).
  const plannedMinutes = todaySchedule === null ? JORNADA_REFERENCIA_MINUTOS : todaySchedule.tipo === 'trabalho' ? todaySchedule.minutos : 0;
  const openEntryMinutes = entrada && !saida ? minutesSince(entrada, now) : 0;
  const workedMinutes = Math.max(today?.minutos ?? 0, openEntryMinutes);
  const progress = plannedMinutes > 0 ? Math.min(workedMinutes / plannedMinutes, 1) : 0;
  const locationOff = fixProblem === 'denied' || fixProblem === 'disabled';
  const placeName = place?.local ?? me.local ?? 'Local de trabalho';
  const sheetWhere = locationOff || fixProblem ? 'sem localização'
    : place?.dentro === true ? `no local${place.distancia !== undefined ? `, a ${distanceLabel(place.distancia)}` : ''}`
    : place?.dentro === false ? `fora do local, a ${distanceLabel(place.distancia ?? 0)}`
    : !online || placeUnavailable ? 'sem ligação para confirmar o local' : 'a confirmar a posição';
  const chefe = Boolean(me.chefe?.equipas.length);
  const unseen = refused.filter((item) => !item.vista);

  const confirm = useCallback(async (wanted?: 'pausa_inicio') => {
    setConfirming(false);
    const outcome = await punch(wanted ?? (canBreak ? 'saida' : undefined));
    if (!outcome) return;
    if (outcome.tone === 'ok') setResult({ tone: 'ok', title: `${punchLabel(outcome.tipo)} registada`, hora: `às ${outcome.hora}`, text: place?.dentro === false ? 'Registada fora do local.' : undefined });
    else if (outcome.tone === 'queued') setResult({ tone: 'queued', title: `Picagem guardada às ${outcome.hora}`, text: 'Sem rede. A picagem fica neste telemóvel e envia-se sozinha quando houver ligação.', pendentes: pending + 1 });
    else setResult({ tone: 'err', title: outcome.title, text: outcome.text, botao: 'Fechar' });
  }, [punch, canBreak, place, pending]);

  async function allowLocation() {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted && !permission.canAskAgain) Linking.openSettings();
    else locate();
  }

  if (me.licenca?.estado === 'suspensa') {
    return (
      <View style={{ flex: 1, backgroundColor: look.page, justifyContent: 'center', padding: 24, paddingBottom: navSpace(insets.bottom) }}>
        <InfoBox tone="warn" title="Picagem indisponível" text="O acesso da sua empresa ao Picagens está suspenso. As suas picagens anteriores estão guardadas. Fale com o responsável da empresa." />
      </View>
    );
  }

  const firstName = me.colaborador.nome.split(/\s+/)[0];
  const initials = me.colaborador.nome.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('');
  const subline = [me.local, me.empresa.nome, chefe ? 'Chefe de equipa' : null].filter(Boolean).join(' · ');
  const disabled = Boolean(blocked) || busy;
  const ringRadius = (punchCircle.size - punchCircle.ring) / 2 - 3.5;
  const ringLength = 2 * Math.PI * ringRadius;

  return (
    <View style={{ flex: 1, backgroundColor: look.page }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 16, paddingBottom: navSpace(insets.bottom) + punchCircle.size + 24 }}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top + 230, backgroundColor: 'rgba(36,55,70,0.14)', borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }} />
        {/* Saudação */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            {photo ? <Image source={photo} style={{ width: 44, height: 44 }} /> : <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: '#fff' }}>{initials}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 18, color: look.ink }}>Olá, {firstName}!</Text>
            <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink3 }}>{subline}</Text>
          </View>
        </View>

        {/* Avisos: sem rede, por enviar, localização, recusadas */}
        <View style={{ paddingHorizontal: 16, gap: 8, marginTop: 12 }}>
          {!online ? <InfoBox tone="warn" text={<><Text style={{ fontFamily: fonts.bodyBold }}>Sem rede.</Text> A picagem fica guardada neste telemóvel e envia-se sozinha quando houver ligação.</>} /> : null}
          {pending ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3, textAlign: 'center' }}>{pending === 1 ? '1 picagem por enviar' : `${pending} picagens por enviar`}</Text> : null}
          {locationOff ? <InfoBox title="Localização bloqueada" text="A picagem grava-se sem local. Permita a localização nas definições do telemóvel." onPress={allowLocation} /> : null}
          {unseen.map((item) => (
            <InfoBox key={item.id} tone="danger" title={`${punchLabel(item.tipo ?? '')} não aceite${item.offline_em ? ` · ${clockText(new Date(item.offline_em))}` : ''}`}
              text={`${item.motivo} Toque para pedir correção; fica no Histórico.`} onPress={() => { onRefusedSeen(item.id); onCorrection(); }} />
          ))}
        </View>

        {/* Relógio */}
        <View style={{ alignItems: 'center', marginTop: 14 }}>
          <Text accessibilityLabel={`São ${clockText(now)}`} style={{ fontFamily: fonts.body, fontSize: 52, color: look.navy, fontVariant: ['tabular-nums'], letterSpacing: -0.5 }}>
            {clockText(now)}<Text style={{ fontSize: 30, color: look.ink3 }}>:{secondsText(now)}</Text>
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink3 }}>{longDate(now)}</Text>
        </View>

        {/* Mapa: só o mapa, mais alto (sem texto de local nem «Ver mapa»). Tocar nele abre o mapa grande. */}
        {locationOff ? (
          <Pressable accessibilityRole="button" onPress={allowLocation} style={{ marginTop: 14, marginHorizontal: 16, minHeight: 56, justifyContent: 'center', paddingHorizontal: 14, borderRadius: shape.card, borderWidth: 1, borderColor: look.border, backgroundColor: look.card }}>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>Localização bloqueada</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.red }}>Ligue a localização para ver o local</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="Abrir o mapa" onPress={() => setMapOpen(true)}
            style={{ marginTop: 14, marginHorizontal: 16, height: MAP_CARD_HEIGHT, borderRadius: shape.card, overflow: 'hidden', borderWidth: 1, borderColor: look.border, backgroundColor: look.segmentBg }}>
            <PlaceMap place={place} fix={fix} address={address} error="" onRecenter={locate} height={MAP_CARD_HEIGHT} compact />
          </Pressable>
        )}

        {chefe && onManageTeam ? (
          <View style={{ marginTop: 12, marginHorizontal: 16 }}>
            <AppButton variant="secondary" title="Gerenciar equipa" onPress={onManageTeam} />
          </View>
        ) : null}

        {/* Entrada · saída · total */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: 14 }}>
          <Stat icon={<EntryArrowIcon size={28} />} value={entrada ?? '—'} label="Entrada" />
          <Stat icon={<ClockOutIcon size={28} />} value={saida ?? '—'} label="Saída" />
          <Stat icon={<ClockTotalIcon size={28} />} value={hoursAsClock(dashboard?.horas_hoje)} label="Total de horas" green />
        </View>

        <View style={{ flex: 1, minHeight: 16 }} />

      </ScrollView>
      {/* Botão de picar fixo por cima do menu de baixo (fora da área que rola, 12/12). */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: nav.bottom + insets.bottom + nav.height + 8, alignItems: 'center' }}>
        <View style={{ alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={BUTTON_TEXT[mode].toLowerCase()}
            accessibilityHint={blocked ? `Está a ${distanceLabel(place?.distancia ?? 0)} do local de trabalho.` : 'Abre a confirmação.'}
            accessibilityState={{ disabled, busy }} disabled={disabled} onPress={() => setConfirming(true)}
            style={({ pressed }) => ({ width: punchCircle.size, height: punchCircle.size, opacity: blocked ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
            {pulseActive ? (
              <Animated.View pointerEvents="none" style={{
                position: 'absolute', left: 0, top: 0, width: punchCircle.size, height: punchCircle.size, borderRadius: punchCircle.size / 2,
                borderWidth: 3, borderColor: look.blue,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }],
              }} />
            ) : null}
            <Svg width={punchCircle.size} height={punchCircle.size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
              <Circle cx={punchCircle.size / 2} cy={punchCircle.size / 2} r={ringRadius} fill="none" stroke={look.lineSoft} strokeWidth={punchCircle.ring} />
              {progress > 0 ? (
                <Circle cx={punchCircle.size / 2} cy={punchCircle.size / 2} r={ringRadius} fill="none" stroke={look.green} strokeWidth={punchCircle.ring} strokeLinecap="round"
                  strokeDasharray={`${ringLength} ${ringLength}`} strokeDashoffset={ringLength * (1 - progress)} />
              ) : null}
            </Svg>
            <View style={{
              position: 'absolute', left: (punchCircle.size - punchCircle.inner) / 2, top: (punchCircle.size - punchCircle.inner) / 2, width: punchCircle.inner, height: punchCircle.inner,
              borderRadius: punchCircle.inner / 2, backgroundColor: look.card, alignItems: 'center', justifyContent: 'center', gap: 6,
              shadowColor: '#000000', shadowOpacity: 0.1, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 4,
            }}>
              <HandTouchIcon size={40} color={look.navy} />
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: look.navy }}>{busy ? 'A registar…' : BUTTON_TEXT[mode]}</Text>
            </View>
          </Pressable>
          {blocked ? <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3, marginTop: 8, textAlign: 'center', paddingHorizontal: 32 }}>Está a {distanceLabel(place?.distancia ?? 0)} do local{place?.raio ? `. Tem de estar a menos de ${place.raio} m` : ''}.</Text> : null}
        </View>
      </View>

      {/* Folha de confirmação (fica por baixo da barra de baixo, como no canvas). */}
      {confirming ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 14 }}>
          <Pressable accessibilityLabel="Cancelar" onPress={() => setConfirming(false)} style={{ flex: 1, backgroundColor: 'rgba(36,55,70,0.35)' }} />
          <View style={{ backgroundColor: look.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 18, paddingHorizontal: 18, paddingBottom: navSpace(insets.bottom) }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: look.border, alignSelf: 'center', marginBottom: 12 }} />
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 18, color: look.ink }}>{mode === 'saida' ? 'Confirmar saída' : mode === 'retoma' ? 'Confirmar retoma' : 'Confirmar entrada'}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink3, marginTop: 2 }}>{placeName} · {clockText(now)} · {sheetWhere}</Text>
            <View style={{ marginTop: 16 }}>
              <SlideToConfirm tone={mode === 'saida' ? 'saida' : 'entrada'}
                label={mode === 'saida' ? 'Arraste para confirmar saída' : mode === 'retoma' ? 'Arraste para confirmar retoma' : 'Arraste para confirmar entrada'}
                onConfirm={() => confirm()} />
            </View>
            {/* Pausa manual (decisão do Jhonatan, 11/12): mantém-se «Iniciar pausa em vez de sair» e o botão «PICAR RETOMA». */}
            {mode === 'saida' && canBreak ? <AppButton variant="link" title="Iniciar pausa em vez de sair" onPress={() => confirm('pausa_inicio')} /> : null}
            <Pressable accessibilityRole="button" onPress={() => setConfirming(false)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 }}>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink3 }}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Modal visible={mapOpen} animationType="slide" onRequestClose={() => setMapOpen(false)}>
        <View style={{ flex: 1, backgroundColor: look.page, paddingTop: insets.top + 10, paddingHorizontal: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 10 }}>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 20, color: look.ink }}>Mapa</Text>
            <Pressable accessibilityRole="button" onPress={() => setMapOpen(false)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: look.blue }}>Fechar</Text>
            </Pressable>
          </View>
          <PlaceMap place={place} fix={fix} address={address} error={fixProblem ? FIX_ERROR_MESSAGES[fixProblem] : ''} onRecenter={locate} height={320} />
        </View>
      </Modal>

      <ResultSheet resultado={result} onClose={() => setResult(null)} />
    </View>
  );
}

function Stat({ icon, value, label, green }: { icon: React.ReactNode; value: string; label: string; green?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value === '—' ? 'por registar' : value}`} style={{ alignItems: 'center', minWidth: 90 }}>
      {icon}
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 16, color: green ? look.green : look.ink, marginTop: 2, fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{label}</Text>
    </View>
  );
}

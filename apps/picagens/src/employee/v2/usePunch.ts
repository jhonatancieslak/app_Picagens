// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Regras de picar do Início (novo layout), fora do ecrã: posição só com o Início aberto, «está no local?» ao servidor,
// tipo seguinte (com a fila), envio com chave única e fila sem rede. Regras do Jhonatan (11/12):
// - sem rede (ou servidor indisponível, 5xx): a picagem fica no aparelho com a chave e envia-se sozinha;
// - localização bloqueada: a picagem segue sem local; quem decide se aceita é o servidor (empresa que obriga);
// - recusada pelo servidor: nunca se apaga, fica visível ao colaborador (Histórico › «Picagens não aceites»).
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ApiError, NetworkError } from '../../http';
import { confirmBiometric, getBiometricEnabled } from '../biometric';
import { Dashboard, Me, PlaceCheck, PunchPayload, PunchType, employeeApi } from '../api';
import { Fix, addressOf, isFreshFix, isPickableFix, quickPosition, readPosition, watchPosition } from '../location';
import { enqueueEmployeePunch, recordRefusedPunch } from '../queue';

const RECHECK_METERS = 15;
const RECHECK_MS = 60 * 1000;
const ADDRESS_METERS = 30;

const metersBetween = (a: Fix, b: Fix) => {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
};

export type FixProblem = '' | 'denied' | 'disabled' | 'unavailable';

/** O que o Início mostra no botão: entrada/saída (e a pausa à mão, para empresas com pausa manual). */
export type PunchMode = 'entrada' | 'saida' | 'retoma';

export type PunchOutcome =
  | { tone: 'ok'; tipo: PunchType; hora: string }
  | { tone: 'queued'; hora: string }
  | { tone: 'err'; title: string; text: string };

const LABELS: Record<string, string> = { entrada: 'Entrada', saida: 'Saída', pausa_inicio: 'Pausa', pausa_fim: 'Fim da pausa' };
export const punchLabel = (tipo: string) => LABELS[tipo] ?? 'Picagem';

const clock = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/** Tipo seguinte: o do servidor, trocado por cada picagem ainda na fila (um número ímpar troca entrada/saída). */
export function nextPunch(dashboard: Dashboard | null, pending: number): { next: PunchType; mode: PunchMode; canBreak: boolean } {
  const lastKnown = dashboard?.proximo_tipo ?? 'entrada';
  const next: PunchType = pending % 2 ? (lastKnown === 'saida' ? 'entrada' : 'saida') : lastKnown;
  const canBreak = next === 'pausa_inicio';
  const mode: PunchMode = next === 'pausa_fim' ? 'retoma' : next === 'saida' || canBreak ? 'saida' : 'entrada';
  return { next, mode, canBreak };
}

export function usePunch({ token, me, online, onQueued, onSent, onAuthError }: {
  token: string; me: Me; online: boolean; onQueued: () => void; onSent: () => Promise<void> | void; onAuthError: (error: unknown) => boolean;
}) {
  const [place, setPlace] = useState<PlaceCheck | null>(null);
  // Verdadeiro quando o servidor não respondeu a tempo ou não há ligação: o Início diz isso em vez de ficar a «confirmar».
  const [placeUnavailable, setPlaceUnavailable] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const [fixProblem, setFixProblem] = useState<FixProblem>('');
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lastCheck = useRef<{ fix: Fix; at: number } | null>(null);
  const lastAddress = useRef<Fix | null>(null);

  const applyFix = useCallback(async (next: Fix, force = false) => {
    setFixProblem('');
    setFix(next);
    if (!lastAddress.current || metersBetween(lastAddress.current, next) > ADDRESS_METERS) {
      lastAddress.current = next;
      addressOf(next).then(setAddress);
    }
    const previous = lastCheck.current;
    if (!online || (!force && previous && metersBetween(previous.fix, next) < RECHECK_METERS && Date.now() - previous.at < RECHECK_MS)) return;
    lastCheck.current = { fix: next, at: Date.now() };
    try {
      const check = await employeeApi.checkPlace(token, next.lat, next.lon);
      // Só a resposta da posição mais recente conta (uma posição rápida antiga não pode sobrepor a precisa).
      if (lastCheck.current?.fix === next) {
        setPlace(check);
        setPlaceUnavailable(false);
      }
    } catch (error) {
      onAuthError(error);
      if (lastCheck.current?.fix === next) setPlaceUnavailable(true);
    }
  }, [online, token, onAuthError]);

  const locate = useCallback(async () => {
    // Primeiro a posição já guardada (mapa logo); a leitura com precisão segue e substitui-a.
    const quick = await quickPosition();
    if (quick) applyFix(quick, true);
    const result = await readPosition();
    if ('error' in result) {
      setFixProblem(result.error);
      return null;
    }
    await applyFix(result.fix, true);
    return result.fix;
  }, [applyFix]);

  useEffect(() => { locate(); }, [locate]);

  // Só com o Início aberto e a app em primeiro plano: segue a posição (nunca em segundo plano).
  useEffect(() => {
    let stop: () => void = () => undefined;
    let active = true;
    const start = async () => {
      stop();
      stop = await watchPosition((next) => active && applyFix(next));
    };
    start();
    const subscription = AppState.addEventListener('change', (state) => (state === 'active' ? start() : stop()));
    return () => {
      active = false;
      stop();
      subscription.remove();
    };
  }, [applyFix]);

  /** Fora do local com bloqueio da empresa: o botão avisa antes (o servidor recusaria). */
  const blocked = place?.dentro === false && place.bloqueio;

  const punch = useCallback(async (wanted?: PunchType): Promise<PunchOutcome | null> => {
    if (busy) return null;
    if (await getBiometricEnabled() && !(await confirmBiometric('Confirme que é você para picar'))) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return { tone: 'err', title: 'Picagem não confirmada', text: 'A confirmação do telemóvel foi cancelada. Tente outra vez.' };
    }
    const tappedAt = new Date().toISOString();
    setBusy(true);
    try {
      const position = isFreshFix(fix) && isPickableFix(fix) ? { fix } : await readPosition();
      let payload: PunchPayload = { chave: Crypto.randomUUID(), colaborador_id: me.colaborador.id, ...(wanted ? { tipo: wanted } : {}) };
      if ('fix' in position) {
        const taken = position.fix;
        setFix(taken);
        setFixProblem('');
        payload = { ...payload, lat: taken.lat, lon: taken.lon, precisao: Math.round(taken.accuracy), loc_idade_ms: Math.max(0, Date.now() - taken.takenAt), simulado: taken.mocked };
      } else {
        // Sem posição: segue sem local (o servidor decide quando a empresa obriga à localização).
        setFixProblem(position.error);
      }

      const queue = (): PunchOutcome => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        enqueueEmployeePunch(payload, tappedAt);
        onQueued();
        return { tone: 'queued', hora: clock(new Date(tappedAt)) };
      };

      if (!online) return queue();
      try {
        const result = await employeeApi.punch(token, payload);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        await onSent();
        return { tone: 'ok', tipo: result.tipo, hora: result.hora };
      } catch (error) {
        if (error instanceof NetworkError || (error instanceof ApiError && error.status >= 500)) return queue();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        if (onAuthError(error)) return null;
        const text = error instanceof ApiError ? error.message : 'Tente de novo.';
        recordRefusedPunch(payload, tappedAt, text, true);
        return { tone: 'err', title: 'Picagem não registada', text };
      }
    } finally {
      setBusy(false);
    }
  }, [busy, fix, me.colaborador.id, online, token, onQueued, onSent, onAuthError]);

  return { place, placeUnavailable, fix, fixProblem, address, busy, blocked, locate, punch };
}

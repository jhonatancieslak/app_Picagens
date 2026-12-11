// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Picagens feitas no telemóvel sem rede. Guardam a hora do toque (offline_em) e a posição desse momento;
// o servidor aceita-as até 48 h depois. Cada uma leva o id do colaborador: se outra pessoa entrar no mesmo
// telemóvel, o servidor recusa (409) em vez de gravar em nome errado.
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

import { ApiError, NetworkError } from '../http';
import { PunchPayload, employeeApi } from './api';
import { ownsQueuedPunch } from './v2/rules';

interface QueuedPunch extends PunchPayload {
  id: string;
}

/** Picagem que o servidor recusou ao reenviar: nunca se apaga por causa do erro (regra do Jhonatan, 11/12). Fica visível ao
 *  colaborador com o motivo; «Entendi» só a marca como vista (continua guardada no aparelho e listada no Histórico). */
export interface RefusedPunch {
  id: string;
  chave?: string;
  tipo?: PunchPayload['tipo'];
  /** Hora do toque (ISO). */
  offline_em?: string;
  motivo: string;
  recusada_em: string;
  vista: boolean;
}

const indexFile = new File(Paths.document, 'fila_colaborador.json');
const refusedFile = new File(Paths.document, 'fila_colaborador_recusadas.json');
let flushing = false;

function readQueue(): QueuedPunch[] {
  try {
    return indexFile.exists ? JSON.parse(indexFile.textSync()) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedPunch[]) {
  if (!indexFile.exists) indexFile.create();
  indexFile.write(JSON.stringify(items));
}

/** `tappedAt`: hora do toque no botão (não a de quando a leitura da posição acabou). */
export function enqueueEmployeePunch(payload: PunchPayload, tappedAt: string = new Date().toISOString()) {
  writeQueue([...readQueue(), { ...payload, id: Crypto.randomUUID(), offline_em: tappedAt }]);
}

/** Picagens por enviar desta pessoa (as de outra pessoa que usou o telemóvel ficam à espera dela). */
export const pendingEmployeePunches = (colaboradorId?: string | null) => readQueue().filter((item) => ownsQueuedPunch(item, colaboradorId)).length;

export function refusedEmployeePunches(): RefusedPunch[] {
  try {
    return refusedFile.exists ? JSON.parse(refusedFile.textSync()) : [];
  } catch {
    return [];
  }
}

function writeRefused(items: RefusedPunch[]) {
  if (!refusedFile.exists) refusedFile.create();
  refusedFile.write(JSON.stringify(items));
}

/** Picagem recusada pelo servidor no envio direto: já foi mostrada no ecrã (`vista`), mas fica guardada para o Histórico. */
export function recordRefusedPunch(payload: PunchPayload, tappedAt: string, motivo: string, vista: boolean) {
  writeRefused([...refusedEmployeePunches(), { id: Crypto.randomUUID(), chave: payload.chave, tipo: payload.tipo, offline_em: tappedAt, motivo, recusada_em: new Date().toISOString(), vista }]);
}

/** O colaborador leu o motivo: deixa de aparecer no Início, mas fica guardada. */
export function markRefusedPunchSeen(id: string) {
  writeRefused(refusedEmployeePunches().map((item) => (item.id === id ? { ...item, vista: true } : item)));
}

/** Envia por ordem as picagens desta pessoa. Pára no primeiro erro de rede ou de sessão; recusadas pelo servidor passam
 *  da fila para a lista das recusadas (com o motivo, visível ao colaborador) e são devolvidas para o ecrã avisar (a pessoa
 *  pode pedir correção). As de outra pessoa não se enviam com esta sessão: ficam na fila. */
export async function flushEmployeeQueue(token: string, colaboradorId?: string | null): Promise<{ sent: number; refused: string[] }> {
  const result = { sent: 0, refused: [] as string[] };
  if (flushing) return result;
  flushing = true;
  try {
    for (const item of readQueue().filter((queued) => ownsQueuedPunch(queued, colaboradorId))) {
      const { id, ...payload } = item;
      try {
        await employeeApi.punch(token, payload);
        result.sent += 1;
      } catch (error) {
        if (error instanceof NetworkError) break;
        // Servidor indisponível (502/503/521–523 sem JSON): a picagem fica na fila, como na PWA (doc 148).
        if (error instanceof ApiError && error.status >= 500) break;
        if (error instanceof ApiError && [401, 426, 429].includes(error.status)) break;
        const motivo = error instanceof ApiError ? error.message : 'Picagem recusada.';
        result.refused.push(motivo);
        writeRefused([...refusedEmployeePunches(), { id, chave: payload.chave, tipo: payload.tipo, offline_em: payload.offline_em, motivo, recusada_em: new Date().toISOString(), vista: false }]);
      }
      writeQueue(readQueue().filter((queued) => queued.id !== id));
    }
  } finally {
    flushing = false;
  }
  return result;
}

// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Regras puras do novo layout (sem React Native nem rede), para poderem ser testadas sozinhas (rules.test.ts,
// `scripts/testar-logica.sh`). Decisões do Jhonatan de 11/12/2026 (doc 278 «Decisões de 11/12»).

// ── Terminar sessão com picagens por enviar (decisão 5): bloqueia; a fila nunca se apaga ──

/** Texto do bloqueio, ou null quando a fila está vazia e se pode terminar sessão. */
export function logoutBlockedText(pending: number): string | null {
  if (!Number.isFinite(pending) || pending <= 0) return null;
  return pending === 1
    ? 'Tem 1 picagem por enviar. Ligue-se à rede para a enviar antes de terminar sessão.'
    : `Tem ${pending} picagens por enviar. Ligue-se à rede para as enviar antes de terminar sessão.`;
}

/** A picagem da fila é desta pessoa? A fila sobrevive à saída (sessão revogada, por exemplo); só se enviam e contam as
 *  da pessoa com sessão, para nunca mandar uma picagem em nome de outra. Sem id (filas antigas) ou sem sessão: conta. */
export function ownsQueuedPunch(item: { colaborador_id?: string }, colaboradorId: string | null | undefined): boolean {
  return !item.colaborador_id || !colaboradorId || item.colaborador_id === colaboradorId;
}

// ── Várias equipas (decisão 6): a escolhida no seletor; sem escolha válida, a primeira ──

export function resolveTeam<T extends { id: string }>(teams: readonly T[], chosenId: string | null | undefined): T | null {
  return teams.find((team) => team.id === chosenId) ?? teams[0] ?? null;
}

// ── Parecer do chefe (decisão 4) ──

/** De onde vem o item na lista do chefe: `pedidos` (férias e baixa, esta mostrada como «Ausência»), `ausencias`
 *  (faltas e justificações, doc 275) ou correções de picagem. O servidor só aceita parecer sobre `pedidos`
 *  (`TIPOS_PEDIDO_PARECER` = férias e baixa). */
export type OpinionSource = 'pedido' | 'ausencia' | 'correcao';

export interface OpinionAvailability { allowed: boolean; reason: string }

export const OPINION_REASON = {
  canDecide: 'Pode aprovar ou recusar este pedido. O parecer serve para quando decide o RH.',
  absence: 'Este pedido de ausência não leva parecer do chefe.',
  correction: 'As correções de picagem não levam parecer do chefe.',
} as const;

export function opinionAvailability(source: OpinionSource, canDecide: boolean): OpinionAvailability {
  if (source === 'correcao') return { allowed: false, reason: OPINION_REASON.correction };
  if (source === 'ausencia') return { allowed: false, reason: OPINION_REASON.absence };
  if (canDecide) return { allowed: false, reason: OPINION_REASON.canDecide };
  return { allowed: true, reason: '' };
}

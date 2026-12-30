// Desenvolvimento: Cieslak Sistemas
// Picagem seguida (doc 339 §8), igual para o telemóvel e o tablet: a app diz ao servidor que sabe perguntar (`confirmar_seguida`), ele responde 409 com
// `confirmar` e nada fica gravado; com «Sim» o pedido repete-se sem o campo. Sem rede decide-se pela última picagem deste telemóvel.
// Sem APIs nativas, para se poder testar com node.

export interface RepeatPunch { tipo: 'entrada' | 'saida'; ultimo_tipo: 'entrada' | 'saida'; segundos: number; hora: string }
export interface LastPunch { tipo: string; hora: string; at: number }

/** Igual a SEGUNDOS_CONFIRMAR_SEGUIDA (app/picagem_service.py). */
export const REPEAT_LIMIT_MS = 120 * 1000;
const HTTP_CONFLICT = 409;
const NAMES = { entrada: 'entrada', saida: 'saída' } as const;
const isKind = (value: unknown): value is RepeatPunch['tipo'] => value === 'entrada' || value === 'saida';

/** O pedido de confirmação que veio num erro do servidor, ou null se for outro erro. */
export function repeatFromError(status: number, data: Record<string, unknown>): RepeatPunch | null {
  const ask = data.confirmar as Partial<RepeatPunch> | undefined;
  if (status !== HTTP_CONFLICT || !ask || !isKind(ask.tipo) || !isKind(ask.ultimo_tipo)) return null;
  return { tipo: ask.tipo, ultimo_tipo: ask.ultimo_tipo, segundos: Number(ask.segundos) || 0, hora: String(ask.hora ?? '') };
}

/** Sem rede: a próxima picagem trocaria a que se fez há menos de 2 minutos neste telemóvel? */
export function repeatFromMemory(last: LastPunch | null, next: string, now: number): RepeatPunch | null {
  if (!last || !isKind(last.tipo) || !isKind(next) || last.tipo === next) return null;
  const elapsed = now - last.at;
  if (elapsed < 0 || elapsed >= REPEAT_LIMIT_MS) return null;
  return { tipo: next, ultimo_tipo: last.tipo, segundos: Math.round(elapsed / 1000), hora: last.hora };
}

function ago(seconds: number) {
  if (seconds >= 60) return 'há 1 minuto';
  return seconds <= 1 ? 'há 1 segundo' : `há ${seconds} segundos`;
}

export function repeatTexts({ tipo, ultimo_tipo, segundos, hora }: RepeatPunch) {
  const last = NAMES[ultimo_tipo];
  return {
    title: `Quer mesmo registar ${tipo === 'saida' ? 'a saída' : 'outra entrada'}?`,
    when: `Picou a ${last} ${ago(segundos)}, às ${hora}`,
    already: `A sua ${last} já está registada. Não precisa de picar outra vez.`,
    keep: `Não, manter a ${last}`,
    confirm: `Sim, registar a ${NAMES[tipo]}`,
    kept: `A sua ${last} está registada`,
  };
}

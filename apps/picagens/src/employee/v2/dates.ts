// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Datas em português para o novo layout (um só sítio): «sexta-feira, 11 dezembro 2026», «15 dez · ter», «Dezembro 2026».

export const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const WEEKDAYS_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** Calendário do canvas: começa ao domingo (D S T Q Q S S). */
export const WEEK_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const pad = (value: number) => String(value).padStart(2, '0');
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const isoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const fromIso = (text: string) => {
  const [year, month, day] = text.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};
export const clockText = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
export const secondsText = (date: Date) => pad(date.getSeconds());

/** «sexta-feira, 11 dezembro 2026» */
export const longDate = (date: Date) => `${WEEKDAYS_LONG[date.getDay()]}, ${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
/** «Dezembro 2026» */
export const monthTitle = (year: number, monthIndex: number) => `${capital(MONTHS_LONG[monthIndex])} ${year}`;
/** «15 dez · ter» */
export const dayChip = (date: Date) => `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} · ${WEEKDAYS_SHORT[date.getDay()]}`;
/** «Quinta, 10 dezembro» */
export const dayHeading = (date: Date) => `${capital(WEEKDAYS_LONG[date.getDay()].replace('-feira', ''))}, ${date.getDate()} ${MONTHS_LONG[date.getMonth()]}`;
/** «02/12» */
export const shortDate = (text: string | null | undefined) => (text ? `${text.slice(8, 10)}/${text.slice(5, 7)}` : '');
/** «15 a 18 de dezembro», «30 de dezembro a 2 de janeiro» */
export const periodText = (start: Date, end: Date) => {
  if (isoDate(start) === isoDate(end)) return `${start.getDate()} de ${MONTHS_LONG[start.getMonth()]}`;
  if (start.getMonth() === end.getMonth()) return `${start.getDate()} a ${end.getDate()} de ${MONTHS_LONG[end.getMonth()]}`;
  return `${start.getDate()} de ${MONTHS_LONG[start.getMonth()]} a ${end.getDate()} de ${MONTHS_LONG[end.getMonth()]}`;
};
/** «21 a 24 dez» (curto, listas do chefe). */
export const shortPeriod = (startIso: string | null, endIso: string | null) => {
  if (!startIso) return '';
  const start = fromIso(startIso);
  if (!endIso || endIso.slice(0, 10) === startIso.slice(0, 10)) return `${start.getDate()} ${MONTHS_SHORT[start.getMonth()]}`;
  const end = fromIso(endIso);
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()} a ${end.getDate()} ${MONTHS_SHORT[end.getMonth()]}`
    : `${start.getDate()} ${MONTHS_SHORT[start.getMonth()]} a ${end.getDate()} ${MONTHS_SHORT[end.getMonth()]}`;
};
/** «7h30» (servidor) → «07:30» (canvas mostra o total como relógio). */
export const hoursAsClock = (text: string | null | undefined) => {
  const match = /^(\d+)h(\d{2})$/.exec(text ?? '');
  return match ? `${pad(Number(match[1]))}:${match[2]}` : '00:00';
};

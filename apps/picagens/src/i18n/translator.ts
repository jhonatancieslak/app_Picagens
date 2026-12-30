// Desenvolvimento: Cieslak Sistemas
// Tradutor da app (doc 342). Mesmas regras de app/pwa_language.py e de static/js/pwa-language.js: só traduz um texto que coincida por
// inteiro com o dicionário, por isso nomes, mensagens do RH, contratos e textos legais ficam como foram escritos.
// `{n}` aceita só números e horas; `{a}` aceita qualquer texto. Sem APIs nativas, para se poder testar com node.

export interface Dictionary {
  datas: Record<string, string>;
  ligacoes: Record<string, string>;
  textos: Record<string, string>;
}

export type Translate = (text: string) => string | null;

const NUMBERS = '([\\d\\s.,:/–h+-]+)';
const ANY = '(.+?)';
const WORD = /[A-Za-zÀ-ÖØ-öø-ÿ]+(?:-feira)?/g;
const PLACEHOLDER = /\{([an]\d?)\}/g;
const SEPARATORS = [' · ', ' — '];

const has = (record: Record<string, string>, key: string) => Object.prototype.hasOwnProperty.call(record, key);
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isTextRecord = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every((item) => typeof item === 'string');

/** O dicionário vem da rede ou do disco: só se usa se tiver a forma certa. */
export function isDictionary(value: unknown): value is Dictionary {
  const data = value as Dictionary | null;
  return typeof data === 'object' && data !== null && isTextRecord(data.datas) && isTextRecord(data.ligacoes) && isTextRecord(data.textos) && Object.keys(data.textos).length > 0;
}

export function createTranslator(data: Dictionary): Translate {
  const exact = new Map<string, string>();
  const patterns: { regex: RegExp; names: string[]; target: string }[] = [];
  for (const [source, target] of Object.entries(data.textos)) {
    if (!source.includes('{')) {
      exact.set(source, target);
      continue;
    }
    let regex = '';
    let last = 0;
    const names: string[] = [];
    for (const found of source.matchAll(PLACEHOLDER)) {
      regex += escapeRegex(source.slice(last, found.index)) + (found[1][0] === 'n' ? NUMBERS : ANY);
      names.push(found[1]);
      last = found.index + found[0].length;
    }
    patterns.push({ regex: new RegExp(`^${regex}${escapeRegex(source.slice(last))}$`), names, target });
  }

  const done = new Set(Object.values(data.datas));

  function date(text: string): string | null {
    const words = text.match(WORD) ?? [];
    const isDate = (word: string) => has(data.datas, word.toLowerCase());
    if (!words.some(isDate) || !words.every((word) => isDate(word) || has(data.ligacoes, word))) return null;
    return clean(text.replace(WORD, (word, position: number) => {
      // «mar.» (mardi) já é uma tradução: não se lê «mar» como março nem se junta outro ponto.
      if (text[position + word.length] === '.' && done.has(`${word}.`)) return word;
      return has(data.ligacoes, word) ? data.ligacoes[word] : data.datas[word.toLowerCase()];
    }));
  }

  return function translate(raw: string): string | null {
    const text = clean(raw);
    const direct = exact.get(text);
    if (direct !== undefined) return direct;
    for (const { regex, names, target } of patterns) {
      const found = regex.exec(text);
      if (found) return target.replace(PLACEHOLDER, (_, name: string) => {
        const value = found[names.indexOf(name) + 1];
        return translate(value) ?? value;
      });
    }
    const asDate = date(text);
    if (asDate) return asDate;
    for (const separator of SEPARATORS) {
      const parts = text.split(separator);
      if (parts.length < 2) continue;
      const translated = parts.map(translate);
      if (translated.some(Boolean)) return translated.map((part, index) => part ?? parts[index]).join(separator);
    }
    return null;
  };
}

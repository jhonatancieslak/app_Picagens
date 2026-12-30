// Desenvolvimento: Cieslak Sistemas
// Língua escolhida e dicionário (doc 342). A app traz uma cópia de cada língua; o servidor (GET /linguas) manda as línguas e os textos mais
// recentes, guardados no telemóvel. Sem rede usa-se a última cópia; sem tradução, o texto fica em português.
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

import { EMPLOYEE_API_URL } from '../config';
import { createClient } from '../http';
import bundledEnglish from './en.json';
import bundledSpanish from './es.json';
import bundledFrench from './fr.json';
import { Dictionary, Translate, createTranslator, isDictionary } from './translator';

export interface Language { codigo: string; nome: string }
interface LanguagesReply { linguas: Language[]; versao: string | null; dicionario: unknown }
interface Saved { versao: string; dicionario: Dictionary }

export const PORTUGUESE = 'pt';
const LANGUAGE_KEY = 'app_language';
const CODE = /^[a-z]{2}$/;
const BUNDLED: Record<string, Dictionary> = { en: bundledEnglish, fr: bundledFrench, es: bundledSpanish };
const BUNDLED_LANGUAGES: Language[] = [{ codigo: PORTUGUESE, nome: 'Português' }, { codigo: 'en', nome: 'English' }, { codigo: 'fr', nome: 'Français' }, { codigo: 'es', nome: 'Español' }];

const request = createClient(EMPLOYEE_API_URL);
const dictionaryFile = (code: string) => new File(Paths.document, `lingua_${code}.json`);

interface State { language: string | null; languages: Language[]; translate: Translate | null }
let state: State = { language: null, languages: BUNDLED_LANGUAGES, translate: null };
const listeners = new Set<() => void>();

function update(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function readSaved(code: string): Saved | null {
  try {
    const file = dictionaryFile(code);
    const saved = file.exists ? JSON.parse(file.textSync()) : null;
    return saved && typeof saved.versao === 'string' && isDictionary(saved.dicionario) ? saved : null;
  } catch {
    return null;
  }
}

function translatorFor(code: string): Translate | null {
  if (code === PORTUGUESE) return null;
  const saved = readSaved(code)?.dicionario;
  const bundled = BUNDLED[code];
  if (!saved && !bundled) return null;
  // O que veio do servidor vale mais; a cópia da app cobre frases que ele ainda não tenha.
  return createTranslator(saved && bundled ? { datas: saved.datas, ligacoes: saved.ligacoes, textos: { ...bundled.textos, ...saved.textos } } : saved ?? bundled);
}

/** Lê a escolha guardada. `null` = ainda não escolheu. */
export async function loadLanguage(): Promise<string | null> {
  const code = await SecureStore.getItemAsync(LANGUAGE_KEY).catch(() => null);
  if (!code || !CODE.test(code)) return null;
  update({ language: code, translate: translatorFor(code) });
  return code;
}

/** Pede ao servidor as línguas e, se mudou, o dicionário da língua dada. Devolve false se não conseguiu. */
async function refresh(code: string): Promise<boolean> {
  try {
    const known = readSaved(code)?.versao ?? '';
    const reply = await request<LanguagesReply>('GET', `/linguas?lingua=${code}&versao=${encodeURIComponent(known)}`);
    if (reply.versao && isDictionary(reply.dicionario)) {
      const file = dictionaryFile(code);
      if (!file.exists) file.create();
      file.write(JSON.stringify({ versao: reply.versao, dicionario: reply.dicionario }));
      if (state.language === code) update({ translate: translatorFor(code) });
    }
    const languages = (reply.linguas ?? []).filter((item) => CODE.test(item?.codigo) && typeof item?.nome === 'string');
    if (languages.length) update({ languages });
    return true;
  } catch {
    return false;
  }
}

/** No arranque: nunca bloqueia a app nem mostra erros. */
export const refreshLanguage = () => refresh(state.language ?? PORTUGUESE);

/** Escolhe e guarda. Uma língua que só existe no servidor precisa de rede na primeira vez: devolve false se faltar. */
export async function chooseLanguage(code: string): Promise<boolean> {
  if (!CODE.test(code)) return false;
  if (code !== PORTUGUESE && !BUNDLED[code] && !readSaved(code) && !((await refresh(code)) && readSaved(code))) return false;
  await SecureStore.setItemAsync(LANGUAGE_KEY, code);
  update({ language: code, translate: translatorFor(code) });
  if (code !== PORTUGUESE) refresh(code);
  return true;
}

/** Língua do telemóvel («en-GB» → «en»), sem módulo nativo novo. */
export function phoneLanguage(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2).toLowerCase();
  } catch {
    return PORTUGUESE;
  }
}

/** Pergunta uma vez: a quem entra pela primeira vez; a quem já tem sessão, só com o telemóvel noutra língua (igual à versão do navegador). */
export const shouldAskLanguage = (chosen: string | null, hasSession: boolean) => chosen === null && (!hasSession || phoneLanguage() !== PORTUGUESE);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** Para um componente voltar a desenhar-se quando a língua ou o dicionário mudam. */
export const useLanguage = () => useSyncExternalStore(subscribe, () => state);

/** O texto na língua escolhida; o próprio texto se estiver em português ou não houver tradução. */
export function t(text: string): string;
export function t(text: string | undefined): string | undefined;
export function t(text: string | undefined): string | undefined {
  if (!text || !state.translate) return text;
  return state.translate(text) ?? text;
}

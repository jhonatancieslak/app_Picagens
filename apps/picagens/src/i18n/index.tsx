// Desenvolvimento: Cieslak Sistemas
// <Text> dos ecrãs do colaborador: igual ao do React Native, mas escreve na língua escolhida (doc 342). Os ecrãs continuam escritos em
// português. `noTranslate` para nomes e textos de pessoas (há quem se chame Abril ou Domingos).
import { Children, ReactNode } from 'react';
import { Text as NativeText, TextProps } from 'react-native';

import { t, useLanguage } from './store';

export { t, useLanguage } from './store';

/** Junta os pedaços seguidos («{n} pedidos» são dois) e traduz a frase inteira, sem perder os espaços das pontas. */
function translateChildren(children: ReactNode): ReactNode {
  const out: ReactNode[] = [];
  let run = '';
  const flush = () => {
    if (!run) return;
    const text = run.trim();
    out.push(text ? run.replace(text, () => t(text)) : run);
    run = '';
  };
  Children.toArray(children).forEach((child) => {
    if (typeof child === 'string' || typeof child === 'number') run += child;
    else { flush(); out.push(child); }
  });
  flush();
  return out.length === 1 ? out[0] : out;
}

export function Text({ noTranslate, children, ...props }: TextProps & { noTranslate?: boolean }) {
  const { translate } = useLanguage();
  return <NativeText {...props}>{noTranslate || !translate ? children : translateChildren(children)}</NativeText>;
}

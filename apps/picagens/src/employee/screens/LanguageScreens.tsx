// Desenvolvimento: Cieslak Sistemas
// Escolher a língua (artboard V4Lingua, aprovado a 30/12): ecrã da primeira abertura, botão da entrada e ecrã do Perfil. Só muda a app desta
// pessoa neste telemóvel; o tablet da empresa e o painel continuam em português.
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Logo } from '../../components/ui';
import { Text, t, useLanguage } from '../../i18n';
import { Flag } from '../../i18n/Flag';
import { PORTUGUESE, chooseLanguage } from '../../i18n/store';
import { colors, fonts, painel, painelForma } from '../../theme';
import { ErrorText, Header, Muted } from '../ui';

/** A pergunta em cada língua que a lista mostra. */
const QUESTIONS: Record<string, string> = { en: 'Choose your language', fr: 'Choisissez votre langue', es: 'Elija su idioma' };
const NEEDS_NETWORK = 'Sem ligação à internet. Tente de novo.';

function LineIcon({ path, color, width = 2 }: { path: string; color: string; width?: number }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      <Path d={path} />
    </Svg>
  );
}

function useChoice(onDone: () => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  async function choose(code: string) {
    if (busy) return;
    setBusy(code);
    setError('');
    const ok = await chooseLanguage(code).catch(() => false);
    setBusy(null);
    if (ok) onDone();
    else setError(NEEDS_NETWORK);
  }
  return { busy, error, choose };
}

/** Primeira abertura: um toque e segue. */
export function FirstLanguageScreen({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { languages } = useLanguage();
  const { busy, error, choose } = useChoice(onDone);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: insets.top + 84, paddingBottom: insets.bottom + 26 }}>
      <Logo height={41} />
      <Text noTranslate accessibilityRole="header" style={{ marginTop: 28, fontFamily: fonts.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: colors.ink }}>Escolha a sua língua</Text>
      <View style={{ marginTop: 8, marginBottom: 22 }}>
        {languages.filter(({ codigo }) => QUESTIONS[codigo]).map(({ codigo }) => (
          <Text key={codigo} noTranslate accessibilityLanguage={codigo} style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink2 }}>{QUESTIONS[codigo]}</Text>
        ))}
      </View>
      <View style={{ gap: 10 }}>
        {languages.map(({ codigo, nome }) => (
          <Pressable key={codigo} accessibilityRole="button" accessibilityLabel={nome} accessibilityLanguage={codigo} disabled={busy !== null} onPress={() => choose(codigo)}
            style={({ pressed }) => ({ minHeight: 64, borderWidth: 1.5, borderColor: colors.fieldBorder, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, opacity: pressed ? 0.8 : 1 })}>
            <Flag code={codigo} width={33} />
            <Text noTranslate style={{ flex: 1, fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink }}>{nome}</Text>
            {busy === codigo ? <ActivityIndicator color={colors.ok} /> : <LineIcon path="M9 6l6 6-6 6" color={colors.ink3} />}
          </Pressable>
        ))}
      </View>
      <ErrorText>{error}</ErrorText>
    </ScrollView>
  );
}

/** Mudar a língua (Perfil › Definições e botão da entrada). */
export function LanguageScreen({ onBack }: { onBack: () => void }) {
  const { languages, language } = useLanguage();
  const { busy, error, choose } = useChoice(() => undefined);
  const current = language ?? PORTUGUESE;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header variante="faixaLogo" title="Língua" subtitle="" onVoltar={onBack} />
      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingBottom: 24 }}>
        <View style={{ marginHorizontal: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 6, overflow: 'hidden' }}>
          {languages.map(({ codigo, nome }, index) => {
            const selected = codigo === current;
            return (
              <Pressable key={codigo} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={nome} accessibilityLanguage={codigo} disabled={busy !== null} onPress={() => choose(codigo)}
                style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderTopWidth: index ? 1 : 0, borderTopColor: colors.line, backgroundColor: selected ? colors.okSoft : colors.surface }}>
                <Flag code={codigo} />
                <Text noTranslate style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: selected ? colors.ok : colors.ink }}>{nome}</Text>
                {busy === codigo ? <ActivityIndicator color={colors.ok} /> : selected ? <LineIcon path="M5 12l5 5 9-10" color={colors.ok} width={2.6} /> : null}
              </Pressable>
            );
          })}
        </View>
        <View style={{ marginHorizontal: 20, marginTop: 14, gap: 8 }}>
          <Muted size={13}>Muda só para si. Os termos, a política de privacidade e os documentos da empresa continuam em português.</Muted>
          <ErrorText>{error}</ErrorText>
        </View>
      </ScrollView>
    </View>
  );
}

/** Bandeira da língua atual no topo do Hoje (artboard V4LinguaBandeira, aprovado a 30/12). */
export function LanguageFlagButton({ onPress }: { onPress: () => void }) {
  const { languages, language } = useLanguage();
  const code = language ?? PORTUGUESE;
  const name = languages.find(({ codigo }) => codigo === code)?.nome ?? code.toUpperCase();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Língua · Language: ${name}`} onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, marginVertical: -4, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Flag code={code} width={27} />
    </Pressable>
  );
}

/** «Pode mudar a língua da app», só para quem já usa e nunca escolheu. Tocar ou fechar guarda o português: não volta a aparecer. */
export function LanguageNotice({ onOpen }: { onOpen: () => void }) {
  const { languages, language } = useLanguage();
  if (language !== null) return null;
  const dismiss = () => { chooseLanguage(PORTUGUESE).catch(() => undefined); };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: painelForma.cartao, borderWidth: 1, borderColor: painel.linha, backgroundColor: painel.superficie }}>
      <Pressable accessibilityRole="button" onPress={() => { dismiss(); onOpen(); }} style={{ flex: 1, gap: 6, paddingVertical: 14, paddingLeft: 14 }}>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: painel.texto }}>Pode mudar a língua da app</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 6 }}>
          {languages.filter(({ codigo }) => codigo !== PORTUGUESE).map(({ codigo, nome }) => (
            <View key={codigo} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Flag code={codigo} width={21} />
              <Text noTranslate style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: colors.band }}>{nome}</Text>
            </View>
          ))}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Fechar')} onPress={dismiss} style={{ width: 48, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}>
        <LineIcon path="M6 6l12 12M18 6L6 18" color={painel.texto2} />
      </Pressable>
    </View>
  );
}

/** Botão com a bandeira e o nome da língua atual. */
export function LanguagePill({ onPress }: { onPress: () => void }) {
  const { languages, language } = useLanguage();
  const code = language ?? PORTUGUESE;
  const name = languages.find(({ codigo }) => codigo === code)?.nome ?? code.toUpperCase();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Língua · Language: ${name}`} onPress={onPress} hitSlop={8}
      style={({ pressed }) => ({ height: 36, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
      <Flag code={code} />
      <Text noTranslate style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: colors.ink2 }}>{name}</Text>
    </Pressable>
  );
}

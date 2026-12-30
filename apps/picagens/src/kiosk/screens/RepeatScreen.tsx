// Desenvolvimento: Cieslak Sistemas
// Picagem seguida no tablet (artboard V4PicagemSeguida): o mesmo PIN outra vez em menos de 2 minutos pede confirmação. Volta sozinho ao início em
// REPEAT_SECONDS sem registar nada. Igual ao quiosque do navegador.
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useVw } from '../../components/ui';
import { RepeatPunch, repeatTexts } from '../../repeatPunch';
import { colors, fonts } from '../../theme';

const REPEAT_SECONDS = 10;

interface Props { name: string; repeat: RepeatPunch; busy: boolean; onKeep: () => void; onConfirm: () => void; onTimeout: () => void }

export function RepeatScreen({ name, repeat, busy, onKeep, onConfirm, onTimeout }: Props) {
  const vw = useVw();
  const [left, setLeft] = useState(REPEAT_SECONDS);
  const timeout = useRef(onTimeout);
  timeout.current = onTimeout;
  const texts = repeatTexts(repeat);

  useEffect(() => {
    if (busy) return;
    const timer = setTimeout(() => (left <= 1 ? timeout.current() : setLeft(left - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left, busy]);

  const button = { width: vw(30), minHeight: vw(6.6), borderRadius: vw(1.4), alignItems: 'center', justifyContent: 'center', padding: vw(1) } as const;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: vw(1.1), padding: vw(4) }}>
      <View style={{ width: vw(6.6), height: vw(6.6), borderRadius: vw(3.3), backgroundColor: colors.warnIconBg, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={vw(3.2)} height={vw(3.2)} viewBox="0 0 24 24" fill="none" stroke={colors.warnIconInk} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 7v5l3 2" />
        </Svg>
      </View>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: vw(1.75), color: colors.ink }}>{name}</Text>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: vw(2.9), color: colors.ink, textAlign: 'center' }}>{texts.title}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: vw(1.6), color: colors.ink2, textAlign: 'center' }}>{texts.when}. Já está registada.</Text>
      <View style={{ flexDirection: 'row', gap: vw(1.3), marginTop: vw(1.3), opacity: busy ? 0.6 : 1 }}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onKeep} style={({ pressed }) => [button, { backgroundColor: colors.ok, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: vw(1.65), color: colors.surface, textAlign: 'center' }}>{texts.keep}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onConfirm} style={({ pressed }) => [button, { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.band, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: vw(1.65), color: colors.band, textAlign: 'center' }}>{texts.confirm}</Text>
        </Pressable>
      </View>
      <Text style={{ fontFamily: fonts.body, fontSize: vw(1.3), color: colors.ink2 }}>
        {busy ? 'A registar…' : `Volta ao início em ${left} ${left === 1 ? 'segundo' : 'segundos'}. Sem resposta, nada é registado.`}
      </Text>
    </View>
  );
}

// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Faixa «Arraste para confirmar» (canvas 1b e G): pílula de 60 px com o botão branco a arrastar. Entrada amarela, saída
// vermelha (regra do Jhonatan, 11/12). Só confirma se o botão chegar ao fim; a meio volta ao início. Leitores de ecrã:
// a ação «ativar» confirma diretamente (arrastar não é possível com o TalkBack/VoiceOver).
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Animated, PanResponder, Text, View } from 'react-native';

import { fonts } from '../../theme';
import { ArrowRight } from './icons';
import { look } from './look';

const HEIGHT = 60;
const KNOB = 50;
const INSET = 5;
/** Fração do caminho a partir da qual o gesto conta como confirmado. */
const CONFIRM_AT = 0.85;

export type SlideTone = 'entrada' | 'saida';

const TONES: Record<SlideTone, { bg: string; ink: string }> = {
  entrada: { bg: look.confirmYellow, ink: look.ink },
  saida: { bg: look.red, ink: '#fff' },
};

export function SlideToConfirm({ label, tone, onConfirm, disabled }: { label: string; tone: SlideTone; onConfirm: () => void; disabled?: boolean }) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const done = useRef(false);
  const max = Math.max(width - KNOB - INSET * 2, 1);
  const maxRef = useRef(max);
  maxRef.current = max;
  const confirmRef = useRef(onConfirm);
  confirmRef.current = onConfirm;

  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => !done.current,
    onMoveShouldSetPanResponder: (_, gesture) => !done.current && Math.abs(gesture.dx) > 4,
    onPanResponderMove: (_, gesture) => x.setValue(Math.min(Math.max(gesture.dx, 0), maxRef.current)),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx >= maxRef.current * CONFIRM_AT) {
        done.current = true;
        Animated.timing(x, { toValue: maxRef.current, duration: 120, useNativeDriver: true }).start(() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          confirmRef.current();
        });
      } else {
        Animated.spring(x, { toValue: 0, useNativeDriver: true, friction: 6 }).start();
      }
    },
    onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
  })).current;

  const palette = TONES[tone];
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Arraste o botão até ao fim, ou toque duas vezes para confirmar."
      accessibilityState={{ disabled: Boolean(disabled) }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => { if (!disabled && !done.current) { done.current = true; onConfirm(); } }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: HEIGHT, borderRadius: 999, backgroundColor: disabled ? look.muted : palette.bg, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: palette.ink, paddingLeft: 44 }}>{label}</Text>
      <Animated.View {...(disabled ? {} : responder.panHandlers)}
        style={{ position: 'absolute', left: INSET, top: INSET, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', transform: [{ translateX: x }] }}>
        <ArrowRight size={22} color={look.ink} />
      </Animated.View>
    </View>
  );
}

// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Peças do novo layout (canvas «App Picagens — novo layout», 11/12): cabeçalho com «‹», ecrã com rodapé de ações fixo
// (sempre no mesmo sítio, acima da barra de baixo), botões de 50 px, cartões, separador em pílula, pílulas de estado,
// caixa de aviso, campo, caixa de confirmação e calendário mensal (domingo primeiro). Um ecrã só junta estas peças.
import { ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts } from '../../theme';
import { MONTHS_LONG, WEEK_LETTERS, isoDate, monthTitle } from './dates';
import { AlertIcon, CheckMark, ChevronLeft, ChevronRight, CrossMark } from './icons';
import { footer, footerBottom, look, navSpace, shape } from './look';

// ── Cabeçalho e ecrã ──

export function BackHeader({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack?: () => void; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 8 }}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack} hitSlop={8}
          style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 10, backgroundColor: look.card, borderWidth: 1, borderColor: look.border, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <ChevronLeft size={20} color={look.ink2} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.bodyBold, fontSize: onBack ? 20 : 22, color: look.ink }}>{title}</Text>
        {subtitle ? <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Rodapé de ações: botões empilhados, fixos logo acima da barra de baixo (regra de 11/12: sempre na mesma posição). */
export function ActionFooter({ children, onHeight }: { children: ReactNode; onHeight?: (height: number) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View onLayout={(event) => onHeight?.(event.nativeEvent.layout.height)}
      style={{ position: 'absolute', left: 16, right: 16, bottom: footerBottom(insets.bottom), zIndex: 25, gap: footer.gap }}>
      {children}
    </View>
  );
}

interface ScreenProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  /** Botões fixos do rodapé. */
  footer?: ReactNode;
  /** Conteúdo entre o cabeçalho e a lista (ex.: separador), fora da parte que rola. */
  top?: ReactNode;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Sem ScrollView (ecrãs que gerem o seu próprio scroll, como o documento a assinar). */
  fixed?: boolean;
}

export function Screen({ title, subtitle, onBack, right, footer: actions, top, children, refreshing, onRefresh, fixed }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(actions ? 60 : 0);
  const bottomSpace = navSpace(insets.bottom) + (actions ? footerHeight + footer.aboveNav : 0);
  return (
    <View style={{ flex: 1, backgroundColor: look.page }}>
      <BackHeader title={title} subtitle={subtitle} onBack={onBack} right={right} />
      {top}
      {fixed ? (
        <View style={{ flex: 1, paddingHorizontal: 16, paddingBottom: bottomSpace }}>{children}</View>
      ) : (
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpace, gap: 10 }}
          refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} colors={[look.navy]} /> : undefined}>
          {children}
        </ScrollView>
      )}
      {actions ? <ActionFooter onHeight={setFooterHeight}>{actions}</ActionFooter> : null}
    </View>
  );
}

// ── Botões ──

export function AppButton({ title, onPress, variant = 'primary', disabled, busy, accessibilityHint }: {
  title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'link'; disabled?: boolean; busy?: boolean; accessibilityHint?: string;
}) {
  const primary = variant === 'primary';
  const link = variant === 'link';
  const off = disabled || busy;
  const background = link ? 'transparent' : primary ? (disabled ? look.muted : look.blue) : look.card;
  const ink = primary ? '#fff' : link ? look.blue : look.navy;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }} accessibilityHint={accessibilityHint}
      disabled={off} onPress={onPress}
      style={({ pressed }) => ({
        height: link ? 44 : footer.buttonHeight, borderRadius: shape.button, backgroundColor: background, flexDirection: 'row', gap: 8,
        borderWidth: variant === 'secondary' ? 1 : 0, borderColor: look.border, alignItems: 'center', justifyContent: 'center',
        opacity: disabled && !primary ? 0.55 : 1, transform: [{ scale: pressed && !link ? 0.98 : 1 }],
      })}>
      {busy ? <ActivityIndicator size="small" color={ink} /> : null}
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: link ? 13 : 15, color: ink }}>{title}</Text>
    </Pressable>
  );
}

// ── Cartões e listas ──

export function Card({ children, style, onPress, highlighted, accessibilityLabel }: { children: ReactNode; style?: ViewStyle; onPress?: () => void; highlighted?: boolean; accessibilityLabel?: string }) {
  const base: ViewStyle = { backgroundColor: look.card, borderWidth: 1, borderColor: highlighted ? look.blue : look.border, borderRadius: shape.card, paddingVertical: 12, paddingHorizontal: 14 };
  if (!onPress) return <View accessibilityLabel={accessibilityLabel} style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [base, style, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export type PillTone = 'info' | 'warn' | 'neutral' | 'ok' | 'danger';
const PILL: Record<PillTone, { bg: string; fg: string }> = {
  info: { bg: look.infoSoft, fg: look.infoInk },
  warn: { bg: look.amberSoft, fg: look.amberInk },
  neutral: { bg: look.segmentBg, fg: look.ink2 },
  ok: { bg: look.greenSoft, fg: look.greenInk },
  danger: { bg: look.redSoft, fg: look.redInk },
};

export function StatusPill({ label, tone }: { label: string; tone: PillTone }) {
  const palette = PILL[tone];
  return (
    <View style={{ backgroundColor: palette.bg, borderRadius: shape.pill, paddingVertical: 4, paddingHorizontal: 10 }}>
      <Text numberOfLines={1} style={{ fontFamily: fonts.bodyBold, fontSize: 12, color: palette.fg }}>{label}</Text>
    </View>
  );
}

/** Linha de lista do canvas: ícone (opcional), título, texto e pílula/seta à direita. */
export function ListRow({ title, sub, left, right, onPress, highlighted }: { title: string; sub?: string; left?: ReactNode; right?: ReactNode; onPress?: () => void; highlighted?: boolean }) {
  return (
    <Card onPress={onPress} highlighted={highlighted} accessibilityLabel={[title, sub].filter(Boolean).join(', ')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>{title}</Text>
        {sub ? <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3, marginTop: 1 }}>{sub}</Text> : null}
      </View>
      {right}
    </Card>
  );
}

export function IconBase({ children, size = 40 }: { children: ReactNode; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: look.blueSoft, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
}

export function Initials({ name, text }: { name?: string; text?: string }) {
  const value = text ?? (name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('');
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 12, color: '#fff' }}>{value}</Text>
    </View>
  );
}

export function Chevron() {
  return <ChevronRight size={18} color={look.ink3} />;
}

// ── Separador em pílula ──

export function Segmented<T extends string>({ options, value, onChange, inset = true }: { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; inset?: boolean }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4, padding: 4, backgroundColor: look.segmentBg, borderRadius: shape.pill, marginHorizontal: inset ? 16 : 0, marginBottom: inset ? 12 : 0 }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onChange(option.value)}
            style={{ flex: 1, minHeight: 36, borderRadius: shape.pill, backgroundColor: active ? look.navy : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text numberOfLines={1} style={{ fontFamily: active ? fonts.bodyBold : fonts.bodyMedium, fontSize: 13, color: active ? '#fff' : look.ink2 }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Avisos e estados ──

export function InfoBox({ tone = 'info', title, text, onPress }: { tone?: 'info' | 'warn' | 'danger'; title?: string; text: ReactNode; onPress?: () => void }) {
  const palette = tone === 'warn' ? { bg: look.amberSoft, fg: look.amberInk, body: look.amberInk }
    : tone === 'danger' ? { bg: look.redSoft, fg: look.redInk, body: look.redInk }
    : { bg: look.infoSoft, fg: look.infoInk, body: look.ink2 };
  const body = (
    <>
      {title ? <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: palette.fg }}>{title}</Text> : null}
      <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: palette.body }}>{text}</Text>
    </>
  );
  const style: ViewStyle = { backgroundColor: palette.bg, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 4 };
  if (!onPress) return <View accessibilityLiveRegion="polite" style={style}>{body}</View>;
  return <Pressable accessibilityRole="button" onPress={onPress} style={style}>{body}</Pressable>;
}

export function ErrorLine({ children }: { children: string }) {
  if (!children) return null;
  return <Text accessibilityRole="alert" style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: look.red }}>{children}</Text>;
}

export function Muted({ children, center }: { children: ReactNode; center?: boolean }) {
  return <Text style={{ fontFamily: fonts.body, fontSize: 12, lineHeight: 18, color: look.ink3, textAlign: center ? 'center' : 'left' }}>{children}</Text>;
}

/** Carregamento de uma lista (pedido ao servidor): três linhas em skeleton que pulsam, sem spinner (regra da equipa, 11/12). */
export function Loading() {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View accessibilityRole="progressbar" accessibilityLabel="A carregar" style={{ gap: 12, marginTop: 4, opacity: pulse }}>
      {[0, 1, 2].map((line) => <View key={line} style={{ height: 52, borderRadius: 14, backgroundColor: look.segmentBg }} />)}
    </Animated.View>
  );
}

/** Ecrã de resultado (sucesso, erro): círculo de 84 px, título e texto ao centro (canvas 5, 6, H, I, 21). */
export function ResultHero({ tone, title, text }: { tone: 'ok' | 'err' | 'warn'; title: string; text: ReactNode }) {
  const scale = useRef(new Animated.Value(0.6)).current;
  useEffect(() => { Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 6 }).start(); }, [scale]);
  const palette = tone === 'ok' ? { bg: look.greenSoft, fg: look.green } : tone === 'warn' ? { bg: look.amberSoft, fg: look.amberInk } : { bg: look.redSoft, fg: look.red };
  return (
    <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 40 }}>
      <Animated.View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', transform: [{ scale }] }}>
        {tone === 'ok' ? <CheckMark size={38} color={palette.fg} /> : tone === 'warn' ? <AlertIcon size={36} color={palette.fg} /> : <CrossMark size={36} color={palette.fg} />}
      </Animated.View>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 20, color: look.ink, textAlign: 'center' }}>{title}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: look.ink2, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

// ── Campos ──

/** Campo do canvas: rótulo pequeno e valor; ativo = contorno azul de 2 px. */
export function FieldBox({ label, value, placeholder, active, error, onPress, style }: { label: string; value: string; placeholder?: string; active?: boolean; error?: boolean; onPress?: () => void; style?: ViewStyle }) {
  const content = (
    <>
      <Text style={{ fontFamily: fonts.body, fontSize: 11, color: look.ink3 }}>{label}</Text>
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: value ? look.ink : look.muted }}>{value || placeholder || ' '}</Text>
    </>
  );
  const box: ViewStyle = { backgroundColor: look.card, borderRadius: shape.field, borderWidth: active || error ? 2 : 1, borderColor: error ? look.red : active ? look.blue : look.border, paddingVertical: 10, paddingHorizontal: 12, gap: 1 };
  if (!onPress) return <View style={[box, style]}>{content}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || placeholder || ''}`} onPress={onPress} style={[box, style]}>{content}</Pressable>;
}

/** Hora escolhida em botões (horas e minutos de 5 em 5), sem teclado: evita erros de formato (pedido do Jhonatan, 11/12). */
const HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'));

function TimeChip({ text, selected, onPress }: { text: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={text} onPress={onPress}
      style={{ width: 58, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? look.navy : look.card, borderWidth: 1, borderColor: selected ? look.navy : look.border }}>
      <Text style={{ fontFamily: selected ? fonts.bodyBold : fonts.body, fontSize: 16, color: selected ? '#FFFFFF' : look.ink }}>{text}</Text>
    </Pressable>
  );
}

export function TimeField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState(value ? value.slice(0, 2) : '08');
  const [minute, setMinute] = useState(value ? value.slice(3, 5) : '00');
  const openPicker = () => {
    setHour(value ? value.slice(0, 2) : '08');
    setMinute(value ? value.slice(3, 5) : '00');
    setOpen(true);
  };
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || 'escolher a hora'}`} disabled={disabled} onPress={openPicker}
        style={{ minHeight: 52, justifyContent: 'center', paddingHorizontal: 14, borderRadius: shape.field, borderWidth: 1, borderColor: look.border, backgroundColor: look.card, opacity: disabled ? 0.6 : 1 }}>
        <Text style={{ fontFamily: value ? fonts.bodyBold : fonts.body, fontSize: 20, color: value ? look.ink : look.ink3 }}>{value || 'Escolher a hora'}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Fechar" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} />
        <View style={{ backgroundColor: look.page, padding: 20, paddingBottom: 32, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 12 }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 18, color: look.ink }}>{label}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>Hora</Text>
          <ScrollView style={{ maxHeight: 200 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {HOURS.map((item) => <TimeChip key={item} text={item} selected={item === hour} onPress={() => setHour(item)} />)}
          </ScrollView>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>Minutos</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {MINUTES.map((item) => <TimeChip key={item} text={item} selected={item === minute} onPress={() => setMinute(item)} />)}
          </View>
          <AppButton title={`Escolher ${hour}:${minute}`} onPress={() => { onChange(`${hour}:${minute}`); setOpen(false); }} />
        </View>
      </Modal>
    </View>
  );
}

export function TextField({ label, ...input }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ backgroundColor: look.card, borderRadius: shape.field, borderWidth: focused ? 2 : 1, borderColor: focused ? look.blue : look.border, paddingVertical: 10, paddingHorizontal: 12 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{label}</Text>
      <TextInput placeholderTextColor={look.muted} accessibilityLabel={label} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} {...input}
        style={{ fontFamily: fonts.body, fontSize: 15, color: look.ink, marginTop: 4, paddingVertical: 2, minHeight: input.multiline ? 64 : undefined, textAlignVertical: input.multiline ? 'top' : 'center' }} />
    </View>
  );
}

export function CheckRow({ checked, disabled, label, onPress }: { checked: boolean; disabled?: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress}
      style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: look.card, borderWidth: 1, borderColor: look.border, borderRadius: shape.card, paddingVertical: 10, paddingHorizontal: 12 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: checked ? look.blue : look.muted, backgroundColor: checked ? look.blue : disabled ? look.page : look.card, alignItems: 'center', justifyContent: 'center' }}>
        {checked ? <CheckMark size={14} color="#fff" /> : null}
      </View>
      <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: disabled ? look.muted : look.ink }}>{label}</Text>
    </Pressable>
  );
}

/** Teclado numérico do canvas (3 colunas, 50 px). */
export function KeyPad({ onKey }: { onKey: (key: string) => void }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' }}>
      {keys.map((key, index) => key ? (
        <Pressable key={index} accessibilityRole="button" accessibilityLabel={key === '⌫' ? 'Apagar' : key} onPress={() => onKey(key)}
          style={({ pressed }) => ({ width: '31%', height: 50, borderRadius: shape.button, borderWidth: 1, borderColor: look.border, backgroundColor: look.card, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: key === '⌫' ? 18 : 22, color: look.ink }}>{key}</Text>
        </Pressable>
      ) : <View key={index} style={{ width: '31%' }} />)}
    </View>
  );
}

export const applyKey = (value: string, key: string, max: number) => (key === '⌫' ? value.slice(0, -1) : value.length < max ? value + key : value);

/** Células de código (44×52 no canvas). `secret` mostra «•». */
export function CodeCells({ value, length, secret }: { value: string; length: number; secret?: boolean }) {
  return (
    <View accessibilityLabel={`${value.length} de ${length} algarismos`} style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
      {Array.from({ length }, (_, index) => (
        <View key={index} style={{ width: 44, height: 52, borderRadius: shape.field, backgroundColor: look.card, borderWidth: index === value.length ? 2 : 1, borderColor: index === value.length ? look.blue : look.muted, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 22, color: look.ink }}>{value[index] ? (secret ? '•' : value[index]) : ''}</Text>
        </View>
      ))}
    </View>
  );
}

// ── Calendário mensal (Histórico, Pedir férias) ──

export type DayMark = 'selected' | 'range' | 'dot' | null;

export function MonthCalendar({ year, month, onMove, mark, onDay, disabledDay }: {
  year: number; month: number; onMove: (delta: number) => void; mark: (iso: string) => DayMark; onDay: (iso: string) => void; disabledDay?: (iso: string) => boolean;
}) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const rows = Math.ceil((first.getDay() + new Date(year, month + 1, 0).getDate()) / 7);
  const arrow = (delta: number, label: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onMove(delta)} hitSlop={8}
      style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: look.page, alignItems: 'center', justifyContent: 'center' }}>
      {delta < 0 ? <ChevronLeft size={18} color={look.ink2} /> : <ChevronRight size={18} color={look.ink2} />}
    </Pressable>
  );
  return (
    <Card style={{ padding: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        {arrow(-1, 'Mês anterior')}
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: look.ink }}>{monthTitle(year, month)}</Text>
        {arrow(1, 'Mês seguinte')}
      </View>
      <View style={{ flexDirection: 'row', marginBottom: 4 }}>
        {WEEK_LETTERS.map((letter, index) => <Text key={index} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{letter}</Text>)}
      </View>
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {Array.from({ length: 7 }, (__, col) => {
            const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + row * 7 + col);
            const iso = isoDate(day);
            const outside = day.getMonth() !== month;
            const state = outside ? null : mark(iso);
            const off = outside || Boolean(disabledDay?.(iso));
            const selected = state === 'selected';
            return (
              <View key={col} style={{ flex: 1, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${day.getDate()} de ${MONTHS_LONG[day.getMonth()]}`} accessibilityState={{ selected, disabled: off }}
                  disabled={off} onPress={() => onDay(iso)}
                  style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? look.blue : state === 'range' ? look.blueSoft : 'transparent' }}>
                  <Text style={{ fontFamily: selected ? fonts.bodyBold : fonts.body, fontSize: 14, color: selected ? '#fff' : outside || off ? look.muted : look.ink }}>{day.getDate()}</Text>
                  {state === 'dot' ? <View style={{ position: 'absolute', bottom: 2, width: 4, height: 4, borderRadius: 2, backgroundColor: look.blue }} /> : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

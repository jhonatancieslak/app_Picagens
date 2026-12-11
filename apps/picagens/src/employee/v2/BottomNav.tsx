// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Barra de baixo do novo layout (regra do Jhonatan, 11/12): fixa e sempre à frente, só Início, Painel e Histórico.
// Pílula azul-escura flutuante (canvas: 64 px, 16 px dos lados, 20 px do fundo); o separador ativo tem fundo próprio.
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts } from '../../theme';
import { CalendarIcon, GridIcon, HomeIcon } from './icons';
import { look, nav } from './look';

export type MainTab = 'inicio' | 'painel' | 'historico';

const TABS: { key: MainTab; label: string; Icon: typeof HomeIcon }[] = [
  { key: 'inicio', label: 'Início', Icon: HomeIcon },
  { key: 'painel', label: 'Painel', Icon: GridIcon },
  { key: 'historico', label: 'Histórico', Icon: CalendarIcon },
];

export function BottomNav({ active, onChange, badges }: { active: MainTab; onChange: (tab: MainTab) => void; badges?: Partial<Record<MainTab, number>> }) {
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist"
      style={{
        position: 'absolute', left: nav.side, right: nav.side, bottom: nav.bottom + insets.bottom, zIndex: 30, height: nav.height,
        borderRadius: 999, backgroundColor: look.navy, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 8,
        shadowColor: look.navy, shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 10,
      }}>
      {TABS.map(({ key, label, Icon }) => {
        const selected = key === active;
        const badge = badges?.[key] ?? 0;
        return (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={badge ? `${label}, ${badge} por ver` : label}
            onPress={() => onChange(key)} hitSlop={6}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 999,
              paddingVertical: 10, paddingHorizontal: selected ? 14 : 8, backgroundColor: selected ? look.navActive : 'transparent', opacity: pressed ? 0.85 : 1,
            })}>
            <View>
              <Icon size={20} color="#fff" />
              {badge ? (
                <View style={{ position: 'absolute', top: -6, right: -8, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: look.red, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.bodyBold, fontSize: 10, color: '#fff' }}>{badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontFamily: selected ? fonts.bodyBold : fonts.body, fontSize: 13, color: '#fff' }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

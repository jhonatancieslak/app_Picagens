// Desenvolvimento: Cieslak Sistemas
// Picagem seguida (artboard V4PicagemSeguida, doc 339): quem acabou de picar e toca outra vez vê «Quer mesmo registar a saída?».
// Sem resposta, nada é registado. O servidor decide sempre; ver ../repeatPunch.ts.
import { Modal, Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button } from '../employee/ui';
import { Text } from '../i18n';
import { RepeatPunch, repeatTexts } from '../repeatPunch';
import { colors, fonts } from '../theme';

export default function RepeatSheet({ repeat, onKeep, onConfirm }: { repeat: RepeatPunch | null; onKeep: () => void; onConfirm: () => void }) {
  if (!repeat) return null;
  const texts = repeatTexts(repeat);
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onKeep}>
      <Pressable accessible={false} style={{ flex: 1, backgroundColor: colors.scrim }} />
      <View accessibilityRole="alert" accessibilityLiveRegion="assertive"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 12, paddingHorizontal: 22, paddingBottom: 26, alignItems: 'center' }}>
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: colors.handle, marginBottom: 18 }} />
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.warnIconBg, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={colors.warnIconInk} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Circle cx={12} cy={12} r={9} />
            <Path d="M12 7v5l3 2" />
          </Svg>
        </View>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 19, lineHeight: 24, color: colors.ink, textAlign: 'center', marginTop: 10 }}>{texts.title}</Text>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ok, textAlign: 'center', marginTop: 6 }}>{texts.when}</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink2, textAlign: 'center', marginTop: 6 }}>{texts.already}</Text>
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 20 }}>
          <Button primary tone="verde" title={texts.keep} onPress={onKeep} />
          <Button ghost tone="faixa" title={texts.confirm} onPress={onConfirm} />
        </View>
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink3, marginTop: 14, textAlign: 'center' }}>Sem resposta, nada é registado.</Text>
      </View>
    </Modal>
  );
}

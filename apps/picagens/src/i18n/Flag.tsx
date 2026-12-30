// Desenvolvimento: Cieslak Sistemas
// Bandeiras das línguas (artboard V4Lingua). O nome da língua vai sempre ao lado. Uma língua nova do servidor sem bandeira aqui mostra o código.
import { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from './index';
import { fonts, colors } from '../theme';

const FLAGS: Record<string, ReactNode> = {
  pt: (
    <>
      <Path fill="#DA291C" d="M0 0h30v20H0z" />
      <Path fill="#046A38" d="M0 0h12v20H0z" />
      <Circle cx={12} cy={10} r={4} fill="#FFE900" />
      <Path fill="#DA291C" stroke="#fff" strokeWidth={0.6} d="M9.8 7.6h4.4v3a2.2 2.2 0 0 1-4.4 0z" />
      <Path fill="#fff" d="M10.9 8.6h2.2v2a1.1 1.1 0 0 1-2.2 0z" />
    </>
  ),
  en: (
    <>
      <Path fill="#012169" d="M0 0h30v20H0z" />
      <Path stroke="#fff" strokeWidth={4} d="M0 0l30 20M30 0L0 20" />
      <Path stroke="#C8102E" strokeWidth={1.6} d="M0 0l30 20M30 0L0 20" />
      <Path stroke="#fff" strokeWidth={6.6} d="M15 0v20M0 10h30" />
      <Path stroke="#C8102E" strokeWidth={4} d="M15 0v20M0 10h30" />
    </>
  ),
  fr: <><Path fill="#fff" d="M0 0h30v20H0z" /><Path fill="#002654" d="M0 0h10v20H0z" /><Path fill="#CE1126" d="M20 0h10v20H20z" /></>,
  es: <><Path fill="#AA151B" d="M0 0h30v20H0z" /><Path fill="#F1BF00" d="M0 5h30v10H0z" /></>,
};

export function Flag({ code, width = 24 }: { code: string; width?: number }) {
  const height = (width * 2) / 3;
  return (
    <View accessible={false} style={{ width, height, borderRadius: 3, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
      {FLAGS[code] ? <Svg width={width} height={height} viewBox="0 0 30 20">{FLAGS[code]}</Svg>
        : <Text noTranslate style={{ fontFamily: fonts.bodyBold, fontSize: height * 0.6, color: colors.ink2 }}>{code.toUpperCase()}</Text>}
    </View>
  );
}

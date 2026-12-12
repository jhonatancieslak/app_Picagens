// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Novo layout da app (canvas «App Picagens — novo layout», 11/12/2026): medidas e cores num só sítio.
// Cores dos tokens (design/tokens.json → src/tokens.ts). Só as que os tokens não têm vêm do canvas e estão marcadas
// «canvas» (registadas no doc 278 §5 para entrarem nos tokens).
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tokens } from '../../tokens';

const { cores, coresPainel } = tokens;

export const look = {
  page: coresPainel.papel,
  card: coresPainel.superficie,
  /** Contorno dos cartões e campos (canvas #CDD3DA = linhaForte). */
  border: coresPainel.linhaForte,
  /** Linha suave (pista do anel, divisórias). */
  lineSoft: coresPainel.linhaSuave,
  ink: coresPainel.texto,
  ink2: coresPainel.texto2,
  ink3: coresPainel.texto3,
  muted: cores.textoDesativado,
  navy: cores.faixa,
  blue: cores.azul,
  blueSoft: cores.azulSuave,
  green: cores.verde,
  greenSoft: cores.verdeFundo,
  greenInk: cores.verdeTexto,
  amberSoft: cores.ambarClaro,
  amberInk: cores.ambarTexto,
  red: cores.vermelhoErro,
  redSoft: cores.vermelhoIcone,
  redInk: cores.vermelhoTexto,
  disabled: cores.textoDesativado,
  scrim: cores.veu,
  /** canvas: fundo do separador (segmentos) e da base dos campos desligados. */
  segmentBg: '#E6EBF0',
  /** canvas: pílula ativa da barra de baixo (um tom abaixo da faixa). */
  navActive: '#1B2B37',
  /** canvas: faixa «Arraste para confirmar entrada» (os tokens não têm amarelo). */
  confirmYellow: '#FACC15',
  /** canvas: fundo do aviso de localização (azul muito claro) e o texto do título. */
  infoSoft: '#EAF0FB',
  infoInk: '#0F2A5C',
} as const;

/** Barra de baixo fixa (canvas: 64 px de altura, 16 px dos lados, 20 px do fundo). */
export const nav = { height: 64, side: 16, bottom: 20 } as const;
/** Espaço livre por baixo do conteúdo para a barra nunca tapar nada. */
export const navSpace = (bottomInset: number) => nav.height + nav.bottom + bottomInset + 20;
/** Espaço por baixo da barra de navegação (para o fim de qualquer lista não ficar tapado). */
export const useNavSpace = () => navSpace(useSafeAreaInsets().bottom);

/** Botões fixos do rodapé: sempre no mesmo sítio, logo acima da barra de baixo (canvas: bottom 96). */
export const footer = { gap: 10, aboveNav: 12, buttonHeight: 50 } as const;
export const footerBottom = (bottomInset: number) => nav.height + nav.bottom + bottomInset + footer.aboveNav;

export const shape = { card: 14, button: 12, field: 12, pill: 999, iconBase: 14 } as const;

/** Painel: 3 colunas de cartões quadrados pequenos (canvas: 104 px de altura, 8 px entre eles). */
export const panelGrid = { columns: 3, gap: 8, maxHeight: 104, minHeight: 76, iconBase: 48, icon: 30 } as const;

/** Botão de picar circular (canvas: 220 px com anel de 11 px; círculo branco de 182 px). */
export const punchCircle = { size: 200, ring: 10, inner: 164 } as const;

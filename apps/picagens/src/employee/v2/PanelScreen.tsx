// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Painel (canvas 2 e 2b; regra do Jhonatan, 11/12): cartões quadrados pequenos em 3 colunas, fundo azul-escuro como a barra
// de baixo, ícone branco ao centro sobre uma base mais escura, sem scroll na página principal (a altura dos cartões ajusta-se ao ecrã). Documentos, pedidos,
// equipa, sobre a app, etc. vivem aqui. O chefe vê primeiro os cartões da equipa. «Sair» no canto termina a sessão.
import { ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts } from '../../theme';
import {
  AbsenceTeamIcon, ApproveIcon, CalendarOffIcon, ChartIcon, ChatIcon, ContractIcon, FolderIcon, HistoryIcon, IconProps, InfoIcon,
  ListIcon, MapGridIcon, MedicalIcon, PenClockIcon, ReceiptIcon, SignIcon, SunIcon, TeamGearIcon, UserIcon,
} from './icons';
import { look, navSpace, panelGrid, shape } from './look';

/** Destinos do Painel (cada cartão abre um ecrã). */
export type PanelTarget =
  | 'meusDados' | 'meusDocumentos' | 'pedirFerias' | 'pedirAusencia' | 'pedirBaixa' | 'correcoes' | 'pedidos' | 'alteracoes'
  | 'assinar' | 'recibos' | 'contratos' | 'mensagens' | 'relatorios' | 'sobre'
  | 'equipaPedidos' | 'equipaMapa' | 'equipaAusencias' | 'equipas';

interface Tile { target: PanelTarget; label: string; Icon: (props: IconProps) => ReactNode }

const TEAM_TILES: Tile[] = [
  { target: 'equipaPedidos', label: 'Aprovar pedidos', Icon: ApproveIcon },
  { target: 'equipaMapa', label: 'Mapa mensal (horas)', Icon: MapGridIcon },
  // O canvas diz «Baixas da equipa»; a regra de 11/12 manda o chefe ver só «Ausência» (doc 278 §6).
  { target: 'equipaAusencias', label: 'Ausências da equipa', Icon: AbsenceTeamIcon },
  { target: 'equipas', label: 'Gerenciar equipa', Icon: TeamGearIcon },
];

const OWN_TILES: Tile[] = [
  { target: 'meusDados', label: 'Meus dados', Icon: UserIcon },
  { target: 'meusDocumentos', label: 'Meus documentos', Icon: FolderIcon },
  { target: 'pedirFerias', label: 'Pedir férias', Icon: SunIcon },
  { target: 'pedirAusencia', label: 'Pedir ausência', Icon: CalendarOffIcon },
  { target: 'pedirBaixa', label: 'Pedir baixa', Icon: MedicalIcon },
  { target: 'correcoes', label: 'Correções', Icon: PenClockIcon },
  { target: 'pedidos', label: 'Pedidos', Icon: ListIcon },
  { target: 'alteracoes', label: 'Alterações', Icon: HistoryIcon },
  { target: 'assinar', label: 'Assinar documentos', Icon: SignIcon },
  { target: 'recibos', label: 'Recibos', Icon: ReceiptIcon },
  { target: 'contratos', label: 'Contratos', Icon: ContractIcon },
  { target: 'mensagens', label: 'Mensagens', Icon: ChatIcon },
  { target: 'relatorios', label: 'Relatórios', Icon: ChartIcon },
  { target: 'sobre', label: 'Sobre a app', Icon: InfoIcon },
];

const HEADER_HEIGHT = 56;

export function PanelScreen({ chefe, badges, onOpen, onLogout }: { chefe: boolean; badges: Partial<Record<PanelTarget, number>>; onOpen: (target: PanelTarget) => void; onLogout: () => void }) {
  const insets = useSafeAreaInsets();
  const [area, setArea] = useState({ width: 0, height: 0 });
  const tiles = chefe ? [...TEAM_TILES, ...OWN_TILES] : OWN_TILES;
  const rows = Math.ceil(tiles.length / panelGrid.columns);
  // Sem scroll: a altura de cada cartão é a que cabe no ecrã (até 104 px, como no canvas).
  const fitted = area.height ? Math.floor((area.height - panelGrid.gap * (rows - 1)) / rows) : panelGrid.maxHeight;
  const tileWidth = area.width ? Math.floor((area.width - panelGrid.gap * (panelGrid.columns - 1)) / panelGrid.columns) : 0;
  const tileHeight = Math.max(Math.min(fitted, panelGrid.maxHeight), panelGrid.minHeight);
  const compact = tileHeight < 92;

  return (
    <View style={{ flex: 1, backgroundColor: look.page, paddingTop: insets.top }}>
      <View style={{ height: HEADER_HEIGHT, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.bodyBold, fontSize: 22, color: look.ink }}>{chefe ? 'Painel · chefe' : 'Painel'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Sair: terminar sessão" onPress={onLogout} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: look.blue }}>Sair</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 6, marginBottom: navSpace(insets.bottom) }} onLayout={(event) => setArea({ width: event.nativeEvent.layout.width - 32, height: event.nativeEvent.layout.height - 6 })}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: panelGrid.gap }}>
          {tiles.map(({ target, label, Icon }) => {
            const badge = badges[target] ?? 0;
            return (
              <Pressable key={target} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} por ver` : label} onPress={() => onOpen(target)}
                style={({ pressed }) => ({
                  width: tileWidth || '31%', height: tileHeight, backgroundColor: look.navy, borderRadius: shape.card,
                  paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', gap: compact ? 4 : 8, opacity: pressed ? 0.8 : 1,
                })}>
                <View style={{ width: compact ? 40 : panelGrid.iconBase, height: compact ? 40 : panelGrid.iconBase, borderRadius: shape.iconBase, backgroundColor: look.navActive, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={compact ? 24 : panelGrid.icon} color="#fff" />
                  {badge ? (
                    <View style={{ position: 'absolute', top: -5, right: -7, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: look.red, borderWidth: 2, borderColor: look.navy, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 10.5, color: '#fff' }}>{badge}</Text>
                    </View>
                  ) : null}
                </View>
                <Text numberOfLines={2} style={{ fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 14.5, color: '#fff', textAlign: 'center' }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

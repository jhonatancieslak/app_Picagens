// Peças visuais do separador do chefe, iguais aos artboards aprovados (canvas 24/11: «Pedidos» e «Hoje» do chefe).
import { Text, View } from 'react-native';
import { colors } from '../../theme';

/** O chefe vê só Férias, Feriado ou Ausência (regra de 11/12). O servidor já envia assim; isto só protege de um
 * servidor antigo que ainda mande «Baixa…» ou o nome do tipo de ausência. Dias sem ausência passam como estão. */
const ROTULOS_SEGUROS_CHEFE = /^(Férias|Feriado|Ausência)/;
export function textoAusenciaChefe(texto: string | null | undefined, ausencia: boolean): string {
  if (!texto) return '';
  return ausencia && !ROTULOS_SEGUROS_CHEFE.test(texto) ? 'Ausência' : texto;
}

export const CHEFE = { faixa: '#243746', fundo: '#F4F5F7', borda: '#DDE1E6', verde: '#1E7A45', vermelho: '#8F2A20', ambar: '#7A4A07', ambarFundo: '#FCEFD9', cinza: '#55657A', pilula: '#EEF1F5', avatar: '#E4EAF0' };

export function IniciaisAvatar({ nome }: { nome: string }) {
  const iniciais = nome.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return (
    <View style={{ width: 36, height: 36, borderRadius: 6, backgroundColor: CHEFE.avatar, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 13, color: CHEFE.faixa }}>{iniciais}</Text>
    </View>
  );
}

export function Pilula({ texto, ambar = false }: { texto: string; ambar?: boolean }) {
  return (
    <View style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: ambar ? CHEFE.ambarFundo : CHEFE.pilula }}>
      <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 12, color: ambar ? CHEFE.ambar : CHEFE.cinza }}>{texto}</Text>
    </View>
  );
}

export function CartaoChefe({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line, borderRadius: 6, padding: 14, gap: 10 }}>
      {children}
    </View>
  );
}

// Desenvolvimento: Cieslak Sistemas, +351 935 834 214
// Explica a localização ANTES do pedido do telemóvel (artboard p2311-abertura n.º 10, aprovado 24/11): para quê, quando
// (com o ecrã Hoje aberto; só se guarda ao picar) e o que o gestor vê. Só aparece enquanto o telemóvel ainda não perguntou.
// "Agora não" segue sem pedir, só no Android: no iPhone a Apple exige que este ecrã leve sempre à pergunta do sistema.
import * as Location from 'expo-location';
import { useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';

import { PinIcon } from '../../components/icons';
import { colors } from '../../theme';
import { BarraRodape, Button, Card, Fact, Header, Muted, Title } from '../ui';

const CAN_SKIP = Platform.OS !== 'ios';

export function LocationIntroScreen({ company, onDone }: { company: string; onDone: (granted: boolean) => void }) {
  const [busy, setBusy] = useState(false);

  async function allow() {
    setBusy(true);
    let granted = false;
    try {
      granted = (await Location.requestForegroundPermissionsAsync()).granted;
    } finally {
      setBusy(false);
      onDone(granted);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header variante="faixaLogo" subtitle="" title="Localização" onVoltar={CAN_SKIP ? () => onDone(false) : undefined} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, padding: 20, paddingTop: 22, gap: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: colors.actionSoft, alignItems: 'center', justifyContent: 'center' }}>
          <PinIcon size={34} color={colors.band} />
        </View>
        <Title size={24}>Localização só com a app aberta</Title>
        <Muted size={14}>A {company} pede que confirme que está na obra quando pica. A seguir o telemóvel pergunta se autoriza.</Muted>
        <Card>
          <Fact title="Só com o ecrã de picar aberto">Mostra a distância ao local. Nunca em segundo plano nem com a app fechada.</Fact>
          <Fact title="Não segue o seu percurso" divider>A posição só fica guardada quando pica.</Fact>
          <Fact title="O gestor vê se estava no local" divider>Dentro ou fora, e a distância.</Fact>
        </Card>
      </ScrollView>
      <BarraRodape>
        <Button primary tone="verde" title="Continuar" busy={busy} onPress={allow} />
        {CAN_SKIP ? <Button link tone="verde" title="Agora não" onPress={() => onDone(false)} /> : null}
      </BarraRodape>
    </View>
  );
}

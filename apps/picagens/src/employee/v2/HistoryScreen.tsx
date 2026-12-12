// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Histórico (canvas 3): calendário mensal; tocar num dia mostra o cartão com entrada, saída e total. Os dados vêm de
// `GET /registos` (o mesmo serviço da PWA). Fora do canvas, mas obrigatório (doc 249 e regra de 11/12): os períodos por
// confirmar (visto do trabalhador) e as picagens que o servidor não aceitou ficam aqui, à vista do colaborador.
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { ApiError, NetworkError } from '../../http';
import { fonts } from '../../theme';
import { MonthRecords, employeeApi } from '../api';
import { RefusedPunch } from '../queue';
import { clockText, dayHeading, fromIso, hoursAsClock, isoDate, WEEKDAYS_SHORT } from './dates';
import { Card, ErrorLine, InfoBox, Loading, MonthCalendar, Muted, Screen } from './kit';
import { look } from './look';
import { punchLabel } from './usePunch';

const errorText = (exc: unknown) => (exc instanceof NetworkError ? 'Sem rede. Mostramos o histórico quando houver ligação.' : exc instanceof ApiError ? exc.message : 'Não foi possível carregar.');

export function HistoryScreen({ token, refused, pendingPeriods, onConfirmRecords, onAuthError }: {
  token: string; refused: RefusedPunch[];
  /** Badge do item «por confirmar» (doc 279: `badges.periodos_por_confirmar` do /painel, o mesmo número do menu de baixo). */
  pendingPeriods: number;
  onConfirmRecords: () => void; onAuthError: (error: unknown) => boolean;
}) {
  const today = new Date();
  const [month, setMonth] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [data, setData] = useState<MonthRecords | null>(null);
  const [selected, setSelected] = useState(isoDate(today));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await employeeApi.records(token, month.year, month.month + 1));
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
    } finally {
      setLoading(false);
    }
  }, [token, month, onAuthError]);

  useEffect(() => { load(); }, [load]);

  const days = new Map((data?.dias ?? []).map((day) => [day.data.slice(0, 10), day]));
  const day = days.get(selected);
  const entries = day?.picagens ?? [];
  const firstEntry = entries.find((p) => p.tipo === 'entrada')?.hora ?? null;
  const lastExit = [...entries].reverse().find((p) => p.tipo === 'saida')?.hora ?? null;
  const selectedDate = fromIso(selected);
  // A lista de /registos também conta os períodos alterados depois do visto; a badge é a do /painel (igual ao menu).
  const pendingVistos = Math.max(data?.vistos_pendentes.length ?? 0, pendingPeriods);

  return (
    <Screen title="Histórico" refreshing={loading && Boolean(data)} onRefresh={load}>
      {pendingVistos ? (
        <View style={{ marginTop: 8, marginRight: 6 }}>
          <InfoBox tone="warn" title={pendingVistos === 1 ? '1 período por confirmar' : `${pendingVistos} períodos por confirmar`}
            text="Confirme os seus registos (visto do trabalhador). Toque para ver." onPress={onConfirmRecords} />
          {pendingPeriods ? (
            <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
              style={{ position: 'absolute', top: -6, right: -6, zIndex: 5, elevation: 5, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: look.red, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 10.5, color: '#fff' }}>{pendingPeriods}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <MonthCalendar year={month.year} month={month.month}
        onMove={(delta) => setMonth(({ year, month: m }) => { const next = new Date(year, m + delta, 1); return { year: next.getFullYear(), month: next.getMonth() }; })}
        mark={(iso) => (iso === selected ? 'selected' : days.has(iso) ? 'dot' : null)}
        onDay={setSelected} />
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}

      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink3, marginTop: 4 }}>{dayHeading(selectedDate)}</Text>
      <Card accessibilityLabel={`${dayHeading(selectedDate)}: entrada ${firstEntry ?? 'sem registo'}, saída ${lastExit ?? 'sem registo'}, total ${hoursAsClock(day?.horas)}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 20, color: '#fff' }}>{selectedDate.getDate()}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 10, color: '#fff' }}>{WEEKDAYS_SHORT[selectedDate.getDay()].toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'space-around' }}>
          <Cell value={firstEntry ?? '—'} label="Entrada" />
          <Cell value={lastExit ?? '—'} label="Saída" />
          <Cell value={hoursAsClock(day?.horas)} label="Total" green />
        </View>
      </Card>
      {entries.length > 2 ? (
        <Card>
          {entries.map((punch, index) => (
            <View key={`${punch.hora}-${index}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink2 }}>{punch.rotulo || punchLabel(punch.tipo)}{punch.correcao_pendente ? ' · correção pendente' : ''}</Text>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: look.ink }}>{punch.hora}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {data && !day ? <Muted>Sem picagens neste dia.</Muted> : null}

      {refused.length ? (
        <>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: look.ink2, marginTop: 8 }}>Picagens não aceites</Text>
          {refused.map((item) => (
            <Card key={item.id}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>
                {punchLabel(item.tipo ?? '')}{item.offline_em ? ` · ${fromIsoDateTime(item.offline_em)}` : ''}
              </Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.red, marginTop: 2 }}>{item.motivo}</Text>
            </Card>
          ))}
          <Muted>Estas picagens não entraram no registo. Peça a correção em Painel › Correções.</Muted>
        </>
      ) : null}
    </Screen>
  );
}

const fromIsoDateTime = (text: string) => {
  const date = new Date(text);
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')} ${clockText(date)}`;
};

function Cell({ value, label, green }: { value: string; label: string; green?: boolean }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: green ? look.green : look.ink, fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 11, color: look.ink3 }}>{label}</Text>
    </View>
  );
}

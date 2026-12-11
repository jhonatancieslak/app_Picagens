// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Pedidos do colaborador no novo layout (canvas 4–8, 16, 17): Pedir férias (datas → resumo → sucesso/erro), Pedir baixa,
// Pedir ausência, Pedidos, Alterações e Correções. Endpoints de `/api/v1/mobile` que já existem (pedidos, férias, baixa,
// cancelar, correção). Sem endpoint no servidor (doc 278 §7): pedir ausência, lista de alterações e lista de correções.
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';

import { ApiError, NetworkError } from '../../http';
import { fonts } from '../../theme';
import { PunchType, RequestLine, Requests, employeeApi } from '../api';
import { sickLeavePhotoBase64 } from '../photo';
import { dayChip, fromIso, isoDate, periodText } from './dates';
import { CalendarOffIcon, HistoryIcon, ListIcon, MedicalIcon, PenClockIcon, SunIcon } from './icons';
import {
  AppButton, Card, ErrorLine, FieldBox, IconBase, InfoBox, ListRow, Loading, MonthCalendar, Muted, PillTone, ResultHero, Screen, Segmented, StatusPill, TextField, TimeField,
} from './kit';
import { look } from './look';

type Auth = (error: unknown) => boolean;
const errorText = (exc: unknown) => (exc instanceof NetworkError ? 'Sem rede. Tente quando houver ligação.' : exc instanceof ApiError ? exc.message : 'Não foi possível concluir.');
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** Mês mostrado num calendário a partir de uma data. */
const monthOf = (date: Date) => ({ year: date.getFullYear(), month: date.getMonth() });
const moveMonth = (current: { year: number; month: number }, delta: number) => monthOf(new Date(current.year, current.month + delta, 1));

// ── Pedir férias (canvas 4, 5, 6) ──

export function VacationRequestScreen({ token, onBack, onOpenRequests, onPanel, onAuthError }: { token: string; onBack: () => void; onOpenRequests: () => void; onPanel: () => void; onAuthError: Auth }) {
  const today = new Date();
  const todayIso = isoDate(today);
  const [step, setStep] = useState<'datas' | 'resumo' | 'sucesso' | 'erro'>('datas');
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [picking, setPicking] = useState<'start' | 'end'>('start');
  const [month, setMonth] = useState(monthOf(today));
  const [data, setData] = useState<Requests | null>(null);
  const [typeId, setTypeId] = useState<string | undefined>(undefined);
  const [hint, setHint] = useState<{ dias: number; depois: number | null } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    employeeApi.requests(token).then((result) => { setData(result); setTypeId(result.tipos_ferias[0]?.id); }).catch((exc) => { onAuthError(exc); });
  }, [token, onAuthError]);

  // «São N dias úteis. Ficam-lhe M dias de férias por gozar.» vem do servidor (o mesmo serviço da PWA).
  useEffect(() => {
    if (!start || !end) { setHint(null); return; }
    let active = true;
    employeeApi.vacationDays(token, start, end).then((result) => { if (active) setHint(result); }).catch(() => { if (active) setHint(null); });
    return () => { active = false; };
  }, [token, start, end]);

  function pick(iso: string) {
    setError('');
    if (picking === 'start' || !start || iso < start) {
      setStart(iso);
      setEnd(iso);
      setPicking('end');
    } else {
      setEnd(iso);
      setPicking('start');
    }
  }

  async function send() {
    if (!start || !end) return;
    setSending(true);
    setError('');
    try {
      await employeeApi.requestVacation(token, start, end, typeId);
      setStep('sucesso');
    } catch (exc) {
      if (!onAuthError(exc)) { setError(errorText(exc)); setStep('erro'); }
    } finally {
      setSending(false);
    }
  }

  const types = data?.tipos_ferias ?? [];
  const typeName = types.find((type) => type.id === typeId)?.nome ?? 'Férias';
  const period = start && end ? periodText(fromIso(start), fromIso(end)) : '';
  const days = hint?.dias ?? 0;

  if (step === 'sucesso') {
    return (
      <Screen title="Pedido de férias" onBack={onPanel} footer={<><AppButton title="Ver os meus pedidos" onPress={onOpenRequests} /><AppButton variant="secondary" title="Voltar ao Painel" onPress={onPanel} /></>}>
        <ResultHero tone="ok" title="Pedido enviado" text={`Férias de ${period}. O RH decide e avisamo-lo.`} />
      </Screen>
    );
  }
  if (step === 'erro') {
    return (
      <Screen title="Pedido de férias" onBack={() => setStep('datas')} footer={<><AppButton title="Alterar datas" onPress={() => setStep('datas')} /><AppButton variant="secondary" title="Tentar de novo" busy={sending} onPress={send} /></>}>
        <ResultHero tone="err" title="Não foi possível enviar o pedido" text={error} />
      </Screen>
    );
  }
  if (step === 'resumo' && start && end) {
    return (
      <Screen title="Pedir férias" subtitle="2 de 2" onBack={() => setStep('datas')} footer={<AppButton title={sending ? 'A enviar…' : 'Enviar pedido'} busy={sending} onPress={send} />}>
        <Card style={{ gap: 6 }}>
          <Muted>Período</Muted>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 16, color: look.ink }}>{period}</Text>
          {hint ? <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink2 }}>{hint.dias} {hint.dias === 1 ? 'dia útil' : 'dias úteis'}{hint.depois !== null ? ` · ficam ${hint.depois} dias por gozar` : ''}</Text> : null}
          <Muted>Tipo</Muted>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: look.ink }}>{typeName}</Text>
        </Card>
        <Muted>O RH decide e avisamo-lo na app.</Muted>
      </Screen>
    );
  }

  return (
    <Screen title="Pedir férias" subtitle="1 de 2" onBack={onBack}
      footer={<AppButton title="Continuar" disabled={!start || !end || (hint !== null && days <= 0)} onPress={() => setStep('resumo')} />}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <FieldBox style={{ flex: 1 }} label="Primeiro dia" value={start ? dayChip(fromIso(start)) : ''} placeholder="Escolher" active={picking === 'start'} onPress={() => setPicking('start')} />
        <FieldBox style={{ flex: 1 }} label="Último dia" value={end ? dayChip(fromIso(end)) : ''} placeholder="Escolher" active={picking === 'end'} onPress={() => setPicking('end')} />
      </View>
      <MonthCalendar year={month.year} month={month.month} onMove={(delta) => setMonth(moveMonth(month, delta))}
        mark={(iso) => (iso === start || iso === end ? 'selected' : start && end && iso > start && iso < end ? 'range' : null)}
        disabledDay={(iso) => iso < todayIso} onDay={pick} />
      {start && end && hint ? (
        <InfoBox text={`São ${hint.dias} ${hint.dias === 1 ? 'dia útil' : 'dias úteis'}.${hint.depois !== null ? ` Ficam-lhe ${hint.depois} dias de férias por gozar.` : ''}`} />
      ) : null}
      {hint && days <= 0 ? <ErrorLine>Escolha dias úteis (sem fins de semana nem feriados).</ErrorLine> : null}
      <Muted>Tipo</Muted>
      <FieldBox label="" value={typeName} onPress={types.length > 1 ? () => {
        const index = types.findIndex((type) => type.id === typeId);
        setTypeId(types[(index + 1) % types.length].id);
      } : undefined} />
      <ErrorLine>{error}</ErrorLine>
    </Screen>
  );
}

// ── Pedir baixa (canvas 16) ──

const SICK_REASONS = ['Doença', 'Acidente de trabalho'] as const;

export function SickLeaveScreen({ token, onBack, onDone, onAuthError }: { token: string; onBack: () => void; onDone: () => void; onAuthError: Auth }) {
  const today = new Date();
  const [reason, setReason] = useState<(typeof SICK_REASONS)[number]>('Doença');
  const [start, setStart] = useState(isoDate(today));
  const [end, setEnd] = useState<string | null>(null);
  const [picking, setPicking] = useState<'start' | 'end' | null>(null);
  const [month, setMonth] = useState(monthOf(today));
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  // O Android pode fechar a app com a câmara aberta (pouca memória): recupera a foto tirada.
  useEffect(() => {
    ImagePicker.getPendingResultAsync().then((result) => {
      if (result && 'assets' in result && !result.canceled && result.assets?.[0]) setPhoto(result.assets[0]);
    }).catch(() => undefined);
  }, []);

  async function takePhoto(camera: boolean) {
    setError('');
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) { setError('Sem acesso à câmara. Permita nas definições ou escolha da galeria.'); return; }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled && result.assets[0]) setPhoto(result.assets[0]);
    } catch {
      setError('Não foi possível abrir a câmara ou a galeria. Tente de novo.');
    }
  }

  async function send() {
    setSending(true);
    setError('');
    try {
      let documento: string | undefined;
      if (photo) {
        try { documento = await sickLeavePhotoBase64(photo); } catch { setError('Não foi possível ler a foto. Tire outra ou escolha da galeria.'); return; }
      }
      await employeeApi.requestSickLeave(token, { data_inicio: start, ...(end ? { data_fim: end } : {}), motivo: reason, ...(documento ? { documento, documento_nome: 'baixa.jpg' } : {}) });
      setSent(true);
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <Screen title="Pedir baixa" onBack={onDone} footer={<AppButton title="Voltar ao Painel" onPress={onDone} />}>
        <ResultHero tone="ok" title="Pedido enviado" text={`Baixa desde ${periodText(fromIso(start), fromIso(start))}. O RH regista-a e avisamo-lo.`} />
      </Screen>
    );
  }

  const isToday = start === isoDate(today);
  return (
    <Screen title="Pedir baixa" subtitle="Passo a passo" onBack={onBack} footer={<AppButton title={sending ? 'A enviar…' : 'Enviar pedido'} busy={sending} onPress={send} />}>
      <Muted>Motivo</Muted>
      <Segmented inset={false} options={SICK_REASONS.map((value) => ({ value, label: value }))} value={reason} onChange={setReason} />
      <FieldBox label="Primeiro dia" value={`${dayChip(fromIso(start)).split(' · ')[0]}${isToday ? ' · hoje' : ` · ${dayChip(fromIso(start)).split(' · ')[1]}`}`} active={picking === 'start'} onPress={() => setPicking(picking === 'start' ? null : 'start')} />
      <FieldBox label="Último dia" value={end ? dayChip(fromIso(end)) : 'Em aberto · RH fecha depois'} active={picking === 'end'} onPress={() => setPicking(picking === 'end' ? null : 'end')} />
      {picking ? (
        <>
          <MonthCalendar year={month.year} month={month.month} onMove={(delta) => setMonth(moveMonth(month, delta))}
            mark={(iso) => (iso === start || iso === end ? 'selected' : end && iso > start && iso < end ? 'range' : null)}
            disabledDay={(iso) => picking === 'end' && iso < start}
            onDay={(iso) => { if (picking === 'start') { setStart(iso); if (end && end < iso) setEnd(null); } else setEnd(iso); setPicking(null); }} />
          {picking === 'end' && end ? <AppButton variant="link" title="Deixar em aberto" onPress={() => { setEnd(null); setPicking(null); }} /> : null}
        </>
      ) : null}
      <Muted>Atestado (opcional) · foto ou PDF</Muted>
      {photo ? (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Image source={{ uri: photo.uri }} style={{ width: 64, height: 64, borderRadius: 10 }} />
          <View style={{ flex: 1 }}><AppButton variant="secondary" title="Tirar outra" onPress={() => takePhoto(true)} /></View>
          <View style={{ flex: 1 }}><AppButton variant="secondary" title="Remover" onPress={() => setPhoto(null)} /></View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><AppButton variant="secondary" title="Tirar foto" onPress={() => takePhoto(true)} /></View>
          <View style={{ flex: 1 }}><AppButton variant="secondary" title="Escolher" onPress={() => takePhoto(false)} /></View>
        </View>
      )}
      <Muted>O RH regista a baixa. Se precisar do atestado, avisamo-lo.</Muted>
      <ErrorLine>{error}</ErrorLine>
    </Screen>
  );
}

// ── Pedir ausência: datas com calendário (como a baixa), tipo e motivo; o chefe dá parecer e o RH decide ──

const ABSENCE_TYPES = ['Consulta', 'Falta justificada', 'Outro'] as const;

export function AbsenceRequestScreen({ token, onBack, onDone, onAuthError }: { token: string; onBack: () => void; onDone: () => void; onAuthError: Auth }) {
  const today = new Date();
  const [type, setType] = useState<(typeof ABSENCE_TYPES)[number]>('Falta justificada');
  const [reason, setReason] = useState('');
  const [start, setStart] = useState(isoDate(today));
  const [end, setEnd] = useState(isoDate(today));
  const [picking, setPicking] = useState<'start' | 'end' | null>(null);
  const [month, setMonth] = useState(monthOf(today));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function send() {
    setSending(true);
    setError('');
    try {
      await employeeApi.requestAbsence(token, { data_inicio: start, data_fim: end, tipo: type, ...(reason.trim() ? { motivo: reason.trim() } : {}) });
      setSent(true);
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <Screen title="Pedir ausência" onBack={onDone} footer={<AppButton title="Voltar ao Painel" onPress={onDone} />}>
        <ResultHero tone="ok" title="Pedido enviado" text={`Ausência de ${periodText(fromIso(start), fromIso(end))}. O RH decide e avisamo-lo.`} />
      </Screen>
    );
  }

  return (
    <Screen title="Pedir ausência" subtitle={type} onBack={onBack}
      footer={<AppButton title={sending ? 'A enviar…' : 'Enviar pedido'} busy={sending} disabled={end < start} onPress={send} />}>
      <Muted>Tipo</Muted>
      <Segmented inset={false} options={ABSENCE_TYPES.map((value) => ({ value, label: value }))} value={type} onChange={setType} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <FieldBox style={{ flex: 1 }} label="Primeiro dia" value={dayChip(fromIso(start))} active={picking === 'start'} onPress={() => setPicking(picking === 'start' ? null : 'start')} />
        <FieldBox style={{ flex: 1 }} label="Último dia" value={dayChip(fromIso(end))} active={picking === 'end'} onPress={() => setPicking(picking === 'end' ? null : 'end')} />
      </View>
      {picking ? (
        <MonthCalendar year={month.year} month={month.month} onMove={(delta) => setMonth(moveMonth(month, delta))}
          mark={(iso) => (iso === start || iso === end ? 'selected' : iso > start && iso < end ? 'range' : null)}
          disabledDay={(iso) => (picking === 'end' ? iso < start : false)}
          onDay={(iso) => {
            if (picking === 'start') { setStart(iso); if (end < iso) setEnd(iso); } else { setEnd(iso); }
            setPicking(null);
          }} />
      ) : null}
      <TextField label="Motivo (opcional)" value={reason} onChangeText={setReason} placeholder="Ex.: consulta de rotina" maxLength={300} />
      <ErrorLine>{error}</ErrorLine>
      <Muted>O chefe e o RH veem o pedido. Não desconta férias.</Muted>
    </Screen>
  );
}

// ── Pedidos (canvas 7) ──

type RequestFilter = 'todos' | 'pendentes' | 'aprovados' | 'rejeitados';
const FILTER_STATE: Record<Exclude<RequestFilter, 'todos'>, RequestLine['estado']> = { pendentes: 'pendente', aprovados: 'aprovada', rejeitados: 'rejeitada' };
const TONE: Record<string, PillTone> = { espera: 'warn', ok: 'ok', nao: 'danger' };

export function RequestsListScreen({ token, onBack, onAuthError }: { token: string; onBack: () => void; onAuthError: Auth }) {
  const [data, setData] = useState<Requests | null>(null);
  const [filter, setFilter] = useState<RequestFilter>('todos');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState<RequestLine | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setData(await employeeApi.requests(token)); } catch (exc) { if (!onAuthError(exc)) setError(errorText(exc)); } finally { setLoading(false); }
  }, [token, onAuthError]);

  useEffect(() => { load(); }, [load]);

  async function cancel() {
    if (!cancelling) return;
    setBusy(true);
    setError('');
    try {
      await employeeApi.cancelRequest(token, cancelling.tipo, cancelling.id);
      setCancelling(null);
      await load();
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
    } finally {
      setBusy(false);
    }
  }

  const lines = [...(data?.proximos ?? []), ...(data?.passados ?? [])].filter((line) => filter === 'todos' || line.estado === FILTER_STATE[filter]);

  return (
    <Screen title="Pedidos" onBack={onBack} refreshing={loading && Boolean(data)} onRefresh={load}
      top={<Segmented options={[{ value: 'todos', label: 'Todos' }, { value: 'pendentes', label: 'Pendentes' }, { value: 'aprovados', label: 'Aprovados' }, { value: 'rejeitados', label: 'Rejeitados' }]} value={filter} onChange={setFilter} />}>
      {cancelling ? (
        // Confirmação dentro da lista (não no rodapé): não cobre os pedidos nem fica por cima da barra de baixo.
        <View style={{ gap: 10 }}>
          <InfoBox tone="warn" title="Cancelar este pedido?" text={cancelling.titulo} />
          <AppButton title={busy ? 'A cancelar…' : 'Sim, cancelar o pedido'} busy={busy} onPress={cancel} />
          <AppButton variant="secondary" title="Não" onPress={() => setCancelling(null)} />
        </View>
      ) : null}
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}
      {data && !lines.length ? <Muted>Sem pedidos neste filtro.</Muted> : null}
      {lines.map((line) => (
        <ListRow key={`${line.tipo}-${line.id}`} title={line.titulo} sub={line.pode_cancelar ? `${line.sub} · toque para cancelar` : line.sub}
          left={<IconBase>{line.tipo === 'ferias' ? <SunIcon size={22} color={look.blue} /> : line.tipo === 'correcao' ? <PenClockIcon size={22} color={look.blue} /> : line.tipo === 'ausencia' ? <CalendarOffIcon size={22} color={look.blue} /> : <MedicalIcon size={22} color={look.blue} />}</IconBase>}
          right={<StatusPill label={line.estado_texto} tone={TONE[line.tom] ?? 'warn'} />}
          onPress={line.pode_cancelar ? () => setCancelling(line) : undefined} />
      ))}
      <Muted>As correções de picagem pedidas ainda não aparecem nesta lista (falta o servidor enviá-las).</Muted>
    </Screen>
  );
}

// ── Alterações (canvas 8): sem endpoint no servidor ──

export function ChangesScreen({ token, onBack, onAuthError }: { token: string; onBack: () => void; onAuthError: Auth }) {
  const [filter, setFilter] = useState<'todas' | 'ferias' | 'picagens'>('todas');
  const [data, setData] = useState<Requests | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setData(await employeeApi.requests(token)); } catch (exc) { if (!onAuthError(exc)) setError(errorText(exc)); } finally { setLoading(false); }
  }, [token, onAuthError]);

  useEffect(() => { load(); }, [load]);

  // Alterações = pedidos já aprovados (férias, ausências, baixas e correções de picagem), do mesmo serviço da lista de Pedidos.
  const alteracoes = [...(data?.proximos ?? []), ...(data?.passados ?? [])]
    .filter((line) => line.estado === 'aprovada')
    .filter((line) => filter === 'todas' || (filter === 'ferias' ? line.tipo === 'ferias' : line.tipo === 'correcao'));

  return (
    <Screen title="Alterações" onBack={onBack} refreshing={loading && Boolean(data)} onRefresh={load}
      top={<Segmented options={[{ value: 'todas', label: 'Todas' }, { value: 'ferias', label: 'Férias' }, { value: 'picagens', label: 'Picagens' }]} value={filter} onChange={setFilter} />}>
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}
      {data && !alteracoes.length ? <Muted>Ainda não há alterações aprovadas.</Muted> : null}
      {alteracoes.map((line) => (
        <ListRow key={`${line.tipo}-${line.id}`} title={line.titulo} sub={line.sub}
          left={<IconBase>{line.tipo === 'ferias' ? <SunIcon size={22} color={look.blue} /> : <PenClockIcon size={22} color={look.blue} />}</IconBase>}
          right={<StatusPill label={line.estado_texto} tone={TONE[line.tom] ?? 'ok'} />} />
      ))}
      <Muted>Os avisos de alteração também chegam em Mensagens.</Muted>
    </Screen>
  );
}

// ── Correções: pedir a correção de uma picagem (servidor: POST /registos/correcao) ──

export function CorrectionScreen({ token, onBack, onAuthError }: { token: string; onBack: () => void; onAuthError: Auth }) {
  const today = new Date();
  const [day, setDay] = useState(isoDate(today));
  const [month, setMonth] = useState(monthOf(today));
  const [type, setType] = useState<Extract<PunchType, 'entrada' | 'saida'>>('entrada');
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  async function send() {
    const match = TIME_RE.exec(time.trim());
    if (!match) { setError('Escreva a hora certa no formato 18:00.'); return; }
    if (!reason.trim()) { setError('Diga o motivo (ex.: esqueci-me de picar a saída).'); return; }
    setSending(true);
    setError('');
    try {
      const result = await employeeApi.requestCorrection(token, { tipo: type, data_hora: `${day}T${match[1].padStart(2, '0')}:${match[2]}`, motivo: reason.trim() });
      setDone(result.mensagem);
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <Screen title="Correções" onBack={onBack} footer={<AppButton title="Voltar ao Painel" onPress={onBack} />}>
        <ResultHero tone="ok" title="Pedido enviado" text={done} />
      </Screen>
    );
  }

  return (
    <Screen title="Correções" subtitle="Pedir correção de uma picagem" onBack={onBack} footer={<AppButton title={sending ? 'A enviar…' : 'Enviar pedido'} busy={sending} onPress={send} />}>
      <MonthCalendar year={month.year} month={month.month} onMove={(delta) => setMonth(moveMonth(month, delta))}
        mark={(iso) => (iso === day ? 'selected' : null)} disabledDay={(iso) => iso > isoDate(today)} onDay={setDay} />
      <Muted>Tipo de picagem</Muted>
      <Segmented inset={false} options={[{ value: 'entrada', label: 'Entrada' }, { value: 'saida', label: 'Saída' }]} value={type} onChange={setType} />
      <TimeField label="Hora certa" value={time} onChange={setTime} />
      <TextField label="Motivo" value={reason} onChangeText={setReason} placeholder="Ex.: esqueci-me de picar a saída" maxLength={300} multiline />
      <ErrorLine>{error}</ErrorLine>
    </Screen>
  );
}

/** Ícones dos pedidos para outros ecrãs (Painel). */
export const requestIcons = { ferias: SunIcon, ausencia: CalendarOffIcon, baixa: MedicalIcon, correcao: PenClockIcon, lista: ListIcon };

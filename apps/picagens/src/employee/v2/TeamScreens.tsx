// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Chefe de equipa no novo layout (canvas EquipasLista, EquipaMembros, ChefeAprovar, ChefeAprovarSemPermissao, ChefeRecusar,
// ChefeMapaMensal, EditarPicagem). Regras do Jhonatan (11/12): o chefe só consulta as suas equipas e não as cria; vê
// «Ausência» com datas, nunca tipo, motivo, observações ou atestado; decidir, aprovar e editar picagens dependem do que o
// servidor devolve em `GET /equipa/permissoes`. Sem resposta desse endpoint (servidor antigo) tudo fica só consulta.
// Decisões de 11/12 (doc 278): «Dar parecer» em férias e baixa que o chefe não decide (`POST /equipa/pedidos/<tipo>/<id>/parecer`);
// seletor de equipa em Equipas, Membros, Pedidos, Ausências e Mapa (a última equipa aberta é só o valor por omissão).
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { ApiError, NetworkError } from '../../http';
import { fonts } from '../../theme';
import {
  MissingType, OpinionSense, TeamCollaboratorDays, TeamMap, TeamMapWeek, TeamMissing, TeamPermissions, TeamRef, TeamRequestType, TeamRequests, TeamToday, teamApi,
} from '../api';
import { textoAusenciaChefe } from '../screens/chefeUi';
import { dayChip, fromIso, periodText, shortDate } from './dates';
import {
  AppButton, Card, Chevron, CodeCells, ErrorLine, InfoBox, Initials, KeyPad, ListRow, Loading, Muted, PillTone, ResultHero, Screen, Segmented, StatusPill, TextField, applyKey,
} from './kit';
import { look, shape } from './look';
import { OpinionAvailability, opinionAvailability } from './rules';

type Auth = (error: unknown) => boolean;
export interface TeamPin { token: string; until: number }
/** O que todos os ecrãs do chefe recebem: sessão, PIN de equipa (12 h) e o que fazer quando o PIN caduca. */
export interface TeamContext { token: string; pin: string; onPinExpired: () => void; onAuthError: Auth }

const PIN_LENGTH = 4;
/** Nota do parecer: o servidor guarda até 500 caracteres (`TAMANHO_MAXIMO_NOTA`). */
const OPINION_NOTE_MAX = 500;
const HOUR_MS = 3_600_000;
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const errorText = (exc: unknown) => (exc instanceof NetworkError ? 'Sem rede. Tente quando houver ligação.' : exc instanceof ApiError ? exc.message : 'Não foi possível concluir.');
const needsPin = (exc: unknown) => exc instanceof ApiError && exc.status === 401 && exc.data.pin_necessario === true;

/** Trata o erro de um pedido do chefe: PIN caducado volta ao PIN, sessão caducada sai; o resto mostra-se. */
function handle(ctx: TeamContext, exc: unknown, setError: (text: string) => void) {
  if (needsPin(exc)) { ctx.onPinExpired(); return; }
  if (!ctx.onAuthError(exc)) setError(errorText(exc));
}

/** Carrega um recurso da equipa e volta a carregar quando as dependências mudam. */
function useTeamLoad<T>(ctx: TeamContext, load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setData(await load()); } catch (exc) { handle(ctx, exc, setError); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { data, loading, error, reload: run, setError };
}

/** Permissões desta equipa. Sem o endpoint (404, servidor antigo) ou com erro: tudo desligado, nunca inventado. */
export function useTeamPermissions(ctx: TeamContext, team: string | null) {
  const [perms, setPerms] = useState<TeamPermissions | null>(null);
  const [known, setKnown] = useState(false);
  useEffect(() => {
    let active = true;
    setKnown(false);
    teamApi.permissions(ctx.token, ctx.pin, team).then((result) => { if (active) { setPerms(result); setKnown(true); } }).catch((exc) => {
      if (needsPin(exc)) { ctx.onPinExpired(); return; }
      if (active) { setPerms(null); setKnown(true); }
    });
    return () => { active = false; };
  }, [ctx, team]);
  return { perms, known };
}

// ── Seletor de equipa (decisão de 11/12): todos os ecrãs do chefe usam a equipa escolhida aqui ──

/** O que os ecrãs do chefe recebem para escolher a equipa: a lista, a equipa em uso e como mudar. */
export interface TeamPickerProps { teams: TeamRef[]; team: TeamRef | null; onTeam: (id: string) => void }

/** Só aparece a quem chefia mais do que uma equipa. */
export function TeamPicker({ teams, team, onTeam }: TeamPickerProps) {
  if (teams.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Escolher a equipa" style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
      {teams.map((item) => {
        const active = item.id === team?.id;
        return (
          <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`Equipa ${item.nome}`} onPress={() => onTeam(item.id)}
            style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: shape.pill, justifyContent: 'center', backgroundColor: active ? look.navy : look.card, borderWidth: 1, borderColor: active ? look.navy : look.border }}>
            <Text numberOfLines={1} style={{ fontFamily: active ? fonts.bodyBold : fonts.bodyMedium, fontSize: 13, color: active ? '#fff' : look.ink2 }}>{item.nome}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ── PIN de equipa (dados de outras pessoas: pede-se o PIN a cada 12 horas) ──

export function TeamPinScreen({ token, onPin, onBack, onAuthError }: { token: string; onPin: (pin: TeamPin) => void; onBack: () => void; onAuthError: Auth }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm(code: string) {
    setBusy(true);
    setError('');
    try {
      const result = await teamApi.confirmPin(token, code);
      onPin({ token: result.token, until: Date.now() + result.validade_horas * HOUR_MS });
    } catch (exc) {
      setValue('');
      if (!onAuthError(exc)) setError(exc instanceof ApiError && exc.status === 403 ? 'PIN errado. Tente de novo.' : errorText(exc));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Equipa" subtitle="Confirmar o PIN" onBack={onBack}>
      <Muted>Aqui vê dados de outras pessoas. Confirme o seu PIN (o mesmo do tablet da obra). Pedimos de novo a cada 12 horas.</Muted>
      <CodeCells value={value} length={PIN_LENGTH} secret />
      {busy ? <Loading /> : <ErrorLine>{error}</ErrorLine>}
      <KeyPad onKey={(key) => {
        if (busy) return;
        const next = applyKey(value, key, PIN_LENGTH);
        setValue(next);
        if (next.length === PIN_LENGTH && key !== '⌫') confirm(next);
      }} />
    </Screen>
  );
}

// ── Equipas (canvas EquipasLista): só consulta ──

/** Lista das equipas; a que está em uso nos outros ecrãs do chefe aparece marcada. Abrir uma passa a ser a equipa em uso. */
export function TeamsScreen({ teams, current, onBack, onOpen }: { teams: TeamRef[]; current: TeamRef | null; onBack: () => void; onOpen: (team: TeamRef) => void }) {
  const several = teams.length > 1;
  return (
    <Screen title="Equipas" subtitle="Criadas pelo administrativo · só consulta" onBack={onBack}>
      {teams.map((team) => {
        const inUse = several && team.id === current?.id;
        return (
          <ListRow key={team.id} title={team.nome} sub={team.local ?? undefined} highlighted={inUse} left={<Initials text={team.nome.replace(/^Equipa\s+/i, '').slice(0, 1).toUpperCase()} />}
            right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{inUse ? <StatusPill label="em uso" tone="info" /> : null}<Chevron /></View>} onPress={() => onOpen(team)} />
        );
      })}
      {several ? <Muted>A equipa em uso aplica-se a Pedidos, Ausências e Mapa. Pode trocá-la também no topo desses ecrãs.</Muted> : null}
      <Muted>Para mudar uma pessoa de equipa ou o chefe, fale com o administrativo.</Muted>
    </Screen>
  );
}

// ── Equipa · membros (canvas EquipaMembros) ──

const MEMBER_STATE: Record<TeamToday['membros'][number]['estado'], { label: string; tone: PillTone }> = {
  a_trabalhar: { label: 'a trabalhar', tone: 'info' },
  saiu: { label: 'saiu', tone: 'neutral' },
  em_falta_entrada: { label: 'em falta', tone: 'warn' },
  em_falta_saida: { label: 'em falta', tone: 'warn' },
  correcao_pendente: { label: 'correção no RH', tone: 'info' },
  ausente: { label: 'ausência', tone: 'neutral' },
  folga: { label: 'folga', tone: 'neutral' },
  por_comecar: { label: 'ainda não começou', tone: 'neutral' },
};

export function TeamMembersScreen({ ctx, teams, team, onTeam, onBack, onMap, onRequests }: TeamPickerProps & { ctx: TeamContext; onBack: () => void; onMap: () => void; onRequests: () => void }) {
  const [tab, setTab] = useState<'membros' | 'falta' | 'pedidos'>('membros');
  const today = useTeamLoad<TeamToday>(ctx, () => teamApi.today(ctx.token, ctx.pin, team?.id), [ctx, team?.id]);
  const missing = useTeamLoad<TeamMissing>(ctx, () => teamApi.missing(ctx.token, ctx.pin, team?.id), [ctx, team?.id]);
  const requests = useTeamLoad<TeamRequests>(ctx, () => teamApi.requests(ctx.token, ctx.pin, team?.id), [ctx, team?.id]);
  const pendingCount = (requests.data?.pedidos.length ?? 0) + (requests.data?.ausencias?.length ?? 0) + (requests.data?.correcoes_colaborador?.length ?? 0);

  return (
    <Screen title={team?.nome ?? 'Equipa'} subtitle={team?.local ? `Obra ${team.local}` : 'Só consulta'} onBack={onBack}
      refreshing={today.loading && Boolean(today.data)} onRefresh={() => { today.reload(); missing.reload(); requests.reload(); }}
      top={<>
        <TeamPicker teams={teams} team={team} onTeam={onTeam} />
        <Segmented options={[{ value: 'membros', label: 'Membros' }, { value: 'falta', label: 'Em falta' }, { value: 'pedidos', label: 'Pedidos' }]} value={tab} onChange={setTab} />
      </>}
      footer={<AppButton variant="secondary" title="Ver mapa mensal" onPress={onMap} />}>
      {tab === 'membros' ? (
        <>
          <ErrorLine>{today.error}</ErrorLine>
          {today.loading && !today.data ? <Loading /> : null}
          {today.data?.membros.map((member) => {
            const state = MEMBER_STATE[member.estado];
            const ausente = member.estado === 'ausente';
            const sub = ausente ? textoAusenciaChefe(member.motivo, true) || 'Ausência' : [member.hora, member.horario].filter(Boolean).join(' · ');
            return <ListRow key={member.id} title={member.nome} sub={sub || undefined} left={<Initials text={member.iniciais} />} right={<StatusPill label={state.label} tone={state.tone} />} />;
          })}
          {today.data && !today.data.membros.length ? <Muted>Esta equipa ainda não tem pessoas.</Muted> : null}
        </>
      ) : null}
      {tab === 'falta' ? (
        <>
          <ErrorLine>{missing.error}</ErrorLine>
          {missing.loading && !missing.data ? <Loading /> : null}
          {missing.data && !missing.data.faltas.length ? <Muted>Ninguém com picagens em falta nos últimos {missing.data.dias} dias.</Muted> : null}
          {missing.data?.faltas.map((item) => (
            <ListRow key={`${item.colaborador_id}-${item.data}-${item.tipo}`} title={item.nome} sub={`Sem ${item.tipo === 'entrada' ? 'entrada' : 'saída'} · ${dayChip(fromIso(item.data))} · horário ${item.horario}`}
              left={<Initials text={item.iniciais} />} right={<StatusPill label="em falta" tone="warn" />} />
          ))}
        </>
      ) : null}
      {tab === 'pedidos' ? (
        <>
          <ErrorLine>{requests.error}</ErrorLine>
          {requests.loading && !requests.data ? <Loading /> : null}
          <ListRow title="Pedidos da equipa" sub={pendingCount ? `${pendingCount} por decidir` : 'Nada por decidir'} right={<Chevron />} onPress={onRequests} />
        </>
      ) : null}
    </Screen>
  );
}

// ── Pedidos da equipa (canvas ChefeAprovar / ChefeAprovarSemPermissao) e Recusar (canvas ChefeRecusar) ──

type RequestKind = 'ferias' | 'ausencia' | 'correcao';
interface TeamItem {
  key: string; kind: RequestKind; apiType: TeamRequestType | 'correcao'; id: string; name: string; initials: string; detail: string; canDecide: boolean;
  /** Parecer possível (só férias e baixa que o chefe não decide) ou porque não. */
  opinion: OpinionAvailability;
  /** Parecer já dado por este chefe (pode mudá-lo enquanto o pedido estiver por decidir). */
  given: OpinionSense | null;
}
const SENSE_LABEL: Record<OpinionSense, string> = { favoravel: 'Favorável', desfavoravel: 'Desfavorável' };
const KIND_LABEL: Record<RequestKind, string> = { ferias: 'Férias', ausencia: 'Ausência', correcao: 'Correção' };

/** Junta pedidos, ausências e correções numa só lista. A baixa chega e mostra-se como «Ausência», sem tipo nem motivo. */
function teamItems(data: TeamRequests | null, perms: TeamPermissions | null): TeamItem[] {
  if (!data) return [];
  const decide = perms?.decidir_pedidos;
  const items: TeamItem[] = data.pedidos.map((item) => {
    const kind: RequestKind = item.tipo === 'ferias' ? 'ferias' : 'ausencia';
    const allowed = Boolean(item.tipo === 'ferias' ? decide?.ferias : item.tipo === 'baixa' ? decide?.baixa : decide?.ausencia) && item.pode_decidir !== false;
    const detail = item.data_inicio ? (item.data_fim ? periodText(fromIso(item.data_inicio), fromIso(item.data_fim)) : `A partir de ${shortDate(item.data_inicio)}`) : '';
    return { key: `${item.tipo}-${item.id}`, kind, apiType: item.tipo, id: item.id, name: item.nome, initials: item.iniciais, detail, canDecide: allowed,
      opinion: opinionAvailability('pedido', allowed), given: item.parecer?.sentido ?? null };
  });
  for (const item of data.ausencias ?? []) {
    const allowed = Boolean(decide?.ausencia) && item.pode_decidir !== false;
    items.push({ key: `aus-${item.id}`, kind: 'ausencia', apiType: 'ausencia', id: item.id, name: item.nome, initials: item.iniciais, detail: dayChip(fromIso(item.data)), canDecide: allowed,
      opinion: opinionAvailability('ausencia', allowed), given: null });
  }
  for (const item of data.correcoes_colaborador ?? []) {
    const [date, time] = item.data_hora.split('T');
    items.push({ key: `cor-${item.id}`, kind: 'correcao', apiType: 'correcao', id: item.id, name: item.nome, initials: item.nome.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase(),
      detail: `${item.tipo === 'saida' ? 'Saída' : 'Entrada'} ${time?.slice(0, 5) ?? ''} · dia ${dayChip(fromIso(date))}`, canDecide: Boolean(perms?.editar_picagens),
      opinion: opinionAvailability('correcao', Boolean(perms?.editar_picagens)), given: null });
  }
  return items;
}

/** Um pedido na lista do chefe: a linha de cima escolhe-o para decidir (com permissão); a de baixo é o parecer. Sem parecer
 *  possível o botão fica desligado e a explicação aparece ao lado (decisão de 11/12). */
function TeamItemCard({ item, selected, onToggle, onOpinion }: { item: TeamItem; selected?: boolean; onToggle?: () => void; onOpinion: () => void }) {
  const status = item.given ? `O seu parecer: ${SENSE_LABEL[item.given]}` : item.opinion.allowed ? 'Ainda sem o seu parecer.' : item.opinion.reason;
  return (
    <View style={{ backgroundColor: look.card, borderWidth: 1, borderColor: selected ? look.blue : look.border, borderRadius: shape.card, padding: 12, gap: 10 }}>
      <Pressable accessibilityRole={onToggle ? 'checkbox' : undefined} accessibilityState={onToggle ? { checked: Boolean(selected), disabled: !item.canDecide } : undefined}
        accessibilityHint={onToggle && !item.canDecide ? 'Sem permissão para decidir este pedido.' : undefined} disabled={!onToggle || !item.canDecide} onPress={onToggle}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {onToggle ? (
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: item.canDecide ? (selected ? look.blue : look.muted) : look.lineSoft, backgroundColor: selected ? look.blue : item.canDecide ? look.card : look.page }} />
        ) : null}
        <Initials text={item.initials} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>{item.name}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{item.kind === 'correcao' ? 'Correção de picagem' : KIND_LABEL[item.kind]}{item.detail ? ` · ${item.detail}` : ''}</Text>
        </View>
        <StatusPill label={KIND_LABEL[item.kind]} tone={item.kind === 'ferias' ? 'info' : item.kind === 'ausencia' ? 'neutral' : 'warn'} />
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: look.lineSoft, paddingTop: 8 }}>
        <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: item.given ? look.ink2 : look.ink3 }}>{status}</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !item.opinion.allowed }} accessibilityHint={item.opinion.allowed ? undefined : item.opinion.reason}
          disabled={!item.opinion.allowed} onPress={onOpinion} hitSlop={6}
          style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: shape.pill, justifyContent: 'center', borderWidth: 1, borderColor: item.opinion.allowed ? look.blue : look.lineSoft, backgroundColor: item.opinion.allowed ? look.card : look.page }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: item.opinion.allowed ? look.blue : look.muted }}>{item.given ? 'Mudar parecer' : 'Dar parecer'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** «Dar parecer» (decisão de 11/12): favorável ou desfavorável e uma nota opcional para o RH. Quem decide é o RH. Usa
 *  `POST /equipa/pedidos/<tipo>/<id>/parecer` (o mesmo da PWA e da app antiga). */
function OpinionScreen({ ctx, item, onBack, onSent }: { ctx: TeamContext; item: TeamItem; onBack: () => void; onSent: (text: string) => void }) {
  const [sense, setSense] = useState<OpinionSense | ''>(item.given ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send() {
    if (!sense || item.apiType === 'correcao' || !item.opinion.allowed) return;
    setBusy(true);
    setError('');
    try {
      const result = await teamApi.opinion(ctx.token, ctx.pin, item.apiType, item.id, sense, note.trim() || undefined);
      onSent(result.mensagem || 'Parecer enviado. A decisão final é do RH.');
    } catch (exc) {
      handle(ctx, exc, setError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Dar parecer" subtitle={`${KIND_LABEL[item.kind]} · ${item.name}`} onBack={onBack}
      footer={<>
        <AppButton title={busy ? 'A enviar…' : 'Enviar parecer'} busy={busy} disabled={!sense} onPress={send} />
        <AppButton variant="secondary" title="Voltar" onPress={onBack} />
      </>}>
      <Card style={{ gap: 2 }}>
        <Muted>{item.kind === 'ferias' ? 'Período pedido' : KIND_LABEL[item.kind]}</Muted>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>{item.detail || item.name}</Text>
      </Card>
      {item.given ? <InfoBox text={`Já deu parecer ${SENSE_LABEL[item.given].toLowerCase()}. Pode mudá-lo enquanto o RH não decidir.`} /> : null}
      <Muted>O seu parecer</Muted>
      <Segmented inset={false} options={[{ value: 'favoravel', label: 'Favorável' }, { value: 'desfavoravel', label: 'Desfavorável' }]} value={sense} onChange={setSense} />
      <TextField label="Nota para o RH (opcional)" value={note} onChangeText={setNote} placeholder="Ex.: nesses dias a obra está parada" maxLength={OPINION_NOTE_MAX} multiline />
      <Muted>Quem decide é o RH. O parecer fica registado com o seu nome.</Muted>
      <ErrorLine>{error}</ErrorLine>
    </Screen>
  );
}

export function TeamRequestsScreen({ ctx, teams, team, onTeam, onBack }: TeamPickerProps & { ctx: TeamContext; onBack: () => void }) {
  const { data, loading, error, reload, setError } = useTeamLoad<TeamRequests>(ctx, () => teamApi.requests(ctx.token, ctx.pin, team?.id), [ctx, team?.id]);
  const { perms, known } = useTeamPermissions(ctx, team?.id ?? null);
  const [filter, setFilter] = useState<'todos' | RequestKind>('todos');
  const [selected, setSelected] = useState<string[]>([]);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [opining, setOpining] = useState<TeamItem | null>(null);

  // Outra equipa no seletor: a escolha e as mensagens eram da anterior.
  useEffect(() => { setSelected([]); setDone(''); setRefusing(false); setOpining(null); }, [team?.id]);

  const items = teamItems(data, perms);
  const shown = items.filter((item) => filter === 'todos' || item.kind === filter);
  const anyAllowed = items.some((item) => item.canDecide);
  const chosen = items.filter((item) => selected.includes(item.key) && item.canDecide);

  async function decide(approve: boolean) {
    setBusy(true);
    setError('');
    try {
      for (const item of chosen) {
        if (item.apiType === 'correcao') await teamApi.decideCorrection(ctx.token, ctx.pin, item.id, approve, approve ? undefined : reason.trim());
        else await teamApi.decideRequest(ctx.token, ctx.pin, item.apiType, item.id, approve, approve ? undefined : reason.trim());
      }
      setSelected([]);
      setRefusing(false);
      setReason('');
      setDone(approve ? (chosen.length === 1 ? 'Pedido aprovado.' : `${chosen.length} pedidos aprovados.`) : (chosen.length === 1 ? 'Pedido recusado.' : `${chosen.length} pedidos recusados.`));
      await reload();
    } catch (exc) {
      handle(ctx, exc, setError);
      await reload();
    } finally {
      setBusy(false);
    }
  }

  if (opining) {
    return <OpinionScreen ctx={ctx} item={opining} onBack={() => setOpining(null)} onSent={(text) => { setOpining(null); setDone(text); reload(); }} />;
  }

  if (refusing && chosen.length) {
    const first = chosen[0];
    return (
      <Screen title="Recusar pedido" subtitle={chosen.length === 1 ? `${KIND_LABEL[first.kind]} · ${first.name}` : `${chosen.length} pedidos`} onBack={() => setRefusing(false)}
        footer={<>
          <AppButton title={busy ? 'A recusar…' : 'Recusar pedido'} busy={busy} disabled={!reason.trim()} onPress={() => decide(false)} />
          <AppButton variant="secondary" title="Voltar" onPress={() => setRefusing(false)} />
        </>}>
        {chosen.map((item) => (
          <Card key={item.key} style={{ gap: 2 }}>
            <Muted>{item.kind === 'ferias' ? 'Período pedido' : KIND_LABEL[item.kind]}</Muted>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>{item.detail || item.name}</Text>
          </Card>
        ))}
        <TextField label="Motivo (obrigatório)" value={reason} onChangeText={setReason} placeholder="Ex.: obra parada nesses dias, há outra pessoa escalada" maxLength={300} multiline />
        <Muted>O colaborador recebe o motivo na app. Fica registado no histórico do pedido.</Muted>
        <ErrorLine>{error}</ErrorLine>
      </Screen>
    );
  }

  const toggle = (key: string) => setSelected((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  return (
    <Screen title="Pedidos da equipa" subtitle={!known ? 'A verificar permissões…' : anyAllowed ? `${items.length} por decidir` : 'Só consulta'} onBack={onBack}
      refreshing={loading && Boolean(data)} onRefresh={reload}
      top={<>
        <TeamPicker teams={teams} team={team} onTeam={onTeam} />
        <Segmented options={[{ value: 'todos', label: 'Todos' }, { value: 'ferias', label: 'Férias' }, { value: 'ausencia', label: 'Ausências' }, { value: 'correcao', label: 'Correções' }]} value={filter} onChange={(value) => { setFilter(value); setDone(''); }} />
      </>}
      footer={items.length ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><AppButton variant="secondary" title={chosen.length ? `Recusar (${chosen.length})` : 'Recusar'} disabled={!chosen.length} onPress={() => { setReason(''); setRefusing(true); }} /></View>
          <View style={{ flex: 1.4 }}><AppButton title={busy ? 'A aprovar…' : chosen.length ? `Aprovar ${chosen.length} selecionado${chosen.length === 1 ? '' : 's'}` : 'Aprovar selecionados'} busy={busy} disabled={!chosen.length} onPress={() => decide(true)} /></View>
        </View>
      ) : undefined}>
      {known && !anyAllowed && items.length ? (
        <InfoBox tone="warn" title="Sem permissão para aprovar ou recusar" text="Férias e ausências ficam ativas conforme o administrativo liberar. Até lá, pode ver os pedidos da equipa e dar o seu parecer, e decide o RH." />
      ) : null}
      {done ? <InfoBox text={done} /> : null}
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}
      {data && !shown.length ? <Muted>Nada por decidir.</Muted> : null}
      {shown.map((item) => (
        <TeamItemCard key={item.key} item={item} selected={selected.includes(item.key)} onToggle={() => toggle(item.key)} onOpinion={() => { setDone(''); setOpining(item); }} />
      ))}
    </Screen>
  );
}

// ── Ausências da equipa: quem está ausente hoje e os pedidos de ausência (só «Ausência» e datas) ──

export function TeamAbsencesScreen({ ctx, teams, team, onTeam, onBack }: TeamPickerProps & { ctx: TeamContext; onBack: () => void }) {
  const today = useTeamLoad<TeamToday>(ctx, () => teamApi.today(ctx.token, ctx.pin, team?.id), [ctx, team?.id]);
  const requests = useTeamLoad<TeamRequests>(ctx, () => teamApi.requests(ctx.token, ctx.pin, team?.id), [ctx, team?.id]);
  const { perms } = useTeamPermissions(ctx, team?.id ?? null);
  const [opining, setOpining] = useState<TeamItem | null>(null);
  const [done, setDone] = useState('');
  useEffect(() => { setOpining(null); setDone(''); }, [team?.id]);
  const absentToday = (today.data?.membros ?? []).filter((member) => member.estado === 'ausente');
  const pending = teamItems(requests.data, perms).filter((item) => item.kind === 'ausencia');

  if (opining) {
    return <OpinionScreen ctx={ctx} item={opining} onBack={() => setOpining(null)} onSent={(text) => { setOpining(null); setDone(text); requests.reload(); }} />;
  }

  return (
    <Screen title="Ausências da equipa" subtitle={today.data?.equipa.nome ?? team?.nome} onBack={onBack} refreshing={today.loading && Boolean(today.data)} onRefresh={() => { today.reload(); requests.reload(); }}
      top={<TeamPicker teams={teams} team={team} onTeam={onTeam} />}>
      {done ? <InfoBox text={done} /> : null}
      <ErrorLine>{today.error || requests.error}</ErrorLine>
      {today.loading && !today.data ? <Loading /> : null}
      <Muted>Hoje</Muted>
      {today.data && !absentToday.length ? <Muted>Ninguém ausente hoje.</Muted> : null}
      {absentToday.map((member) => <ListRow key={member.id} title={member.nome} sub="Ausência" left={<Initials text={member.iniciais} />} right={<StatusPill label="ausência" tone="neutral" />} />)}
      <Muted>Pedidos por decidir</Muted>
      {requests.data && !pending.length ? <Muted>Sem pedidos de ausência.</Muted> : null}
      {pending.map((item) => <TeamItemCard key={item.key} item={item} onOpinion={() => { setDone(''); setOpining(item); }} />)}
    </Screen>
  );
}

// ── Mapa mensal da equipa (canvas ChefeMapaMensal): Semana com horas, Mês com códigos ──

const CODE_STYLE: Record<string, { bg: string; ink: string; text: string }> = {
  P: { bg: look.card, ink: look.ink, text: 'P' },
  X: { bg: look.amberSoft, ink: look.amberInk, text: 'F' },
  C: { bg: look.infoSoft, ink: look.infoInk, text: 'C' },
  F: { bg: look.segmentBg, ink: look.ink2, text: 'Fér.' },
  A: { bg: look.segmentBg, ink: look.ink2, text: 'Aus.' },
  H: { bg: look.segmentBg, ink: look.ink3, text: 'Fer.' },
  '-': { bg: look.page, ink: look.muted, text: '' },
};
const HOURS_RE = /^(\d+)h(\d{2})$/;
const WEEK_CELL = 52;
const MONTH_CELL = 30;
const NAME_COLUMN = 112;

function sumHours(values: (string | null)[] | undefined): string {
  let minutes = 0;
  for (const value of values ?? []) {
    const match = value ? HOURS_RE.exec(value) : null;
    if (match) minutes += Number(match[1]) * 60 + Number(match[2]);
  }
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
}

export function TeamMapScreen({ ctx, teams, team, onTeam, onBack, onMember }: TeamPickerProps & { ctx: TeamContext; onBack: () => void; onMember: (member: { id: string; nome: string }) => void }) {
  const [view, setView] = useState<'semana' | 'mes'>('semana');
  const [anchor, setAnchor] = useState(new Date());
  const iso = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}-${String(anchor.getDate()).padStart(2, '0')}`;
  const week = useTeamLoad<TeamMapWeek>(ctx, () => teamApi.mapWeek(ctx.token, ctx.pin, team?.id ?? null, iso), [ctx, team?.id, iso]);
  const month = useTeamLoad<TeamMap>(ctx, () => teamApi.map(ctx.token, ctx.pin, team?.id ?? null, anchor.getFullYear(), anchor.getMonth() + 1), [ctx, team?.id, anchor.getFullYear(), anchor.getMonth()]);
  const move = (delta: number) => setAnchor(view === 'semana' ? new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + delta * 7) : new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1));
  const current = view === 'semana' ? week : month;
  const title = view === 'semana'
    ? (week.data ? periodText(fromIso(week.data.inicio), fromIso(week.data.fim)) : '…')
    : `${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][anchor.getMonth()]} ${anchor.getFullYear()}`;
  const weekDays = week.data ? Array.from({ length: week.data.membros[0]?.dias.length ?? 7 }, (_, index) => {
    const date = fromIso(week.data!.inicio);
    date.setDate(date.getDate() + index);
    return date;
  }) : [];

  const nameCell = (member: { id: string; nome: string; iniciais: string }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`Picagens de ${member.nome}`} onPress={() => onMember(member)} style={{ width: NAME_COLUMN, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 6 }}>
      <Initials text={member.iniciais} />
      <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, color: look.ink }}>{member.nome}</Text>
    </Pressable>
  );
  const head = (text: string, width: number) => <Text key={text} style={{ width, fontFamily: fonts.bodyBold, fontSize: 11, color: look.ink3, textAlign: 'center' }}>{text}</Text>;

  return (
    <Screen title="Mapa mensal da equipa" subtitle={`${team?.nome ?? week.data?.equipa.nome ?? ''}`} onBack={onBack}
      refreshing={current.loading && Boolean(current.data)} onRefresh={current.reload}
      top={<>
        <TeamPicker teams={teams} team={team} onTeam={onTeam} />
        <Segmented options={[{ value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }]} value={view} onChange={setView} />
      </>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppButton variant="link" title="‹" onPress={() => move(-1)} />
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: look.ink }}>{title}</Text>
        <AppButton variant="link" title="›" onPress={() => move(1)} />
      </View>
      <ErrorLine>{current.error}</ErrorLine>
      {current.loading && !current.data ? <Loading /> : null}
      <Card style={{ padding: 10 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ gap: 8 }}>
            {view === 'semana' && week.data ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ width: NAME_COLUMN, fontFamily: fonts.bodyBold, fontSize: 11, color: look.ink3 }}>Pessoa</Text>
                  {weekDays.map((date) => head(`${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][date.getDay()]} ${date.getDate()}`, WEEK_CELL))}
                  {head('Total', WEEK_CELL)}
                </View>
                {week.data.membros.map((member) => (
                  <View key={member.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {nameCell(member)}
                    {member.dias.map((code, index) => {
                      const hours = member.horas?.[index];
                      const style = CODE_STYLE[code ?? '-'] ?? CODE_STYLE['-'];
                      const text = code === 'P' || (hours && code === 'C') ? (hours ?? 'P') : code === 'X' ? '—' : style.text;
                      return <Text key={index} style={{ width: WEEK_CELL - 4, marginHorizontal: 2, paddingVertical: 6, borderRadius: 6, overflow: 'hidden', backgroundColor: style.bg, color: style.ink, fontFamily: fonts.bodyMedium, fontSize: 11, textAlign: 'center' }}>{text}</Text>;
                    })}
                    <Text style={{ width: WEEK_CELL, fontFamily: fonts.bodyBold, fontSize: 11, color: look.ink, textAlign: 'center' }}>{sumHours(member.horas)}</Text>
                  </View>
                ))}
              </>
            ) : null}
            {view === 'mes' && month.data ? (
              <>
                <View style={{ flexDirection: 'row' }}>
                  <Text style={{ width: NAME_COLUMN, fontFamily: fonts.bodyBold, fontSize: 11, color: look.ink3 }}>Pessoa</Text>
                  {Array.from({ length: month.data.num_dias }, (_, index) => head(String(index + 1), MONTH_CELL))}
                </View>
                {month.data.membros.map((member) => (
                  <View key={member.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {nameCell(member)}
                    {member.dias.map((code, index) => {
                      const style = CODE_STYLE[code ?? '-'] ?? CODE_STYLE['-'];
                      return <Text key={index} style={{ width: MONTH_CELL - 2, marginHorizontal: 1, paddingVertical: 6, borderRadius: 4, overflow: 'hidden', backgroundColor: style.bg, color: style.ink, fontFamily: fonts.bodyMedium, fontSize: 10, textAlign: 'center' }}>{code === 'P' ? '✓' : code === 'X' ? '—' : (style.text.slice(0, 1))}</Text>;
                    })}
                  </View>
                ))}
              </>
            ) : null}
          </View>
        </ScrollView>
      </Card>
      <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
        <Legend color={look.card} label="Normal" />
        <Legend color={look.amberSoft} label="Em falta" />
        <Legend color={look.segmentBg} label="Férias / ausência" />
      </View>
      <Muted>Toque no nome de uma pessoa para ver as picagens de cada dia e corrigir.</Muted>
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, borderWidth: 1, borderColor: look.border }} />
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink2 }}>{label}</Text>
    </View>
  );
}

// ── Dias de uma pessoa (picagens para corrigir) ──

export interface PunchToEdit { id: string; tipo: string; hora: string; date: string; label: string; person: string }

export function TeamMemberDaysScreen({ ctx, member, onBack, onEdit }: { ctx: TeamContext; member: { id: string; nome: string }; onBack: () => void; onEdit: (punch: PunchToEdit) => void }) {
  const { data, loading, error, reload } = useTeamLoad<TeamCollaboratorDays>(ctx, () => teamApi.collaboratorDays(ctx.token, ctx.pin, member.id), [ctx, member.id]);
  return (
    <Screen title={member.nome} subtitle={data ? `Últimos ${data.janela} dias` : undefined} onBack={onBack} refreshing={loading && Boolean(data)} onRefresh={reload}>
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}
      {data?.dias.map((day) => (
        <Card key={day.data} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>{day.rotulo}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{day.estado === 'ausencia' ? 'Ausência' : day.texto}</Text>
          </View>
          {day.picagens.map((punch) => (
            <ListRow key={punch.id} title={`${punch.tipo === 'saida' ? 'Saída' : punch.tipo === 'entrada' ? 'Entrada' : punch.tipo === 'pausa_inicio' ? 'Pausa' : 'Fim de pausa'} às ${punch.hora}`}
              sub={punch.pendente ? 'Correção pendente' : undefined} right={!day.fechado && !punch.pendente && (punch.tipo === 'entrada' || punch.tipo === 'saida') ? <Chevron /> : undefined}
              onPress={!day.fechado && !punch.pendente && (punch.tipo === 'entrada' || punch.tipo === 'saida') ? () => onEdit({ id: punch.id, tipo: punch.tipo, hora: punch.hora, date: day.data, label: day.rotulo, person: member.nome }) : undefined} />
          ))}
          {!day.picagens.length ? <Muted>Sem picagens.</Muted> : null}
        </Card>
      ))}
    </Screen>
  );
}

// ── Editar picagem (canvas EditarPicagem): motivo obrigatório; só com «Editar picagens» ──

export function EditPunchScreen({ ctx, team, punch, onBack, onDone }: { ctx: TeamContext; team: TeamRef | null; punch: PunchToEdit; onBack: () => void; onDone: () => void }) {
  const { perms, known } = useTeamPermissions(ctx, team?.id ?? null);
  const [type, setType] = useState<MissingType>(punch.tipo === 'saida' ? 'saida' : 'entrada');
  const [time, setTime] = useState(punch.hora);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const allowed = Boolean(perms?.editar_picagens);

  async function save() {
    const match = TIME_RE.exec(time.trim());
    if (!match) { setError('Escreva a hora no formato 08:00.'); return; }
    if (!reason.trim()) { setError('O motivo da alteração é obrigatório.'); return; }
    setBusy(true);
    setError('');
    try {
      const result = await teamApi.editPunch(ctx.token, ctx.pin, punch.id, { tipo: type, hora: `${match[1].padStart(2, '0')}:${match[2]}`, motivo: reason.trim() });
      setDone(result.mensagem);
    } catch (exc) {
      handle(ctx, exc, setError);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Screen title="Editar picagem" onBack={onDone} footer={<AppButton title="Voltar" onPress={onDone} />}>
        <ResultHero tone="ok" title="Alteração guardada" text={done} />
      </Screen>
    );
  }

  return (
    <Screen title="Editar picagem" subtitle={`${punch.person} · ${punch.label}`} onBack={onBack}
      footer={<>
        <AppButton title={busy ? 'A guardar…' : 'Guardar alteração'} busy={busy} disabled={!allowed || !reason.trim()} onPress={save} />
        <AppButton variant="secondary" title="Cancelar" onPress={onBack} />
      </>}>
      {known && !allowed ? <InfoBox tone="warn" title="Sem permissão para editar picagens" text="O administrativo ainda não lhe deu esta permissão nesta equipa. Pode ver as picagens, mas não alterá-las." /> : null}
      <Card style={{ gap: 2 }}>
        <Muted>Registo original</Muted>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: look.ink }}>{punch.tipo === 'saida' ? 'Saída' : 'Entrada'} às {punch.hora}</Text>
      </Card>
      <Muted>Tipo de picagem</Muted>
      <Segmented inset={false} options={[{ value: 'entrada', label: 'Entrada' }, { value: 'saida', label: 'Saída' }]} value={type} onChange={setType} />
      <TextField label="Hora da picagem" value={time} onChangeText={setTime} placeholder="08:00" keyboardType="numbers-and-punctuation" maxLength={5} editable={allowed} />
      <TextField label="Motivo da alteração (obrigatório)" value={reason} onChangeText={setReason} placeholder="Ex.: esqueceu-se de picar na obra, entrada às 08:00 confirmada" maxLength={300} multiline editable={allowed} />
      <Muted>A alteração fica registada com o seu nome e a hora em que a fez. A hora original fica visível no histórico e não se apaga. O colaborador recebe o aviso «As suas horas foram ajustadas».</Muted>
      <ErrorLine>{error}</ErrorLine>
    </Screen>
  );
}


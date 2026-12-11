// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Documentos no novo layout (canvas 12–15, 18–21, Carregamento): Meus documentos, Assinar documentos, Assinar documento
// (também os recibos), Documento assinado, Recibos, Contratos, Mensagens, Relatórios e Sobre a app.
// Assinar (regra do Jhonatan, 11/12): o documento tem scroll próprio; «Li o documento até ao fim» fica junto do botão
// «Assinar documento» e só se ativa depois de chegar ao fim. O servidor exige ainda a assinatura desenhada e o código do
// email (fluxo que já existe; não se criou autenticação nova): são os dois passos a seguir (doc 278 §6).
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Linking, NativeScrollEvent, NativeSyntheticEvent, PanResponder, Pressable, ScrollView, Text, View } from 'react-native';

import { SignaturePad } from '../../components/SignaturePad';
import { ApiError, NetworkError, appVersion } from '../../http';
import { fonts } from '../../theme';
import { Contract, Documents, Me, Message, Notifications, NotificationItem, ReportChoice, ReportOptions, ReportView, employeeApi } from '../api';
import { PdfPages } from '../screens/DocumentsScreen';
import { shortDate } from './dates';
import { ChartIcon, ChatIcon, ContractIcon, FolderIcon, ReceiptIcon, SignIcon } from './icons';
import {
  AppButton, Card, CheckRow, Chevron, CodeCells, ErrorLine, IconBase, KeyPad, ListRow, Loading, Muted, ResultHero, Screen, Segmented, StatusPill, TextField, applyKey,
} from './kit';
import { look, shape } from './look';

type Auth = (error: unknown) => boolean;
const errorText = (exc: unknown) => (exc instanceof NetworkError ? 'Sem rede. Tente quando houver ligação.' : exc instanceof ApiError ? exc.message : 'Não foi possível concluir.');
const CODE_LENGTH = 6;
const END_TOLERANCE_PX = 24;
const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;

/** Documento a assinar: recibos e contratos anexados (assinaturas) ou contratos de trabalho gerados. */
export interface SignTarget { kind: 'recibo' | 'contrato'; id: string; title: string; sentAt: string | null; isContract: boolean }
export interface ViewTarget { id: string; title: string; file: string }

const isReceipt = (tipo: string, nome: string) => /recibo/i.test(tipo) || /recibo/i.test(nome);
const isContractDoc = (tipo: string, nome: string) => /contrato|adenda/i.test(tipo) || /contrato|adenda/i.test(nome);

/** Os documentos do colaborador (um pedido, partilhado pelos ecrãs desta secção). */
function useDocuments(token: string, onAuthError: Auth) {
  const [data, setData] = useState<Documents | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setData(await employeeApi.documents(token)); } catch (exc) { if (!onAuthError(exc)) setError(errorText(exc)); } finally { setLoading(false); }
  }, [token, onAuthError]);
  useEffect(() => { load(); }, [load]);
  const pending: SignTarget[] = [
    ...(data?.por_assinar ?? []).map((item) => ({ kind: 'recibo' as const, id: item.id, title: item.titulo, sentAt: item.criado_em, isContract: item.tipo === 'contrato' })),
    ...(data?.contratos_por_assinar ?? []).map((item) => ({ kind: 'contrato' as const, id: item.id, title: item.titulo, sentAt: item.criado_em, isContract: true })),
  ];
  return { data, loading, error, load, pending };
}

// ── Meus documentos ──

export function MyDocumentsScreen({ token, onBack, onView, onAuthError }: { token: string; onBack: () => void; onView: (target: ViewTarget) => void; onAuthError: Auth }) {
  const { data, loading, error, load } = useDocuments(token, onAuthError);
  const docs = data?.documentos ?? [];
  return (
    <Screen title="Meus documentos" onBack={onBack} refreshing={loading && Boolean(data)} onRefresh={load}>
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}
      {data && !docs.length ? <Muted>Ainda não há documentos para si.</Muted> : null}
      {docs.map((doc) => (
        <ListRow key={doc.id} title={doc.titulo} sub={`${doc.tipo_nome}${doc.criado_em ? ` · ${shortDate(doc.criado_em)}` : ''}`}
          left={<IconBase><FolderIcon size={22} color={look.blue} /></IconBase>} right={<Chevron />} onPress={() => onView({ id: doc.id, title: doc.titulo, file: doc.ficheiro })} />
      ))}
    </Screen>
  );
}

// ── Assinar documentos (canvas 12) ──

export function SignListScreen({ token, onBack, onSign, onAuthError }: { token: string; onBack: () => void; onSign: (target: SignTarget) => void; onAuthError: Auth }) {
  const { data, loading, error, load, pending } = useDocuments(token, onAuthError);
  const [tab, setTab] = useState<'por' | 'assinados'>('por');
  return (
    <Screen title="Assinar documentos" subtitle={pending.length ? `${pending.length} por assinar` : 'Nada por assinar'} onBack={onBack} refreshing={loading && Boolean(data)} onRefresh={load}
      top={<Segmented options={[{ value: 'por', label: 'Por assinar' }, { value: 'assinados', label: 'Assinados' }]} value={tab} onChange={setTab} />}>
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}
      {tab === 'por' ? (
        <>
          {data && !pending.length ? <Muted>Não tem documentos por assinar.</Muted> : null}
          {pending.map((item) => (
            <ListRow key={`${item.kind}-${item.id}`} title={item.title} sub={item.sentAt ? `Enviado a ${shortDate(item.sentAt)}` : undefined}
              left={<IconBase><SignIcon size={22} color={look.blue} /></IconBase>} right={<StatusPill label="Por assinar" tone="warn" />} onPress={() => onSign(item)} />
          ))}
        </>
      ) : (
        <Muted>Os documentos assinados ficam guardados em Meus documentos. A lista própria dos assinados precisa do servidor (doc 278 §7).</Muted>
      )}
    </Screen>
  );
}

// ── Recibos (canvas 15) e Contratos (canvas 14) ──

export function ReceiptsScreen({ token, onBack, onSign, onView, onAuthError }: { token: string; onBack: () => void; onSign: (target: SignTarget) => void; onView: (target: ViewTarget) => void; onAuthError: Auth }) {
  const { data, loading, error, load, pending } = useDocuments(token, onAuthError);
  const toSign = pending.filter((item) => !item.isContract);
  const stored = (data?.documentos ?? []).filter((doc) => isReceipt(doc.tipo, doc.tipo_nome));
  return (
    <Screen title="Recibos" subtitle="Meus recibos de pagamento" onBack={onBack} refreshing={loading && Boolean(data)} onRefresh={load}>
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}
      {data && !toSign.length && !stored.length ? <Muted>Ainda não há recibos para si.</Muted> : null}
      {toSign.map((item) => (
        <ListRow key={item.id} title={item.title} sub={item.sentAt ? `Enviado a ${shortDate(item.sentAt)}` : undefined}
          left={<IconBase><ReceiptIcon size={22} color={look.blue} /></IconBase>} right={<StatusPill label="Por assinar" tone="warn" />} onPress={() => onSign(item)} />
      ))}
      {stored.map((doc) => (
        <ListRow key={doc.id} title={doc.titulo} sub={doc.criado_em ? `Guardado a ${shortDate(doc.criado_em)}` : doc.tipo_nome}
          left={<IconBase><ReceiptIcon size={22} color={look.blue} /></IconBase>} right={<Chevron />} onPress={() => onView({ id: doc.id, title: doc.titulo, file: doc.ficheiro })} />
      ))}
    </Screen>
  );
}

export function ContractsScreen({ token, onBack, onSign, onView, onAuthError }: { token: string; onBack: () => void; onSign: (target: SignTarget) => void; onView: (target: ViewTarget) => void; onAuthError: Auth }) {
  const { data, loading, error, load, pending } = useDocuments(token, onAuthError);
  const toSign = pending.filter((item) => item.isContract);
  const stored = (data?.documentos ?? []).filter((doc) => isContractDoc(doc.tipo, doc.tipo_nome));
  return (
    <Screen title="Contratos" subtitle="Documentos do colaborador" onBack={onBack} refreshing={loading && Boolean(data)} onRefresh={load}>
      <ErrorLine>{error}</ErrorLine>
      {loading && !data ? <Loading /> : null}
      {data && !toSign.length && !stored.length ? <Muted>Ainda não há contratos para si.</Muted> : null}
      {toSign.map((item) => (
        <ListRow key={`${item.kind}-${item.id}`} title={item.title} sub={item.sentAt ? `Enviado a ${shortDate(item.sentAt)}` : undefined}
          left={<IconBase><ContractIcon size={22} color={look.blue} /></IconBase>} right={<StatusPill label="Por assinar" tone="warn" />} onPress={() => onSign(item)} />
      ))}
      {stored.map((doc) => (
        <ListRow key={doc.id} title={doc.titulo} sub={doc.valido_ate ? `${doc.tipo_nome} · válido até ${shortDate(doc.valido_ate)}` : doc.tipo_nome}
          left={<IconBase><ContractIcon size={22} color={look.blue} /></IconBase>} right={<Chevron />} onPress={() => onView({ id: doc.id, title: doc.titulo, file: doc.ficheiro })} />
      ))}
    </Screen>
  );
}

// ── Ver um documento guardado ──

export function DocumentViewerScreen({ token, target, onBack }: { token: string; target: ViewTarget; onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function download() {
    setBusy(true);
    setError('');
    try {
      const name = (target.file || `${target.title}.pdf`).replace(/[^\w.\-]+/g, '_');
      const saved = await File.downloadFileAsync(employeeApi.documentUrl(target.id), new File(Paths.cache, name), { headers: { Authorization: `Bearer ${token}`, 'X-App-Versao': appVersion }, idempotent: true });
      await Sharing.shareAsync(saved.uri, { dialogTitle: target.title });
    } catch {
      setError('Não foi possível descarregar o documento. Verifique a ligação e tente de novo.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen title={target.title} onBack={onBack} footer={<AppButton variant="secondary" title={busy ? 'A descarregar…' : 'Descarregar cópia'} busy={busy} onPress={download} />}>
      <PdfPages token={token} base={`/documentos/${encodeURIComponent(target.id)}`} fallbackImage={IMAGE_FILE.test(target.file) ? employeeApi.documentUrl(target.id) : undefined} />
      <ErrorLine>{error}</ErrorLine>
    </Screen>
  );
}

// ── Assinar documento e recibo (canvas 13) → assinatura → código → Documento assinado (canvas 21) ──

export function SignDocumentScreen({ token, me, target, onBack, onDone, onAuthError }: { token: string; me: Me; target: SignTarget; onBack: () => void; onDone: () => void; onAuthError: Auth }) {
  const [step, setStep] = useState<'ler' | 'assinatura' | 'codigo' | 'assinado'>('ler');
  const [contract, setContract] = useState<Contract | null>(null);
  const [reachedEnd, setReachedEnd] = useState(false);
  const [boxHeight, setBoxHeight] = useState(0);
  const [read, setRead] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState(me.colaborador.nome);
  const [sentTo, setSentTo] = useState('');
  const [signedAt, setSignedAt] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (target.kind === 'contrato') employeeApi.contract(token, target.id).then(setContract).catch((exc) => { if (!onAuthError(exc)) setError(errorText(exc)); });
  }, [target, token, onAuthError]);

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - END_TOLERANCE_PX) setReachedEnd(true);
  }

  async function requestCode() {
    if (!signature) return;
    setBusy(true);
    setError('');
    try {
      const result = target.kind === 'recibo' ? await employeeApi.signatureCode(token, target.id, signature) : await employeeApi.contractCode(token, target.id, signature);
      setSentTo(result.mensagem);
      setCode('');
      setStep('codigo');
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
    } finally {
      setBusy(false);
    }
  }

  async function sign() {
    setBusy(true);
    setError('');
    try {
      if (target.kind === 'recibo') await employeeApi.signatureSign(token, target.id, name.trim(), code);
      else await employeeApi.signContract(token, target.id, name.trim(), code);
      setSignedAt(new Date());
      setStep('assinado');
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  if (step === 'assinado' && signedAt) {
    const when = `${String(signedAt.getDate()).padStart(2, '0')}/${String(signedAt.getMonth() + 1).padStart(2, '0')}/${signedAt.getFullYear()}, ${String(signedAt.getHours()).padStart(2, '0')}:${String(signedAt.getMinutes()).padStart(2, '0')}`;
    return (
      <Screen title="Documento assinado" onBack={onDone} footer={<AppButton title="Voltar aos documentos" onPress={onDone} />}>
        <ResultHero tone="ok" title={target.title} text="Assinado por si." />
        <Card style={{ gap: 8, marginTop: 12 }}>
          <Fact label="Data e hora" value={when} />
          <Fact label="Assinado por" value={name.trim()} />
          {contract?.codigo_verificacao ? <Fact label="Referência" value={contract.codigo_verificacao} /> : null}
        </Card>
        <Muted>Guarda-se uma cópia no seu painel, em Documentos.</Muted>
      </Screen>
    );
  }

  if (step === 'codigo') {
    return (
      <Screen title="Assinar documento" subtitle="Confirmar com o código do email" onBack={() => setStep('assinatura')}
        footer={<>
          <AppButton title={busy ? 'A assinar…' : 'Assinar documento'} busy={busy} disabled={code.length !== CODE_LENGTH || name.trim().length < 3} onPress={sign} />
          <AppButton variant="secondary" title="Reenviar o código" onPress={requestCode} />
        </>}>
        <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: look.ink2 }}>{sentTo} Escreva-o para confirmar a assinatura.</Text>
        <CodeCells value={code} length={CODE_LENGTH} />
        <TextField label="Nome completo" value={name} onChangeText={setName} autoCapitalize="words" />
        <ErrorLine>{error}</ErrorLine>
        <KeyPad onKey={(key) => { setError(''); setCode(applyKey(code, key, CODE_LENGTH)); }} />
        <Muted>Registamos a data, a hora e o dispositivo da assinatura.</Muted>
      </Screen>
    );
  }

  if (step === 'assinatura') {
    return (
      <Screen title="Assinar documento" subtitle="Assinatura do colaborador" onBack={() => setStep('ler')} fixed
        footer={<>
          <AppButton title={busy ? 'A enviar o código…' : 'Continuar'} busy={busy} disabled={!signature} onPress={requestCode} />
          <Muted center>Depois enviamos um código de 6 números para o seu email.</Muted>
        </>}>
        <View style={{ gap: 10 }}>
          <Muted>Assine com o dedo dentro do quadro.</Muted>
          <SignaturePad onChange={setSignature} />
          <ErrorLine>{error}</ErrorLine>
        </View>
      </Screen>
    );
  }

  const label = target.isContract ? 'Contrato' : 'Recibo';
  return (
    <Screen title="Assinar documento" subtitle={target.sentAt ? `Enviado a ${shortDate(target.sentAt)}` : label} onBack={onBack} fixed
      footer={<>
        <CheckRow checked={read} disabled={!reachedEnd} label="Li o documento até ao fim e concordo com o seu conteúdo." onPress={() => setRead(!read)} />
        <AppButton title="Assinar documento" disabled={!read || !reachedEnd} onPress={() => setStep('assinatura')} />
      </>}>
      <View style={{ flex: 1, gap: 10 }}>
        <View onLayout={(event) => setBoxHeight(event.nativeEvent.layout.height)}
          style={{ flex: 1, backgroundColor: look.card, borderWidth: 1, borderColor: look.border, borderRadius: shape.card, overflow: 'hidden' }}>
          <ScrollView nestedScrollEnabled onScroll={onScroll} scrollEventThrottle={64} contentContainerStyle={{ padding: 18, gap: 10 }}
            onContentSizeChange={(_, height) => { if (boxHeight && height <= boxHeight + END_TOLERANCE_PX && (target.kind === 'recibo' || contract)) setReachedEnd(true); }}>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 12, color: look.ink3 }}>{target.title}</Text>
            {target.kind === 'recibo' ? <PdfPages token={token} base={`/documentos/assinaturas/${encodeURIComponent(target.id)}`} />
              : contract ? <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 22, color: look.ink }}>{contract.corpo}</Text>
              : <Loading />}
          </ScrollView>
          {!reachedEnd ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.94)' }}>
              <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3, textAlign: 'center' }}>Role até ao fim do documento para ativar a confirmação</Text>
            </View>
          ) : null}
        </View>
        <Muted>Assinatura do colaborador, no fim do documento.</Muted>
        <ErrorLine>{error}</ErrorLine>
      </View>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink3 }}>{label}</Text>
      <Text style={{ flexShrink: 1, fontFamily: fonts.bodyBold, fontSize: 13, color: look.ink, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

// ── Mensagens (canvas 19) e avisos (canvas 22) ──

const SWIPE_ACTION_PX = 90;

export function MessagesScreen({ token, onBack, onOpenNotice, onChanged, onAuthError }: { token: string; onBack: () => void; onOpenNotice: (item: NotificationItem) => void; onChanged: () => void; onAuthError: Auth }) {
  const [tab, setTab] = useState<'avisos' | 'mensagens'>('avisos');
  const [notices, setNotices] = useState<Notifications | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [n, m] = await Promise.all([employeeApi.notifications(token), employeeApi.messages(token)]);
      setNotices(n);
      setMessages(m.mensagens);
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError]);

  useEffect(() => { load(); }, [load]);

  const act = useCallback(async (action: () => Promise<unknown>) => {
    try { await action(); await load(); onChanged(); } catch (exc) { if (!onAuthError(exc)) setError(errorText(exc)); }
  }, [load, onChanged, onAuthError]);

  const unread = (messages ?? []).filter((m) => !m.lida).length;
  const items = [...(notices?.por_resolver ?? []), ...(notices?.anteriores ?? [])];
  return (
    <Screen title={tab === 'avisos' ? 'Avisos' : 'Mensagens'} subtitle={unread ? `${unread} não lidas` : undefined} onBack={onBack} refreshing={loading && Boolean(messages)} onRefresh={load}
      right={unread ? <Pressable accessibilityRole="button" onPress={() => act(() => employeeApi.readAllMessages(token))} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: look.blue }}>Marcar todas como lidas</Text>
      </Pressable> : undefined}
      top={<Segmented options={[{ value: 'avisos', label: 'Avisos' }, { value: 'mensagens', label: 'Mensagens da empresa' }]} value={tab} onChange={setTab} />}>
      <ErrorLine>{error}</ErrorLine>
      {loading && !messages ? <Loading /> : null}
      {tab === 'avisos' ? (
        <>
          {notices && !items.length ? <Muted>Não tem avisos.</Muted> : null}
          {items.map((item, index) => (
            <Card key={`${item.tipo}-${index}`} onPress={() => onOpenNotice(item)} highlighted={item.novo} style={{ gap: 4 }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>{item.titulo}</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: look.ink2 }}>{item.sub}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
                <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{item.quando ?? ''}</Text>
                <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: look.blue }}>{item.acao}</Text>
              </View>
            </Card>
          ))}
        </>
      ) : (
        <>
          {messages && !messages.length ? <Muted>Não tem mensagens da empresa.</Muted> : null}
          {(messages ?? []).map((message) => (
            <SwipeRow key={message.id} onRead={() => act(() => employeeApi.readMessage(token, message.id))} onDelete={() => act(() => employeeApi.deleteMessage(token, message.id))}>
              <Card onPress={() => { setOpen(open === message.id ? null : message.id); if (!message.lida) act(() => employeeApi.readMessage(token, message.id)); }} highlighted={!message.lida} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <IconBase size={36}><ChatIcon size={18} color={look.blue} /></IconBase>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: message.lida ? fonts.bodyMedium : fonts.bodyBold, fontSize: 14, color: look.ink }}>{message.titulo}</Text>
                    <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.ink3 }}>{message.de} · {message.data}</Text>
                  </View>
                </View>
                {open === message.id ? <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: look.ink2, marginTop: 6 }}>{message.texto}</Text> : null}
              </Card>
            </SwipeRow>
          ))}
          {messages?.length ? <Muted center>Arraste para a direita para marcar como lida, para a esquerda para apagar.</Muted> : null}
        </>
      )}
    </Screen>
  );
}

/** Arrastar uma mensagem: direita = lida, esquerda = apagar (canvas 19). */
function SwipeRow({ children, onRead, onDelete }: { children: ReactNode; onRead: () => void; onDelete: () => void }) {
  const x = useRef(new Animated.Value(0)).current;
  const handlers = useRef({ onRead, onDelete });
  handlers.current = { onRead, onDelete };
  const responder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderMove: (_, g) => x.setValue(g.dx),
    onPanResponderRelease: (_, g) => {
      if (g.dx > SWIPE_ACTION_PX) handlers.current.onRead();
      if (g.dx < -SWIPE_ACTION_PX) handlers.current.onDelete();
      Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
  })).current;
  return (
    <View accessibilityActions={[{ name: 'read', label: 'Marcar como lida' }, { name: 'delete', label: 'Apagar' }]}
      onAccessibilityAction={(event) => (event.nativeEvent.actionName === 'read' ? onRead() : onDelete())}>
      <Animated.View {...responder.panHandlers} style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
    </View>
  );
}

// ── Relatórios (canvas 20) ──

export function ReportsScreenV2({ token, onBack, onAuthError }: { token: string; onBack: () => void; onAuthError: Auth }) {
  const [options, setOptions] = useState<ReportOptions | null>(null);
  const [period, setPeriod] = useState('mes');
  const [type, setType] = useState('registo');
  const [view, setView] = useState<ReportView | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    employeeApi.reportOptions(token).then((result) => {
      setOptions(result);
      if (result.tipos[0]) setType(result.tipos[0].chave);
      if (result.periodos[0]) setPeriod(result.periodos[0].chave);
    }).catch((exc) => { if (!onAuthError(exc)) setError(errorText(exc)); });
  }, [token, onAuthError]);

  async function generate() {
    const choice: ReportChoice = { tipo: type, periodo: period };
    setBusy(true);
    setError('');
    try {
      const data = await employeeApi.reportView(token, choice);
      const saved = await File.downloadFileAsync(employeeApi.reportPdfUrl(choice), new File(Paths.cache, `relatorio-${type}.pdf`), { headers: { Authorization: `Bearer ${token}`, 'X-App-Versao': appVersion }, idempotent: true });
      setView(data);
      setFile(saved);
    } catch (exc) {
      if (!onAuthError(exc)) setError(errorText(exc));
    } finally {
      setBusy(false);
    }
  }

  if (view) {
    return (
      <Screen title={view.titulo} subtitle={view.periodo} onBack={() => setView(null)}
        footer={<AppButton title="Imprimir ou guardar" onPress={() => { if (file) Sharing.shareAsync(file.uri, { dialogTitle: view.titulo }).catch(() => undefined); }} />}>
        {view.resumo.map((item) => (
          <Card key={item.rotulo} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.ink2 }}>{item.rotulo}</Text>
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: look.ink }}>{item.valor}</Text>
          </Card>
        ))}
        {view.itens.map((item, index) => <ListRow key={index} title={item.titulo} sub={item.sub} right={<Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: look.ink }}>{item.valor}</Text>} />)}
        {view.vazio ? <Muted>Sem registos neste período.</Muted> : null}
      </Screen>
    );
  }

  // O canvas mostra três períodos: «Este mês», «Mês anterior», «Este ano» (os nomes vêm do servidor).
  const periods = (options?.periodos ?? []).filter((item) => item.chave !== 'datas').slice(0, 3);
  return (
    <Screen title="Relatórios" subtitle="Os seus registos, prontos a ver ou imprimir." onBack={onBack}
      top={periods.length ? <Segmented options={periods.map((item) => ({ value: item.chave, label: item.nome }))} value={period} onChange={setPeriod} /> : undefined}
      footer={<AppButton title={busy ? 'A gerar…' : 'Gerar relatório'} busy={busy} disabled={!options} onPress={generate} />}>
      {!options && !error ? <Loading /> : null}
      {(options?.tipos ?? []).map((item) => (
        <ListRow key={item.chave} title={item.titulo} sub={item.sub} highlighted={item.chave === type}
          left={<IconBase><ChartIcon size={22} color={look.blue} /></IconBase>} right={<Chevron />} onPress={() => setType(item.chave)} />
      ))}
      <ErrorLine>{error}</ErrorLine>
    </Screen>
  );
}

// ── Sobre a app e privacidade (canvas 18) ──

export function AboutScreen({ version, onBack, onLegal, onLogout }: { version: string; onBack: () => void; onLegal: (which: 'termos' | 'privacidade') => void; onLogout: () => void }) {
  return (
    <Screen title="Sobre a app" subtitle={`Versão ${version} · picagens.pt`} onBack={onBack}>
      <ListRow title="Política de privacidade" sub="Como tratamos os seus dados" right={<Chevron />} onPress={() => onLegal('privacidade')} />
      <ListRow title="Termos de utilização" right={<Chevron />} onPress={() => onLegal('termos')} />
      <ListRow title="Ajuda e perguntas frequentes" right={<Chevron />} onPress={() => Linking.openURL('https://picagens.pt/guias/')} />
      <ListRow title="Enviar feedback" sub="Fala com o suporte" right={<Chevron />} onPress={() => Linking.openURL('mailto:suporte@picagens.pt')} />
      <ListRow title="Terminar sessão" right={<Chevron />} onPress={onLogout} />
    </Screen>
  );
}

/** Texto legal (termos ou privacidade) servido pela API (`GET /legal/<qual>`). */
export function LegalScreen({ token, which, onBack, onAuthError }: { token: string; which: 'termos' | 'privacidade'; onBack: () => void; onAuthError: Auth }) {
  const [doc, setDoc] = useState<{ titulo: string; seccoes: { titulo: string; texto: string }[] } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    employeeApi.legal(token, which).then(setDoc).catch((exc) => { if (!onAuthError(exc)) setError(errorText(exc)); });
  }, [token, which, onAuthError]);
  return (
    <Screen title={doc?.titulo ?? (which === 'termos' ? 'Termos de utilização' : 'Política de privacidade')} onBack={onBack}>
      <ErrorLine>{error}</ErrorLine>
      {!doc && !error ? <Loading /> : null}
      {doc?.seccoes.map((section) => (
        <View key={section.titulo} style={{ gap: 4 }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.ink }}>{section.titulo}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 20, color: look.ink2 }}>{section.texto}</Text>
        </View>
      ))}
    </Screen>
  );
}

// ── Carregamento (esqueleto) ──

export function LoadingSkeleton() {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const block = (height: number, width: number | `${number}%` = '100%') => <View style={{ height, width, borderRadius: shape.card, backgroundColor: look.segmentBg }} />;
  return (
    <Animated.View accessibilityLabel="A carregar" style={{ flex: 1, backgroundColor: look.page, padding: 16, paddingTop: 60, gap: 14, opacity: pulse }}>
      {block(44, '60%')}
      {block(60, '50%')}
      {block(128)}
      <View style={{ flexDirection: 'row', gap: 12 }}>{block(56, '31%')}{block(56, '31%')}{block(56, '31%')}</View>
      <View style={{ alignItems: 'center', marginTop: 24 }}><View style={{ width: 220, height: 220, borderRadius: 110, backgroundColor: look.segmentBg }} /></View>
    </Animated.View>
  );
}


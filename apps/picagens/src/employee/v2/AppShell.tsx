// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Moldura do novo layout (canvas «App Picagens — novo layout», 11/12): três separadores fixos na barra de baixo
// (Início, Painel, Histórico) e, por cima de cada um, uma pilha de ecrãs abertos a partir do Painel. A barra fica sempre
// à frente; «Voltar» do Android tira o ecrã de cima da pilha e, sem pilha, volta a Início.
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, View } from 'react-native';

import { Dashboard, Me, NotificationItem, Session } from '../api';
import { PushScreen, onPushOpened } from '../push';
import { RefusedPunch } from '../queue';
import { EsqueciPinScreen } from '../screens/EsqueciPinScreen';
import { ConfirmRecordsView, MessageView, MissingExitView } from '../screens/NotificationViews';
import { PinScreen } from '../screens/PinScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { AvatarPhoto, FadeIn } from '../ui';
import { BottomNav, MainTab } from './BottomNav';
import {
  AboutScreen, ContractsScreen, DocumentViewerScreen, LegalScreen, MessagesScreen, MyDocumentsScreen, ReceiptsScreen, ReportsScreenV2,
  SignDocumentScreen, SignListScreen, SignTarget, ViewTarget,
} from './DocumentScreens';
import { HistoryScreen } from './HistoryScreen';
import { HomeScreen } from './HomeScreen';
import { look } from './look';
import { PanelScreen, PanelTarget } from './PanelScreen';
import { AbsenceRequestScreen, ChangesScreen, CorrectionScreen, RequestsListScreen, SickLeaveScreen, VacationRequestScreen } from './RequestScreens';
import {
  EditPunchScreen, PunchToEdit, TeamAbsencesScreen, TeamContext, TeamMapScreen, TeamMemberDaysScreen, TeamMembersScreen, TeamPin, TeamPinScreen,
  TeamRequestsScreen, TeamsScreen,
} from './TeamScreens';

type Route =
  | { name: 'panel'; target: PanelTarget }
  | { name: 'view'; target: ViewTarget }
  | { name: 'sign'; target: SignTarget }
  | { name: 'legal'; which: 'termos' | 'privacidade' }
  | { name: 'teamMembers'; team: { id: string; nome: string; local: string | null } }
  | { name: 'teamMember'; member: { id: string; nome: string } }
  | { name: 'editPunch'; punch: PunchToEdit }
  | { name: 'message'; id: string }
  | { name: 'missingExit'; date: string }
  | { name: 'vistos' }
  | { name: 'pin' }
  | { name: 'forgotPin' };

const TEAM_TARGETS: PanelTarget[] = ['equipaPedidos', 'equipaMapa', 'equipaAusencias', 'equipas'];
const TEAM_ROUTES: Route['name'][] = ['teamMembers', 'teamMember', 'editPunch'];
const PUSH_TARGET: Partial<Record<PushScreen, PanelTarget>> = { pedidos: 'pedidos', documentos: 'meusDocumentos', mensagens: 'mensagens', equipa: 'equipaPedidos' };

const needsTeamPin = (route: Route | undefined) => Boolean(route && (TEAM_ROUTES.includes(route.name) || (route.name === 'panel' && TEAM_TARGETS.includes(route.target))));

interface Props {
  token: string;
  me: Me;
  dashboard: Dashboard | null;
  online: boolean;
  pending: number;
  refused: RefusedPunch[];
  photo: AvatarPhoto | null;
  version: string;
  onRefusedSeen: (id: string) => void;
  onRefresh: () => Promise<void>;
  onQueued: () => void;
  onMeChange: (me: Me) => void;
  onSession: (session: Session) => void;
  onLogout: () => void;
  onAuthError: (error: unknown) => boolean;
  /** Aviso de versão nova (fica por cima do conteúdo, acima da barra). */
  banner?: ReactNode;
}

export function AppShell(props: Props) {
  const { token, me, dashboard, pending, refused, photo, onRefresh, onAuthError } = props;
  const [tab, setTab] = useState<MainTab>('inicio');
  const [stack, setStack] = useState<Route[]>([]);
  const [teamPin, setTeamPin] = useState<TeamPin | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const teams = me.chefe?.equipas ?? [];
  const chefe = teams.length > 0;

  const push = useCallback((route: Route) => setStack((current) => [...current, route]), []);
  const pop = useCallback(() => setStack((current) => current.slice(0, -1)), []);
  const replace = useCallback((route: Route) => setStack((current) => [...current.slice(0, -1), route]), []);
  const goPanel = useCallback(() => { setTab('painel'); setStack([]); }, []);
  const changeTab = useCallback((next: MainTab) => { setTab(next); setStack([]); }, []);

  const pinToken = teamPin && teamPin.until > Date.now() ? teamPin.token : null;
  const onPinExpired = useCallback(() => setTeamPin(null), []);
  // Memorizado: os ecrãs do chefe recarregam quando o contexto muda (PIN novo), não a cada desenho.
  const teamCtx = useMemo<TeamContext | null>(() => (pinToken ? { token, pin: pinToken, onPinExpired, onAuthError } : null), [token, pinToken, onPinExpired, onAuthError]);

  /** Sair: avisa quando há picagens por enviar, porque deixam de ser enviadas deste telemóvel. */
  const confirmLogout = useCallback(() => {
    const text = pending
      ? `Tem ${pending} ${pending === 1 ? 'picagem' : 'picagens'} por enviar neste telemóvel. Se terminar a sessão agora, ${pending === 1 ? 'perde-se' : 'perdem-se'}. Ligue-se à internet primeiro.`
      : 'Vai ter de entrar de novo com o código da empresa, o NIF e o PIN.';
    Alert.alert('Terminar sessão?', text, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Terminar sessão', style: 'destructive', onPress: props.onLogout },
    ]);
  }, [pending, props.onLogout]);

  /** Cada aviso diz para onde leva (`destino`, do servidor). */
  const openNotification = useCallback((item: NotificationItem) => {
    const [where, id] = item.destino;
    if (where === 'mensagem' && id) push({ name: 'message', id });
    else if (where === 'registos' && id) push({ name: 'missingExit', date: id });
    else if (where === 'vistos') push({ name: 'vistos' });
    else if (where === 'contrato' && id) push({ name: 'sign', target: { kind: 'contrato', id, title: item.titulo, sentAt: null, isContract: true } });
    else if (where === 'pedidos') push({ name: 'panel', target: 'pedidos' });
    else push({ name: 'panel', target: 'meusDocumentos' });
  }, [push]);

  // Notificação tocada: abre o ecrã certo dentro do Painel (ou Início / Histórico).
  useEffect(() => onPushOpened((screen: PushScreen) => {
    if (screen === 'hoje') { changeTab('inicio'); return; }
    if (screen === 'registos') { changeTab('historico'); return; }
    const target = PUSH_TARGET[screen];
    if (!target || (TEAM_TARGETS.includes(target) && !chefe)) { changeTab('inicio'); return; }
    setTab('painel');
    setStack([{ name: 'panel', target }]);
  }), [changeTab, chefe]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) { pop(); return true; }
      if (tab !== 'inicio') { setTab('inicio'); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [stack.length, tab, pop]);

  const top = stack[stack.length - 1];
  // Equipa em uso: a última aberta em «Gerenciar equipa»; sem escolha, a primeira.
  const firstTeam = teams.find((team) => team.id === teamId) ?? teams[0] ?? null;
  const common = { token, onAuthError };

  function renderRoute(route: Route): ReactNode {
    if (needsTeamPin(route) && !teamCtx) return <TeamPinScreen token={token} onPin={setTeamPin} onBack={pop} onAuthError={onAuthError} />;
    switch (route.name) {
      case 'view': return <DocumentViewerScreen token={token} target={route.target} onBack={pop} />;
      case 'sign': return <SignDocumentScreen {...common} me={me} target={route.target} onBack={pop} onDone={() => { pop(); onRefresh(); }} />;
      case 'legal': return <LegalScreen {...common} which={route.which} onBack={pop} />;
      case 'message': return <MessageView token={token} id={route.id} avatar={null} onBack={pop} onRead={onRefresh} onAuthError={onAuthError} />;
      case 'missingExit': return <MissingExitView token={token} date={route.date} avatar={null} onBack={pop} onSent={() => { pop(); onRefresh(); }} onAuthError={onAuthError} />;
      case 'vistos': return <ConfirmRecordsView token={token} avatar={null} onBack={pop} onDone={() => { pop(); onRefresh(); }} onCorrection={() => replace({ name: 'panel', target: 'correcoes' })} onAuthError={onAuthError} />;
      case 'pin': return <PinScreen token={token} onBack={pop} onAuthError={onAuthError} />;
      case 'forgotPin': return <EsqueciPinScreen token={token} me={me} onBack={pop} onAuthError={onAuthError} onSession={(session) => { pop(); props.onSession(session); }} />;
      case 'teamMembers': return <TeamMembersScreen ctx={teamCtx!} team={route.team} onBack={pop} onMap={() => push({ name: 'panel', target: 'equipaMapa' })} onRequests={() => push({ name: 'panel', target: 'equipaPedidos' })} />;
      case 'teamMember': return <TeamMemberDaysScreen ctx={teamCtx!} member={route.member} onBack={pop} onEdit={(punch) => push({ name: 'editPunch', punch })} />;
      case 'editPunch': return <EditPunchScreen ctx={teamCtx!} team={firstTeam} punch={route.punch} onBack={pop} onDone={pop} />;
      case 'panel': return renderPanelTarget(route.target);
    }
  }

  function renderPanelTarget(target: PanelTarget): ReactNode {
    const signOrView = { onSign: (item: SignTarget) => push({ name: 'sign', target: item }), onView: (item: ViewTarget) => push({ name: 'view', target: item }) };
    switch (target) {
      case 'meusDados':
        return <ProfileScreen token={token} me={me} photo={photo} onMeChange={props.onMeChange} onAuthError={onAuthError} pending={pending} onBack={pop}
          onLogout={confirmLogout} onForgotPin={() => push({ name: 'forgotPin' })} onPin={() => push({ name: 'pin' })} />;
      case 'meusDocumentos': return <MyDocumentsScreen {...common} onBack={pop} onView={signOrView.onView} />;
      case 'pedirFerias': return <VacationRequestScreen {...common} onBack={pop} onPanel={goPanel} onOpenRequests={() => replace({ name: 'panel', target: 'pedidos' })} />;
      case 'pedirAusencia': return <AbsenceRequestScreen onBack={pop} />;
      case 'pedirBaixa': return <SickLeaveScreen {...common} onBack={pop} onDone={goPanel} />;
      case 'correcoes': return <CorrectionScreen {...common} onBack={pop} />;
      case 'pedidos': return <RequestsListScreen {...common} onBack={pop} />;
      case 'alteracoes': return <ChangesScreen onBack={pop} />;
      case 'assinar': return <SignListScreen {...common} onBack={pop} onSign={signOrView.onSign} />;
      case 'recibos': return <ReceiptsScreen {...common} onBack={pop} {...signOrView} />;
      case 'contratos': return <ContractsScreen {...common} onBack={pop} {...signOrView} />;
      case 'mensagens': return <MessagesScreen {...common} onBack={pop} onOpenNotice={openNotification} onChanged={onRefresh} />;
      case 'relatorios': return <ReportsScreenV2 {...common} onBack={pop} />;
      case 'sobre': return <AboutScreen version={props.version} onBack={pop} onLegal={(which) => push({ name: 'legal', which })} onLogout={confirmLogout} />;
      case 'equipaPedidos': return <TeamRequestsScreen ctx={teamCtx!} team={firstTeam} onBack={pop} />;
      case 'equipaMapa': return <TeamMapScreen ctx={teamCtx!} team={firstTeam} onBack={pop} onMember={(member) => push({ name: 'teamMember', member })} />;
      case 'equipaAusencias': return <TeamAbsencesScreen ctx={teamCtx!} team={firstTeam} onBack={pop} />;
      case 'equipas': return <TeamsScreen teams={teams} onBack={pop} onOpen={(team) => { setTeamId(team.id); push({ name: 'teamMembers', team }); }} />;
    }
  }

  let content: ReactNode;
  if (top) content = renderRoute(top);
  else if (tab === 'painel') {
    content = <PanelScreen chefe={chefe} badges={{ mensagens: dashboard?.mensagens_nao_lidas ?? 0 }} onOpen={(target) => push({ name: 'panel', target })} onLogout={confirmLogout} />;
  } else if (tab === 'historico') {
    content = <HistoryScreen token={token} refused={refused} onConfirmRecords={() => push({ name: 'vistos' })} onAuthError={onAuthError} />;
  } else {
    content = (
      <HomeScreen token={token} me={me} dashboard={dashboard} online={props.online} pending={pending} photo={photo} refused={refused}
        onRefusedSeen={props.onRefusedSeen} onRefresh={onRefresh} onQueued={props.onQueued} onAuthError={onAuthError}
        onManageTeam={chefe ? () => { setTab('painel'); setStack([{ name: 'panel', target: 'equipas' }]); } : undefined}
        onCorrection={() => { setTab('painel'); setStack([{ name: 'panel', target: 'correcoes' }]); }} />
    );
  }

  const screenKey = top ? `${tab}:${stack.length}:${top.name}${top.name === 'panel' ? `:${top.target}` : ''}` : tab;
  return (
    <View style={{ flex: 1, backgroundColor: look.page }}>
      <View style={{ flex: 1 }}>
        <FadeIn deps={screenKey} fromRight={Boolean(top)}>{content}</FadeIn>
      </View>
      {props.banner}
      <BottomNav active={tab} onChange={changeTab}
        badges={{ painel: dashboard?.notificacoes_por_resolver ?? 0, historico: dashboard?.vistos_por_confirmar ?? 0 }} />
    </View>
  );
}

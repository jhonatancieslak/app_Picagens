// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Modo colaborador da app Picagens (telemóvel pessoal, vertical), protótipo v6 aprovado (doc 49): abertura com o
// logótipo, entrada (código da empresa + NIF + PIN, ou link do email), separadores Hoje / Registos / Pedidos /
// Documentos e Perfil pelo avatar. Sessão de 180 dias renovada a cada abertura; 401 → sai.
// 2.3.0 (doc 49 §14): notificações (registo ao entrar, tocar abre o ecrã), caixa de Mensagens pelo sino, foto de perfil.
// 2.4.0 (doc 62): 5.º separador Equipa só para chefes de equipa (PIN pedido de novo a cada 12 h, prova só em memória).
// 2.5.0 (canvas 26/28): «Ver o meu PIN» em Hoje (ecrã por cima) e «Esqueci o PIN» na entrada.
// Novo layout (11/12, canvas «App Picagens — novo layout», doc 278): entrada em LoginFlow e moldura em v2/AppShell
// (Início, Painel, Histórico). Aqui fica só a sessão, as notificações, a fila de picagens e as picagens recusadas.
import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { QUEUE_RETRY_MS } from '../config';
import { ApiError, appVersion } from '../http';
import { UpdateRequiredScreen } from '../kiosk/screens/InfoScreens';
import { fonts } from '../theme';
import { DEFAULT_UPDATE_URL, isNewer } from '../update';
import { Dashboard, Me, Session, employeeApi } from './api';
import { onPushReceived, registerForPush, unregisterPush } from './push';
import { RefusedPunch, flushEmployeeQueue, markRefusedPunchSeen, pendingEmployeePunches, refusedEmployeePunches } from './queue';
import { LocationIntroScreen } from './screens/LocationIntroScreen';
import { TermosScreen } from './screens/TermosScreen';
import { parseActivationLink } from './screens/LoginScreen';
import { clearSession, getCachedDashboard, getCachedMe, getEmployeeToken, saveCachedDashboard, saveSession } from './storage';
import { AvatarPhoto, useToast } from './ui';
import { AppShell } from './v2/AppShell';
import { LoginFlow, Splash } from './v2/LoginFlow';
import { look, navSpace } from './v2/look';
import { logoutBlockedText } from './v2/rules';

const SPLASH_MS = 1300;

const sessionToMe = ({ token: _token, validade_dias: _days, ...me }: Session & { ok?: boolean }): Me => me;

export function EmployeeApp({ onKiosk }: { onKiosk: () => void }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [splash, setSplash] = useState(true);
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [me, setMe] = useState<Me | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [refused, setRefused] = useState<RefusedPunch[]>([]);
  const [updateRequired, setUpdateRequired] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [locationIntro, setLocationIntro] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [shellKey, setShellKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  const myId = me?.colaborador.id ?? null;
  // Em ref para `syncQueue` ficar estável (o arranque depende dela e não deve correr de novo quando a pessoa muda).
  const myIdRef = useRef(myId);
  myIdRef.current = myId;

  /** Fila e recusadas lidas do aparelho (as recusadas nunca se apagam, ficam visíveis ao colaborador). */
  const syncQueue = useCallback(() => {
    setPending(pendingEmployeePunches(myIdRef.current));
    setRefused(refusedEmployeePunches());
  }, []);

  useEffect(() => { syncQueue(); }, [myId, syncQueue]);

  /** Fecha a sessão. A fila de picagens NUNCA se apaga aqui (decisão do Jhonatan, 11/12): se a sessão caiu (401), as
   *  picagens ficam no telemóvel e enviam-se quando a mesma pessoa voltar a entrar. */
  const logout = useCallback(async () => {
    if (token) await unregisterPush(token);
    await clearSession();
    setMe(null);
    setDashboard(null);
    setShellKey((key) => key + 1);
    setToken(null);
  }, [token]);

  /** 401 = sessão revogada no painel; 426 = versão antiga. Devolve true se o erro foi tratado. */
  const onAuthError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401 && error.data.pin_necessario !== true) {
      logout();
      return true;
    }
    if (error instanceof ApiError && error.status === 426) {
      setUpdateRequired(true);
      return true;
    }
    return false;
  }, [logout]);

  const startSession = useCallback(async (session: Session) => {
    const profileData = sessionToMe(session);
    await saveSession(session.token, profileData);
    setMe(profileData);
    setToken(session.token);
    // Android ainda não perguntou pela localização: explicar antes (doc 49 §11).
    const permission = await Location.getForegroundPermissionsAsync();
    setLocationIntro(permission.status === Location.PermissionStatus.UNDETERMINED);
  }, []);

  const refreshDashboard = useCallback(async () => {
    if (!token) return;
    try {
      const fresh = await employeeApi.dashboard(token);
      setDashboard(fresh);
      saveCachedDashboard(fresh);
    } catch (error) {
      onAuthError(error);
    }
    syncQueue();
  }, [token, onAuthError, syncQueue]);

  const sendQueue = useCallback(async () => {
    if (!token || !pendingEmployeePunches(myId)) return;
    const result = await flushEmployeeQueue(token, myId);
    syncQueue();
    if (result.sent || result.refused.length) refreshDashboard();
  }, [token, myId, refreshDashboard, syncQueue]);

  /** «Terminar sessão» pedido pela pessoa: com picagens por enviar fica bloqueado (decisão do Jhonatan, 11/12). Antes
   *  de decidir tenta enviá-las, se houver rede; só com a fila vazia pergunta se quer mesmo sair. */
  const requestLogout = useCallback(async () => {
    if (online && pendingEmployeePunches(myId)) await sendQueue();
    const blocked = logoutBlockedText(pendingEmployeePunches(myId));
    syncQueue();
    if (blocked) {
      Alert.alert('Ainda não pode terminar sessão', blocked, [{ text: 'Entendi' }]);
      return;
    }
    Alert.alert('Terminar sessão?', 'Vai ter de entrar de novo com o código da empresa, o NIF e o PIN.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Terminar sessão', style: 'destructive', onPress: logout },
    ]);
  }, [online, myId, sendQueue, syncQueue, logout]);

  // Arranque: sessão guardada; depois renova o token (quem usa a app nunca volta a ter de entrar).
  useEffect(() => {
    (async () => {
      const [savedToken, cachedMe] = await Promise.all([getEmployeeToken(), getCachedMe()]);
      setMe(cachedMe);
      setDashboard((current) => current ?? getCachedDashboard());
      syncQueue();
      setToken(savedToken && cachedMe ? savedToken : null);
      if (savedToken && cachedMe) {
        employeeApi.renew(savedToken).then(startSession).catch(onAuthError);
      }
    })();
  }, [startSession, onAuthError, syncQueue]);

  // Notificações: regista este telemóvel quando há sessão (pede autorização uma vez).
  useEffect(() => {
    if (token) registerForPush(token);
  }, [token]);

  useEffect(() => onPushReceived(() => { refreshDashboard(); }), [refreshDashboard]);

  const changeMe = useCallback(async (next: Me) => {
    setMe(next);
    if (token) await saveSession(token, next);
  }, [token]);

  // Link de ativação aberto a partir do email (com a app fechada ou aberta).
  useEffect(() => {
    Linking.getInitialURL().then((url) => url && parseActivationLink(url) && setLink(url));
    const subscription = Linking.addEventListener('url', ({ url }) => parseActivationLink(url) && setLink(url));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    refreshDashboard();
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && refreshDashboard());
    return () => subscription.remove();
  }, [refreshDashboard]);

  // Foto de perfil em base64 (data URI), pedida com a sessão sempre que muda de versão.
  const photoVersion = me?.colaborador.foto_versao ?? null;
  useEffect(() => {
    if (!token || !photoVersion) {
      setPhotoUri(null);
      return;
    }
    let active = true;
    employeeApi.profilePhoto(token, photoVersion)
      .then(({ foto }) => { if (active) setPhotoUri(foto); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [token, photoVersion]);

  useEffect(() => NetInfo.addEventListener((state) => setOnline(Boolean(state.isConnected && state.isInternetReachable !== false))), []);

  useEffect(() => {
    if (!online || !token) return;
    sendQueue();
    const timer = setInterval(sendQueue, QUEUE_RETRY_MS);
    return () => clearInterval(timer);
  }, [online, token, sendQueue]);

  const onRefusedSeen = useCallback((id: string) => {
    markRefusedPunchSeen(id);
    syncQueue();
  }, [syncQueue]);

  if (splash || token === undefined) return <><StatusBar style="dark" /><Splash /></>;

  if (updateRequired) return <View style={{ flex: 1, backgroundColor: look.page }}><UpdateRequiredScreen url={me?.url_atualizacao} /></View>;

  if (!token || !me) {
    return (
      <>
        <StatusBar style="dark" />
        <LoginFlow link={link} onSession={startSession} onKiosk={onKiosk} />
      </>
    );
  }

  if (me.termos_pendentes) {
    return (
      <>
        <StatusBar style="dark" />
        <TermosScreen token={token} onAuthError={onAuthError} onDone={() => setMe((m) => (m ? { ...m, termos_pendentes: false } : m))} />
      </>
    );
  }

  if (locationIntro) {
    return (
      <>
        <StatusBar style="dark" />
        <LocationIntroScreen
          company={me.empresa.nome}
          onDone={(granted) => {
            setLocationIntro(false);
            toast.show({ tone: 'ok', title: 'Tudo pronto', text: granted ? 'Sessão guardada. A app abre logo no Início.' : 'Pode ligar a localização mais tarde no Início.' });
          }}
        />
      </>
    );
  }

  const photo: AvatarPhoto | null = me.colaborador.foto_versao && photoUri ? { uri: photoUri } : null;
  const banner = isNewer(me.versao_atual) ? (
    <Pressable
      accessibilityRole="button"
      onPress={() => Linking.openURL(me.url_atualizacao || DEFAULT_UPDATE_URL)}
      style={{ position: 'absolute', left: 16, right: 16, bottom: navSpace(insets.bottom) + 8, zIndex: 20, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: look.infoSoft, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: look.infoInk }}>Nova versão disponível · {me.versao_atual}</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 12.5, color: look.infoInk }}>Toque para atualizar. A sessão mantém-se.</Text>
      </View>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: look.infoInk }}>Atualizar ›</Text>
    </Pressable>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: look.page }}>
      <StatusBar style="dark" />
      {toast.node}
      <AppShell
        key={shellKey}
        token={token}
        me={me}
        dashboard={dashboard}
        online={online}
        pending={pending}
        refused={refused}
        photo={photo}
        version={appVersion}
        onRefusedSeen={onRefusedSeen}
        onRefresh={refreshDashboard}
        onQueued={syncQueue}
        onMeChange={changeMe}
        onSession={startSession}
        onLogout={requestLogout}
        onAccountDeleted={logout}
        onAuthError={onAuthError}
        banner={banner}
      />
    </View>
  );
}

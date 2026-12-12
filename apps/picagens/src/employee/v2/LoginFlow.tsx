// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Entrada do colaborador no novo layout (canvas A–I, 11/12). Usa SÓ o fluxo de PIN que já existe no servidor (sem
// autenticação nova): código da empresa (6 números) → NIF + PIN → entrou; «Esqueci o PIN» = código de 6 números no email
// da ficha → PIN novo mostrado uma vez → entra; «Recebi um link por email» = link de ativação. Diferenças ao canvas no doc 278 §6.
import * as Application from 'expo-application';
import { ReactNode, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabletIcon } from '../../components/icons';
import { ApiError, NetworkError } from '../../http';
import { fonts } from '../../theme';
import { Company, Session, employeeApi } from '../api';
import { PinShown } from '../screens/PinScreen';
import { parseActivationLink } from '../screens/LoginScreen';
import { getLastCompanyCode, saveKeepSession, saveLastCompanyCode } from '../storage';
import { AppButton, BackHeader, CodeCells, ErrorLine, FieldBox, InfoBox, KeyPad, Muted, ResultHero, TextField, applyKey } from './kit';
import { look, shape } from './look';

const COMPANY_CODE_LENGTH = 6;
const NIF_LENGTH = 9;
const PIN_LENGTH = 4;
const EMAIL_CODE_LENGTH = 6;
/** Logótipo oficial da Picagens (app/static/img/logo-color-default.png do servidor), 800×230. */
const LOGO = require('../../../assets/logo-picagens-oficial.png');
const LOGO_RATIO = 230 / 800;

const groupNif = (nif: string) => nif.replace(/(\d{3})(?=\d)/g, '$1 ');
const errorMessage = (error: unknown) => (error instanceof NetworkError ? 'Sem ligação à internet. Tente de novo.' : error instanceof ApiError ? error.message : 'Não foi possível entrar. Tente de novo.');

export function OfficialLogo({ width }: { width: number }) {
  return <Image source={LOGO} style={{ width, height: width * LOGO_RATIO }} resizeMode="contain" accessibilityLabel="Picagens" />;
}

/** A · Início (abertura): fundo claro, logótipo oficial, «A abrir…» e a versão. */
export function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: look.page, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 32 }}>
      <OfficialLogo width={280} />
      <Text style={{ fontFamily: fonts.body, fontSize: 14, color: look.ink3 }}>A abrir…</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: look.muted, marginTop: 20 }}>Versão {Application.nativeApplicationVersion} · build {Application.nativeBuildVersion}</Text>
    </View>
  );
}

type Step = 'entrar' | 'codigo' | 'dados' | 'esqueci' | 'email' | 'novoPin' | 'erro' | 'sucesso' | 'link' | 'quiosque';

export function LoginFlow({ link, onSession, onKiosk }: { link: string | null; onSession: (session: Session) => void; onKiosk: () => void }) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('entrar');
  const [code, setCode] = useState('');
  const [company, setCompany] = useState<Company | null>(null);
  const [nif, setNif] = useState('');
  const [pin, setPin] = useState('');
  const [field, setField] = useState<'nif' | 'pin'>('nif');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failure, setFailure] = useState<{ title: string; text: string } | null>(null);
  const [pasted, setPasted] = useState('');
  const [forgot, setForgot] = useState<{ token: string; message: string } | null>(null);
  const [emailCode, setEmailCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [session, setSession] = useState<Session | null>(null);

  const go = (next: Step) => { setStep(next); setError(''); };

  async function run<T>(action: () => Promise<T>, then: (result: T) => void | Promise<void>, onFail?: (exc: unknown) => void) {
    setBusy(true);
    setError('');
    try {
      await then(await action());
    } catch (exc) {
      if (onFail) onFail(exc); else setError(errorMessage(exc));
    } finally {
      setBusy(false);
    }
  }

  // Link aberto a partir do email: entra logo.
  useEffect(() => {
    if (link) { go('link'); activate(link); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link]);

  /** Mostra «Bem-vindo» antes de entrar (canvas I). */
  function welcome(next: Session) {
    setSession(next);
    go('sucesso');
  }

  /** «Ir para o início»: o canvas novo não tem «Manter sessão», por isso fica sempre ligada (doc 278 §6). */
  async function finish(next: Session) {
    await saveKeepSession(true);
    if (company) await saveLastCompanyCode(company.codigo);
    onSession(next);
  }

  function activate(text: string) {
    const parsed = parseActivationLink(text);
    if (!parsed) { setError('Isto não parece o link de acesso. Copie o link completo do email da sua empresa.'); return; }
    run(() => employeeApi.activate(parsed.company, parsed.token), welcome);
  }

  async function startCode() {
    const saved = await getLastCompanyCode();
    setCode(saved ?? '');
    go('codigo');
  }

  const findCompany = (value: string) => run(() => employeeApi.company(value), (found) => {
    setCompany(found);
    setNif('');
    setPin('');
    setField('nif');
    go('dados');
  }, (exc) => { setError(errorMessage(exc)); setCode(''); });

  const enter = () => run(() => employeeApi.login(company!.codigo, nif, pin), welcome, (exc) => {
    setPin('');
    setField('pin');
    if (exc instanceof ApiError) {
      setFailure({ title: exc.status === 401 ? 'PIN incorreto' : 'Não foi possível entrar', text: exc.message });
      go('erro');
    } else setError(errorMessage(exc));
  });

  const requestPinCode = () => run(() => employeeApi.pinRequestCode(company!.codigo, nif), (result) => {
    setForgot({ token: result.token, message: `${result.mensagem} O código vale ${result.validade_minutos} minutos.` });
    setEmailCode('');
    go('email');
  });

  // Com o limite de acessos do plano o servidor responde 403 mas já criou o PIN (vem em data.pin): mostra-se na mesma.
  async function confirmPinCode(value: string) {
    if (!forgot) return;
    setBusy(true);
    setError('');
    try {
      const { pin: created, ...fresh } = await employeeApi.pinConfirm(company!.codigo, forgot.token, value);
      setNewPin(created);
      setSession(fresh);
      go('novoPin');
    } catch (exc) {
      const created = exc instanceof ApiError && typeof exc.data.pin === 'string' ? exc.data.pin : '';
      if (created) { setNewPin(created); setSession(null); setStep('novoPin'); setError(errorMessage(exc)); }
      else { setError(errorMessage(exc)); setEmailCode(''); }
    } finally {
      setBusy(false);
    }
  }

  function codeKey(key: string) {
    if (busy) return;
    const next = applyKey(code, key, COMPANY_CODE_LENGTH);
    setCode(next);
    setError('');
    if (next.length === COMPANY_CODE_LENGTH && key !== '⌫') setTimeout(() => findCompany(next), 250);
  }

  function dataKey(key: string) {
    setError('');
    if (step === 'esqueci') { setNif(applyKey(nif, key, NIF_LENGTH)); return; }
    if (field === 'nif') {
      const next = applyKey(nif, key, NIF_LENGTH);
      setNif(next);
      if (next.length === NIF_LENGTH && key !== '⌫') setField('pin');
    } else setPin(applyKey(pin, key, PIN_LENGTH));
  }

  function emailKey(key: string) {
    if (busy) return;
    const next = applyKey(emailCode, key, EMAIL_CODE_LENGTH);
    setEmailCode(next);
    setError('');
    if (next.length === EMAIL_CODE_LENGTH && key !== '⌫') setTimeout(() => confirmPinCode(next), 250);
  }

  const hint = <Muted center>Não sabe o código? Peça-o ao encarregado ou veja no cartaz da obra.</Muted>;

  if (step === 'entrar') {
    return (
      <View style={{ flex: 1 }}>
      <Frame footer={<>
        <AppButton title="Entrar com o código da empresa" onPress={startCode} />
        <AppButton variant="secondary" title="Recebi um link por email" onPress={() => go('link')} />
        {hint}
      </>}>
        <KioskCorner onPress={() => go('quiosque')} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 12 }}>
          <OfficialLogo width={240} />
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 24, color: look.ink, textAlign: 'center' }}>Picar o ponto, sem papéis.</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: look.ink2, textAlign: 'center' }}>Entre com o código da sua empresa, o seu NIF e o seu PIN. Só precisa de fazer isto uma vez.</Text>
        </View>
      </Frame>
      {/* Rodapé discreto: logo Cieslak pequena e, por baixo, a versão e o build (12/12). */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 2, alignItems: 'center', gap: 2 }}>
        <Image source={require('../../../assets/logo-cieslak.png')} style={{ height: 12, width: 12 * (297 / 86), opacity: 0.45 }}
          resizeMode="contain" accessibilityLabel="Desenvolvido por Cieslak Sistemas" />
        <Text style={{ fontFamily: fonts.body, fontSize: 10.5, color: look.ink3 }}>
          Versão {Application.nativeApplicationVersion} · build {Application.nativeBuildVersion}
        </Text>
      </View>
      </View>
    );
  }

  if (step === 'codigo') {
    return (
      <Frame title="Código da empresa" subtitle="1 de 3" onBack={() => go('entrar')}
        footer={<AppButton title="Continuar" busy={busy} disabled={code.length !== COMPANY_CODE_LENGTH} onPress={() => findCompany(code)} />}>
        <View style={{ gap: 18, alignItems: 'center', paddingTop: 8 }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 14, color: look.ink2, textAlign: 'center' }}>São 6 números. Cada empresa tem o seu.</Text>
          <CodeCells value={code} length={COMPANY_CODE_LENGTH} />
          {busy ? <Muted center>A procurar a empresa…</Muted> : error ? <ErrorLine>{error}</ErrorLine> : hint}
        </View>
        <View style={{ paddingTop: 16 }}><KeyPad onKey={codeKey} /></View>
      </Frame>
    );
  }

  if (step === 'dados' && company) {
    return (
      <Frame title="Os seus dados" subtitle="2 de 3" onBack={() => { setCode(''); go('codigo'); }}
        footer={<AppButton title={busy ? 'A entrar…' : 'Entrar'} busy={busy} disabled={nif.length !== NIF_LENGTH || pin.length !== PIN_LENGTH} onPress={enter} />}>
        <View style={{ gap: 12 }}>
          <View style={{ backgroundColor: look.greenSoft, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: look.greenInk }}>Empresa encontrada · código {company.codigo.slice(0, 3)} {company.codigo.slice(3)} · {company.nome}</Text>
          </View>
          <FieldBox label="O seu NIF" value={groupNif(nif)} placeholder="9 números" active={field === 'nif'} onPress={() => setField('nif')} />
          <FieldBox label="O seu PIN" value={'•'.repeat(pin.length)} placeholder="4 números" active={field === 'pin'} onPress={() => setField('pin')} />
          <View accessibilityLabel={`${pin.length} de ${PIN_LENGTH} números do PIN`} style={{ flexDirection: 'row', gap: 14, justifyContent: 'center', marginTop: 6 }}>
            {Array.from({ length: PIN_LENGTH }, (_, index) => (
              <View key={index} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: index < pin.length ? look.navy : 'transparent', borderWidth: 2, borderColor: look.navy }} />
            ))}
          </View>
          <ErrorLine>{error}</ErrorLine>
          <AppButton variant="link" title="Esqueci o PIN" onPress={() => go('esqueci')} />
          <KeyPad onKey={dataKey} />
        </View>
      </Frame>
    );
  }

  if (step === 'esqueci' && company) {
    return (
      <Frame title="Esqueci o PIN" subtitle="Pedir um novo PIN" onBack={() => go('dados')}
        footer={<AppButton title={busy ? 'A enviar…' : 'Enviar código'} busy={busy} disabled={nif.length !== NIF_LENGTH} onPress={requestPinCode} />}>
        <View style={{ gap: 12 }}>
          <FieldBox label="O seu NIF" value={groupNif(nif)} placeholder="9 números" active />
          <Muted>Enviamos um código de 6 números para o email que a empresa tem registado para si. Também serve para o primeiro acesso.</Muted>
          <ErrorLine>{error}</ErrorLine>
          <KeyPad onKey={dataKey} />
        </View>
      </Frame>
    );
  }

  if (step === 'email' && company && forgot) {
    return (
      <Frame title="Verifique o seu email" subtitle="Código de 6 números enviado por email" onBack={() => go('esqueci')}
        footer={<>
          <AppButton title="Confirmar" busy={busy} disabled={emailCode.length !== EMAIL_CODE_LENGTH} onPress={() => confirmPinCode(emailCode)} />
          <AppButton variant="secondary" title="Reenviar código" onPress={requestPinCode} />
          <AppButton variant="link" title="Voltar ao início" onPress={() => go('entrar')} />
        </>}>
        <View style={{ gap: 14 }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: look.ink2 }}>{forgot.message}</Text>
          <CodeCells value={emailCode} length={EMAIL_CODE_LENGTH} />
          {busy ? <Muted center>A confirmar…</Muted> : <ErrorLine>{error}</ErrorLine>}
          <KeyPad onKey={emailKey} />
        </View>
      </Frame>
    );
  }

  if (step === 'novoPin') {
    return (
      <Frame title="O seu PIN novo" footer={<AppButton title={session ? 'Já anotei, entrar' : 'Já anotei'} onPress={() => {
        if (session) { go('sucesso'); return; }
        setPin('');
        setField('pin');
        go('dados');
      }} />}>
        <View style={{ gap: 12 }}>
          <PinShown pin={newPin} text="Anote-o agora: por segurança não volta a ser mostrado. Serve para entrar noutro telemóvel e para picar no tablet da empresa." />
          <InfoBox tone="warn" text="O PIN anterior deixou de funcionar." />
          <ErrorLine>{error}</ErrorLine>
        </View>
      </Frame>
    );
  }

  if (step === 'erro') {
    return (
      <Frame title="Entrar" onBack={() => go('dados')}
        footer={<>
          <AppButton title="Tentar de novo" onPress={() => go('dados')} />
          <AppButton variant="secondary" title="Esqueci o PIN" onPress={() => go('esqueci')} />
        </>}>
        <ResultHero tone="warn" title={failure?.title ?? 'PIN incorreto'} text={failure?.text ?? 'O NIF ou o PIN não conferem.'} />
      </Frame>
    );
  }

  if (step === 'sucesso' && session) {
    return (
      <Frame title="Entrar" footer={<AppButton title="Ir para o início" onPress={() => finish(session)} />}>
        <ResultHero tone="ok" title={`Bem-vindo, ${session.colaborador.nome.split(/\s+/)[0]}`} text={`Entrou em ${session.empresa.nome}. Já pode picar o ponto.`} />
      </Frame>
    );
  }

  if (step === 'quiosque') {
    return (
      <Frame title="Quiosque" onBack={() => go('entrar')}
        footer={<>
          <AppButton title="Configurar como quiosque" onPress={onKiosk} />
          <AppButton variant="secondary" title="Sou colaborador" onPress={() => go('entrar')} />
        </>}>
        <View style={{ gap: 12 }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 20, color: look.ink }}>Usar como quiosque?</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: look.ink2 }}>Para o tablet da empresa, fixo na entrada da obra. Todos os colaboradores picam aqui só com o PIN.</Text>
          <InfoBox title="Vai precisar de" text={'• A chave de ativação que o gestor gera no painel (ou o QR)\n• Wi-Fi ou dados móveis\n• A app passa a horizontal e pede a câmara'} />
        </View>
      </Frame>
    );
  }

  // Link do email (também é o passo a que se volta se faltar a empresa).
  return (
    <Frame title="Link do email" onBack={() => go('entrar')}
      footer={<>
        <AppButton title={busy ? 'A entrar…' : 'Entrar'} busy={busy} disabled={!pasted.trim() && !link} onPress={() => activate(pasted || link || '')} />
        <AppButton variant="link" title="Entrar com o código da empresa" onPress={startCode} />
      </>}>
      <View style={{ gap: 12 }}>
        <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: look.ink2 }}>Abra neste telemóvel o email da sua empresa e toque em «Ativar o meu acesso»: a app abre e entra sozinha. Se abrir o navegador, copie o link e cole-o aqui.</Text>
        <TextField label="Link de acesso" value={pasted} onChangeText={setPasted} placeholder="https://picagens.pt/app/colaborador/…" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <ErrorLine>{error}</ErrorLine>
      </View>
    </Frame>
  );
}

/** Moldura da entrada: sem barra de baixo; botões fixos a 28 px do fundo (canvas B–I). */
function Frame({ title, subtitle, onBack, footer, children }: { title?: string; subtitle?: string; onBack?: () => void; footer: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(120);
  return (
    <View style={{ flex: 1, backgroundColor: look.page }}>
      {title ? <BackHeader title={title} subtitle={subtitle} onBack={onBack} /> : null}
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingTop: title ? 8 : insets.top + 16, paddingBottom: footerHeight + insets.bottom + 40 }}>
        {children}
      </ScrollView>
      <View onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)} style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 28, gap: 10 }}>{footer}</View>
    </View>
  );
}

/** «Quiosque» no canto (fora do canvas novo, mas é a única entrada para o modo quiosque: doc 278 §6). */
function KioskCorner({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Quiosque" onPress={onPress} hitSlop={10}
      style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: shape.pill, borderWidth: 1, borderColor: look.border, backgroundColor: look.card }}>
      <TabletIcon size={16} color={look.ink2} />
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: look.ink2 }}>Quiosque</Text>
    </Pressable>
  );
}

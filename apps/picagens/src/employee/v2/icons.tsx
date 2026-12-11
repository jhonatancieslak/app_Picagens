// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Ícones do novo layout (canvas «App Picagens — novo layout»): traço de 1,9 px como a barra de baixo do canvas.
// Relógios do Início (regra do Jhonatan, 11/12): entrada azul com seta amarela, saída azul com seta vermelha, total verde.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { look } from './look';

export interface IconProps {
  size: number;
  color: string;
}

const Stroke = ({ size, color, children }: IconProps & { children: React.ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
    {children}
  </Svg>
);

// ── Barra de baixo ──
export const HomeIcon = (p: IconProps) => <Stroke {...p}><Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></Stroke>;
export const GridIcon = (p: IconProps) => (
  <Stroke {...p}>
    <Rect x={3} y={3} width={7} height={7} rx={1.5} /><Rect x={14} y={3} width={7} height={7} rx={1.5} />
    <Rect x={3} y={14} width={7} height={7} rx={1.5} /><Rect x={14} y={14} width={7} height={7} rx={1.5} />
  </Stroke>
);
export const CalendarIcon = (p: IconProps) => <Stroke {...p}><Rect x={3} y={5} width={18} height={16} rx={2} /><Path d="M3 10h18M8 3v4M16 3v4" /></Stroke>;

// ── Relógios do Início ──
const ClockBase = ({ size, face, arrow, arrowPath }: { size: number; face: string; arrow?: string; arrowPath?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 28 28" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <Circle cx={12} cy={14} r={9.5} stroke={face} strokeWidth={2} />
    <Path d="M12 9v5l3 2" stroke={face} strokeWidth={2} />
    {arrow && arrowPath ? <Path d={arrowPath} stroke={arrow} strokeWidth={2.6} /> : null}
  </Svg>
);
/** Entrada: relógio azul, seta amarela a entrar. */
export const ClockInIcon = ({ size }: { size: number }) => <ClockBase size={size} face={look.blue} arrow={look.confirmYellow} arrowPath="M19 20h7M23 17l3 3-3 3" />;
/** Saída: relógio azul, seta vermelha a sair. */
export const ClockOutIcon = ({ size }: { size: number }) => <ClockBase size={size} face={look.blue} arrow={look.red} arrowPath="M26 20h-7M22 17l-3 3 3 3" />;
/** Total de horas: relógio verde. */
export const ClockTotalIcon = ({ size }: { size: number }) => <ClockBase size={size} face={look.green} />;

/** Toque do botão de picar (mão a tocar), sempre azul-escuro: nada vermelho no botão (regra de 11/12). */
export const TouchIcon = (p: IconProps) => (
  <Stroke {...p}>
    <Path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11M12 10.5V9a1.5 1.5 0 0 1 3 0v2M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.6-2.2L4 15.6a1.6 1.6 0 0 1 2.4-2.1L9 16" />
  </Stroke>
);

export const ChevronLeft = (p: IconProps) => <Stroke {...p}><Path d="M15 6l-6 6 6 6" /></Stroke>;
export const ChevronRight = (p: IconProps) => <Stroke {...p}><Path d="M9 6l6 6-6 6" /></Stroke>;
export const ArrowRight = (p: IconProps) => <Stroke {...p}><Path d="M5 12h14M13 6l6 6-6 6" /></Stroke>;
export const CheckMark = (p: IconProps) => <Stroke {...p}><Path d="M5 12.5l4.5 4.5L19 7.5" /></Stroke>;
export const CrossMark = (p: IconProps) => <Stroke {...p}><Path d="M6 6l12 12M18 6L6 18" /></Stroke>;
export const AlertIcon = (p: IconProps) => <Stroke {...p}><Path d="M12 3l10 18H2z" /><Path d="M12 10v5M12 18h.01" /></Stroke>;
export const LockIcon = (p: IconProps) => <Stroke {...p}><Rect x={5} y={11} width={14} height={10} rx={2} /><Path d="M8 11V8a4 4 0 0 1 8 0v3" /></Stroke>;
export const MailIcon = (p: IconProps) => <Stroke {...p}><Rect x={3} y={5} width={18} height={14} rx={2} /><Path d="M3 7l9 6 9-6" /></Stroke>;

// ── Cartões do Painel ──
export const UserIcon = (p: IconProps) => <Stroke {...p}><Circle cx={12} cy={8} r={4} /><Path d="M4 21a8 8 0 0 1 16 0" /></Stroke>;
export const FolderIcon = (p: IconProps) => <Stroke {...p}><Path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></Stroke>;
export const SunIcon = (p: IconProps) => <Stroke {...p}><Circle cx={12} cy={12} r={4} /><Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Stroke>;
export const CalendarOffIcon = (p: IconProps) => <Stroke {...p}><Rect x={3} y={5} width={18} height={16} rx={2} /><Path d="M3 10h18M8 3v4M16 3v4M10 13l4 4M14 13l-4 4" /></Stroke>;
export const MedicalIcon = (p: IconProps) => <Stroke {...p}><Rect x={3} y={6} width={18} height={14} rx={2} /><Path d="M9 6V4h6v2M12 10v6M9 13h6" /></Stroke>;
export const PenClockIcon = (p: IconProps) => <Stroke {...p}><Circle cx={10} cy={12} r={7} /><Path d="M10 8v4l2 2M15 20l5-5 2 2-5 5h-2z" /></Stroke>;
export const ListIcon = (p: IconProps) => <Stroke {...p}><Path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01" /></Stroke>;
export const HistoryIcon = (p: IconProps) => <Stroke {...p}><Path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><Path d="M3 3v5h5M12 7v5l3 2" /></Stroke>;
export const SignIcon = (p: IconProps) => <Stroke {...p}><Path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><Path d="M14 3v6h6M8 17c1.5-2 2.5-2 3 0s1.5 1 2.5-.5" /></Stroke>;
export const ReceiptIcon = (p: IconProps) => <Stroke {...p}><Path d="M6 2h12v20l-3-2-3 2-3-2-3 2z" /><Path d="M9 7h6M9 11h6M9 15h4" /></Stroke>;
export const ContractIcon = (p: IconProps) => <Stroke {...p}><Path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><Path d="M14 3v6h6M8 13h8M8 17h5" /></Stroke>;
export const ChatIcon = (p: IconProps) => <Stroke {...p}><Path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></Stroke>;
export const ChartIcon = (p: IconProps) => <Stroke {...p}><Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Stroke>;
export const TeamIcon = (p: IconProps) => <Stroke {...p}><Circle cx={9} cy={8} r={3.5} /><Path d="M2 20a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a7 7 0 0 1 4 6.5" /></Stroke>;
export const InfoIcon = (p: IconProps) => <Stroke {...p}><Circle cx={12} cy={12} r={9} /><Path d="M12 11v6M12 7.5h.01" /></Stroke>;
export const ApproveIcon = (p: IconProps) => <Stroke {...p}><Rect x={3} y={3} width={18} height={18} rx={3} /><Path d="M8 12.5l3 3 5-6" /></Stroke>;
export const MapGridIcon = (p: IconProps) => <Stroke {...p}><Rect x={3} y={4} width={18} height={17} rx={2} /><Path d="M3 9h18M9 9v12M15 9v12M3 15h18" /></Stroke>;
export const AbsenceTeamIcon = (p: IconProps) => <Stroke {...p}><Rect x={3} y={5} width={18} height={16} rx={2} /><Path d="M3 10h18M8 3v4M16 3v4" /><Circle cx={12} cy={14.5} r={1.8} /><Path d="M9 19a3 3 0 0 1 6 0" /></Stroke>;
export const TeamGearIcon = (p: IconProps) => <Stroke {...p}><Circle cx={9} cy={8} r={3.5} /><Path d="M2 20a7 7 0 0 1 11-5.7" /><Circle cx={18} cy={17} r={2.5} /><Path d="M18 12.5v2M18 19.5v2M13.5 17h2M20.5 17h2" /></Stroke>;

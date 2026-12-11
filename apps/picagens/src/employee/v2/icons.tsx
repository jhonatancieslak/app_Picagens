// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Ícones do novo layout (canvas «App Picagens — novo layout»): traço de 1,9 px como a barra de baixo do canvas.
// Relógios do Início (regra do Jhonatan, 11/12): saída azul com seta vermelha, total verde.
// Entrada: seta branca dentro de disco azul (pedido do Jhonatan, 11/12); botão de picar: mão a tocar vermelha (ícone da pasta «icones»).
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
/** Saída: relógio azul, seta vermelha a sair. */
export const ClockOutIcon = ({ size }: { size: number }) => <ClockBase size={size} face={look.blue} arrow={look.red} arrowPath="M26 20h-7M22 17l-3 3 3 3" />;
/** Total de horas: relógio verde. */
export const ClockTotalIcon = ({ size }: { size: number }) => <ClockBase size={size} face={look.green} />;

/** Mão a tocar do botão de picar (pedido do Jhonatan, 11/12). Caminhos do SVG da pasta «icones»; a cor é a do botão (azul-escuro), nunca vermelho. */
const HAND_TOUCH_PATHS = [
  "M14.6726 52.35C14.422 52.2536 14.1636 52.1739 13.923 52.0574C12.7349 51.4822 12.0605 50.545 11.9993 49.2131C11.9681 48.5159 11.9766 47.8172 11.9915 47.1186C12.0022 46.5818 11.7998 46.1886 11.3837 45.8421C10.0495 44.7315 8.66441 43.668 7.44518 42.4411C6.50657 41.4954 5.72132 40.3763 4.98859 39.2545C3.53602 37.0336 2.2102 34.7273 0.74899 32.512C-0.380599 30.7982 -0.0910004 29.2944 0.685783 28.2918C1.61389 27.0934 3.45061 26.6275 5.05824 27.1629C5.89179 27.4413 6.55063 27.9539 7.11373 28.6185C8.33415 30.057 9.56541 31.4885 10.8619 33.0036C10.8739 32.731 10.8882 32.5549 10.8882 32.3787C10.8895 25.8023 10.8867 19.2278 10.8911 12.6514C10.8924 10.6976 12.2076 9.08723 14.02 8.79034C16.4533 8.39195 18.4938 10.1275 18.5259 12.6507C18.5486 14.4222 18.5308 16.1944 18.5308 17.966C18.5308 18.1521 18.5308 18.338 18.5308 18.5935C19.4467 18.2698 20.3414 18.1499 21.2431 18.4239C22.1378 18.6957 22.8441 19.2361 23.3887 20.0469C24.3068 19.474 25.2859 19.212 26.353 19.4306C27.4038 19.6472 28.2184 20.2265 28.7686 21.0296C29.4837 20.8281 30.1368 20.529 30.8092 20.4751C32.9975 20.2997 34.8385 21.9499 34.8669 24.1964C34.9095 27.5846 34.8912 30.9771 34.7839 34.3639C34.7278 36.1418 34.1547 37.8358 33.4107 39.459C32.5671 41.2991 31.7136 43.1354 30.9214 44.9972C30.6885 45.544 30.5897 46.1686 30.5358 46.7678C30.4713 47.4778 30.5231 48.1978 30.5196 48.9121C30.5109 50.6304 29.595 51.8203 27.9437 52.2677C27.8796 52.2848 27.8207 52.3217 27.7597 52.35C23.3974 52.35 19.0351 52.35 14.6726 52.35ZM13.0601 24.256C13.0601 27.782 13.0601 31.3093 13.0594 34.8366C13.0594 35.244 13.065 35.6544 13.0494 36.062C13.0323 36.5178 12.7852 36.8332 12.3721 36.9965C11.9559 37.1626 11.5677 37.0746 11.2332 36.7777C11.1324 36.6869 11.0478 36.579 10.959 36.4753C9.12076 34.3252 7.29539 32.1655 5.43239 30.0383C5.1228 29.6849 4.68103 29.3809 4.24028 29.2231C3.5872 28.9887 2.89531 29.0784 2.41541 29.6477C1.92264 30.2329 2.25206 30.7838 2.593 31.3247C4.00524 33.574 5.41172 35.8263 6.80549 38.087C7.90814 39.8776 9.28055 41.4184 10.9385 42.7078C11.5968 43.222 12.245 43.7473 12.8938 44.2728C13.7432 44.9585 14.1592 45.8531 14.1607 46.9439C14.1607 47.5914 14.1571 48.239 14.1614 48.8865C14.1671 49.7314 14.5689 50.1717 15.3969 50.173C19.2984 50.1817 23.2 50.1817 27.1022 50.173C27.9066 50.1701 28.3234 49.7399 28.3412 48.9319C28.3561 48.2844 28.3666 47.6368 28.3405 46.9908C28.295 45.8746 28.5529 44.8396 29.0243 43.8312C29.8607 42.0432 30.6594 40.2399 31.4745 38.442C32.1568 36.9382 32.6232 35.3662 32.6523 33.7176C32.7093 30.5664 32.6901 27.4126 32.6752 24.2614C32.6737 23.9434 32.5432 23.587 32.369 23.3142C31.9857 22.7165 31.2352 22.4949 30.565 22.7094C29.9019 22.921 29.4361 23.5414 29.4254 24.3055C29.4076 25.5652 29.4232 26.8261 29.4161 28.0871C29.4147 28.3057 29.409 28.5371 29.3422 28.7417C29.1844 29.2216 28.6522 29.5169 28.1628 29.4317C27.6275 29.3393 27.2555 28.9004 27.2518 28.3013C27.2425 26.6499 27.2638 24.9969 27.2349 23.3438C27.2291 22.9861 27.1318 22.5926 26.9558 22.2846C26.6036 21.6667 25.8509 21.4154 25.178 21.5973C24.4956 21.7804 23.9886 22.4066 23.9815 23.1422C23.9672 24.7269 23.9766 26.3117 23.9759 27.8966C23.9759 28.0498 23.9815 28.2033 23.9723 28.3553C23.9334 28.9801 23.4845 29.4329 22.9024 29.4444C22.2968 29.4544 21.8147 28.997 21.8097 28.3396C21.7941 26.38 21.8041 24.4217 21.7991 22.462C21.7982 22.2248 21.7904 21.9835 21.7443 21.7505C21.5981 21.0179 20.9711 20.4867 20.2377 20.4519C19.5112 20.4172 18.807 20.8957 18.6047 21.5957C18.5357 21.8359 18.5328 22.1012 18.5328 22.3542C18.5272 24.2626 18.5321 26.1712 18.5279 28.0798C18.5265 28.9387 18.1041 29.4502 17.4195 29.4429C16.7359 29.4344 16.3375 28.9289 16.3318 28.0571C16.3311 27.9207 16.3318 27.7844 16.3318 27.648C16.3318 22.7587 16.3318 17.8682 16.3311 12.9783C16.3311 12.7746 16.336 12.5687 16.3177 12.3657C16.248 11.5918 15.6119 10.9746 14.8407 10.9243C13.7908 10.8546 13.063 11.5938 13.0614 12.7541C13.0574 16.5878 13.0601 20.4218 13.0601 24.256Z",
  "M15.7971 0.000168069C16.7245 0.204701 17.6745 0.337386 18.5748 0.625629C24.5285 2.532 28.1607 8.609 27.044 14.7402C27.0108 14.9241 26.9773 15.1102 26.9234 15.2882C26.748 15.8619 26.2396 16.1686 25.6587 16.062C25.1036 15.9612 24.733 15.455 24.8032 14.858C24.8564 14.4022 24.9721 13.9526 25.0084 13.4968C25.4466 7.89983 21.7543 3.20236 16.207 2.28646C10.6299 1.36547 5.06331 5.59304 4.43633 11.2078C4.0742 14.4469 4.98164 17.26 7.18693 19.657C7.72071 20.2377 7.75494 20.8732 7.27996 21.329C6.78871 21.8004 6.13613 21.7408 5.58168 21.1275C2.36033 17.5639 1.34716 13.4195 2.75076 8.85387C4.15029 4.30331 7.33469 1.48188 11.9569 0.310949C12.4795 0.178265 13.017 0.102351 13.5481 0C14.2978 0.000169455 15.0476 0.000168069 15.7971 0.000168069Z",
  "M22.8683 12.2018C22.8931 13.0355 22.603 13.5027 21.9965 13.6029C21.26 13.7244 20.7356 13.2365 20.7027 12.4029C20.6366 10.723 20.0225 9.27243 18.7685 8.15199C16.912 6.49421 14.757 6.05752 12.4558 7.00528C10.1666 7.94881 8.91368 9.74233 8.72965 12.2345C8.66644 13.0838 8.38464 13.5246 7.78731 13.6062C7.03052 13.7093 6.48589 13.1724 6.5286 12.3197C6.6684 9.49102 7.88254 7.22812 10.2661 5.69658C12.8974 4.00593 15.6843 3.89375 18.4752 5.29701C21.1055 6.6191 22.7839 9.32699 22.8683 12.2018Z",
];
const HAND_TOUCH_RATIO = 53 / 35;

export const HandTouchIcon = ({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size * HAND_TOUCH_RATIO} viewBox="0 0 35 53" fill="none">
    {HAND_TOUCH_PATHS.map((d) => (
      <Path key={d.slice(0, 24)} d={d} fill={color} fillRule="evenodd" clipRule="evenodd" />
    ))}
  </Svg>
);

/** Entrada: seta branca dentro de disco azul (a seta branca sozinha perde-se no cartão branco). */
export const EntryArrowIcon = ({ size }: { size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
    <Circle cx={14} cy={14} r={14} fill={look.blue} />
    <Path d="M6.71429 1L11 5.28571L6.71429 9.57143M11 5.28571L1 5.28571" stroke="#FFFFFF" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" transform="translate(8 8.5)" />
  </Svg>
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

// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Valores fixos da app Picagens (modos colaborador e quiosque). APIs no doc 43 §3 e §4 (repo picagens-saas-v2).

export const KIOSK_API_URL = 'https://picagens.pt/app/api/quiosque/v1';
export const EMPLOYEE_API_URL = 'https://picagens.pt/app/api/v1/mobile';
/** Link de ativação do email: https://picagens.pt/app/colaborador/<empresa>/ativar/<token> */
export const ACTIVATION_LINK_PATTERN = /\/colaborador\/([a-z0-9_-]+)\/ativar\/([^/?#\s]+)/i;

export const PIN_LENGTH = 4;
export const ADMIN_CODE_MAX_LENGTH = 8;
export const IDLE_TIMEOUT_SECONDS = 20;
export const CONFIRMATION_MS = 5000;
export const CONFIG_REFRESH_MS = 10 * 60 * 1000;
export const QUEUE_RETRY_MS = 60 * 1000;
export const ADMIN_SESSION_SECONDS = 15 * 60;
export const REQUEST_TIMEOUT_MS = 20 * 1000;
/** Picar e confirmar o local não podem ficar à espera numa rede lenta: passado este tempo a picagem vai para a fila
 * (o servidor não grava duas vezes graças à `chave` da picagem). */
export const PUNCH_TIMEOUT_MS = 6 * 1000;
/** Envios com foto em base64 (certificado de baixa): mais tempo em redes móveis lentas. */
export const UPLOAD_TIMEOUT_MS = 90 * 1000;
/** Certificado de baixa: lado maior e qualidade JPEG antes de enviar (legível, ~300-600 KB). */
export const SICK_LEAVE_PHOTO_MAX_PX = 1600;
export const SICK_LEAVE_JPEG_QUALITY = 0.7;
/** Prazo em que o servidor ainda aceita uma picagem feita sem rede (picagem_service.py). */
export const OFFLINE_MAX_HOURS = 48;
/** Botão de picar do Hoje: segundos para «Desfazer» antes de a picagem sair (doc 252; decidido 26/11). */
export const PUNCH_UNDO_SECONDS = 5;

/** Teste de rede do NetInfo contra o nosso servidor (por omissão testa a Google, que alguns routers/DNS bloqueiam e a app ficava «sem rede» no Wi-Fi). */
export const REACHABILITY_URL = 'https://picagens.pt/app/healthz';

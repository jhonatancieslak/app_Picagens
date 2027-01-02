// Desenvolvimento: Cieslak Sistemas, +351 935 834 214
// Linha do local no Hoje. Sem React nem módulos nativos, para se testar em scripts/test-app.cjs.
// `dentro: null` é uma resposta (pessoa sem local fixo), não uma espera: mostra a mensagem do servidor.
import type { PlaceCheck } from './api';

export interface PlaceLine {
  text: string;
  warn: boolean;
}

export function placeLine(place: PlaceCheck | null, unreachable: boolean, distanceLabel: (meters: number) => string): PlaceLine {
  if (place?.dentro === true) return { text: `No raio do posto${place.distancia !== undefined ? ` · ${distanceLabel(place.distancia)}` : ''}`, warn: false };
  if (place?.dentro === false) return { text: `Está a ${distanceLabel(place.distancia ?? 0)} do local`, warn: true };
  if (place?.mensagem) return { text: place.mensagem, warn: false };
  if (unreachable) return { text: 'Sem ligação para confirmar o local', warn: true };
  return { text: 'A confirmar a sua posição…', warn: false };
}

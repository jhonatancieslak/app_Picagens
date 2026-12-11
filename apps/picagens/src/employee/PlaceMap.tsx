// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Mapa da posição (mosaicos do OpenStreetMap pela cache de picagens.pt/mapa): saiu de TodayScreen para servir o Hoje antigo
// e o Início do novo layout (canvas «App Picagens — novo layout», 11/12). `height` e `compact` (sem etiquetas) para o cartão pequeno.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { PinIcon, RecenterIcon } from '../components/icons';
import { colors, fonts } from '../theme';
import type { PlaceCheck } from './api';
import type { Fix } from './location';
import { ChipTone } from './ui';

export const distanceLabel = (meters: number) => (meters >= 1000 ? `${(meters / 1000).toFixed(1).replace('.', ',')} km` : `${meters} m`);

const DEFAULT_MAP_HEIGHT = 112;
const TILE_PX = 256;
const MAP_TILES_URL = 'https://picagens.pt/mapa';
const METERS_PER_PIXEL_Z0 = 156_543.033_92;
const MIN_ZOOM = 3;
const MAX_ZOOM = 18;
const MIN_VIEW_METERS = 60;
const EDGE_PX = 14;

/** Pixel no mapa-múndi (Web Mercator) ao zoom z. */
function worldPixel(lat: number, lon: number, zoom: number) {
  const scale = TILE_PX * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}

/** Mapa real: mosaicos do OpenStreetMap através da cache de picagens.pt/mapa, **centrado na sua posição** (ponto a
 * pulsar, 2.3.0) com a obra e o raio à escala; o zoom ajusta-se para caberem os dois. Sem posição, centra na obra. */
export function PlaceMap({ place, fix, address: currentAddress, error, onRecenter, height: MAP_HEIGHT = DEFAULT_MAP_HEIGHT, compact = false }: { place: PlaceCheck | null; fix: Fix | null; address: string | null; error: string; onRecenter: () => void; height?: number; compact?: boolean }) {
  const [width, setWidth] = useState(340);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const radiusMeters = place?.raio ?? 0;
  const site = place?.local_lat !== undefined && place?.local_lon !== undefined ? { lat: place.local_lat, lon: place.local_lon } : null;
  const center = fix ? { lat: fix.lat, lon: fix.lon } : site;
  let zoom = MAX_ZOOM - 1;
  let tiles: { key: string; uri: string; left: number; top: number }[] = [];
  let user: { x: number; y: number } | null = null;
  let radiusPx = 0;
  let sitePx: { x: number; y: number } | null = null;
  if (center) {
    const centerPx0 = worldPixel(center.lat, center.lon, 0);
    const userDistance = site && fix ? Math.hypot(
      (worldPixel(fix.lat, fix.lon, 0).x - centerPx0.x) * METERS_PER_PIXEL_Z0 * Math.cos((center.lat * Math.PI) / 180),
      (worldPixel(fix.lat, fix.lon, 0).y - centerPx0.y) * METERS_PER_PIXEL_Z0 * Math.cos((center.lat * Math.PI) / 180),
    ) : 0;
    const halfPx = Math.min(width, MAP_HEIGHT) / 2 - EDGE_PX;
    const needed = Math.max(radiusMeters * 1.3, userDistance * 1.15, MIN_VIEW_METERS);
    const metersPerPixel = (z: number) => (METERS_PER_PIXEL_Z0 * Math.cos((center.lat * Math.PI) / 180)) / 2 ** z;
    zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.floor(Math.log2((METERS_PER_PIXEL_Z0 * Math.cos((center.lat * Math.PI) / 180) * halfPx) / needed))));
    const c = worldPixel(center.lat, center.lon, zoom);
    const left = c.x - width / 2;
    const top = c.y - MAP_HEIGHT / 2;
    const count = 2 ** zoom;
    for (let x = Math.floor(left / TILE_PX); x <= Math.floor((left + width) / TILE_PX); x += 1) {
      for (let y = Math.floor(top / TILE_PX); y <= Math.floor((top + MAP_HEIGHT) / TILE_PX); y += 1) {
        if (y < 0 || y >= count) continue;
        const wrapped = ((x % count) + count) % count;
        tiles.push({ key: `${zoom}/${x}/${y}`, uri: `${MAP_TILES_URL}/${zoom}/${wrapped}/${y}.png`, left: x * TILE_PX - left, top: y * TILE_PX - top });
      }
    }
    if (site) {
      const s = worldPixel(site.lat, site.lon, zoom);
      sitePx = {
        x: Math.min(Math.max(s.x - left, EDGE_PX), width - EDGE_PX),
        y: Math.min(Math.max(s.y - top, EDGE_PX), MAP_HEIGHT - EDGE_PX),
      };
      radiusPx = Math.max(radiusMeters / metersPerPixel(zoom), 6);
    }
    if (fix) {
      const u = worldPixel(fix.lat, fix.lon, zoom);
      user = {
        x: Math.min(Math.max(u.x - left, EDGE_PX), width - EDGE_PX),
        y: Math.min(Math.max(u.y - top, EDGE_PX), MAP_HEIGHT - EDGE_PX),
      };
    }
  } else {
    tiles = [];
  }

  const chip: { tone: ChipTone; label: string } = error ? { tone: 'danger', label: 'Sem posição' }
    : place?.dentro === true ? { tone: 'ok', label: 'Dentro do local' }
    : place?.dentro === false ? { tone: place.bloqueio ? 'danger' : 'warn', label: 'Fora do local' }
    : { tone: 'neutral', label: fix ? 'Posição obtida' : 'A obter posição…' };
  const tagDetails = [radiusMeters ? `raio ${radiusMeters} m` : null, fix ? `GPS ±${Math.round(fix.accuracy)} m` : null].filter(Boolean).join(' · ');
  const distance = place?.distancia !== undefined ? `está a ${distanceLabel(place.distancia)}` : '';
  const address = error || place?.mensagem || [place?.local_morada, distance].filter(Boolean).join(' · ') || 'A confirmar a sua posição';
  const here = !error && currentAddress ? `Está em ${currentAddress}` : null;

  return (
    <View style={{ gap: 6 }}>
    <View
      accessibilityLabel={`Mapa: ${chip.label}${place?.distancia !== undefined ? `, a ${distanceLabel(place.distancia)}` : ''}`}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: MAP_HEIGHT, borderRadius: compact ? 0 : 6, overflow: 'hidden', borderWidth: compact ? 0 : 1, borderColor: colors.line, backgroundColor: colors.mapLand }}
    >
      {tiles.map((tile) => (
        <Image key={tile.key} source={{ uri: tile.uri }} style={{ position: 'absolute', left: tile.left, top: tile.top, width: TILE_PX, height: TILE_PX }} fadeDuration={0} />
      ))}
      <Svg width={width} height={MAP_HEIGHT} style={{ position: 'absolute', left: 0, top: 0 }}>
        {sitePx ? (
          <>
            <Circle cx={sitePx.x} cy={sitePx.y} r={radiusPx} fill={colors.okSoft} fillOpacity={0.7} stroke={colors.ok} strokeWidth={1.5} strokeDasharray="4 4" />
            <G x={sitePx.x} y={sitePx.y}>
              <Path d="M0 0 C-9 -12 -12 -16 -12 -22 a12 12 0 0 1 24 0 c0 6 -3 10 -12 22z" fill={colors.band} />
              <Rect x={-5} y={-27} width={10} height={9} rx={1.5} fill={colors.surface} />
            </G>
          </>
        ) : null}
        {user ? <Circle cx={user.x} cy={user.y} r={6} fill={colors.ok} stroke={colors.surface} strokeWidth={2.5} /> : null}
      </Svg>
      <Text style={{ position: 'absolute', right: 4, bottom: 2, fontFamily: fonts.body, fontSize: 9, color: colors.ink2, backgroundColor: 'rgba(255,255,255,.75)', paddingHorizontal: 3, borderRadius: 3 }}>© OpenStreetMap</Text>
      {user ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', left: user.x - 9, top: user.y - 9, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.okSoft,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
          }}
        />
      ) : null}
      {compact ? null : <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Atualizar a minha posição"
        onPress={onRecenter}
        style={({ pressed }) => ({ position: 'absolute', right: 10, top: 10, width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}
      >
        <RecenterIcon size={18} color={colors.band} />
      </Pressable>
      <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, flexDirection: 'row', justifyContent: 'space-between', gap: 8, backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 7, paddingHorizontal: 12 }}>
        <Text style={{ flexShrink: 1, fontFamily: fonts.bodyBold, fontSize: 12, color: chip.tone === 'danger' ? colors.danger : chip.tone === 'warn' ? colors.warnInk : colors.ok }} numberOfLines={1}>
          {error ? 'Sem posição' : place?.dentro === true ? 'No raio do posto' : place?.dentro === false ? 'Fora do raio do posto' : chip.label}
        </Text>
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.ink2 }} numberOfLines={1}>{place?.distancia !== undefined ? distanceLabel(place.distancia) : tagDetails}</Text>
      </View>
      </>}
    </View>
    {here && !compact ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
        <PinIcon size={14} color={colors.brand} />
        <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 12.5, color: colors.ink2 }} numberOfLines={1}>{here}</Text>
      </View>
    ) : null}
    </View>
  );
}

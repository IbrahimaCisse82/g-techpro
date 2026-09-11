/** Optimisation de tournées : distances géodésiques + heuristique plus proche voisin / 2-opt. */

export interface GeoPoint { lat: number; lng: number }

export interface RouteStop extends GeoPoint {
  id: string;
  label: string;
  sub?: string;
}

export interface OptimizedRoute {
  stops: RouteStop[];
  /** Distance (km) pour rejoindre chaque étape depuis la précédente (ou depuis le départ). */
  legs: number[];
  totalKm: number;
  /** Durée estimée de conduite en minutes. */
  driveMinutes: number;
}

const R = 6371; // rayon terrestre en km
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Vitesse moyenne urbaine retenue pour l'estimation de durée (km/h). */
export const AVG_SPEED_KMH = 28;

function pathLength(start: GeoPoint | null, stops: RouteStop[]): number {
  let total = 0;
  let prev: GeoPoint | null = start;
  for (const s of stops) {
    if (prev) total += haversineKm(prev, s);
    prev = s;
  }
  return total;
}

function nearestNeighbour(start: GeoPoint | null, stops: RouteStop[]): RouteStop[] {
  const remaining = [...stops];
  const order: RouteStop[] = [];
  let current: GeoPoint | null = start ?? remaining[0] ?? null;
  if (!start && remaining.length) order.push(remaining.shift() as RouteStop);
  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((s, i) => {
      const d = current ? haversineKm(current, s) : 0;
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    });
    const next = remaining.splice(bestIdx, 1)[0];
    order.push(next);
    current = next;
  }
  return order;
}

/** Améliore l'ordre par inversions de segments (2-opt) tant qu'on gagne de la distance. */
function twoOpt(start: GeoPoint | null, stops: RouteStop[]): RouteStop[] {
  let best = [...stops];
  let bestLen = pathLength(start, best);
  let improved = true;
  let guard = 0;
  while (improved && guard < 100) {
    improved = false;
    guard++;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, j + 1).reverse(),
          ...best.slice(j + 1),
        ];
        const len = pathLength(start, candidate);
        if (len < bestLen - 1e-9) {
          best = candidate;
          bestLen = len;
          improved = true;
        }
      }
    }
  }
  return best;
}

/**
 * Calcule l'ordre de visite le plus court au départ d'un point donné
 * (position du technicien) ou, à défaut, depuis la première étape.
 */
export function optimizeRoute(start: GeoPoint | null, stops: RouteStop[]): OptimizedRoute {
  if (stops.length === 0) return { stops: [], legs: [], totalKm: 0, driveMinutes: 0 };
  const ordered = twoOpt(start, nearestNeighbour(start, stops));
  const legs: number[] = [];
  let prev: GeoPoint | null = start;
  for (const s of ordered) {
    legs.push(prev ? haversineKm(prev, s) : 0);
    prev = s;
  }
  const totalKm = legs.reduce((a, b) => a + b, 0);
  return {
    stops: ordered,
    legs,
    totalKm,
    driveMinutes: Math.round((totalKm / AVG_SPEED_KMH) * 60),
  };
}

/** Gain (en %) de l'ordre optimisé par rapport à l'ordre initial. */
export function savingsPercent(start: GeoPoint | null, initial: RouteStop[], optimized: RouteStop[]): number {
  const before = pathLength(start, initial);
  if (before <= 0) return 0;
  const after = pathLength(start, optimized);
  return Math.max(0, Math.round(((before - after) / before) * 100));
}

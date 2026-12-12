export interface LatLng {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_M = 6371008.8;
const METRES_PER_DEGREE = (Math.PI * EARTH_RADIUS_M) / 180;

/** Great-circle distance in metres. */
export function haversineMetres(a: LatLng, b: LatLng): number {
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const dLat = lat2 - lat1;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total length of a polyline in metres. */
export function pathLengthMetres(path: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += haversineMetres(path[i - 1], path[i]);
  return total;
}

/**
 * Resamples a polyline to points spaced evenly along its length. Used so route comparison
 * is not biased by how densely the directions provider emits vertices.
 */
export function samplePath(path: LatLng[], spacingMetres: number): LatLng[] {
  if (path.length === 0) return [];
  if (spacingMetres <= 0) throw new Error('spacingMetres must be > 0');
  const samples: LatLng[] = [path[0]];
  let carried = 0;
  for (let i = 1; i < path.length; i++) {
    const segStart = path[i - 1];
    const segEnd = path[i];
    const segLength = haversineMetres(segStart, segEnd);
    if (segLength === 0) continue;
    let travelled = spacingMetres - carried;
    while (travelled <= segLength) {
      const t = travelled / segLength;
      samples.push({
        latitude: segStart.latitude + (segEnd.latitude - segStart.latitude) * t,
        longitude: segStart.longitude + (segEnd.longitude - segStart.longitude) * t,
      });
      travelled += spacingMetres;
    }
    carried = segLength - (travelled - spacingMetres);
  }
  const last = path[path.length - 1];
  const prev = samples[samples.length - 1];
  if (prev.latitude !== last.latitude || prev.longitude !== last.longitude) samples.push(last);
  return samples;
}

/**
 * Bounding box widened by `metres`, used to index routes by location in Firestore
 * without exposing exact traveller coordinates to volunteers.
 */
export function boundingBox(path: LatLng[], metres: number) {
  const dLat = metres / METRES_PER_DEGREE;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const p of path) {
    minLat = Math.min(minLat, p.latitude);
    maxLat = Math.max(maxLat, p.latitude);
    minLon = Math.min(minLon, p.longitude);
    maxLon = Math.max(maxLon, p.longitude);
  }
  const cosLat = Math.max(0.01, Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180));
  const dLon = dLat / cosLat;
  return { minLat: minLat - dLat, maxLat: maxLat + dLat, minLon: minLon - dLon, maxLon: maxLon + dLon };
}

/** Decimal places used for coarse public area labels (~110 m at 3 dp). */
const COARSE_DP = 3;

/** Rounds coordinates for display to volunteers before mutual approval. */
export function coarseLabel(p: LatLng): string {
  return `${p.latitude.toFixed(COARSE_DP)}, ${p.longitude.toFixed(COARSE_DP)}`;
}

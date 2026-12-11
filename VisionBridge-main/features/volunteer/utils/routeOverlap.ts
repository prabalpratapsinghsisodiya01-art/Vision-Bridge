import { haversineMetres } from './geo';
import type { LatLng } from './geo';

/**
 * Nearest-point distance from `point` to a polyline, in metres.
 * Exact: projects onto each segment rather than testing vertices only.
 */
export function distanceToPathMetres(point: LatLng, path: LatLng[]): number {
  if (path.length === 0) return Infinity;
  if (path.length === 1) return haversineMetres(point, path[0]);
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    // Work in a local equirectangular plane; accurate well below the 75 m threshold
    // for segments of city-block length.
    const cosLat = Math.cos((a.latitude * Math.PI) / 180);
    const px = (point.longitude - a.longitude) * cosLat;
    const py = point.latitude - a.latitude;
    const bx = (b.longitude - a.longitude) * cosLat;
    const by = b.latitude - a.latitude;
    const segLenSq = bx * bx + by * by;
    const t = segLenSq === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / segLenSq));
    const dx = px - bx * t;
    const dy = py - by * t;
    const metres = Math.sqrt(dx * dx + dy * dy) * 111320;
    if (metres < best) best = metres;
  }
  return best;
}

export interface OverlapResult {
  /** Share (0-1) of traveller samples lying within the threshold of the volunteer route. */
  overlapRatio: number;
  /** Share (0-1) of volunteer samples lying within the threshold of the traveller route. */
  coverageOfVolunteer: number;
  matchedSamples: number;
  totalSamples: number;
}

/**
 * Geographic overlap of two walking routes, computed from sampled coordinates.
 * Both directions are measured so a tiny volunteer route cannot claim full overlap.
 */
export function computeRouteOverlap(
  travellerSamples: LatLng[],
  volunteerSamples: LatLng[],
  thresholdMetres: number
): OverlapResult {
  if (travellerSamples.length === 0 || volunteerSamples.length === 0) {
    return { overlapRatio: 0, coverageOfVolunteer: 0, matchedSamples: 0, totalSamples: travellerSamples.length };
  }
  let matched = 0;
  for (const p of travellerSamples) {
    if (distanceToPathMetres(p, volunteerSamples) <= thresholdMetres) matched++;
  }
  let volunteerMatched = 0;
  for (const p of volunteerSamples) {
    if (distanceToPathMetres(p, travellerSamples) <= thresholdMetres) volunteerMatched++;
  }
  return {
    overlapRatio: matched / travellerSamples.length,
    coverageOfVolunteer: volunteerMatched / volunteerSamples.length,
    matchedSamples: matched,
    totalSamples: travellerSamples.length,
  };
}

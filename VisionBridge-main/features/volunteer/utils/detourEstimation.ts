import { haversineMetres } from './geo';
import type { LatLng } from './geo';

/**
 * Extra distance a volunteer must walk to pass through the traveller's segment.
 * Compares the volunteer route length against walking volunteer-start -> traveller-start
 * plus the traveller route. Returns 0 when the volunteer already covers it.
 */
export function estimateExtraDistanceMetres(
  volunteerPath: LatLng[],
  travellerPath: LatLng[]
): number {
  if (volunteerPath.length < 2 || travellerPath.length < 2) return 0;
  let volunteerLength = 0;
  for (let i = 1; i < volunteerPath.length; i++) {
    volunteerLength += haversineMetres(volunteerPath[i - 1], volunteerPath[i]);
  }
  let travellerLength = 0;
  for (let i = 1; i < travellerPath.length; i++) {
    travellerLength += haversineMetres(travellerPath[i - 1], travellerPath[i]);
  }
  const joinDistance = haversineMetres(volunteerPath[0], travellerPath[0]);
  const detour = joinDistance + travellerLength - volunteerLength;
  return Math.max(0, Math.round(detour));
}

export function estimateExtraTimeSeconds(extraMetres: number, walkingSpeedMetresPerSecond: number): number {
  if (walkingSpeedMetresPerSecond <= 0) throw new Error('walkingSpeedMetresPerSecond must be > 0');
  return Math.round(extraMetres / walkingSpeedMetresPerSecond);
}

import { resolveConfig } from '../config/matching';
import type { MatchingConfig } from '../config/matching';
import { boundingBox, samplePath } from './geo';
import type { LatLng } from './geo';
import { computeRouteOverlap } from './routeOverlap';
import { estimateExtraDistanceMetres, estimateExtraTimeSeconds } from './detourEstimation';

export interface MatchCandidate {
  volunteerId: string;
  score: number;
  /** Containment figure used for scoring; discounts partial volunteer routes. */
  routeOverlapPercent: number;
  /** Share of the traveller's own route the volunteer covers. */
  routeCoveragePercent: number;
  estimatedExtraDistanceMetres: number;
  estimatedExtraTimeSeconds: number;
  departureDiffMinutes: number;
  expiresAt: string;
}

export interface VolunteerOption {
  volunteerId: string;
  available: boolean;
  route: LatLng[];
  departureTime: string;
  maxExtraDistanceMetres: number;
  maxExtraTimeSeconds: number;
  blockedUserIds?: string[];
}

export interface TravellerRequest {
  travellerId: string;
  route: LatLng[];
  departureTime: string;
  blockedUserIds?: string[];
}

export interface RejectedCandidate {
  volunteerId: string;
  reason:
    | 'UNAVAILABLE'
    | 'BLOCKED'
    | 'INVALID_ROUTE'
    | 'ROUTE_OVERLAP_TOO_LOW'
    | 'DEPARTURE_TOO_FAR'
    | 'DETOUR_DISTANCE_EXCEEDED'
    | 'DETOUR_TIME_EXCEEDED';
}

export interface MatchResult {
  candidates: MatchCandidate[];
  rejected: RejectedCandidate[];
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Time score: 1 at identical departure, 0 at or beyond the configured window. */
export function scoreTimeCompatibility(diffMinutes: number, maxDiffMinutes: number): number {
  return clamp01(1 - Math.abs(diffMinutes) / maxDiffMinutes);
}

/** Detour score: 1 at zero detour, 0 at the volunteer's own limit. */
export function scoreDetourSuitability(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return clamp01(1 - used / limit);
}

export function matchVolunteers(
  request: TravellerRequest,
  volunteers: VolunteerOption[],
  overrides: Partial<MatchingConfig> = {},
  now: Date = new Date()
): MatchResult {
  const config = resolveConfig(overrides);
  const candidates: MatchCandidate[] = [];
  const rejected: RejectedCandidate[] = [];

  const travellerSamples = samplePath(request.route, config.sampleSpacingMetres);
  if (travellerSamples.length < 2) {
    return { candidates, rejected: volunteers.map((v) => ({ volunteerId: v.volunteerId, reason: 'INVALID_ROUTE' as const })) };
  }
  const requestTime = new Date(request.departureTime).getTime();
  if (Number.isNaN(requestTime)) throw new Error('request.departureTime is not a valid date');

  const travellerBlocked = new Set(request.blockedUserIds ?? []);

  for (const volunteer of volunteers) {
    const reject = (reason: RejectedCandidate['reason']) => rejected.push({ volunteerId: volunteer.volunteerId, reason });

    if (!volunteer.available) { reject('UNAVAILABLE'); continue; }
    if (travellerBlocked.has(volunteer.volunteerId) || (volunteer.blockedUserIds ?? []).includes(request.travellerId)) {
      reject('BLOCKED');
      continue;
    }
    const volunteerSamples = samplePath(volunteer.route, config.sampleSpacingMetres);
    if (volunteerSamples.length < 2) { reject('INVALID_ROUTE'); continue; }

    const volunteerTime = new Date(volunteer.departureTime).getTime();
    if (Number.isNaN(volunteerTime)) { reject('INVALID_ROUTE'); continue; }
    const diffMinutes = (volunteerTime - requestTime) / 60000;
    if (Math.abs(diffMinutes) > config.maxDepartureDiffMinutes) { reject('DEPARTURE_TOO_FAR'); continue; }

    const overlap = computeRouteOverlap(travellerSamples, volunteerSamples, config.overlapThresholdMetres);
    // Eligibility: the volunteer must cover the traveller's journey (a short leg along a long
    // volunteer route is valid). Containment then discounts a volunteer route that is itself
    // mostly off the traveller's path.
    const overlapRatio = overlap.overlapRatio;
    if (overlapRatio < config.minRouteOverlap) { reject('ROUTE_OVERLAP_TOO_LOW'); continue; }
    const containment = Math.min(overlapRatio, overlap.coverageOfVolunteer);

    const extraMetres = estimateExtraDistanceMetres(volunteer.route, request.route);
    if (extraMetres > volunteer.maxExtraDistanceMetres) { reject('DETOUR_DISTANCE_EXCEEDED'); continue; }
    const extraSeconds = estimateExtraTimeSeconds(extraMetres, config.walkingSpeedMetresPerSecond);
    if (extraSeconds > volunteer.maxExtraTimeSeconds) { reject('DETOUR_TIME_EXCEEDED'); continue; }

    const timeScore = scoreTimeCompatibility(diffMinutes, config.maxDepartureDiffMinutes);
    const detourScore = scoreDetourSuitability(extraMetres, volunteer.maxExtraDistanceMetres);
    const score = Math.round(
      100 *
        (containment * config.weights.routeOverlap +
          timeScore * config.weights.timeCompatibility +
          detourScore * config.weights.detourSuitability)
    );

    candidates.push({
      volunteerId: volunteer.volunteerId,
      score: Math.max(0, Math.min(100, score)),
      routeOverlapPercent: Math.round(containment * 100),
      routeCoveragePercent: Math.round(overlapRatio * 100),
      estimatedExtraDistanceMetres: extraMetres,
      estimatedExtraTimeSeconds: extraSeconds,
      departureDiffMinutes: Math.round(diffMinutes),
      expiresAt: new Date(now.getTime() + config.candidateTtlMinutes * 60000).toISOString(),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return { candidates, rejected };
}

/** Bounding box helper re-exported for the service layer that writes availability docs. */
export { boundingBox };

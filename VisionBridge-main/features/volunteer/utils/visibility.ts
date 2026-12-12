import type { AssistanceRequest, VolunteerVisibleRequest } from '../types/request.types';
import type { MatchCandidate } from '../utils/matchScoring';

/**
 * Projection shown to a volunteer who has not yet been approved by the traveller.
 * Drops route geometry and any precise coordinates: only coarse areas and estimates survive.
 */
export function toVolunteerVisible(
  request: AssistanceRequest,
  candidate: Pick<
    MatchCandidate,
    'routeOverlapPercent' | 'estimatedExtraDistanceMetres' | 'estimatedExtraTimeSeconds' | 'departureDiffMinutes' | 'expiresAt'
  >
): VolunteerVisibleRequest {
  return {
    requestId: request.requestId,
    originArea: request.originArea,
    destinationArea: request.destinationArea,
    departureTime: request.departureTime,
    assistanceType: request.assistanceType,
    routeOverlapPercent: candidate.routeOverlapPercent,
    estimatedExtraDistanceMetres: candidate.estimatedExtraDistanceMetres,
    estimatedExtraTimeSeconds: candidate.estimatedExtraTimeSeconds,
    departureDiffMinutes: candidate.departureDiffMinutes,
    expiresAt: candidate.expiresAt,
    status: request.status,
  };
}

export function describeDetour(metres: number, seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `Estimated additional travel: ${metres} metres. Estimated additional time: ${minutes} minutes.`;
}

export function describeCompatibility(percent: number): string {
  return percent >= 50
    ? 'Your planned route is compatible with this request.'
    : 'Your planned route only slightly overlaps this request.';
}

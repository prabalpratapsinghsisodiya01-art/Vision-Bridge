import { matchVolunteers } from '../utils/matchScoring';
import type { MatchingConfig } from '../config/matching';
import type { AssistanceRequest } from '../types/request.types';
import type { VolunteerStore } from './volunteerStore';

/**
 * Loads eligible availability documents and runs the pure matching engine.
 * Keeps Firestore access out of the scoring code so the engine stays testable.
 */
export async function findMatches(
  store: VolunteerStore,
  request: AssistanceRequest,
  overrides: Partial<MatchingConfig> = {},
  now: Date = new Date()
) {
  if (!request.route || request.route.path.length < 2) {
    throw new Error('Request has no walking route geometry');
  }
  const available = await store.listAvailableVolunteers(now.toISOString());
  const travellerBlocked = await store.getBlockedIds(request.travellerId);

  const options = await Promise.all(
    available.map(async (v) => ({
      volunteerId: v.volunteerId,
      available: v.available,
      route: v.routePath,
      departureTime: v.departureTime,
      maxExtraDistanceMetres: v.maxExtraDistanceMetres,
      maxExtraTimeSeconds: v.maxExtraTimeSeconds,
      blockedUserIds: await store.getBlockedIds(v.volunteerId),
    }))
  );

  return matchVolunteers(
    {
      travellerId: request.travellerId,
      route: request.route.path,
      departureTime: request.departureTime,
      blockedUserIds: travellerBlocked,
    },
    options,
    overrides,
    now
  );
}

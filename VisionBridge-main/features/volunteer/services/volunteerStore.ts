import type { LatLng } from '../utils/geo';
import type { AssistanceRequest, AssistanceRequestStatus } from '../types/request.types';
import type { VolunteerAvailability } from '../types/persistence.types';
import { ACCEPTABLE_STATUSES } from './requestStateMachine';

/**
 * Minimum store the volunteer module needs. Implemented by FirestoreStore in the app and by
 * InMemoryStore in tests/demo mode, so the critical accept path is testable without Firebase.
 */
export interface VolunteerStore {
  listAvailableVolunteers(now: string): Promise<VolunteerAvailability[]>;
  getRequest(requestId: string): Promise<AssistanceRequest | null>;
  /** Returns the new status, or null when the precondition failed (someone else moved first). */
  compareAndSetRequestStatus(
    requestId: string,
    expected: AssistanceRequestStatus[],
    patch: Partial<AssistanceRequest> & { status: AssistanceRequestStatus }
  ): Promise<boolean>;
  getBlockedIds(userId: string): Promise<string[]>;
}

export interface AcceptResult {
  accepted: boolean;
  reason?: 'NOT_FOUND' | 'ALREADY_TAKEN' | 'NOT_ELIGIBLE_STATUS' | 'BLOCKED' | 'REQUESTER_MISMATCH';
}

/**
 * Atomic volunteer acceptance. The status write is a conditional compare-and-set, which is what
 * prevents two volunteers accepting the same request; a frontend check alone cannot do this.
 */
export async function acceptRequestAsVolunteer(
  store: VolunteerStore,
  requestId: string,
  volunteerId: string,
  volunteerName: string
): Promise<AcceptResult> {
  const request = await store.getRequest(requestId);
  if (!request) return { accepted: false, reason: 'NOT_FOUND' };
  if (!ACCEPTABLE_STATUSES.includes(request.status)) return { accepted: false, reason: 'NOT_ELIGIBLE_STATUS' };

  const blockedByTraveller = await store.getBlockedIds(request.travellerId);
  if (blockedByTraveller.includes(volunteerId)) return { accepted: false, reason: 'BLOCKED' };

  const ok = await store.compareAndSetRequestStatus(requestId, ACCEPTABLE_STATUSES, {
    status: 'VOLUNTEER_ACCEPTED',
    matchedVolunteerId: volunteerId,
    matchedVolunteerName: volunteerName,
    updatedAt: new Date().toISOString(),
  });
  return ok ? { accepted: true } : { accepted: false, reason: 'ALREADY_TAKEN' };
}

/** Haversine prefilter so we do not load every available volunteer. */
export function withinBox(p: LatLng, box: VolunteerAvailability['boundingBox']): boolean {
  return p.latitude >= box.minLat && p.latitude <= box.maxLat && p.longitude >= box.minLon && p.longitude <= box.maxLon;
}

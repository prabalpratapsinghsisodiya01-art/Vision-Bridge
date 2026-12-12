import type { LatLng } from '../utils/geo';
import type { AssistanceRequest, AssistanceRequestStatus, VolunteerVisibleRequest } from '../types/request.types';
import type { VolunteerAvailability, UserReport, ReportCategory } from '../types/persistence.types';
import type { AppNotification } from '../types/notification.types';
import type { CompanionTrip, SharedLocation } from '../types/trip.types';
import type { VolunteerProfile } from '../types/volunteer.types';
import { ACCEPTABLE_STATUSES } from './requestStateMachine';
import { boundingBox } from '../utils/geo';

/**
 * Store the volunteer module needs. Implemented by FirestoreStore in the app and by
 * InMemoryStore in tests/demo mode, so the critical accept path is testable without Firebase.
 */
export interface VolunteerStore {
  /** True for the in-memory demo store, which bypasses the privileged API route. */
  readonly isLocal: boolean;
  listAvailableVolunteers(now: string): Promise<VolunteerAvailability[]>;
  getRequest(requestId: string): Promise<AssistanceRequest | null>;
  /** Returns true when the write applied; false when someone else moved first. */
  compareAndSetRequestStatus(
    requestId: string,
    expected: AssistanceRequestStatus[],
    patch: Partial<AssistanceRequest> & { status: AssistanceRequestStatus }
  ): Promise<boolean>;
  getBlockedIds(userId: string): Promise<string[]>;

  saveAvailability(a: AvailabilityInput): Promise<void>;
  getAvailability(volunteerId: string): Promise<VolunteerAvailability | null>;
  createRequest(r: AssistanceRequest): Promise<void>;
  listTravellerRequests(travellerId: string): Promise<AssistanceRequest[]>;
  listVolunteerRequests(volunteerId: string): Promise<VolunteerVisibleRequest[]>;
  getVolunteerProfile(uid: string): Promise<VolunteerProfile | null>;
  saveVolunteerProfile(p: VolunteerProfile): Promise<void>;
  createTrip(trip: CompanionTrip): Promise<void>;
  getTrip(tripId: string): Promise<CompanionTrip | null>;
  listTrips(userId: string): Promise<CompanionTrip[]>;
  updateTrip(tripId: string, patch: Partial<CompanionTrip>): Promise<void>;
  setConsent(tripId: string, role: 'traveller' | 'volunteer', granted: boolean): Promise<CompanionTrip>;
  writeNotification(n: AppNotification): Promise<void>;
  listNotifications(recipientId: string): Promise<AppNotification[]>;
  markNotificationRead(notificationId: string): Promise<void>;
  blockUser(blockerId: string, blockedId: string): Promise<void>;
  reportUser(input: {
    reporterId: string;
    reportedId: string;
    category: ReportCategory;
    details?: string;
    requestId?: string;
    tripId?: string;
  }): Promise<UserReport>;
  writeLiveLocation(tripId: string, update: { latitude: number; longitude: number; updatedBy: string }): Promise<void>;
  readLiveLocation(tripId: string, userId: string): Promise<SharedLocation | null>;
}

export interface AvailabilityInput {
  volunteerId: string;
  available: boolean;
  originArea: string;
  destinationArea: string;
  departureTime: string;
  maxExtraDistanceMetres: number;
  maxExtraTimeSeconds: number;
  routePath?: LatLng[];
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
  const blockedByVolunteer = await store.getBlockedIds(volunteerId);
  if (blockedByVolunteer.includes(request.travellerId)) return { accepted: false, reason: 'BLOCKED' };

  const ok = await store.compareAndSetRequestStatus(requestId, ACCEPTABLE_STATUSES, {
    status: 'VOLUNTEER_ACCEPTED',
    matchedVolunteerId: volunteerId,
    matchedVolunteerName: volunteerName,
    updatedAt: new Date().toISOString(),
  });
  return ok ? { accepted: true } : { accepted: false, reason: 'ALREADY_TAKEN' };
}

/** Builds the stored availability document, including the bounding box the prefilter uses. */
export function toAvailabilityDocument(input: AvailabilityInput): VolunteerAvailability {
  const path = input.routePath ?? [];
  return {
    volunteerId: input.volunteerId,
    available: input.available,
    routePath: path,
    originArea: input.originArea,
    destinationArea: input.destinationArea,
    departureTime: input.departureTime,
    maxExtraDistanceMetres: input.maxExtraDistanceMetres,
    maxExtraTimeSeconds: input.maxExtraTimeSeconds,
    boundingBox: path.length
      ? boundingBox(path, 2000)
      : { minLat: -90, maxLat: 90, minLon: -180, maxLon: 180 },
    updatedAt: new Date().toISOString(),
  };
}

/** Bounding-box prefilter so we do not load every available volunteer. */
export function withinBox(p: LatLng, box: VolunteerAvailability['boundingBox']): boolean {
  return p.latitude >= box.minLat && p.latitude <= box.maxLat && p.longitude >= box.minLon && p.longitude <= box.maxLon;
}

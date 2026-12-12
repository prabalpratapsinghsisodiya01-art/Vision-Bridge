import type { AssistanceRequest } from '../types/request.types';
import type { CompanionTrip } from '../types/trip.types';
import type { VolunteerStore } from './volunteerStore';
import { nextStatus } from './requestStateMachine';
import { buildNotification } from './notificationService';
import { toVolunteerVisible } from '../utils/visibility';

export interface WorkflowContext {
  store: VolunteerStore;
  now?: () => Date;
}

/**
 * Step 9-10: the traveller explicitly approves the volunteer who accepted, making it MATCHED,
 * then a companion trip is created so both sides can coordinate and consent to location sharing.
 */
export async function approveVolunteer(ctx: WorkflowContext, requestId: string, travellerId: string): Promise<{ request: AssistanceRequest; trip: CompanionTrip }> {
  const { store } = ctx;
  const now = (ctx.now ?? (() => new Date()))();
  const request = await store.getRequest(requestId);
  if (!request) throw new Error('Request not found');
  if (request.travellerId !== travellerId) throw new Error('Only the traveller can approve this volunteer');
  if (!request.matchedVolunteerId) throw new Error('No volunteer has accepted this request yet');

  const status = nextStatus(request.status, 'TRAVELLER_APPROVES');

  // Demo/test mode has no API route and no Firestore rules to enforce.
  if (store.isLocal) return approveLocally(store, request, requestId);

  // Server-side approval: trip creation, status change and the notification are privileged writes
  // that firestore.rules denies to clients. The API route verifies the token and does it atomically.
  const payload = await postVolunteerApi<{ trip: CompanionTrip }>('/api/volunteer/approveRequest', { requestId }, 'Approval failed');
  return { request: { ...request, status }, trip: payload.trip };
}

async function getIdToken(): Promise<string> {
  const { getFirebaseAuth } = await import('./firebaseClient');
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('Not signed in');
  return user.getIdToken();
}

async function postVolunteerApi<T>(path: string, body: Record<string, unknown>, fallbackError: string): Promise<T> {
  const token = await getIdToken();
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? fallbackError);
  return payload as T;
}

/** Kept for InMemoryStore demo mode, which has no API route. */
async function approveLocally(store: VolunteerStore, request: AssistanceRequest, requestId: string): Promise<{ request: AssistanceRequest; trip: CompanionTrip }> {
  const now = new Date();
  const status = nextStatus(request.status, 'TRAVELLER_APPROVES');
  const ok = await store.compareAndSetRequestStatus(requestId, [request.status], {
    status,
    updatedAt: now.toISOString(),
  });
  if (!ok) throw new Error('Request changed while approving; please reload');

  const trip: CompanionTrip = {
    tripId: `${requestId}-trip`,
    requestId,
    travellerId: request.travellerId,
    travellerName: request.travellerDisplayName,
    volunteerId: request.matchedVolunteerId as string,
    volunteerName: request.matchedVolunteerName ?? 'Volunteer',
    status: 'MATCHED',
    meetingPoint: request.route?.path[0] ?? { latitude: 0, longitude: 0 },
    meetingInstructions: `Meet at ${request.originArea}.`,
    consent: { traveller: false, volunteer: false },
    sharingActive: false,
    createdAt: now.toISOString(),
    sessionExpiresAt: new Date(now.getTime() + 3 * 3600 * 1000).toISOString(),
  };
  await store.createTrip(trip);
  await store.writeNotification(
    buildNotification(request.matchedVolunteerId as string, 'VOLUNTEER_TRAVELLER_APPROVED', 'The traveller approved you for this request.', { requestId, tripId: trip.tripId }, now)
  );
  return { request: { ...request, status }, trip };
}

export async function rejectVolunteer(ctx: WorkflowContext, requestId: string, travellerId: string): Promise<AssistanceRequest> {
  const { store } = ctx;
  const request = await store.getRequest(requestId);
  if (!request) throw new Error('Request not found');
  if (request.travellerId !== travellerId) throw new Error('Only the traveller can reject this volunteer');
  const status = nextStatus(request.status, 'TRAVELLER_REJECTS');
  if (!store.isLocal) {
    await postVolunteerApi('/api/volunteer/requestAction', { requestId, action: 'rejectVolunteer' }, 'Could not reject volunteer');
    return { ...request, status };
  }
  const ok = await store.compareAndSetRequestStatus(requestId, [request.status], { status, updatedAt: new Date().toISOString() });
  if (!ok) throw new Error('Request changed while updating; please reload');
  if (request.matchedVolunteerId) {
    await store.writeNotification(
      buildNotification(request.matchedVolunteerId, 'VOLUNTEER_REQUEST_DECLINED_BY_TRAVELLER', 'The traveller declined your help for this request.', { requestId })
    );
  }
  return { ...request, status };
}

export async function cancelRequest(ctx: WorkflowContext, requestId: string, travellerId: string): Promise<void> {
  const { store } = ctx;
  if (!store.isLocal) {
    await postVolunteerApi('/api/volunteer/requestAction', { requestId, action: 'cancel' }, 'Could not cancel request');
    return;
  }
  const request = await store.getRequest(requestId);
  if (!request) throw new Error('Request not found');
  if (request.travellerId !== travellerId) throw new Error('Only the traveller can cancel this request');
  await store.compareAndSetRequestStatus(requestId, ['DRAFT', 'PENDING_MATCHING', 'VOLUNTEER_NOTIFIED', 'VOLUNTEER_ACCEPTED'], {
    status: 'CANCELLED', cancelledAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
}

export async function matchRequest(ctx: WorkflowContext, request: AssistanceRequest): Promise<{ matchedCount: number }> {
  const { store } = ctx;
  if (!store.isLocal) {
    return postVolunteerApi<{ matchedCount: number }>('/api/volunteer/matchRequest', { requestId: request.requestId }, 'Matching failed');
  }
  const { findMatches } = await import('./routeMatchingService');
  const { candidates } = await findMatches(store, request);
  if (candidates.length) {
    await store.compareAndSetRequestStatus(request.requestId, ['PENDING_MATCHING'], { status: 'VOLUNTEER_NOTIFIED' });
  }
  return { matchedCount: candidates.length };
}

export async function volunteerDeclines(ctx: WorkflowContext, requestId: string): Promise<void> {
  const { store } = ctx;
  if (!store.isLocal) {
    await postVolunteerApi('/api/volunteer/declineRequest', { requestId }, 'Could not decline request');
    return;
  }
  await store.compareAndSetRequestStatus(requestId, ['VOLUNTEER_NOTIFIED'], { status: 'DECLINED', updatedAt: new Date().toISOString() });
}

export async function startTrip(ctx: WorkflowContext, tripId: string, userId: string): Promise<CompanionTrip> {
  const { store } = ctx;
  if (!store.isLocal) {
    const payload = await postVolunteerApi<{ trip: CompanionTrip }>('/api/volunteer/tripAction', { tripId, action: 'start' }, 'Could not start journey');
    return payload.trip;
  }
  const trip = await store.getTrip(tripId);
  if (!trip) throw new Error('Trip not found');
  assertParticipant(trip, userId);
  if (trip.status !== 'MATCHED') throw new Error('Only a matched trip can start');
  const now = new Date().toISOString();
  await store.updateTrip(tripId, { status: 'ACTIVE', startedAt: now });
  await store.compareAndSetRequestStatus(trip.requestId, ['MATCHED'], { status: 'ACTIVE_TRIP', updatedAt: now });
  await notifyOther(store, trip, userId, 'TRAVELLER_TRIP_STARTED', 'Your companion journey has started.');
  return { ...trip, status: 'ACTIVE', startedAt: now };
}

export async function completeTrip(ctx: WorkflowContext, tripId: string, userId: string): Promise<CompanionTrip> {
  const { store } = ctx;
  if (!store.isLocal) {
    const payload = await postVolunteerApi<{ trip: CompanionTrip }>('/api/volunteer/tripAction', { tripId, action: 'complete' }, 'Could not complete journey');
    return payload.trip;
  }
  const trip = await store.getTrip(tripId);
  if (!trip) throw new Error('Trip not found');
  assertParticipant(trip, userId);
  const now = new Date().toISOString();
  // Location sharing stops unconditionally on completion.
  await store.updateTrip(tripId, {
    status: 'COMPLETED', endedAt: now, sharingActive: false, consent: { traveller: false, volunteer: false },
  });
  await store.compareAndSetRequestStatus(trip.requestId, ['ACTIVE_TRIP', 'MATCHED'], { status: 'COMPLETED', completedAt: now, updatedAt: now });
  await notifyOther(store, trip, userId, 'TRAVELLER_TRIP_COMPLETED', 'Your companion journey has been completed.');
  return { ...trip, status: 'COMPLETED', endedAt: now, sharingActive: false, consent: { traveller: false, volunteer: false } };
}

export async function cancelTrip(ctx: WorkflowContext, tripId: string, userId: string): Promise<CompanionTrip> {
  const { store } = ctx;
  if (!store.isLocal) {
    const payload = await postVolunteerApi<{ trip: CompanionTrip }>('/api/volunteer/tripAction', { tripId, action: 'cancel' }, 'Could not cancel journey');
    return payload.trip;
  }
  const trip = await store.getTrip(tripId);
  if (!trip) throw new Error('Trip not found');
  assertParticipant(trip, userId);
  const now = new Date().toISOString();
  await store.updateTrip(tripId, {
    status: 'CANCELLED', endedAt: now, sharingActive: false, consent: { traveller: false, volunteer: false },
  });
  await store.compareAndSetRequestStatus(trip.requestId, ['MATCHED', 'ACTIVE_TRIP'], { status: 'CANCELLED', cancelledAt: now, updatedAt: now });
  await notifyOther(store, trip, userId, 'VOLUNTEER_TRIP_CANCELLED', 'The companion journey was cancelled.');
  return { ...trip, status: 'CANCELLED', endedAt: now, sharingActive: false, consent: { traveller: false, volunteer: false } };
}

export async function setTripConsent(ctx: WorkflowContext, tripId: string, userId: string, granted: boolean): Promise<CompanionTrip> {
  const trip = await ctx.store.getTrip(tripId);
  if (!trip) throw new Error('Trip not found');
  assertParticipant(trip, userId);
  return ctx.store.setConsent(tripId, userId === trip.travellerId ? 'traveller' : 'volunteer', granted);
}

/** Reports are stored; a report also moves the request to REPORTED. */
export async function reportParticipant(
  ctx: WorkflowContext,
  input: { reporterId: string; reportedId: string; category: 'INAPPROPRIATE_BEHAVIOUR' | 'DID_NOT_ARRIVE' | 'MISLEADING_PROFILE' | 'HARASSMENT' | 'OTHER'; details?: string; requestId?: string; tripId?: string }
) {
  return ctx.store.reportUser(input);
}

/**
 * Blocking is symmetric for matching purposes: the matcher reads both directions, so either
 * side blocking prevents a future match.
 */
export async function blockParticipant(ctx: WorkflowContext, blockerId: string, blockedId: string): Promise<void> {
  if (blockerId === blockedId) throw new Error('You cannot block yourself');
  await ctx.store.blockUser(blockerId, blockedId);
}

/** Volunteer accept, persisted, with the traveller notified (Step 7-8). */
export async function volunteerAccepts(ctx: WorkflowContext, requestId: string, volunteerId: string, volunteerName: string) {
  // The rules forbid a volunteer writing the request status, so real acceptance is server-side.
  if (!ctx.store.isLocal) {
    const token = await getIdToken();
    const response = await fetch('/api/volunteer/acceptRequest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ requestId }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return { accepted: false, reason: payload.reason ?? payload.error ?? 'ALREADY_TAKEN' };
    return { accepted: true };
  }

  const { acceptRequestAsVolunteer } = await import('./volunteerStore');
  const result = await acceptRequestAsVolunteer(ctx.store, requestId, volunteerId, volunteerName);
  if (result.accepted) {
    const request = await ctx.store.getRequest(requestId);
    if (request) {
      await ctx.store.writeNotification(
        buildNotification(request.travellerId, 'TRAVELLER_VOLUNTEER_ACCEPTED', 'A volunteer accepted your request. Approve them to continue.', { requestId })
      );
    }
  }
  return result;
}

/** Volunteer sees only coarse areas and estimates (Phase 8C). */
export async function listIncomingRequests(store: VolunteerStore, volunteerId: string) {
  return store.listVolunteerRequests(volunteerId);
}

export function toVisibleRequest(request: AssistanceRequest) {
  return toVolunteerVisible(request, {
    routeOverlapPercent: 0, estimatedExtraDistanceMetres: 0, estimatedExtraTimeSeconds: 0,
    departureDiffMinutes: 0, expiresAt: request.expiresAt,
  });
}

function assertParticipant(trip: CompanionTrip, userId: string) {
  if (userId !== trip.travellerId && userId !== trip.volunteerId) {
    throw new Error('Only trip participants can perform this action');
  }
}

async function notifyOther(
  store: VolunteerStore, trip: CompanionTrip, actorId: string,
  type: 'TRAVELLER_TRIP_STARTED' | 'TRAVELLER_TRIP_COMPLETED' | 'VOLUNTEER_TRIP_CANCELLED',
  message: string
) {
  const recipient = actorId === trip.travellerId ? trip.volunteerId : trip.travellerId;
  await store.writeNotification(buildNotification(recipient, type, message, { requestId: trip.requestId, tripId: trip.tripId }));
}

import { addDoc, collection, doc, getDoc, getDocs, query, runTransaction, setDoc, updateDoc, where } from 'firebase/firestore';
import type { FieldValue } from 'firebase/firestore';
import { getFirebaseDb } from './firebaseClient';
import type { AvailabilityInput, VolunteerStore } from './volunteerStore';
import { toAvailabilityDocument } from './volunteerStore';
import { COLLECTIONS } from '../types/persistence.types';
import type { VolunteerAvailability, UserReport, ReportCategory } from '../types/persistence.types';
import type { AssistanceRequest, AssistanceRequestStatus, VolunteerVisibleRequest } from '../types/request.types';
import type { AppNotification } from '../types/notification.types';
import type { CompanionTrip, SharedLocation } from '../types/trip.types';
import type { VolunteerProfile } from '../types/volunteer.types';
import { canShareLocation } from '../types/trip.types';

/** Fields a volunteer may see before the traveller approves. Route geometry never leaves Firestore. */
function toVisible(request: AssistanceRequest): VolunteerVisibleRequest {
  return {
    requestId: request.requestId,
    originArea: request.originArea,
    destinationArea: request.destinationArea,
    departureTime: request.departureTime,
    assistanceType: request.assistanceType,
    routeOverlapPercent: 0,
    estimatedExtraDistanceMetres: 0,
    estimatedExtraTimeSeconds: 0,
    departureDiffMinutes: 0,
    expiresAt: request.expiresAt,
    status: request.status,
  };
}

/**
 * Firestore implementation. Acceptance uses a transaction that re-reads the status, which is the
 * server-enforced guarantee that two volunteers cannot both take the same request.
 */
export class FirestoreStore implements VolunteerStore {
  readonly isLocal = false;
  private db = () => getFirebaseDb();

  async listAvailableVolunteers(now: string): Promise<VolunteerAvailability[]> {
    const q = query(
      collection(this.db(), COLLECTIONS.volunteerAvailability),
      where('available', '==', true),
      where('departureTime', '>=', now)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VolunteerAvailability);
  }

  async getRequest(requestId: string): Promise<AssistanceRequest | null> {
    const snap = await getDoc(doc(this.db(), COLLECTIONS.assistanceRequests, requestId));
    return snap.exists() ? (snap.data() as AssistanceRequest) : null;
  }

  async compareAndSetRequestStatus(
    requestId: string,
    expected: AssistanceRequestStatus[],
    patch: Partial<AssistanceRequest> & { status: AssistanceRequestStatus }
  ): Promise<boolean> {
    const db = this.db();
    const ref = doc(db, COLLECTIONS.assistanceRequests, requestId);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('MISSING');
        const current = snap.data().status as AssistanceRequestStatus;
        if (!expected.includes(current)) throw new Error('CONFLICT');
        tx.update(ref, patch as Record<string, FieldValue | Partial<unknown> | undefined>);
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === 'CONFLICT' || message === 'MISSING') return false;
      throw error;
    }
  }

  async getBlockedIds(userId: string): Promise<string[]> {
    const snap = await getDocs(query(collection(this.db(), COLLECTIONS.userBlocks), where('blockerId', '==', userId)));
    return snap.docs.map((d) => (d.data() as { blockedId: string }).blockedId);
  }

  async saveAvailability(input: AvailabilityInput): Promise<void> {
    await setDoc(doc(this.db(), COLLECTIONS.volunteerAvailability, input.volunteerId), toAvailabilityDocument(input));
  }
  async getAvailability(volunteerId: string): Promise<VolunteerAvailability | null> {
    const snap = await getDoc(doc(this.db(), COLLECTIONS.volunteerAvailability, volunteerId));
    return snap.exists() ? (snap.data() as VolunteerAvailability) : null;
  }

  async createRequest(r: AssistanceRequest): Promise<void> {
    await setDoc(doc(this.db(), COLLECTIONS.assistanceRequests, r.requestId), r);
  }
  async listTravellerRequests(travellerId: string): Promise<AssistanceRequest[]> {
    const snap = await getDocs(query(collection(this.db(), COLLECTIONS.assistanceRequests), where('travellerId', '==', travellerId)));
    return snap.docs.map((d) => d.data() as AssistanceRequest);
  }
  async listVolunteerRequests(volunteerId: string): Promise<VolunteerVisibleRequest[]> {
    // Candidate documents are written by the matcher; only notified requests are shown.
    const snap = await getDocs(query(collection(this.db(), COLLECTIONS.matchCandidates), where('volunteerId', '==', volunteerId)));
    const results: VolunteerVisibleRequest[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      if (data.declined === true) continue;
      const request = await this.getRequest(data.requestId as string);
      if (request && request.status === 'VOLUNTEER_NOTIFIED') {
        results.push({ ...toVisible(request), ...(data.visible ?? {}) });
      }
    }
    return results;
  }

  async getVolunteerProfile(uid: string): Promise<VolunteerProfile | null> {
    const snap = await getDoc(doc(this.db(), COLLECTIONS.volunteerProfiles, uid));
    return snap.exists() ? (snap.data() as VolunteerProfile) : null;
  }
  async saveVolunteerProfile(p: VolunteerProfile): Promise<void> {
    const ref = doc(this.db(), COLLECTIONS.volunteerProfiles, p.uid);
    const existing = await getDoc(ref);
    // Verification is server-owned; a client save never promotes itself.
    const verificationStatus = existing.exists() ? (existing.data().verificationStatus ?? 'UNVERIFIED') : 'UNVERIFIED';
    await setDoc(ref, { ...p, verificationStatus });
  }

  async createTrip(trip: CompanionTrip): Promise<void> {
    await setDoc(doc(this.db(), COLLECTIONS.companionTrips, trip.tripId), {
      ...trip,
      participantIds: [trip.travellerId, trip.volunteerId],
    });
  }
  async getTrip(tripId: string): Promise<CompanionTrip | null> {
    const snap = await getDoc(doc(this.db(), COLLECTIONS.companionTrips, tripId));
    return snap.exists() ? (snap.data() as CompanionTrip) : null;
  }
  async listTrips(userId: string): Promise<CompanionTrip[]> {
    const snap = await getDocs(query(collection(this.db(), COLLECTIONS.companionTrips), where('participantIds', 'array-contains', userId)));
    return snap.docs.map((d) => d.data() as CompanionTrip);
  }
  async updateTrip(tripId: string, patch: Partial<CompanionTrip>): Promise<void> {
    await updateDoc(doc(this.db(), COLLECTIONS.companionTrips, tripId), patch as Record<string, FieldValue | Partial<unknown> | undefined>);
  }
  async setConsent(tripId: string, role: 'traveller' | 'volunteer', granted: boolean): Promise<CompanionTrip> {
    await updateDoc(doc(this.db(), COLLECTIONS.companionTrips, tripId), { [`consent.${role}`]: granted });
    const trip = await this.getTrip(tripId);
    if (!trip) throw new Error('Trip not found');
    const sharingActive = canShareLocation(trip);
    await updateDoc(doc(this.db(), COLLECTIONS.companionTrips, tripId), { sharingActive });
    return { ...trip, sharingActive };
  }

  async writeNotification(n: AppNotification): Promise<void> {
    // Deterministic id makes a repeated write idempotent rather than a duplicate.
    await setDoc(doc(this.db(), COLLECTIONS.notifications, n.notificationId), n);
  }
  async listNotifications(recipientId: string): Promise<AppNotification[]> {
    const snap = await getDocs(query(collection(this.db(), COLLECTIONS.notifications), where('recipientId', '==', recipientId)));
    return snap.docs.map((d) => d.data() as AppNotification);
  }
  async markNotificationRead(notificationId: string): Promise<void> {
    await updateDoc(doc(this.db(), COLLECTIONS.notifications, notificationId), { read: true });
  }

  async blockUser(blockerId: string, blockedId: string): Promise<void> {
    await setDoc(doc(this.db(), COLLECTIONS.userBlocks, `${blockerId}_${blockedId}`), {
      blockerId, blockedId, createdAt: new Date().toISOString(),
    });
  }
  async reportUser(input: {
    reporterId: string; reportedId: string; category: ReportCategory; details?: string; requestId?: string; tripId?: string;
  }): Promise<UserReport> {
    const report: UserReport = {
      reportId: '',
      reporterId: input.reporterId,
      reportedId: input.reportedId,
      category: input.category,
      details: input.details,
      requestId: input.requestId,
      tripId: input.tripId,
      createdAt: new Date().toISOString(),
      status: 'OPEN',
    };
    const ref = await addDoc(collection(this.db(), COLLECTIONS.userReports), report);
    return { ...report, reportId: ref.id };
  }

  async writeLiveLocation(tripId: string, update: { latitude: number; longitude: number; updatedBy: string }): Promise<void> {
    const trip = await this.getTrip(tripId);
    if (!trip) throw new Error('Trip not found');
    if (!canShareLocation(trip)) throw new Error('Location sharing is not active for this trip');
    if (update.updatedBy !== trip.travellerId && update.updatedBy !== trip.volunteerId) {
      throw new Error('Only the matched participants may share location');
    }
    // Single overwritten document: no location history is kept.
    await setDoc(doc(this.db(), COLLECTIONS.companionTrips, tripId, 'liveLocation', 'current'), {
      ...update, updatedAt: new Date().toISOString(),
    });
  }
  async readLiveLocation(tripId: string, userId: string): Promise<SharedLocation | null> {
    const trip = await this.getTrip(tripId);
    if (!trip || !canShareLocation(trip)) return null;
    if (userId !== trip.travellerId && userId !== trip.volunteerId) return null;
    const snap = await getDoc(doc(this.db(), COLLECTIONS.companionTrips, tripId, 'liveLocation', 'current'));
    return snap.exists() ? (snap.data() as SharedLocation) : null;
  }
}

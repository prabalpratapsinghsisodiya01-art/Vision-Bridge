import type { AssistanceRequest, AssistanceRequestStatus, VolunteerVisibleRequest } from '../types/request.types';
import type { VolunteerAvailability, UserReport, ReportCategory } from '../types/persistence.types';
import type { AppNotification } from '../types/notification.types';
import type { CompanionTrip, SharedLocation } from '../types/trip.types';
import type { VolunteerProfile } from '../types/volunteer.types';
import type { AvailabilityInput, VolunteerStore } from './volunteerStore';
import { toAvailabilityDocument } from './volunteerStore';
import { canShareLocation } from '../types/trip.types';

/** Simulated store for demo mode and tests. Never used in production paths. */
export class InMemoryStore implements VolunteerStore {
  readonly isLocal = true;
  private requests = new Map<string, AssistanceRequest>();
  private availability = new Map<string, VolunteerAvailability>();
  private blocks = new Map<string, string[]>();
  private profiles = new Map<string, VolunteerProfile>();
  private trips = new Map<string, CompanionTrip>();
  private notifications = new Map<string, AppNotification>();
  private live = new Map<string, SharedLocation>();
  private reports: UserReport[] = [];

  seedRequest(request: AssistanceRequest) {
    this.requests.set(request.requestId, { ...request });
  }
  seedAvailability(availability: VolunteerAvailability) {
    this.availability.set(availability.volunteerId, { ...availability });
  }
  seedBlock(blockerId: string, blockedId: string) {
    this.blocks.set(blockerId, [...(this.blocks.get(blockerId) ?? []), blockedId]);
  }

  async listAvailableVolunteers(now: string): Promise<VolunteerAvailability[]> {
    return [...this.availability.values()].filter((v) => v.available && new Date(v.departureTime).getTime() >= Date.parse(now));
  }
  async getRequest(requestId: string): Promise<AssistanceRequest | null> {
    const r = this.requests.get(requestId);
    return r ? { ...r } : null;
  }
  async compareAndSetRequestStatus(
    requestId: string,
    expected: AssistanceRequestStatus[],
    patch: Partial<AssistanceRequest> & { status: AssistanceRequestStatus }
  ): Promise<boolean> {
    const current = this.requests.get(requestId);
    if (!current || !expected.includes(current.status)) return false;
    this.requests.set(requestId, { ...current, ...patch });
    return true;
  }
  async getBlockedIds(userId: string): Promise<string[]> {
    return [...(this.blocks.get(userId) ?? [])];
  }

  async saveAvailability(input: AvailabilityInput): Promise<void> {
    this.availability.set(input.volunteerId, toAvailabilityDocument(input));
  }
  async getAvailability(volunteerId: string): Promise<VolunteerAvailability | null> {
    const a = this.availability.get(volunteerId);
    return a ? { ...a } : null;
  }

  async createRequest(r: AssistanceRequest): Promise<void> {
    this.requests.set(r.requestId, { ...r });
  }
  async listTravellerRequests(travellerId: string): Promise<AssistanceRequest[]> {
    return [...this.requests.values()].filter((r) => r.travellerId === travellerId).map((r) => ({ ...r }));
  }
  async listVolunteerRequests(volunteerId: string): Promise<VolunteerVisibleRequest[]> {
    const blocked = await this.getBlockedIds(volunteerId);
    return [...this.requests.values()]
      .filter((r) => r.status === 'VOLUNTEER_NOTIFIED' && !blocked.includes(r.travellerId))
      .map((r) => ({
        requestId: r.requestId,
        originArea: r.originArea,
        destinationArea: r.destinationArea,
        departureTime: r.departureTime,
        assistanceType: r.assistanceType,
        routeOverlapPercent: 0,
        estimatedExtraDistanceMetres: 0,
        estimatedExtraTimeSeconds: 0,
        departureDiffMinutes: 0,
        expiresAt: r.expiresAt,
        status: r.status,
      }));
  }

  async getVolunteerProfile(uid: string): Promise<VolunteerProfile | null> {
    const p = this.profiles.get(uid);
    return p ? { ...p } : null;
  }
  async saveVolunteerProfile(p: VolunteerProfile): Promise<void> {
    // Verification status is server-owned: a client save can never promote itself.
    const existing = this.profiles.get(p.uid);
    this.profiles.set(p.uid, { ...p, verificationStatus: existing?.verificationStatus ?? 'UNVERIFIED' });
  }

  async createTrip(trip: CompanionTrip): Promise<void> {
    this.trips.set(trip.tripId, { ...trip });
  }
  async getTrip(tripId: string): Promise<CompanionTrip | null> {
    const t = this.trips.get(tripId);
    return t ? { ...t } : null;
  }
  async listTrips(userId: string): Promise<CompanionTrip[]> {
    return [...this.trips.values()].filter((t) => t.travellerId === userId || t.volunteerId === userId).map((t) => ({ ...t }));
  }
  async updateTrip(tripId: string, patch: Partial<CompanionTrip>): Promise<void> {
    const t = this.trips.get(tripId);
    if (!t) throw new Error('Trip not found');
    this.trips.set(tripId, { ...t, ...patch });
  }
  async setConsent(tripId: string, role: 'traveller' | 'volunteer', granted: boolean): Promise<CompanionTrip> {
    const t = this.trips.get(tripId);
    if (!t) throw new Error('Trip not found');
    const consent = { ...t.consent, [role]: granted };
    const next: CompanionTrip = { ...t, consent, sharingActive: canShareLocation({ ...t, consent }) };
    this.trips.set(tripId, next);
    return { ...next };
  }

  async writeNotification(n: AppNotification): Promise<void> {
    // Same (recipient, type, request, trip) is written once; a repeat is a no-op.
    const key = `${n.recipientId}|${n.type}|${n.requestId ?? ''}|${n.tripId ?? ''}`;
    for (const existing of this.notifications.values()) {
      if (`${existing.recipientId}|${existing.type}|${existing.requestId ?? ''}|${existing.tripId ?? ''}` === key) return;
    }
    this.notifications.set(n.notificationId, { ...n });
  }
  async listNotifications(recipientId: string): Promise<AppNotification[]> {
    return [...this.notifications.values()].filter((n) => n.recipientId === recipientId).map((n) => ({ ...n }));
  }
  async markNotificationRead(notificationId: string): Promise<void> {
    const n = this.notifications.get(notificationId);
    if (n) this.notifications.set(notificationId, { ...n, read: true });
  }

  async blockUser(blockerId: string, blockedId: string): Promise<void> {
    const current = this.blocks.get(blockerId) ?? [];
    if (!current.includes(blockedId)) this.blocks.set(blockerId, [...current, blockedId]);
  }
  async reportUser(input: {
    reporterId: string; reportedId: string; category: ReportCategory; details?: string; requestId?: string; tripId?: string;
  }): Promise<UserReport> {
    const report: UserReport = {
      reportId: `report-${this.reports.length + 1}`,
      reporterId: input.reporterId,
      reportedId: input.reportedId,
      category: input.category,
      details: input.details,
      requestId: input.requestId,
      tripId: input.tripId,
      createdAt: new Date().toISOString(),
      status: 'OPEN',
    };
    this.reports.push(report);
    return { ...report };
  }

  async writeLiveLocation(tripId: string, update: { latitude: number; longitude: number; updatedBy: string }): Promise<void> {
    const t = this.trips.get(tripId);
    if (!t) throw new Error('Trip not found');
    if (!canShareLocation(t)) throw new Error('Location sharing is not active for this trip');
    if (update.updatedBy !== t.travellerId && update.updatedBy !== t.volunteerId) {
      throw new Error('Only the matched participants may share location');
    }
    this.live.set(tripId, { longitude: update.longitude, latitude: update.latitude, updatedBy: update.updatedBy, updatedAt: new Date().toISOString() });
  }
  async readLiveLocation(tripId: string, userId: string): Promise<SharedLocation | null> {
    const t = this.trips.get(tripId);
    if (!t || !canShareLocation(t)) return null;
    if (userId !== t.travellerId && userId !== t.volunteerId) return null;
    return this.live.get(tripId) ?? null;
  }
}

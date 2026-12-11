import type { AssistanceRequest, AssistanceRequestStatus } from '../types/request.types';
import type { VolunteerAvailability } from '../types/persistence.types';
import type { VolunteerStore } from './volunteerStore';

/** Simulated store for demo mode and tests. Never used in production paths. */
export class InMemoryStore implements VolunteerStore {
  private requests = new Map<string, AssistanceRequest>();
  private availability = new Map<string, VolunteerAvailability>();
  private blocks = new Map<string, string[]>();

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
}

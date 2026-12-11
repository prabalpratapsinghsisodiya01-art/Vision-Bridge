import { collection, doc, getDoc, getDocs, query, runTransaction, where } from 'firebase/firestore';
import { getFirebaseDb } from './firebaseClient';
import type { VolunteerStore } from './volunteerStore';
import { COLLECTIONS } from '../types/persistence.types';
import type { VolunteerAvailability } from '../types/persistence.types';
import type { AssistanceRequest, AssistanceRequestStatus } from '../types/request.types';

/**
 * Firestore implementation. Acceptance uses a transaction that re-reads the status, which is the
 * server-enforced guarantee that two volunteers cannot both take the same request.
 */
export class FirestoreStore implements VolunteerStore {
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
        tx.update(ref, patch as Record<string, unknown>);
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
}

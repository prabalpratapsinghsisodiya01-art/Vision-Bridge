import type { NextApiRequest, NextApiResponse } from 'next';
import { HttpError, verifyVolunteerApiAuth } from '../../../features/volunteer/services/firebaseAdmin';
import { COLLECTIONS } from '../../../features/volunteer/types/persistence.types';

/**
 * Server-side volunteer decline: marks the caller's matchCandidates doc as declined so it no
 * longer appears on their dashboard, and if no active candidates remain, moves the request to DECLINED.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await verifyVolunteerApiAuth(req, res);
  if (!ctx) return;

  const { requestId } = req.body ?? {};
  if (typeof requestId !== 'string' || !requestId) {
    return res.status(400).json({ error: 'requestId is required' });
  }

  const { db, decoded } = ctx;
  const nowIso = new Date().toISOString();

  try {
    const reqRef = db.collection(COLLECTIONS.assistanceRequests).doc(requestId);
    const candRef = db.collection(COLLECTIONS.matchCandidates).doc(`${requestId}_${decoded.uid}`);

    await db.runTransaction(async (tx) => {
      const [reqSnap, candSnap] = await Promise.all([tx.get(reqRef), tx.get(candRef)]);
      if (!reqSnap.exists) throw new HttpError(404, 'Request not found');
      const request = reqSnap.data()!;
      if (request.travellerId === decoded.uid) {
        throw new HttpError(403, 'The traveller cannot decline their own request as a volunteer');
      }
      if (!candSnap.exists) {
        throw new HttpError(403, 'You are not a matched candidate for this request');
      }

      tx.update(candRef, { declined: true, updatedAt: nowIso });

      if (request.status === 'VOLUNTEER_NOTIFIED') {
        const siblingsSnap = await tx.get(
          db.collection(COLLECTIONS.matchCandidates).where('requestId', '==', requestId)
        );
        const anyRemaining = siblingsSnap.docs.some(
          (d) => d.id !== candRef.id && d.data().declined !== true
        );
        if (!anyRemaining) {
          tx.update(reqRef, { status: 'DECLINED', updatedAt: nowIso });
        }
      }
    });

    return res.status(200).json({ declined: true });
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    const message = error instanceof Error ? error.message : 'Decline failed';
    console.error('declineRequest failed:', message);
    return res.status(500).json({ error: message });
  }
}

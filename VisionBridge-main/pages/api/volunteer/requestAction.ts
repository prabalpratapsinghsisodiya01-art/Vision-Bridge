import type { NextApiRequest, NextApiResponse } from 'next';
import { HttpError, verifyVolunteerApiAuth } from '../../../features/volunteer/services/firebaseAdmin';
import { COLLECTIONS } from '../../../features/volunteer/types/persistence.types';

type RequestAction = 'cancel' | 'rejectVolunteer';

/**
 * Server-side traveller request actions ('cancel' or 'rejectVolunteer') that change request
 * status or write notifications, both of which firestore.rules denies to clients.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await verifyVolunteerApiAuth(req, res);
  if (!ctx) return;

  const { requestId, action } = req.body ?? {};
  if (typeof requestId !== 'string' || !requestId) {
    return res.status(400).json({ error: 'requestId is required' });
  }
  if (action !== 'cancel' && action !== 'rejectVolunteer') {
    return res.status(400).json({ error: "action must be 'cancel' or 'rejectVolunteer'" });
  }

  const { db, decoded } = ctx;
  const nowIso = new Date().toISOString();

  try {
    const reqRef = db.collection(COLLECTIONS.assistanceRequests).doc(requestId);
    const nextStatus = await db.runTransaction(async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists) throw new HttpError(404, 'Request not found');
      const request = snap.data()!;
      if (request.travellerId !== decoded.uid) {
        throw new HttpError(403, 'Only the traveller can update this request');
      }

      if (action === 'cancel') {
        const cancellable = ['DRAFT', 'PENDING_MATCHING', 'VOLUNTEER_NOTIFIED', 'VOLUNTEER_ACCEPTED'];
        if (!cancellable.includes(request.status)) {
          throw new HttpError(409, `Cannot cancel request in status '${request.status}'`);
        }
        tx.update(reqRef, { status: 'CANCELLED', cancelledAt: nowIso, updatedAt: nowIso });
        if (request.matchedVolunteerId) {
          const notifId = `${request.matchedVolunteerId}:VOLUNTEER_REQUEST_CANCELLED:${requestId}`;
          tx.set(db.collection(COLLECTIONS.notifications).doc(notifId), {
            notificationId: notifId,
            recipientId: request.matchedVolunteerId,
            type: 'VOLUNTEER_REQUEST_CANCELLED',
            requestId,
            message: 'The traveller cancelled this assistance request.',
            createdAt: nowIso,
            read: false,
          });
        }
        return 'CANCELLED';
      }

      // action === 'rejectVolunteer'
      if (request.status !== 'VOLUNTEER_ACCEPTED') {
        throw new HttpError(409, `Request is '${request.status}', not awaiting volunteer approval`);
      }
      tx.update(reqRef, { status: 'DECLINED', updatedAt: nowIso });
      if (request.matchedVolunteerId) {
        const notifId = `${request.matchedVolunteerId}:VOLUNTEER_REQUEST_DECLINED_BY_TRAVELLER:${requestId}`;
        tx.set(db.collection(COLLECTIONS.notifications).doc(notifId), {
          notificationId: notifId,
          recipientId: request.matchedVolunteerId,
          type: 'VOLUNTEER_REQUEST_DECLINED_BY_TRAVELLER',
          requestId,
          message: 'The traveller declined your help for this request.',
          createdAt: nowIso,
          read: false,
        });
      }
      return 'DECLINED';
    });

    return res.status(200).json({ status: nextStatus });
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    const message = error instanceof Error ? error.message : 'Request action failed';
    console.error('requestAction failed:', message);
    return res.status(500).json({ error: message });
  }
}

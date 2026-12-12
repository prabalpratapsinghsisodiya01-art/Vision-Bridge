import type { NextApiRequest, NextApiResponse } from 'next';
import { HttpError, verifyVolunteerApiAuth } from '../../../features/volunteer/services/firebaseAdmin';
import { COLLECTIONS } from '../../../features/volunteer/types/persistence.types';
import type { CompanionTrip } from '../../../features/volunteer/types/trip.types';

type TripAction = 'start' | 'complete' | 'cancel';

/**
 * Server-side trip lifecycle transitions ('start', 'complete', 'cancel').
 * Updates companionTrips, syncs assistanceRequests.status, and writes the counterpart's notification.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await verifyVolunteerApiAuth(req, res);
  if (!ctx) return;

  const { tripId, action } = req.body ?? {};
  if (typeof tripId !== 'string' || !tripId) {
    return res.status(400).json({ error: 'tripId is required' });
  }
  if (action !== 'start' && action !== 'complete' && action !== 'cancel') {
    return res.status(400).json({ error: "action must be 'start', 'complete', or 'cancel'" });
  }

  const { db, decoded } = ctx;
  const nowIso = new Date().toISOString();

  try {
    const tripRef = db.collection(COLLECTIONS.companionTrips).doc(tripId);
    const updatedTrip = await db.runTransaction(async (tx) => {
      const tripSnap = await tx.get(tripRef);
      if (!tripSnap.exists) throw new HttpError(404, 'Trip not found');
      const trip = tripSnap.data() as CompanionTrip;

      if (decoded.uid !== trip.travellerId && decoded.uid !== trip.volunteerId) {
        throw new HttpError(403, 'Only trip participants can perform this action');
      }

      const reqRef = db.collection(COLLECTIONS.assistanceRequests).doc(trip.requestId);
      const reqSnap = await tx.get(reqRef);
      const recipient = decoded.uid === trip.travellerId ? trip.volunteerId : trip.travellerId;

      if (action === 'start') {
        if (trip.status !== 'MATCHED') {
          throw new HttpError(409, 'Only a matched trip can start');
        }
        const patch = { status: 'ACTIVE' as const, startedAt: nowIso };
        tx.update(tripRef, patch);
        if (reqSnap.exists && reqSnap.data()?.status === 'MATCHED') {
          tx.update(reqRef, { status: 'ACTIVE_TRIP', updatedAt: nowIso });
        }
        const notifId = `${recipient}:TRAVELLER_TRIP_STARTED:${tripId}`;
        tx.set(db.collection(COLLECTIONS.notifications).doc(notifId), {
          notificationId: notifId,
          recipientId: recipient,
          type: 'TRAVELLER_TRIP_STARTED',
          requestId: trip.requestId,
          tripId,
          message: 'Your companion journey has started.',
          createdAt: nowIso,
          read: false,
        });
        return { ...trip, ...patch };
      }

      if (trip.status === 'COMPLETED' || trip.status === 'CANCELLED') {
        throw new HttpError(409, `Trip is already '${trip.status}'`);
      }

      if (action === 'complete') {
        const patch = {
          status: 'COMPLETED' as const,
          endedAt: nowIso,
          sharingActive: false,
          consent: { traveller: false, volunteer: false },
        };
        tx.update(tripRef, patch);
        if (reqSnap.exists && ['ACTIVE_TRIP', 'MATCHED'].includes(reqSnap.data()?.status)) {
          tx.update(reqRef, { status: 'COMPLETED', completedAt: nowIso, updatedAt: nowIso });
        }
        const notifId = `${recipient}:TRAVELLER_TRIP_COMPLETED:${tripId}`;
        tx.set(db.collection(COLLECTIONS.notifications).doc(notifId), {
          notificationId: notifId,
          recipientId: recipient,
          type: 'TRAVELLER_TRIP_COMPLETED',
          requestId: trip.requestId,
          tripId,
          message: 'Your companion journey has been completed.',
          createdAt: nowIso,
          read: false,
        });
        return { ...trip, ...patch };
      }

      // action === 'cancel'
      const patch = {
        status: 'CANCELLED' as const,
        endedAt: nowIso,
        sharingActive: false,
        consent: { traveller: false, volunteer: false },
      };
      tx.update(tripRef, patch);
      if (reqSnap.exists && ['MATCHED', 'ACTIVE_TRIP'].includes(reqSnap.data()?.status)) {
        tx.update(reqRef, { status: 'CANCELLED', cancelledAt: nowIso, updatedAt: nowIso });
      }
      const notifId = `${recipient}:VOLUNTEER_TRIP_CANCELLED:${tripId}`;
      tx.set(db.collection(COLLECTIONS.notifications).doc(notifId), {
        notificationId: notifId,
        recipientId: recipient,
        type: 'VOLUNTEER_TRIP_CANCELLED',
        requestId: trip.requestId,
        tripId,
        message: 'The companion journey was cancelled.',
        createdAt: nowIso,
        read: false,
      });
      return { ...trip, ...patch };
    });

    return res.status(200).json({ trip: updatedTrip });
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    const message = error instanceof Error ? error.message : 'Trip action failed';
    console.error('tripAction failed:', message);
    return res.status(500).json({ error: message });
  }
}

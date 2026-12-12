import type { NextApiRequest, NextApiResponse } from 'next';
import { HttpError, verifyVolunteerApiAuth } from '../../../features/volunteer/services/firebaseAdmin';
import { COLLECTIONS, type VolunteerAvailability } from '../../../features/volunteer/types/persistence.types';
import type { AssistanceRequest } from '../../../features/volunteer/types/request.types';
import { matchVolunteers } from '../../../features/volunteer/utils/matchScoring';

/**
 * Server-side route matching: loads available volunteers and blocks via Admin SDK,
 * writes matchCandidates/{requestId}_{volunteerId} (which firestore.rules denies to clients),
 * and transitions the request to VOLUNTEER_NOTIFIED when candidates are found.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await verifyVolunteerApiAuth(req, res);
  if (!ctx) return;

  const { requestId } = req.body ?? {};
  if (typeof requestId !== 'string' || !requestId) {
    return res.status(400).json({ error: 'requestId is required' });
  }

  const { db, decoded } = ctx;
  const now = new Date();
  const nowIso = now.toISOString();

  try {
    const reqRef = db.collection(COLLECTIONS.assistanceRequests).doc(requestId);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) throw new HttpError(404, 'Request not found');

    const request = reqSnap.data() as AssistanceRequest;
    if (request.travellerId !== decoded.uid) {
      throw new HttpError(403, 'Only the traveller can match this request');
    }
    if (request.status !== 'PENDING_MATCHING') {
      throw new HttpError(409, `Request is '${request.status}', not pending matching`);
    }
    if (!request.route || request.route.path.length < 2) {
      throw new HttpError(400, 'Request has no walking route geometry');
    }

    const [availSnap, travellerBlocksSnap] = await Promise.all([
      db
        .collection(COLLECTIONS.volunteerAvailability)
        .where('available', '==', true)
        .where('departureTime', '>=', nowIso)
        .get(),
      db.collection(COLLECTIONS.userBlocks).where('blockerId', '==', request.travellerId).get(),
    ]);

    const available = availSnap.docs.map((d) => d.data() as VolunteerAvailability);
    const travellerBlocked = travellerBlocksSnap.docs.map((d) => (d.data() as { blockedId: string }).blockedId);

    const options = await Promise.all(
      available.map(async (v) => {
        const blocksSnap = await db.collection(COLLECTIONS.userBlocks).where('blockerId', '==', v.volunteerId).get();
        return {
          volunteerId: v.volunteerId,
          available: v.available,
          route: v.routePath,
          departureTime: v.departureTime,
          maxExtraDistanceMetres: v.maxExtraDistanceMetres,
          maxExtraTimeSeconds: v.maxExtraTimeSeconds,
          blockedUserIds: blocksSnap.docs.map((d) => (d.data() as { blockedId: string }).blockedId),
        };
      })
    );

    const matchResult = matchVolunteers(
      {
        travellerId: request.travellerId,
        route: request.route.path,
        departureTime: request.departureTime,
        blockedUserIds: travellerBlocked,
      },
      options,
      {},
      now
    );

    if (matchResult.candidates.length > 0) {
      const batch = db.batch();
      for (const candidate of matchResult.candidates) {
        const candRef = db.collection(COLLECTIONS.matchCandidates).doc(`${requestId}_${candidate.volunteerId}`);
        batch.set(candRef, {
          requestId,
          volunteerId: candidate.volunteerId,
          declined: false,
          visible: {
            routeOverlapPercent: candidate.routeOverlapPercent,
            estimatedExtraDistanceMetres: candidate.estimatedExtraDistanceMetres,
            estimatedExtraTimeSeconds: candidate.estimatedExtraTimeSeconds,
            departureDiffMinutes: candidate.departureDiffMinutes,
            expiresAt: candidate.expiresAt,
          },
          createdAt: nowIso,
        });

        const notifId = `${candidate.volunteerId}:VOLUNTEER_NEW_REQUEST:${requestId}`;
        batch.set(db.collection(COLLECTIONS.notifications).doc(notifId), {
          notificationId: notifId,
          recipientId: candidate.volunteerId,
          type: 'VOLUNTEER_NEW_REQUEST',
          requestId,
          message: `A traveller near ${request.originArea} needs assistance.`,
          createdAt: nowIso,
          read: false,
        });
      }

      batch.update(reqRef, {
        status: 'VOLUNTEER_NOTIFIED',
        updatedAt: nowIso,
      });
      await batch.commit();
    }

    return res.status(200).json({
      matchedCount: matchResult.candidates.length,
      status: matchResult.candidates.length > 0 ? 'VOLUNTEER_NOTIFIED' : request.status,
    });
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    const message = error instanceof Error ? error.message : 'Matching failed';
    console.error('matchRequest failed:', message);
    return res.status(500).json({ error: message });
  }
}

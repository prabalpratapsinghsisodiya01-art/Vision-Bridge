import type { NextApiRequest, NextApiResponse } from 'next';

/**
 * Server-side approval. The client cannot perform these writes itself: firestore.rules denies
 * client updates to request status, companionTrips and notifications, which is the correct
 * least-privilege stance. This route verifies the caller's Firebase ID token, performs the
 * approval in a transaction, and is the only path that creates a trip.
 *
 * Requires a Firebase service account in FIREBASE_SERVICE_ACCOUNT (JSON). Without it the route
 * fails loudly rather than silently falling back to a client write.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  const { requestId } = req.body ?? {};
  if (typeof requestId !== 'string' || !requestId) {
    return res.status(400).json({ error: 'requestId is required' });
  }

  const authorization = req.headers.authorization ?? '';
  if (!authorization.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing bearer token' });
  }

  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!rawServiceAccount) {
    return res.status(503).json({ error: 'FIREBASE_SERVICE_ACCOUNT is not configured' });
  }

  try {
    const admin = await getAdmin();
    const decoded = await admin.auth().verifyIdToken(authorization.slice('Bearer '.length));
    const db = admin.firestore();
    const requestRef = db.collection('assistanceRequests').doc(requestId);

    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(requestRef);
      if (!snap.exists) throw new HttpError(404, 'Request not found');
      const request = snap.data()!;

      // Only the traveller who owns the request may approve it.
      if (request.travellerId !== decoded.uid) throw new HttpError(403, 'Only the traveller can approve this volunteer');
      if (!request.matchedVolunteerId) throw new HttpError(409, 'No volunteer has accepted this request yet');
      if (request.status !== 'VOLUNTEER_ACCEPTED') throw new HttpError(409, `Request is '${request.status}', not awaiting approval`);

      const tripRef = db.collection('companionTrips').doc(`${requestId}-trip`);
      const existingTrip = await tx.get(tripRef);
      if (existingTrip.exists) throw new HttpError(409, 'A trip already exists for this request');

      const now = new Date();
      const trip = {
        tripId: tripRef.id,
        requestId,
        travellerId: request.travellerId,
        travellerName: request.travellerDisplayName ?? 'Traveller',
        volunteerId: request.matchedVolunteerId,
        volunteerName: request.matchedVolunteerName ?? 'Volunteer',
        participantIds: [request.travellerId, request.matchedVolunteerId],
        status: 'MATCHED',
        meetingPoint: request.route?.path?.[0] ?? { latitude: 0, longitude: 0 },
        meetingInstructions: `Meet at ${request.originArea}.`,
        consent: { traveller: false, volunteer: false },
        sharingActive: false,
        createdAt: now.toISOString(),
        sessionExpiresAt: new Date(now.getTime() + 3 * 3600 * 1000).toISOString(),
      };

      tx.update(requestRef, { status: 'MATCHED', updatedAt: now.toISOString() });
      tx.set(tripRef, trip);
      // Notification recipient is derived from the request, never from caller input.
      tx.set(db.collection('notifications').doc(`${request.matchedVolunteerId}:VOLUNTEER_TRAVELLER_APPROVED:${requestId}`), {
        notificationId: `${request.matchedVolunteerId}:VOLUNTEER_TRAVELLER_APPROVED:${requestId}`,
        recipientId: request.matchedVolunteerId,
        type: 'VOLUNTEER_TRAVELLER_APPROVED',
        requestId,
        tripId: tripRef.id,
        message: 'The traveller approved you for this request.',
        createdAt: now.toISOString(),
        read: false,
      });
      return trip;
    });

    return res.status(200).json({ trip: result });
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    const message = error instanceof Error ? error.message : 'Approval failed';
    console.error('approveRequest failed:', message);
    return res.status(500).json({ error: message });
  }
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Lazily initialise firebase-admin so the module can be imported without credentials present.
let adminInstance: typeof import('firebase-admin') | null = null;
async function getAdmin(): Promise<typeof import('firebase-admin')> {
  if (!adminInstance) {
    const admin = await import('firebase-admin');
    const credentials = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT as string);
    if (!admin.apps.length) {
      admin.initializeApp({ credential: admin.credential.cert(credentials) });
    }
    adminInstance = admin;
  }
  return adminInstance;
}

import type { NextApiRequest, NextApiResponse } from 'next';
import type { firestore } from 'firebase-admin';

/**
 * Server-side volunteer acceptance. firestore.rules do not permit a volunteer to write the
 * request's status, so acceptance must happen here: the caller's ID token is verified, the
 * request must still be acceptable, and the write is conditional inside a transaction.
 * Two volunteers accepting concurrently: exactly one wins.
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

  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    return res.status(503).json({ error: 'FIREBASE_SERVICE_ACCOUNT is not configured' });
  }

  try {
    const admin = await getAdmin();
    const decoded = await admin.auth().verifyIdToken(authorization.slice('Bearer '.length));
    const db = admin.firestore();
    const requestRef = db.collection('assistanceRequests').doc(requestId);
    const ACCEPTABLE = ['PENDING_MATCHING', 'VOLUNTEER_NOTIFIED'];

    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(requestRef);
      if (!snap.exists) return { status: 404, body: { error: 'Request not found' } };
      const request = snap.data() as firestore.DocumentData;

      if (request.travellerId === decoded.uid) {
        return { status: 403, body: { error: 'The traveller cannot accept their own request' } };
      }
      if (!ACCEPTABLE.includes(request.status)) {
        return { status: 409, body: { error: 'Request is no longer open', reason: 'NOT_ELIGIBLE_STATUS' } };
      }

      // Blocks are honoured in both directions before anyone is matched.
      const [blockedByTraveller, blockedByVolunteer] = await Promise.all([
        tx.get(db.collection('userBlocks').doc(`${request.travellerId}_${decoded.uid}`)),
        tx.get(db.collection('userBlocks').doc(`${decoded.uid}_${request.travellerId}`)),
      ]);
      if (blockedByTraveller.exists || blockedByVolunteer.exists) {
        return { status: 403, body: { error: 'Blocked', reason: 'BLOCKED' } };
      }

      const now = new Date().toISOString();
      const displayName = decoded.name || 'Volunteer';
      tx.update(requestRef, {
        status: 'VOLUNTEER_ACCEPTED',
        matchedVolunteerId: decoded.uid,
        matchedVolunteerName: displayName,
        updatedAt: now,
      });
      // Recipient is the request's traveller, never caller input.
      tx.set(db.collection('notifications').doc(`${request.travellerId}:TRAVELLER_VOLUNTEER_ACCEPTED:${requestId}`), {
        notificationId: `${request.travellerId}:TRAVELLER_VOLUNTEER_ACCEPTED:${requestId}`,
        recipientId: request.travellerId,
        type: 'TRAVELLER_VOLUNTEER_ACCEPTED',
        requestId,
        message: 'A volunteer accepted your request. Approve them to continue.',
        createdAt: now,
        read: false,
      });
      return { status: 200, body: { accepted: true } };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Acceptance failed';
    console.error('acceptRequest failed:', message);
    return res.status(500).json({ error: message });
  }
}

let adminInstance: typeof import('firebase-admin') | null = null;
async function getAdmin(): Promise<typeof import('firebase-admin')> {
  if (!adminInstance) {
    const admin = await import('firebase-admin');
    const credentials = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT as string);
    if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(credentials) });
    adminInstance = admin;
  }
  return adminInstance;
}

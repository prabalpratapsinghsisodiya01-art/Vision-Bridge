import type { NextApiRequest, NextApiResponse } from 'next';
import type { auth, firestore } from 'firebase-admin';

let adminInstance: typeof import('firebase-admin') | null = null;

/**
 * Lazily initialises firebase-admin so routes can be imported even when
 * FIREBASE_SERVICE_ACCOUNT is absent during build or local tests.
 */
export async function getAdmin(): Promise<typeof import('firebase-admin')> {
  if (!adminInstance) {
    const admin = await import('firebase-admin');
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT is not configured');
    }
    const credentials = JSON.parse(raw);
    if (!admin.apps.length) {
      admin.initializeApp({ credential: admin.credential.cert(credentials) });
    }
    adminInstance = admin;
  }
  return adminInstance;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface VerifiedVolunteerApiContext {
  admin: typeof import('firebase-admin');
  db: firestore.Firestore;
  decoded: auth.DecodedIdToken;
}

/**
 * Shared guard for volunteer API routes: enforces POST, Bearer ID token, and
 * FIREBASE_SERVICE_ACCOUNT availability before running privileged Firestore writes.
 */
export async function verifyVolunteerApiAuth(
  req: NextApiRequest,
  res: NextApiResponse
): Promise<VerifiedVolunteerApiContext | null> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    res.status(405).json({ error: `Method ${req.method} not allowed` });
    return null;
  }

  const authorization = req.headers.authorization ?? '';
  if (!authorization.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing bearer token' });
    return null;
  }

  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    res.status(503).json({ error: 'FIREBASE_SERVICE_ACCOUNT is not configured' });
    return null;
  }

  try {
    const admin = await getAdmin();
    const decoded = await admin.auth().verifyIdToken(authorization.slice('Bearer '.length));
    return { admin, db: admin.firestore(), decoded };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid authentication token';
    res.status(401).json({ error: message });
    return null;
  }
}

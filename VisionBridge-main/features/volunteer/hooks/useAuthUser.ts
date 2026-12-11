import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Auth, User } from 'firebase/auth';
import { onAuthStateChanged, signInAnonymously, signOut } from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from '../services/firebaseClient';

/**
 * Wraps the existing Firebase project's auth. If Firebase is not configured the hook reports
 * `configured: false` and the UI shows setup instructions instead of pretending to sign in.
 */
export function useAuthUser() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const configured = useMemo(isFirebaseConfigured, []);

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }
    let auth: Auth;
    try {
      auth = getFirebaseAuth();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Firebase auth unavailable');
      setLoading(false);
      return;
    }
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
  }, [configured]);

  const signIn = useCallback(async () => {
    setError(null);
    try {
      await signInAnonymously(getFirebaseAuth());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(getFirebaseAuth());
  }, []);

  return { user, loading, error, configured, signIn, signOutUser };
}

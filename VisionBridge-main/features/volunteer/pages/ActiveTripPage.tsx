import { Alert, AlertDescription, AlertIcon, Box, Button, Container, Heading, useToast } from '@chakra-ui/react';
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActiveCompanionTrip } from '../components/ActiveCompanionTrip';
import { AuthGate } from '../components/AuthGate';
import { EmptyState } from '../components/ui';
import { useAuthUser } from '../hooks/useAuthUser';
import { FirestoreStore } from '../services/firestoreStore';
import { isFirebaseConfigured } from '../services/firebaseClient';
import type { VolunteerStore } from '../services/volunteerStore';
import { blockParticipant, cancelTrip, completeTrip, reportParticipant, setTripConsent, startTrip } from '../services/companionTripService';
import type { CompanionTrip } from '../types/trip.types';
import type { ReportCategory } from '../types/persistence.types';

/**
 * Active trip screen. Trip state is owned by Firestore; the store enforces the consent rules so
 * location is never readable before both participants consent.
 */
export default function ActiveTripPage() {
  const auth = useAuthUser();
  const toast = useToast();
  const store: VolunteerStore | null = useMemo(() => (isFirebaseConfigured() ? new FirestoreStore() : null), []);
  const [trips, setTrips] = useState<CompanionTrip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!store || !auth.user) return;
    try {
      setTrips(await store.listTrips(auth.user.uid));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load journeys');
    }
  }, [store, auth.user]);

  useEffect(() => { void refresh(); }, [refresh]);

  const trip = trips.find((t) => t.tripId === (selectedId ?? trips.find((x) => x.status !== 'COMPLETED' && x.status !== 'CANCELLED')?.tripId)) ?? null;

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast({ title: success, status: 'success' });
      await refresh();
    } catch (e) {
      toast({ title: 'Action failed', description: e instanceof Error ? e.message : undefined, status: 'error' });
    }
  };

  const toggleConsent = (granted: boolean) =>
    trip && auth.user ? run(() => setTripConsent({ store: store! }, trip.tripId, auth.user!.uid, granted), granted ? 'Location sharing enabled' : 'Location sharing stopped') : Promise.resolve();

  return (
    <>
      <Head><title>Active companion journey - Vision Bridge</title></Head>
      <Container maxW="container.md" py={6}>
        <Heading as="h1" size="lg" mb={4}>Active companion journey</Heading>
        <AuthGate auth={auth}>
          {error && <Alert status="error" mb={3}><AlertIcon /><AlertDescription role="alert">{error}</AlertDescription></Alert>}
          {trip && auth.user && store ? (
            <ActiveCompanionTrip
              trip={trip}
              currentUserId={auth.user.uid}
              onToggleConsent={toggleConsent}
              onStart={() => run(() => startTrip({ store }, trip.tripId, auth.user!.uid), 'Journey started')}
              onEnd={() => run(() => completeTrip({ store }, trip.tripId, auth.user!.uid), 'Journey completed')}
              onCancel={() => run(() => cancelTrip({ store }, trip.tripId, auth.user!.uid), 'Journey cancelled')}
              onReport={async (input) => {
                await run(
                  () => reportParticipant({ store }, { ...input, requestId: trip.requestId, tripId: trip.tripId, reporterId: auth.user!.uid }),
                  'Report submitted'
                );
              }}
              onBlock={async (blockedId) => {
                await run(() => blockParticipant({ store }, auth.user!.uid, blockedId), 'User blocked');
              }}
            />
          ) : (
            <>
              <EmptyState message="No active journey. Journeys appear here once a volunteer has been approved." />
              {trips.length > 0 && (
                <Button mt={3} size="sm" variant="outline" onClick={() => setSelectedId(trips[0].tripId)}>View most recent journey</Button>
              )}
            </>
          )}
          <Box mt={4}>
            <Button as={Link} href="/volunteer" variant="link" mr={4}>Go to volunteer dashboard</Button>
            <Button as={Link} href="/volunteer/traveller" variant="link">Go to traveller assistance</Button>
          </Box>
        </AuthGate>
      </Container>
    </>
  );
}

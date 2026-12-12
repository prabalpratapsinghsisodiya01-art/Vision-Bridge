import { Alert, AlertDescription, AlertIcon, Box, Button, Container, Heading, Text, useToast } from '@chakra-ui/react';
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthGate } from '../components/AuthGate';
import { VolunteerAvailabilityToggle } from '../components/VolunteerAvailabilityToggle';
import { IncomingRequestCard } from '../components/IncomingRequestCard';
import { Section, StatusPill } from '../components/ui';
import { useAuthUser } from '../hooks/useAuthUser';
import { FirestoreStore } from '../services/firestoreStore';
import { isFirebaseConfigured } from '../services/firebaseClient';
import type { VolunteerStore } from '../services/volunteerStore';
import { volunteerAccepts, volunteerDeclines } from '../services/companionTripService';
import type { VolunteerVisibleRequest } from '../types/request.types';
import type { CompanionTrip } from '../types/trip.types';

export default function VolunteerPage() {
  const auth = useAuthUser();
  const toast = useToast();
  const store: VolunteerStore | null = useMemo(() => (isFirebaseConfigured() ? new FirestoreStore() : null), []);
  const [incoming, setIncoming] = useState<VolunteerVisibleRequest[]>([]);
  const [trips, setTrips] = useState<CompanionTrip[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!store || !auth.user) return;
    try {
      const [requests, allTrips] = await Promise.all([
        store.listVolunteerRequests(auth.user.uid),
        store.listTrips(auth.user.uid),
      ]);
      setIncoming(requests);
      setTrips(allTrips.filter((t) => t.volunteerId === auth.user?.uid));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load your requests');
    }
  }, [store, auth.user]);

  useEffect(() => { void refresh(); }, [refresh]);

  const accept = async (requestId: string) => {
    if (!store || !auth.user) return;
    setBusyId(requestId);
    try {
      const result = await volunteerAccepts({ store }, requestId, auth.user.uid, auth.user.displayName ?? 'Volunteer');
      if (!result.accepted) {
        toast({
          title: result.reason === 'ALREADY_TAKEN' ? 'Someone else accepted first' : 'Could not accept',
          description: result.reason,
          status: 'warning',
        });
      } else {
        toast({ title: 'Accepted', description: 'Waiting for the traveller to approve you.', status: 'success' });
      }
      await refresh();
    } catch (e) {
      toast({ title: 'Could not accept', description: e instanceof Error ? e.message : undefined, status: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const decline = async (requestId: string) => {
    if (!store) return;
    setBusyId(requestId);
    try {
      await volunteerDeclines({ store }, requestId);
      await refresh();
    } catch (e) {
      toast({ title: 'Could not decline', description: e instanceof Error ? e.message : undefined, status: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const active = trips.filter((t) => t.status === 'ACTIVE' || t.status === 'MATCHED');
  const history = trips.filter((t) => t.status === 'COMPLETED' || t.status === 'CANCELLED');

  return (
    <>
      <Head><title>Volunteer dashboard - Vision Bridge</title></Head>
      <Container maxW="container.md" py={6}>
        <Heading as="h1" size="lg" mb={4}>Volunteer dashboard</Heading>
        <AuthGate auth={auth}>
          {auth.user && store ? (
            <>
              <Text mb={4} fontSize="sm" color="gray.700">
                Welcome, {auth.user.displayName ?? 'volunteer'}. Your profile is not verified unless a verification review has been completed.
              </Text>
              {loadError && <Alert status="error" mb={3}><AlertIcon /><AlertDescription role="alert">{loadError}</AlertDescription></Alert>}
              <VolunteerAvailabilityToggle volunteerId={auth.user.uid} store={store} onSaved={() => void refresh()} />

              <Section title="Incoming requests" id="incoming-heading">
                {incoming.length === 0 ? (
                  <Text color="gray.600" fontSize="sm">No incoming requests. You will be notified when a traveller&apos;s route matches yours.</Text>
                ) : (
                  incoming.map((r) => (
                    <IncomingRequestCard
                      key={r.requestId}
                      request={r}
                      onAccept={accept}
                      onDecline={decline}
                      busy={busyId === r.requestId}
                    />
                  ))
                )}
              </Section>

              <Section title="Active companion journey" id="active-heading">
                {active.length === 0 ? (
                  <Text color="gray.600" fontSize="sm">No active journey.</Text>
                ) : (
                  active.map((t) => (
                    <Box key={t.tripId} borderWidth="1px" borderRadius="md" p={3} mb={2}>
                      <StatusPill label={t.status} tone={t.status === 'ACTIVE' ? 'green' : 'blue'} />
                      <Text mt={2} fontSize="sm">With {t.travellerName}</Text>
                      <Text fontSize="sm">{t.meetingInstructions}</Text>
                      <Button as={Link} href="/volunteer/trip" size="sm" mt={2} colorScheme="teal">Open journey</Button>
                    </Box>
                  ))
                )}
              </Section>

              <Section title="Completed assistance history" id="history-heading">
                {history.length === 0 ? (
                  <Text color="gray.600" fontSize="sm">No completed trips yet.</Text>
                ) : (
                  history.map((t) => (
                    <Box key={t.tripId} borderWidth="1px" borderRadius="md" p={2} mb={2}>
                      <Text fontSize="sm">{t.status} with {t.travellerName} on {new Date(t.endedAt ?? t.createdAt).toLocaleDateString()}</Text>
                    </Box>
                  ))
                )}
              </Section>
            </>
          ) : (
            <Text fontSize="sm">Configure Firebase and sign in to manage availability.</Text>
          )}
          <Box mt={4}>
            <Button as={Link} href="/volunteer/traveller" variant="link">Go to traveller assistance</Button>
          </Box>
        </AuthGate>
      </Container>
    </>
  );
}

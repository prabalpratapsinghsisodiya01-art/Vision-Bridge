import { Alert, AlertDescription, AlertIcon, Box, Button, Container, Heading, Text, useToast } from '@chakra-ui/react';
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthGate } from '../components/AuthGate';
import { AssistanceRequestForm, type AssistanceRequestDraft } from '../components/AssistanceRequestForm';
import { ConfirmAction } from '../components/ConfirmAction';
import { EmptyState, Section, StatusPill } from '../components/ui';
import { useAuthUser } from '../hooks/useAuthUser';
import { findMatches } from '../services/routeMatchingService';
import type { VolunteerStore } from '../services/volunteerStore';
import { FirestoreStore } from '../services/firestoreStore';
import { isFirebaseConfigured } from '../services/firebaseClient';
import { approveVolunteer, rejectVolunteer } from '../services/companionTripService';
import type { AssistanceRequest } from '../types/request.types';

export default function TravellerAssistancePage() {
  const auth = useAuthUser();
  const toast = useToast();
  const [requests, setRequests] = useState<AssistanceRequest[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const store: VolunteerStore | null = useMemo(() => (isFirebaseConfigured() ? new FirestoreStore() : null), []);

  const refresh = useCallback(async () => {
    if (!store || !auth.user) return;
    try {
      setRequests(await store.listTravellerRequests(auth.user.uid));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load your requests');
    }
  }, [store, auth.user]);

  useEffect(() => { void refresh(); }, [refresh]);

  const submit = async (draft: AssistanceRequestDraft) => {
    if (!auth.user || !store) throw new Error('Sign in with Firebase configured to submit a request');
    const now = new Date();
    const request: AssistanceRequest = {
      requestId: `${auth.user.uid}-${now.getTime()}`,
      travellerId: auth.user.uid,
      travellerDisplayName: auth.user.displayName ?? 'Traveller',
      originArea: draft.originArea,
      destinationArea: draft.destinationArea,
      departureTime: draft.departureTime,
      assistanceType: draft.assistanceType,
      status: 'PENDING_MATCHING',
      route: { path: draft.path, distanceMetres: draft.distanceMetres, durationSeconds: draft.durationSeconds },
      matchedVolunteerId: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 30 * 60000).toISOString(),
    };
    await store.createRequest(request);
    await refresh();
    try {
      const { candidates } = await findMatches(store, request);
      if (candidates.length) {
        await store.compareAndSetRequestStatus(request.requestId, ['PENDING_MATCHING'], { status: 'VOLUNTEER_NOTIFIED' });
      }
      await refresh();
    } catch (e) {
      toast({ title: 'Matching failed', description: e instanceof Error ? e.message : undefined, status: 'warning' });
    }
  };

  const cancel = async (requestId: string) => {
    if (!store) return;
    await store.compareAndSetRequestStatus(requestId, ['DRAFT', 'PENDING_MATCHING', 'VOLUNTEER_NOTIFIED', 'VOLUNTEER_ACCEPTED'], {
      status: 'CANCELLED', cancelledAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await refresh();
  };

  const approve = async (requestId: string) => {
    if (!store || !auth.user) return;
    try {
      const { trip } = await approveVolunteer({ store }, requestId, auth.user.uid);
      toast({ title: 'Volunteer approved', description: `Journey created. Meeting point: ${trip.meetingInstructions}`, status: 'success' });
      await refresh();
    } catch (e) {
      toast({ title: 'Could not approve', description: e instanceof Error ? e.message : undefined, status: 'error' });
    }
  };

  const reject = async (requestId: string) => {
    if (!store || !auth.user) return;
    try {
      await rejectVolunteer({ store }, requestId, auth.user.uid);
      await refresh();
    } catch (e) {
      toast({ title: 'Could not update', description: e instanceof Error ? e.message : undefined, status: 'error' });
    }
  };

  return (
    <>
      <Head><title>Traveller assistance - Vision Bridge</title></Head>
      <Container maxW="container.md" py={6}>
        <Heading as="h1" size="lg" mb={4}>Traveller assistance</Heading>
        <AuthGate auth={auth}>
          {loadError && <Alert status="error" mb={3}><AlertIcon /><AlertDescription role="alert">{loadError}</AlertDescription></Alert>}
          <AssistanceRequestForm onSubmit={submit} />
          <Section title="Assistance requests" id="requests-heading">
            {requests.length === 0 ? (
              <EmptyState message="No assistance requests yet." />
            ) : (
              requests.map((r) => (
                <Box key={r.requestId} borderWidth="1px" borderRadius="md" p={3} mb={3}>
                  <StatusPill label={r.status} tone={r.status === 'CANCELLED' || r.status === 'DECLINED' ? 'red' : r.status === 'EXPIRED' ? 'orange' : r.status === 'MATCHED' || r.status === 'ACTIVE_TRIP' ? 'green' : 'blue'} />
                  <Text mt={2} fontSize="sm">{r.originArea} to {r.destinationArea}</Text>
                  <Text fontSize="sm">Departs {new Date(r.departureTime).toLocaleString()}</Text>

                  {r.matchedVolunteerId && r.status === 'VOLUNTEER_ACCEPTED' && (
                    <Box mt={3} borderTopWidth="1px" pt={3}>
                      <Text fontSize="sm" fontWeight="semibold" mb={2}>
                        {r.matchedVolunteerName ?? 'A volunteer'} accepted your request. Approve to continue.
                      </Text>
                      <Button size="sm" colorScheme="teal" mr={2} onClick={() => approve(r.requestId)}>Approve volunteer</Button>
                      <Button size="sm" variant="outline" onClick={() => reject(r.requestId)}>Decline volunteer</Button>
                    </Box>
                  )}

                  {r.status === 'MATCHED' && (
                    <Box mt={3}>
                      <Button as={Link} href="/volunteer/trip" size="sm" colorScheme="teal">View companion journey</Button>
                    </Box>
                  )}

                  <Box mt={3}>
                    <ConfirmAction
                      label="Cancel assistance"
                      title="Cancel this assistance request?"
                      description="Volunteers who were notified will be told it is no longer available."
                      confirmLabel="Cancel request"
                      isDisabled={['CANCELLED', 'COMPLETED', 'EXPIRED', 'DECLINED'].includes(r.status)}
                      onConfirm={() => cancel(r.requestId)}
                    />
                  </Box>
                </Box>
              ))
            )}
          </Section>
          <Button as={Link} href="/volunteer" variant="link">Go to volunteer dashboard</Button>
        </AuthGate>
      </Container>
    </>
  );
}

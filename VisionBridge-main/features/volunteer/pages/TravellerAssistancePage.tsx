import { Box, Button, Container, Heading, Text, useToast } from '@chakra-ui/react';
import Head from 'next/head';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AuthGate } from '../components/AuthGate';
import { AssistanceRequestForm, type AssistanceRequestDraft } from '../components/AssistanceRequestForm';
import { ConfirmAction } from '../components/ConfirmAction';
import { EmptyState, Section, StatusPill } from '../components/ui';
import { useAuthUser } from '../hooks/useAuthUser';
import { findMatches } from '../services/routeMatchingService';
import type { VolunteerStore } from '../services/volunteerStore';
import { FirestoreStore } from '../services/firestoreStore';
import { isFirebaseConfigured } from '../services/firebaseClient';
import type { AssistanceRequest } from '../types/request.types';

export default function TravellerAssistancePage() {
  const auth = useAuthUser();
  const toast = useToast();
  const [requests, setRequests] = useState<AssistanceRequest[]>([]);
  const store: VolunteerStore | null = useMemo(() => (isFirebaseConfigured() ? new FirestoreStore() : null), []);

  const submit = async (draft: AssistanceRequestDraft) => {
    if (!auth.user) throw new Error('Not signed in');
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
    setRequests((r) => [request, ...r]);
    if (!store) return;
    try {
      const { candidates } = await findMatches(store, request);
      setRequests((rs) => rs.map((r) => (r.requestId === request.requestId ? { ...r, status: candidates.length ? 'VOLUNTEER_NOTIFIED' : 'EXPIRED' } : r)));
    } catch (e) {
      toast({ title: 'Matching failed', description: e instanceof Error ? e.message : undefined, status: 'warning' });
    }
  };

  const cancel = (requestId: string) =>
    setRequests((rs) => rs.map((r) => (r.requestId === requestId ? { ...r, status: 'CANCELLED' } : r)));

  return (
    <>
      <Head><title>Traveller assistance - Vision Bridge</title></Head>
      <Container maxW="container.md" py={6}>
        <Heading as="h1" size="lg" mb={4}>Traveller assistance</Heading>
        <AuthGate auth={auth}>
          <AssistanceRequestForm onSubmit={submit} />
          <Section title="Assistance requests" id="requests-heading">
            {requests.length === 0 ? (
              <EmptyState message="No assistance requests yet." />
            ) : (
              requests.map((r) => (
                <Box key={r.requestId} borderWidth="1px" borderRadius="md" p={3} mb={3}>
                  <StatusPill label={r.status} tone={r.status === 'CANCELLED' ? 'red' : r.status === 'EXPIRED' ? 'orange' : 'blue'} />
                  <Text mt={2} fontSize="sm">{r.originArea} to {r.destinationArea}</Text>
                  <Text fontSize="sm">Departs {new Date(r.departureTime).toLocaleString()}</Text>
                  <ConfirmAction
                    label="Cancel assistance"
                    title="Cancel this assistance request?"
                    description="Volunteers who were notified will be told it is no longer available."
                    confirmLabel="Cancel request"
                    isDisabled={r.status === 'CANCELLED'}
                    onConfirm={() => cancel(r.requestId)}
                  />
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

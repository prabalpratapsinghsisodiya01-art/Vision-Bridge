import { Box, Button, Container, Heading, Text } from '@chakra-ui/react';
import Head from 'next/head';
import Link from 'next/link';
import { useMemo } from 'react';
import { AuthGate } from '../components/AuthGate';
import { VolunteerAvailabilityToggle } from '../components/VolunteerAvailabilityToggle';
import { EmptyState, Section } from '../components/ui';
import { useAuthUser } from '../hooks/useAuthUser';
import { FirestoreStore } from '../services/firestoreStore';
import { isFirebaseConfigured } from '../services/firebaseClient';
import type { VolunteerStore } from '../services/volunteerStore';

export default function VolunteerPage() {
  const auth = useAuthUser();
  const store: VolunteerStore | null = useMemo(() => (isFirebaseConfigured() ? new FirestoreStore() : null), []);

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
              <VolunteerAvailabilityToggle volunteerId={auth.user.uid} store={store} />
              <Section title="Incoming requests" id="incoming-heading">
                <EmptyState message="No incoming requests. You will be notified when a traveller's route matches yours." />
              </Section>
              <Section title="Active companion journey" id="active-heading">
                <EmptyState message="No active journey." />
              </Section>
              <Section title="Completed assistance history" id="history-heading">
                <EmptyState message="No completed trips yet." />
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

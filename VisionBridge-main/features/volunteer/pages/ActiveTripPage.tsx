import { Container, Heading, Text } from '@chakra-ui/react';
import Head from 'next/head';
import { useState } from 'react';
import { ActiveCompanionTrip } from '../components/ActiveCompanionTrip';
import { EmptyState } from '../components/ui';
import { useAuthUser } from '../hooks/useAuthUser';
import { setConsent } from '../services/locationSharingService';
import type { CompanionTrip } from '../types/trip.types';
import type { ReportCategory } from '../types/persistence.types';

/**
 * Active trip screen. Trip state is owned by Firestore; this page mirrors the consent rules
 * so the UI cannot show shared location before both participants have consented.
 */
export default function ActiveTripPage() {
  const auth = useAuthUser();
  const [trip, setTrip] = useState<CompanionTrip | null>(null);

  const requireTrip = () => {
    if (!trip) throw new Error('No active journey loaded');
    return trip;
  };

  const toggleConsent = async (granted: boolean) => {
    const t = requireTrip();
    if (!auth.user) return;
    setTrip(setConsent(t, auth.user.uid === t.travellerId ? 'traveller' : 'volunteer', granted));
  };

  const transition = (status: CompanionTrip['status']) => async () => {
    const t = requireTrip();
    setTrip({ ...t, status, sharingActive: status === 'ACTIVE' ? t.sharingActive : false });
  };

  const report = async ({ reportedId, category, details }: { reportedId: string; category: ReportCategory; details?: string }) => {
    void reportedId; void category; void details;
    throw new Error('Report storage is not wired in this build; see docs/volunteer-system.md');
  };

  const block = async () => {
    throw new Error('Block storage is not wired in this build; see docs/volunteer-system.md');
  };

  return (
    <>
      <Head><title>Active companion journey - Vision Bridge</title></Head>
      <Container maxW="container.md" py={6}>
        <Heading as="h1" size="lg" mb={4}>Active companion journey</Heading>
        {trip && auth.user ? (
          <ActiveCompanionTrip
            trip={trip}
            currentUserId={auth.user.uid}
            onToggleConsent={toggleConsent}
            onStart={transition('ACTIVE')}
            onEnd={transition('COMPLETED')}
            onCancel={transition('CANCELLED')}
            onReport={report}
            onBlock={block}
          />
        ) : (
          <>
            <EmptyState message="No active journey. Journeys appear here once a volunteer has been approved." />
            <Text mt={2} fontSize="xs" color="gray.600">Trip loading from Firestore is wired in companionTripService.</Text>
          </>
        )}
      </Container>
    </>
  );
}

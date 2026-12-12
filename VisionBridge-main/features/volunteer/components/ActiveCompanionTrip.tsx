import { Box, Button, Heading, Text } from '@chakra-ui/react';
import type { CompanionTrip } from '../types/trip.types';
import { ConfirmAction } from './ConfirmAction';
import { SafetyActions } from './SafetyActions';
import { StatusPill } from './ui';
import type { ReportCategory } from '../types/persistence.types';

export interface ActiveCompanionTripProps {
  trip: CompanionTrip;
  currentUserId: string;
  onToggleConsent: (granted: boolean) => Promise<void>;
  onStart: () => Promise<void>;
  onEnd: () => Promise<void>;
  onCancel: () => Promise<void>;
  onReport: (input: { reportedId: string; category: ReportCategory; details?: string }) => Promise<void>;
  onBlock: (blockedId: string) => Promise<void>;
}

export function ActiveCompanionTrip({ trip, currentUserId, onToggleConsent, onStart, onEnd, onCancel, onReport, onBlock }: ActiveCompanionTripProps) {
  const isTraveller = currentUserId === trip.travellerId;
  const myConsent = isTraveller ? trip.consent.traveller : trip.consent.volunteer;
  const theirConsent = isTraveller ? trip.consent.volunteer : trip.consent.traveller;
  const counterpartId = isTraveller ? trip.volunteerId : trip.travellerId;
  const counterpartName = isTraveller ? trip.volunteerName : trip.travellerName;

  return (
    <Box as="section" aria-labelledby="trip-heading" borderWidth="1px" borderRadius="lg" p={4} mb={4}>
      <Heading as="h2" id="trip-heading" size="md" mb={2}>Companion journey</Heading>
      <StatusPill label={trip.status} tone={trip.status === 'ACTIVE' ? 'green' : trip.status === 'CANCELLED' ? 'red' : 'blue'} />
      <Text mt={3} fontSize="sm"><strong>Traveller:</strong> {trip.travellerName}</Text>
      <Text fontSize="sm"><strong>Volunteer:</strong> {trip.volunteerName}</Text>
      <Text fontSize="sm" mt={2}><strong>Meeting instructions:</strong> {trip.meetingInstructions}</Text>

      <Text fontSize="sm" mt={3}>
        <strong>Location sharing:</strong> {trip.sharingActive ? 'Active' : `Not active (you: ${myConsent ? 'consented' : 'not consented'}, them: ${theirConsent ? 'consented' : 'not consented'})`}
      </Text>
      <Text fontSize="xs" color="gray.600" mb={3}>Location is shared only while both of you consent and the trip is active. Either of you can stop it at any time.</Text>

      {trip.status !== 'COMPLETED' && trip.status !== 'CANCELLED' && (
        <Button size="sm" mb={3} onClick={() => onToggleConsent(!myConsent)} aria-pressed={myConsent}>
          {myConsent ? 'Stop sharing my location' : 'Share my location'}
        </Button>
      )}

      <Box>
        {trip.status === 'MATCHED' && (
          <Button colorScheme="teal" size="sm" onClick={onStart}>Start companion journey</Button>
        )}
        {trip.status === 'ACTIVE' && (
          <><ConfirmAction
            label="End journey"
            title="End this journey?"
            description="Location sharing stops immediately when the journey ends."
            confirmLabel="End journey"
            colorScheme="teal"
            onConfirm={onEnd}
          /></>
        )}
      </Box>
      <Box mt={3}>
        <ConfirmAction
          label="Cancel journey"
          title="Cancel this journey?"
          description="The other participant will be notified. This cannot be undone."
          confirmLabel="Cancel journey"
          onConfirm={onCancel}
        />
      </Box>

      <Box mt={4}>
        <SafetyActions userId={currentUserId} counterpartId={counterpartId} counterpartName={counterpartName} onReport={onReport} onBlock={onBlock} />
      </Box>
    </Box>
  );
}

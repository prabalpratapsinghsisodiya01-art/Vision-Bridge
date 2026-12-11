import { Box, Button, Heading, Text } from '@chakra-ui/react';
import type { VolunteerVisibleRequest } from '../types/request.types';
import { describeCompatibility, describeDetour } from '../utils/visibility';

export interface IncomingRequestCardProps {
  request: VolunteerVisibleRequest;
  onAccept: (requestId: string) => Promise<void>;
  onDecline: (requestId: string) => Promise<void>;
  busy?: boolean;
}

/** Approximate areas only: exact locations appear after the traveller approves. */
export function IncomingRequestCard({ request, onAccept, onDecline, busy }: IncomingRequestCardProps) {
  return (
    <Box as="article" aria-labelledby={`req-${request.requestId}-title`} borderWidth="1px" borderRadius="lg" p={4} mb={3}>
      <Heading as="h3" id={`req-${request.requestId}-title`} size="sm" mb={2}>
        Assistance request near {request.originArea}
      </Heading>
      <Text fontSize="sm"><strong>From:</strong> {request.originArea}</Text>
      <Text fontSize="sm"><strong>To:</strong> {request.destinationArea}</Text>
      <Text fontSize="sm"><strong>Departs:</strong> {new Date(request.departureTime).toLocaleString()}</Text>
      <Text fontSize="sm" mt={2}>{describeCompatibility(request.routeOverlapPercent)}</Text>
      <Text fontSize="sm">Route overlap: {request.routeOverlapPercent}%</Text>
      <Text fontSize="sm">{describeDetour(request.estimatedExtraDistanceMetres, request.estimatedExtraTimeSeconds)}</Text>
      {request.departureDiffMinutes !== 0 && (
        <Text fontSize="sm">Departure differs by {Math.abs(request.departureDiffMinutes)} minutes.</Text>
      )}
      <Button mt={3} mr={2} colorScheme="teal" onClick={() => onAccept(request.requestId)} isLoading={busy}>
        Accept
      </Button>
      <Button mt={3} variant="outline" onClick={() => onDecline(request.requestId)} isDisabled={busy}>
        Decline
      </Button>
    </Box>
  );
}

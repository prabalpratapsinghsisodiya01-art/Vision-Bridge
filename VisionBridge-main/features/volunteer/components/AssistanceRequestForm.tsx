import { Alert, AlertDescription, AlertIcon, Box, Button, FormControl, FormLabel, Heading, Input, Select, Text, useToast } from '@chakra-ui/react';
import { useState } from 'react';
import type { AssistanceType } from '../types/request.types';
import { getDirections } from '../../../../utils/navigationHelper';
import type { LatLng } from '../utils/geo';
import { coarseLabel } from '../utils/geo';

export interface AssistanceRequestDraft {
  origin: LatLng;
  destination: LatLng;
  originArea: string;
  destinationArea: string;
  departureTime: string;
  assistanceType: AssistanceType;
  path: LatLng[];
  distanceMetres: number;
  durationSeconds: number;
}

const parseLatLng = (value: string): LatLng | null => {
  const parts = value.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 2 || parts.some((n) => Number.isNaN(n))) return null;
  return { latitude: parts[0], longitude: parts[1] };
};

function currentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return reject(new Error('Location is not supported by this browser'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      () => reject(new Error('Location permission denied. Enter the starting location manually.')),
      { timeout: 10000 }
    );
  });
}

/**
 * Uses the app's existing walking-directions helper, so route geometry comes from the same
 * Google Maps integration the navigation feature already uses.
 */
export async function buildDraft(origin: LatLng, destination: LatLng, departureTime: string, assistanceType: AssistanceType): Promise<AssistanceRequestDraft> {
  const directions = await getDirections(
    `${origin.latitude},${origin.longitude}`,
    `${destination.latitude},${destination.longitude}`,
    google.maps.TravelMode.WALKING
  );
  const leg = directions.routes[0]?.legs[0];
  if (!leg) throw new Error('No walking route found between these locations');
  const path: LatLng[] = [];
  leg.steps.forEach((step) => step.path.forEach((p) => path.push({ latitude: p.lat(), longitude: p.lng() })));
  return {
    origin, destination, departureTime, assistanceType, path,
    originArea: coarseLabel(origin), destinationArea: coarseLabel(destination),
    distanceMetres: leg.distance?.value ?? 0, durationSeconds: leg.duration?.value ?? 0,
  };
}

export function AssistanceRequestForm({ onSubmit }: { onSubmit: (draft: AssistanceRequestDraft) => Promise<void> }) {
  const toast = useToast();
  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [assistanceType, setAssistanceType] = useState<AssistanceType>('ESCORT');
  const [draft, setDraft] = useState<AssistanceRequestDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const useGps = async () => {
    try {
      const pos = await currentPosition();
      setOriginText(`${pos.latitude}, ${pos.longitude}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not get location');
    }
  };

  const review = async () => {
    setError(null);
    const origin = parseLatLng(originText);
    const destination = parseLatLng(destText);
    if (!origin || !destination) { setError('Enter both locations as "latitude, longitude".'); return; }
    if (!departureTime) { setError('Choose a departure date and time.'); return; }
    setBusy(true);
    try {
      setDraft(await buildDraft(origin, destination, new Date(departureTime).toISOString(), assistanceType));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not calculate the walking route');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      await onSubmit(draft);
      toast({ title: 'Request submitted', description: 'We are looking for a volunteer along your route.', status: 'success' });
      setDraft(null);
    } catch (e) {
      toast({ title: 'Could not submit request', description: e instanceof Error ? e.message : undefined, status: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box as="section" aria-labelledby="request-heading" borderWidth="1px" borderRadius="lg" p={4} mb={4}>
      <Heading as="h2" id="request-heading" size="md" mb={3}>Request assistance</Heading>
      {error && <Alert status="error" mb={3}><AlertIcon /><AlertDescription role="alert">{error}</AlertDescription></Alert>}
      {!draft ? (
        <>
          <FormControl mb={3}>
            <FormLabel htmlFor="req-origin">Starting location (latitude, longitude)</FormLabel>
            <Input id="req-origin" value={originText} onChange={(e) => setOriginText(e.target.value)} />
            <Button size="sm" mt={2} onClick={useGps}>Use my current location</Button>
          </FormControl>
          <FormControl mb={3}>
            <FormLabel htmlFor="req-destination">Destination (latitude, longitude)</FormLabel>
            <Input id="req-destination" value={destText} onChange={(e) => setDestText(e.target.value)} />
          </FormControl>
          <FormControl mb={3}>
            <FormLabel htmlFor="req-departure">Departure date and time</FormLabel>
            <Input id="req-departure" type="datetime-local" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} />
          </FormControl>
          <FormControl mb={4}>
            <FormLabel htmlFor="req-type">Preferred assistance</FormLabel>
            <Select id="req-type" value={assistanceType} onChange={(e) => setAssistanceType(e.target.value as AssistanceType)}>
              <option value="ESCORT">Walking escort</option>
              <option value="WAYFINDING">Wayfinding directions</option>
              <option value="MEETING_POINT">Meet at a point</option>
              <option value="EMERGENCY">Emergency assistance</option>
            </Select>
          </FormControl>
          <Button colorScheme="teal" onClick={review} isLoading={busy} loadingText="Calculating route">Review journey</Button>
        </>
      ) : (
        <>
          <Text mb={1}><strong>From:</strong> {draft.originArea}</Text>
          <Text mb={1}><strong>To:</strong> {draft.destinationArea}</Text>
          <Text mb={1}><strong>Departs:</strong> {new Date(draft.departureTime).toLocaleString()}</Text>
          <Text mb={1}><strong>Walking distance:</strong> {(draft.distanceMetres / 1000).toFixed(2)} km</Text>
          <Text mb={4}><strong>Estimated walk:</strong> {Math.round(draft.durationSeconds / 60)} min</Text>
          <Button colorScheme="teal" mr={2} onClick={submit} isLoading={busy}>Submit request</Button>
          <Button variant="outline" onClick={() => setDraft(null)}>Edit</Button>
        </>
      )}
    </Box>
  );
}

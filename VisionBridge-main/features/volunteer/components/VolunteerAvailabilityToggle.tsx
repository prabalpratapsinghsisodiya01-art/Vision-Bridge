import { Box, Button, FormControl, FormHelperText, FormLabel, Heading, Input, Switch, Text, VStack, useToast } from '@chakra-ui/react';
import { useState } from 'react';
import { getDirections } from '../../../utils/navigationHelper';
import type { LatLng } from '../utils/geo';
import type { VolunteerStore } from '../services/volunteerStore';

export interface AvailabilityFormProps {
  volunteerId: string;
  store: VolunteerStore;
  initial?: { available: boolean; originArea?: string; destinationArea?: string; departureTime?: string; maxExtraDistanceMetres?: number; maxExtraTimeSeconds?: number };
  onSaved?: (available: boolean) => void;
}

/**
 * Availability toggle plus planned journey. Disabling availability removes the volunteer from
 * future matching but does not touch an accepted journey (that is owned by the trip).
 */
export function VolunteerAvailabilityToggle({ volunteerId, store, initial, onSaved }: AvailabilityFormProps) {
  const toast = useToast();
  const [available, setAvailable] = useState(initial?.available ?? false);
  const [originArea, setOriginArea] = useState(initial?.originArea ?? '');
  const [destinationArea, setDestinationArea] = useState(initial?.destinationArea ?? '');
  const [departure, setDeparture] = useState(initial?.departureTime ?? '');
  const [maxDistance, setMaxDistance] = useState(initial?.maxExtraDistanceMetres ?? 500);
  const [maxTimeMinutes, setMaxTimeMinutes] = useState(Math.round((initial?.maxExtraTimeSeconds ?? 600) / 60));
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    if (available && (!originArea || !destinationArea || !departure)) {
      setSaving(false);
      toast({ title: 'Add your planned journey', description: 'Starting location, destination and departure time are required while available.', status: 'warning' });
      return;
    }
    try {
      let routePath: LatLng[] = [];
      if (available) {
        if (typeof google === 'undefined' || !google.maps?.TravelMode) {
          throw new Error('Google Maps directions are not ready yet. Check NEXT_PUBLIC_GOOGLE_MAPS_API_KEY and try again.');
        }
        const directions = await getDirections(originArea, destinationArea, google.maps.TravelMode.WALKING);
        const leg = directions.routes[0]?.legs[0];
        if (!leg) throw new Error('No walking route found between those locations.');
        leg.steps.forEach((step) => step.path.forEach((p) => routePath.push({ latitude: p.lat(), longitude: p.lng() })));
      }
      await store.saveAvailability({
        volunteerId,
        available,
        originArea,
        destinationArea,
        departureTime: departure ? new Date(departure).toISOString() : '',
        maxExtraDistanceMetres: maxDistance,
        maxExtraTimeSeconds: maxTimeMinutes * 60,
        routePath,
      });
      toast({ title: available ? 'You are available' : 'You are now unavailable', status: 'success', duration: 3000 });
      onSaved?.(available);
    } catch (e) {
      toast({ title: 'Could not save availability', description: e instanceof Error ? e.message : undefined, status: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box as="section" aria-labelledby="availability-heading" borderWidth="1px" borderRadius="lg" p={4} mb={4}>
      <Heading as="h2" id="availability-heading" size="md" mb={3}>My availability</Heading>
      <FormControl display="flex" alignItems="center" mb={4}>
        <FormLabel htmlFor="available-toggle" mb="0">
          Available to help
        </FormLabel>
        <Switch id="available-toggle" isChecked={available} onChange={(e) => setAvailable(e.target.checked)} aria-describedby="available-help" />
      </FormControl>
      <Text id="available-help" fontSize="sm" color="gray.600" mb={3}>
        {available ? 'You may receive requests along your planned journey.' : 'You will not receive new requests. An accepted journey continues until completed or cancelled.'}
      </Text>

      {available && (
        <VStack align="stretch" spacing={3}>
          <FormControl>
            <FormLabel htmlFor="avail-origin">Starting location</FormLabel>
            <Input id="avail-origin" value={originArea} onChange={(e) => setOriginArea(e.target.value)} placeholder="e.g. Shibuya Station" />
          </FormControl>
          <FormControl>
            <FormLabel htmlFor="avail-destination">Destination</FormLabel>
            <Input id="avail-destination" value={destinationArea} onChange={(e) => setDestinationArea(e.target.value)} placeholder="e.g. Ebisu Station" />
          </FormControl>
          <FormControl>
            <FormLabel htmlFor="avail-departure">Planned departure</FormLabel>
            <Input id="avail-departure" type="datetime-local" value={departure} onChange={(e) => setDeparture(e.target.value)} />
          </FormControl>
          <FormControl>
            <FormLabel htmlFor="avail-distance">Maximum additional distance (metres)</FormLabel>
            <Input id="avail-distance" type="number" min={0} value={maxDistance} onChange={(e) => setMaxDistance(Number(e.target.value))} />
            <FormHelperText>How far out of your way you are willing to go.</FormHelperText>
          </FormControl>
          <FormControl>
            <FormLabel htmlFor="avail-time">Maximum additional time (minutes)</FormLabel>
            <Input id="avail-time" type="number" min={0} value={maxTimeMinutes} onChange={(e) => setMaxTimeMinutes(Number(e.target.value))} />
          </FormControl>
        </VStack>
      )}

      <Button mt={4} colorScheme="teal" onClick={save} isLoading={saving} loadingText="Saving">
        Save availability
      </Button>
    </Box>
  );
}

import type { LatLng } from '../utils/geo';

export type CompanionTripStatus = 'MATCHED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface LocationConsent {
  traveller: boolean;
  volunteer: boolean;
}

export interface SharedLocation {
  latitude: number;
  longitude: number;
  updatedAt: string;
  updatedBy: string;
}

export interface CompanionTrip {
  tripId: string;
  requestId: string;
  travellerId: string;
  travellerName: string;
  volunteerId: string;
  volunteerName: string;
  status: CompanionTripStatus;
  meetingPoint: LatLng;
  meetingInstructions: string;
  consent: LocationConsent;
  sharingActive: boolean;
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
  sessionExpiresAt: string;
}

/** Live location is readable only after BOTH participants consent. */
export function canShareLocation(trip: Pick<CompanionTrip, 'consent' | 'status'>): boolean {
  return trip.status === 'ACTIVE' && trip.consent.traveller && trip.consent.volunteer;
}

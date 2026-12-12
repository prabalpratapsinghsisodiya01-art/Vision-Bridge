import type { CompanionTrip, LocationConsent } from '../types/trip.types';
import { canShareLocation } from '../types/trip.types';

export class ConsentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConsentError';
  }
}

export type ConsentRole = 'traveller' | 'volunteer';

/** Location sharing is off by default and requires both parties, in an ACTIVE trip. */
export function setConsent(trip: CompanionTrip, role: ConsentRole, granted: boolean): CompanionTrip {
  if (trip.status === 'COMPLETED' || trip.status === 'CANCELLED') {
    throw new ConsentError('Cannot change consent on a finished trip');
  }
  const consent: LocationConsent = { ...trip.consent, [role]: granted };
  return { ...trip, consent, sharingActive: canShareLocation({ ...trip, consent }) };
}

/** Either participant can revoke; revocation is immediate and unilateral. */
export function revokeConsent(trip: CompanionTrip, role: ConsentRole): CompanionTrip {
  return setConsent(trip, role, false);
}

export function assertCanReadLocation(trip: CompanionTrip, userId: string): void {
  if (userId !== trip.travellerId && userId !== trip.volunteerId) {
    throw new ConsentError('Only the matched participants may read shared location');
  }
  if (!canShareLocation(trip)) {
    throw new ConsentError('Location sharing is not active for this trip');
  }
}

export function isSessionExpired(trip: CompanionTrip, now: Date = new Date()): boolean {
  return Date.parse(trip.sessionExpiresAt) <= now.getTime();
}

/** Stale sessions lose location sharing; used by the expiry sweep. */
export function expireIfStale(trip: CompanionTrip, now: Date = new Date()): CompanionTrip {
  if (trip.status !== 'ACTIVE' || !isSessionExpired(trip, now)) return trip;
  return { ...trip, status: 'CANCELLED', sharingActive: false, consent: { traveller: false, volunteer: false }, endedAt: now.toISOString() };
}

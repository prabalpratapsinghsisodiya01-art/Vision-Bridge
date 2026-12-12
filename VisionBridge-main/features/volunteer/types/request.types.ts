import type { LatLng } from '../utils/geo';

export type AssistanceRequestStatus =
  | 'DRAFT'
  | 'PENDING_MATCHING'
  | 'VOLUNTEER_NOTIFIED'
  | 'VOLUNTEER_ACCEPTED'
  | 'TRAVELLER_APPROVAL_PENDING'
  | 'MATCHED'
  | 'ACTIVE_TRIP'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'REPORTED';

export type AssistanceType = 'ESCORT' | 'WAYFINDING' | 'MEETING_POINT' | 'EMERGENCY';

export interface AssistanceRoute {
  /** Ordered walking-route coordinates. Private: never exposed before mutual approval. */
  path: LatLng[];
  distanceMetres: number;
  durationSeconds: number;
  encodedPolyline?: string;
}

export interface PublicAreaInfo {
  originArea: string;
  destinationArea: string;
}

export interface AssistanceRequest {
  requestId: string;
  travellerId: string;
  travellerDisplayName: string;
  originArea: PublicAreaInfo['originArea'];
  destinationArea: PublicAreaInfo['destinationArea'];
  departureTime: string;
  assistanceType: AssistanceType;
  status: AssistanceRequestStatus;
  route?: AssistanceRoute;
  matchedVolunteerId: string | null;
  matchedVolunteerName?: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  cancelledAt?: string;
  completedAt?: string;
}

/** Fields safe to show a volunteer before the traveller approves them. */
export interface VolunteerVisibleRequest {
  requestId: string;
  originArea: string;
  destinationArea: string;
  departureTime: string;
  assistanceType: AssistanceType;
  routeOverlapPercent: number;
  estimatedExtraDistanceMetres: number;
  estimatedExtraTimeSeconds: number;
  departureDiffMinutes: number;
  expiresAt: string;
  status: AssistanceRequestStatus;
}

export interface VolunteerAvailability {
  volunteerId: string;
  available: boolean;
  routePath: { latitude: number; longitude: number }[];
  originArea: string;
  destinationArea: string;
  departureTime: string;
  maxExtraDistanceMetres: number;
  maxExtraTimeSeconds: number;
  boundingBox: { minLat: number; maxLat: number; minLon: number; maxLon: number };
  updatedAt: string;
}

export interface BlockRecord {
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

export type ReportCategory =
  | 'INAPPROPRIATE_BEHAVIOUR'
  | 'DID_NOT_ARRIVE'
  | 'MISLEADING_PROFILE'
  | 'HARASSMENT'
  | 'OTHER';

export interface UserReport {
  reportId: string;
  reporterId: string;
  reportedId: string;
  requestId?: string;
  tripId?: string;
  category: ReportCategory;
  details?: string;
  createdAt: string;
  status: 'OPEN' | 'REVIEWED';
}

export const COLLECTIONS = {
  volunteerProfiles: 'volunteerProfiles',
  volunteerAvailability: 'volunteerAvailability',
  assistanceRequests: 'assistanceRequests',
  matchCandidates: 'matchCandidates',
  companionTrips: 'companionTrips',
  notifications: 'notifications',
  userBlocks: 'userBlocks',
  userReports: 'userReports',
} as const;

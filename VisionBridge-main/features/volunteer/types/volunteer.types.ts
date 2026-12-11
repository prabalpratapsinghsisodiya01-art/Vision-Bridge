export interface UserRef {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  phoneNumber?: string;
  createdAt: string;
}

export type AccessibilityPreference =
  | 'WHEELCHAIR'
  | 'WHITE_CANE'
  | 'GUIDE_DOG'
  | 'VERBAL_GUIDANCE'
  | 'PHYSICAL_GUIDANCE'
  | 'NONE';

export interface TravellerProfile extends UserRef {
  preferredLanguage: string;
  emergencyContact?: { name: string; phone: string; relationship?: string };
  accessibilityPreferences: AccessibilityPreference[];
}

export type VerificationStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface VolunteerProfile extends UserRef {
  description: string;
  preferredAreas: string[];
  completedTrips: number;
  verificationStatus: VerificationStatus;
  verificationRequestedAt?: string;
}

/** Verification is never inferred from profile completeness or activity. */
export function isVerified(profile: Pick<VolunteerProfile, 'verificationStatus'>): boolean {
  return profile.verificationStatus === 'VERIFIED';
}

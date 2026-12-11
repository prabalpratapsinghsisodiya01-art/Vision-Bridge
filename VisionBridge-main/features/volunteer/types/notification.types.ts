export type NotificationType =
  | 'VOLUNTEER_NEW_REQUEST'
  | 'VOLUNTEER_REQUEST_CANCELLED'
  | 'VOLUNTEER_ASSIGNED_ELSEWHERE'
  | 'VOLUNTEER_TRAVELLER_APPROVED'
  | 'VOLUNTEER_REQUEST_DECLINED_BY_TRAVELLER'
  | 'VOLUNTEER_TRIP_CANCELLED'
  | 'TRAVELLER_SEARCHING'
  | 'TRAVELLER_VOLUNTEER_FOUND'
  | 'TRAVELLER_VOLUNTEER_ACCEPTED'
  | 'TRAVELLER_NO_VOLUNTEER'
  | 'TRAVELLER_APPROVAL_REQUIRED'
  | 'TRAVELLER_TRIP_STARTED'
  | 'TRAVELLER_TRIP_COMPLETED';

export interface AppNotification {
  notificationId: string;
  recipientId: string;
  type: NotificationType;
  requestId?: string;
  tripId?: string;
  /** Deliberately coarse: no addresses, coordinates or route geometry. */
  message: string;
  createdAt: string;
  read: boolean;
}

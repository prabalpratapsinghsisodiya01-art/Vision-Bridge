import type { AssistanceRequestStatus } from '../types/request.types';

export type RequestEvent =
  | 'SUBMIT'
  | 'MATCHING_STARTED'
  | 'CANDIDATES_NOTIFIED'
  | 'VOLUNTEER_ACCEPTS'
  | 'TRAVELLER_APPROVES'
  | 'TRAVELLER_REJECTS'
  | 'TRIP_STARTED'
  | 'COMPLETE'
  | 'CANCEL'
  | 'DECLINE'
  | 'EXPIRE'
  | 'REPORT';

export class InvalidTransitionError extends Error {
  constructor(from: AssistanceRequestStatus, event: RequestEvent) {
    super(`Cannot apply '${event}' to a request in status '${from}'`);
    this.name = 'InvalidTransitionError';
  }
}

export const TRANSITIONS: Record<AssistanceRequestStatus, Partial<Record<RequestEvent, AssistanceRequestStatus>>> = {
  DRAFT: { SUBMIT: 'PENDING_MATCHING', CANCEL: 'CANCELLED' },
  PENDING_MATCHING: { MATCHING_STARTED: 'PENDING_MATCHING', CANDIDATES_NOTIFIED: 'VOLUNTEER_NOTIFIED', CANCEL: 'CANCELLED', EXPIRE: 'EXPIRED' },
  VOLUNTEER_NOTIFIED: { VOLUNTEER_ACCEPTS: 'VOLUNTEER_ACCEPTED', DECLINE: 'DECLINED', CANCEL: 'CANCELLED', EXPIRE: 'EXPIRED' },
  VOLUNTEER_ACCEPTED: { TRAVELLER_APPROVES: 'MATCHED', TRAVELLER_REJECTS: 'DECLINED', CANCEL: 'CANCELLED', EXPIRE: 'EXPIRED' },
  TRAVELLER_APPROVAL_PENDING: { TRAVELLER_APPROVES: 'MATCHED', TRAVELLER_REJECTS: 'DECLINED', CANCEL: 'CANCELLED', EXPIRE: 'EXPIRED' },
  MATCHED: { TRIP_STARTED: 'ACTIVE_TRIP', CANCEL: 'CANCELLED', REPORT: 'REPORTED' },
  ACTIVE_TRIP: { COMPLETE: 'COMPLETED', CANCEL: 'CANCELLED', REPORT: 'REPORTED' },
  COMPLETED: {},
  CANCELLED: {},
  DECLINED: {},
  EXPIRED: {},
  REPORTED: { COMPLETE: 'COMPLETED', CANCEL: 'CANCELLED' },
};

export function nextStatus(current: AssistanceRequestStatus, event: RequestEvent): AssistanceRequestStatus {
  const target = TRANSITIONS[current]?.[event];
  if (!target) throw new InvalidTransitionError(current, event);
  return target;
}

export function canApply(current: AssistanceRequestStatus, event: RequestEvent): boolean {
  return Boolean(TRANSITIONS[current]?.[event]);
}

/** Statuses in which a volunteer may still accept; used by the atomic accept guard. */
export const ACCEPTABLE_STATUSES: AssistanceRequestStatus[] = ['PENDING_MATCHING', 'VOLUNTEER_NOTIFIED'];

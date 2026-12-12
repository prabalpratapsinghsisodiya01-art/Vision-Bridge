import { useMemo } from 'react';
import type { AppNotification } from '../types/notification.types';
import { buildNotification } from '../services/notificationService';

/**
 * Server-generated notifications live in Firestore. This hook currently exposes an empty, typed
 * collection plus the client-side builder used for optimistic UI; real-time subscription is wired
 * when the notifications collection exists in the project.
 */
export function useNotifications(userId: string | undefined, initial: AppNotification[] = []) {
  const unread = useMemo(() => initial.filter((n) => n.recipientId === userId && !n.read), [initial, userId]);
  const append = (type: Parameters<typeof buildNotification>[1], message: string, ids: { requestId?: string; tripId?: string }) =>
    userId ? buildNotification(userId, type, message, ids) : null;
  return { notifications: initial, unread, unreadCount: unread.length, append };
}

import type { AppNotification, NotificationType } from '../types/notification.types';

/**
 * Notification payloads hold only a coarse message and ids. Addresses, coordinates and route
 * geometry are deliberately absent so the same object is safe for in-app and push delivery.
 */
export function buildNotification(
  recipientId: string,
  type: NotificationType,
  message: string,
  ids: { requestId?: string; tripId?: string } = {},
  now: Date = new Date()
): AppNotification {
  if (/-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/.test(message)) {
    throw new Error('Notification message must not contain precise coordinates');
  }
  return {
    notificationId: `${recipientId}:${type}:${now.getTime()}`,
    recipientId,
    type,
    message,
    createdAt: now.toISOString(),
    read: false,
    ...ids,
  };
}

/** De-duplicates by (recipient, type, requestId) so re-runs do not spam a recipient. */
export function dedupeNotifications(existing: AppNotification[], incoming: AppNotification[]): AppNotification[] {
  const key = (n: AppNotification) => `${n.recipientId}|${n.type}|${n.requestId ?? ''}|${n.tripId ?? ''}`;
  const seen = new Set(existing.map(key));
  const out: AppNotification[] = [];
  for (const n of incoming) {
    const k = key(n);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(n);
  }
  return out;
}

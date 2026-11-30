/**
 * Digest sent notification (v387): PURE module for the in-app trace when
 * the weekly digest is actually sent. A sibling of the Notification projection
 * pattern in src/lib/events/index.ts: one draft ready for
 * prisma.notification.create, with no server/ imports, no prisma,
 * and no hidden clock (every Date comes in through arguments).
 *
 * The trace is created ONLY for real sends: mailer dry-runs (rehearsal) and
 * empty digests produce no Notification. The payload carries the ISO
 * window labels, subject, and summarized counts; with no email address, no
 * token, and no payloadJson fragments (the builder pattern privacy fence).
 */

export const DIGEST_SENT_NOTIFICATION_TYPE = 'digest_sent' as const

export interface DigestSentWindowRef {
  readonly startAt: Date
  readonly endAt: Date
}

export interface DigestSentDigestRef {
  readonly subject: string
  readonly treeCount: number
  readonly reminderCount: number
}

export interface DigestSentNotificationPayload {
  /** First day of the digest window, YYYY-MM-DD format (UTC). */
  readonly windowStart: string
  /** Last day of the digest window (endAt minus one day), YYYY-MM-DD. */
  readonly windowEnd: string
  readonly subject: string
  readonly treeCount: number
  readonly reminderCount: number
}

export interface DigestSentNotificationDraft {
  readonly userId: string
  readonly type: typeof DIGEST_SENT_NOTIFICATION_TYPE
  readonly payloadJson: string
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * Build one notification draft tracing a digest send. Pure: same input,
 * same output, with no clock reads and no side effects.
 */
export function buildDigestSentNotification(
  userId: string,
  digest: DigestSentDigestRef,
  window: DigestSentWindowRef,
): DigestSentNotificationDraft {
  const payload: DigestSentNotificationPayload = {
    windowStart: isoDay(window.startAt),
    windowEnd: isoDay(new Date(window.endAt.getTime() - 86_400_000)),
    subject: digest.subject,
    treeCount: digest.treeCount,
    reminderCount: digest.reminderCount,
  }
  return {
    userId,
    type: DIGEST_SENT_NOTIFICATION_TYPE,
    payloadJson: JSON.stringify(payload),
  }
}

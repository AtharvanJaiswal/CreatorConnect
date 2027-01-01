export type NotificationPolicyCategory =
  'follows' | 'chats' | 'community' | 'collabs' | 'payouts' | 'system';

export type NotificationPriority = 'NORMAL' | 'HIGH' | 'CRITICAL';

export interface NotificationPolicyEntry {
  category: NotificationPolicyCategory;
  defaultPush: boolean;
  defaultInApp: boolean;
  aggregationWindowSec: number;
  collapseKeyTemplate: string | null;
  deepLinkTemplate: string;
  priority: NotificationPriority;
  defaultTitle: string;
}

/**
 * Declarative notification policy registry (OCP).
 * Adding a new NotificationType requires only an entry here — dispatchers read policy declaratively.
 */
export const NOTIFICATION_POLICY_MAP = {
  // Firebase Push + Social Activity Types
  FOLLOW: {
    category: 'follows',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 300,
    collapseKeyTemplate: 'follow:${recipientId}',
    deepLinkTemplate: '/profile/${actorId}',
    priority: 'NORMAL',
    defaultTitle: 'New Follower',
  },
  CHAT_MESSAGE: {
    category: 'chats',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 60,
    collapseKeyTemplate: 'chat:${conversationId}',
    deepLinkTemplate: '/messages/${conversationId}',
    priority: 'HIGH',
    defaultTitle: 'New Message',
  },
  CHAT_MENTION: {
    category: 'chats',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'chat:${conversationId}',
    deepLinkTemplate: '/messages/${conversationId}',
    priority: 'HIGH',
    defaultTitle: 'Mentioned You in Chat',
  },
  COMMUNITY_LIKE: {
    category: 'community',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 300,
    collapseKeyTemplate: 'community:like:${entityId}',
    deepLinkTemplate: '/community/posts/${entityId}',
    priority: 'NORMAL',
    defaultTitle: 'Post Applause',
  },
  COMMUNITY_COMMENT: {
    category: 'community',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 300,
    collapseKeyTemplate: 'community:comment:${entityId}',
    deepLinkTemplate: '/community/posts/${entityId}',
    priority: 'NORMAL',
    defaultTitle: 'New Comment',
  },
  COMMUNITY_REPLY: {
    category: 'community',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 300,
    collapseKeyTemplate: 'community:reply:${entityId}',
    deepLinkTemplate: '/community/posts/${entityId}',
    priority: 'NORMAL',
    defaultTitle: 'New Reply',
  },
  COMMUNITY_POST_NEW: {
    category: 'community',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'community:post:${communityId}',
    deepLinkTemplate: '/community/posts/${entityId}',
    priority: 'NORMAL',
    defaultTitle: 'New Community Post',
  },
  COLLAB_REQUEST: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'collab:${entityId}',
    deepLinkTemplate: '/discover/collabs',
    priority: 'HIGH',
    defaultTitle: 'New Collab Request',
  },
  COLLAB_ACCEPTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'collab:${entityId}',
    deepLinkTemplate: '/messages/${conversationId}',
    priority: 'HIGH',
    defaultTitle: 'Collab Accepted',
  },
  PAYOUT_UPDATED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'payout:${entityId}',
    deepLinkTemplate: '/membership',
    priority: 'HIGH',
    defaultTitle: 'Payout Update',
  },
  PAYOUT_COMPLETED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'payout:${entityId}',
    deepLinkTemplate: '/membership',
    priority: 'HIGH',
    defaultTitle: 'Payout Completed',
  },
  PAYOUT_FAILED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'payout:${entityId}',
    deepLinkTemplate: '/membership',
    priority: 'CRITICAL',
    defaultTitle: 'Payout Failed',
  },
  ACCOUNT_VERIFIED: {
    category: 'system',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'account_verified:${recipientId}',
    deepLinkTemplate: '/profile',
    priority: 'HIGH',
    defaultTitle: 'Account Verified',
  },
  KYC_VERIFIED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'kyc:${entityId}',
    deepLinkTemplate: '/membership',
    priority: 'HIGH',
    defaultTitle: 'KYC Verified',
  },
  KYC_REJECTED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'kyc:${entityId}',
    deepLinkTemplate: '/membership',
    priority: 'CRITICAL',
    defaultTitle: 'Action Needed: KYC Rejected',
  },
  FOLLOW_REQUEST: {
    category: 'follows',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 300,
    collapseKeyTemplate: 'follow_request:${recipientId}',
    deepLinkTemplate: '/profile/${actorId}',
    priority: 'NORMAL',
    defaultTitle: 'Follow Request',
  },
  FOLLOW_ACCEPTED: {
    category: 'follows',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'follow_accepted:${actorId}',
    deepLinkTemplate: '/profile/${actorId}',
    priority: 'NORMAL',
    defaultTitle: 'Follow Request Accepted',
  },
  APPLICATION_SUBMITTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 300,
    collapseKeyTemplate: 'assignment:${assignmentId}',
    deepLinkTemplate: '/brand/briefs/${assignmentId}/applicants',
    priority: 'HIGH',
    defaultTitle: 'New Application Received',
  },
  APPLICATION_SHORTLISTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'assignment:${assignmentId}',
    deepLinkTemplate: '/assignments/applications',
    priority: 'HIGH',
    defaultTitle: "You've Been Shortlisted!",
  },
  BROADCAST_ANNOUNCEMENT: {
    category: 'system',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/notifications',
    priority: 'HIGH',
    defaultTitle: 'CreatorPeep Announcement',
  },
  SYSTEM_ALERT: {
    category: 'system',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/notifications',
    priority: 'CRITICAL',
    defaultTitle: 'CreatorPeep Alert',
  },

  // Existing Domain Notification Types
  MESSAGE_RECEIVED: {
    category: 'chats',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 60,
    collapseKeyTemplate: 'chat:${conversationId}',
    deepLinkTemplate: '/messages/${conversationId}',
    priority: 'HIGH',
    defaultTitle: 'New Message',
  },
  MESSAGE_REQUEST_RECEIVED: {
    category: 'chats',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'chat:request:${conversationId}',
    deepLinkTemplate: '/messages/requests',
    priority: 'HIGH',
    defaultTitle: 'New Message Request',
  },
  MESSAGE_REQUEST_ACCEPTED: {
    category: 'chats',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'chat:${conversationId}',
    deepLinkTemplate: '/messages/${conversationId}',
    priority: 'HIGH',
    defaultTitle: 'Chat Request Accepted',
  },
  MESSAGE_REQUEST_DECLINED: {
    category: 'chats',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/messages/requests',
    priority: 'NORMAL',
    defaultTitle: 'Chat Request Declined',
  },
  APPLICATION_ACCEPTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'assignment:${entityId}',
    deepLinkTemplate: '/applications',
    priority: 'HIGH',
    defaultTitle: 'Application Accepted',
  },
  APPLICATION_REJECTED: {
    category: 'collabs',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/applications',
    priority: 'NORMAL',
    defaultTitle: 'Application Update',
  },
  ASSIGNMENT_OFFER: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/assignments/${entityId}',
    priority: 'HIGH',
    defaultTitle: 'New Brief Offer',
  },
  SYSTEM_ANNOUNCEMENT: {
    category: 'community',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/notifications',
    priority: 'NORMAL',
    defaultTitle: 'Platform Update',
  },
  PROJECT_CREATED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'project:${entityId}',
    deepLinkTemplate: '/projects/${entityId}',
    priority: 'HIGH',
    defaultTitle: 'Project Created',
  },
  DELIVERABLE_SUBMITTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'project:${projectId}',
    deepLinkTemplate: '/projects/${projectId}',
    priority: 'HIGH',
    defaultTitle: 'Deliverable Submitted',
  },
  DELIVERABLE_APPROVED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'project:${projectId}',
    deepLinkTemplate: '/projects/${projectId}',
    priority: 'HIGH',
    defaultTitle: 'Deliverable Approved',
  },
  REVISION_REQUESTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'project:${projectId}',
    deepLinkTemplate: '/projects/${projectId}',
    priority: 'HIGH',
    defaultTitle: 'Revision Requested',
  },
  PAYMENT_INTENT_SUCCEEDED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/membership',
    priority: 'HIGH',
    defaultTitle: 'Payment Confirmed',
  },
  PAYMENT_INTENT_FAILED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/membership',
    priority: 'HIGH',
    defaultTitle: 'Payment Failed',
  },
  ESCROW_RELEASED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/membership',
    priority: 'HIGH',
    defaultTitle: 'Escrow Released',
  },
  REFUND_PROCESSED: {
    category: 'payouts',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/membership',
    priority: 'HIGH',
    defaultTitle: 'Refund Processed',
  },
  DISPUTE_OPENED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/projects/${projectId}/dispute',
    priority: 'CRITICAL',
    defaultTitle: 'Dispute Opened',
  },
  DISPUTE_STATUS_UPDATED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/projects/${projectId}/dispute',
    priority: 'HIGH',
    defaultTitle: 'Dispute Updated',
  },
  DISPUTE_RESOLVED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/projects/${projectId}',
    priority: 'HIGH',
    defaultTitle: 'Dispute Resolved',
  },
  CANCELLATION_REQUESTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/projects/${projectId}',
    priority: 'HIGH',
    defaultTitle: 'Cancellation Requested',
  },
  CANCELLATION_RESOLVED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/projects/${projectId}',
    priority: 'HIGH',
    defaultTitle: 'Cancellation Resolved',
  },
  REVIEW_RECEIVED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/notifications',
    priority: 'NORMAL',
    defaultTitle: 'New Verified Review',
  },
  REVIEW_REPORTED: {
    category: 'system',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/notifications',
    priority: 'NORMAL',
    defaultTitle: 'Review Flagged',
  },
  REVIEW_MODERATED: {
    category: 'system',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/notifications',
    priority: 'NORMAL',
    defaultTitle: 'Review Moderated',
  },
  INVITATION_RECEIVED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/invites',
    priority: 'HIGH',
    defaultTitle: 'New Project Invitation',
  },
  INVITATION_ACCEPTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/invites/sent',
    priority: 'HIGH',
    defaultTitle: 'Invitation Accepted',
  },
  INVITATION_DECLINED: {
    category: 'collabs',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/invites/sent',
    priority: 'NORMAL',
    defaultTitle: 'Invitation Declined',
  },
  INVITATION_WITHDRAWN: {
    category: 'collabs',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/invites',
    priority: 'NORMAL',
    defaultTitle: 'Invitation Withdrawn',
  },
  COLLAB_INTEREST_RECEIVED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 300,
    collapseKeyTemplate: 'collab:${requestId}',
    deepLinkTemplate: '/discover/collabs',
    priority: 'HIGH',
    defaultTitle: 'New Collaboration Interest',
  },
  COLLAB_INTEREST_SHORTLISTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'collab:${requestId}',
    deepLinkTemplate: '/discover/collabs',
    priority: 'HIGH',
    defaultTitle: 'Collaboration Shortlisted',
  },
  COLLAB_INTEREST_SELECTED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'collab:${requestId}',
    deepLinkTemplate: '/messages/${conversationId}',
    priority: 'HIGH',
    defaultTitle: 'Collaboration Selected',
  },
  COLLAB_INTEREST_DECLINED: {
    category: 'collabs',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/discover/collabs',
    priority: 'NORMAL',
    defaultTitle: 'Collaboration Update',
  },
  COLLAB_REQUEST_FILLED: {
    category: 'collabs',
    defaultPush: true,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: 'collab:${requestId}',
    deepLinkTemplate: '/discover/collabs',
    priority: 'NORMAL',
    defaultTitle: 'Collaboration Slots Filled',
  },
  COLLAB_REQUEST_CLOSED: {
    category: 'collabs',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/discover/collabs',
    priority: 'NORMAL',
    defaultTitle: 'Collaboration Closed',
  },
  COLLAB_REQUEST_CANCELLED: {
    category: 'collabs',
    defaultPush: false,
    defaultInApp: true,
    aggregationWindowSec: 0,
    collapseKeyTemplate: null,
    deepLinkTemplate: '/discover/collabs',
    priority: 'NORMAL',
    defaultTitle: 'Collaboration Cancelled',
  },
} as const satisfies Record<string, NotificationPolicyEntry>;

export type PolicyNotificationType = keyof typeof NOTIFICATION_POLICY_MAP;

export function resolveNotificationPolicy(type: string): NotificationPolicyEntry {
  return (
    (NOTIFICATION_POLICY_MAP as Record<string, NotificationPolicyEntry>)[type] ||
    NOTIFICATION_POLICY_MAP.SYSTEM_ALERT
  );
}

/**
 * Renders `${var}` placeholders in collapseKey / deepLink policy templates safely.
 * Returns fallback if any placeholder in the template has no value.
 */
export function renderPolicyTemplate(
  template: string | null | undefined,
  vars: Record<string, string | number | null | undefined>,
  fallback = '/notifications',
): string | null {
  if (!template) return null;
  let missing = false;
  const rendered = template.replace(/\$\{([a-zA-Z0-9_]+)\}/g, (_match, key: string) => {
    const val = vars[key];
    if (val === undefined || val === null || String(val).trim() === '') {
      missing = true;
      return '';
    }
    return encodeURIComponent(String(val));
  });
  return missing ? fallback : rendered;
}

export function buildNotificationGroupKey(params: {
  recipientId: string;
  type: string;
  entityId?: string | null | undefined;
}): string {
  const target = params.entityId || 'global';
  return `${params.recipientId}:${params.type}:${target}`;
}

export function formatNotificationCopy(params: {
  type: string;
  actorName?: string | null | undefined;
  actorCount?: number | undefined;
  title?: string | null | undefined;
  body?: string | null | undefined;
  entityTitle?: string | null | undefined;
  preview?: string | null | undefined;
}): { title: string; body: string } {
  const policy = resolveNotificationPolicy(params.type);
  const count = Math.max(1, Math.floor(params.actorCount ?? 1));
  const others = count - 1;
  const actor = (params.actorName || '').trim() || 'Someone';
  const subjectSuffix =
    others > 0 ? `${actor} and ${others} ${others === 1 ? 'other' : 'others'}` : actor;

  switch (params.type) {
    case 'FOLLOW':
      return {
        title: params.title || policy.defaultTitle,
        body: `${subjectSuffix} started following you.`,
      };
    case 'FOLLOW_REQUEST':
      return {
        title: params.title || policy.defaultTitle,
        body: `${subjectSuffix} requested to follow you.`,
      };
    case 'FOLLOW_ACCEPTED':
      return {
        title: params.title || policy.defaultTitle,
        body: `${actor} accepted your follow request.`,
      };
    case 'ACCOUNT_VERIFIED':
      return {
        title: params.title || policy.defaultTitle,
        body: params.body || 'Your CreatorPeep account is now verified.',
      };
    case 'KYC_VERIFIED':
      return {
        title: params.title || policy.defaultTitle,
        body: params.body || 'Your KYC verification is approved — withdrawals unlocked.',
      };
    case 'KYC_REJECTED':
      return {
        title: params.title || policy.defaultTitle,
        body: params.body || 'Action needed: KYC verification could not be approved.',
      };
    case 'APPLICATION_SUBMITTED':
      return {
        title: params.title || policy.defaultTitle,
        body: params.entityTitle
          ? `${subjectSuffix} applied to "${params.entityTitle}".`
          : `${subjectSuffix} submitted a new application.`,
      };
    case 'APPLICATION_SHORTLISTED':
      return {
        title: params.title || policy.defaultTitle,
        body: params.entityTitle
          ? `You've been shortlisted for ${params.entityTitle}!`
          : params.body || "You've been shortlisted for a campaign brief!",
      };
    case 'PAYOUT_COMPLETED':
      return {
        title: params.title || policy.defaultTitle,
        body: params.body || 'Your creator payout has been completed.',
      };
    case 'PAYOUT_FAILED':
      return {
        title: params.title || policy.defaultTitle,
        body: params.body || 'Action needed: your payout could not be processed.',
      };
    case 'BROADCAST_ANNOUNCEMENT':
      return {
        title: params.title || policy.defaultTitle,
        body: params.body || params.preview || 'New platform announcement from CreatorPeep.',
      };
    case 'COMMUNITY_LIKE':
      return {
        title: params.title || policy.defaultTitle,
        body: params.entityTitle
          ? `${subjectSuffix} liked your post "${params.entityTitle}".`
          : `${subjectSuffix} liked your post.`,
      };
    case 'COMMUNITY_COMMENT':
      return {
        title: params.title || policy.defaultTitle,
        body:
          others > 0
            ? `${subjectSuffix} commented on your post.`
            : params.preview
              ? `${actor} commented: "${params.preview}"`
              : `${actor} commented on your post.`,
      };
    case 'COMMUNITY_REPLY':
      return {
        title: params.title || policy.defaultTitle,
        body:
          others > 0
            ? `${subjectSuffix} replied to your comment.`
            : params.preview
              ? `${actor} replied: "${params.preview}"`
              : `${actor} replied to your comment.`,
      };
    case 'CHAT_MESSAGE':
    case 'MESSAGE_RECEIVED': {
      const hasNamedActor = Boolean(params.actorName && params.actorName.trim().length > 0);
      return {
        title:
          params.title ||
          (hasNamedActor
            ? others > 0
              ? `New messages from ${actor}`
              : `New message from ${actor}`
            : CHAT_PRIVACY_SAFE_TITLE),
        body: others > 0 ? `${count} new messages. Tap to view.` : CHAT_PRIVACY_SAFE_BODY,
      };
    }
    case 'CHAT_MENTION': {
      const hasNamedActor = Boolean(params.actorName && params.actorName.trim().length > 0);
      return {
        title: params.title || (hasNamedActor ? `${actor} mentioned you` : CHAT_PRIVACY_SAFE_TITLE),
        body: hasNamedActor
          ? `${actor} mentioned you in a message. Tap to view.`
          : CHAT_PRIVACY_SAFE_BODY,
      };
    }
    default:
      return {
        title: params.title || policy.defaultTitle,
        body: params.body || params.preview || 'You have a new update on CreatorPeep.',
      };
  }
}

export function getMinutesOfDayInTimezone(now: Date, timezone = 'Asia/Kolkata'): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(now);
    const hourPart = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const minutePart = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return (hourPart % 24) * 60 + minutePart;
  } catch {
    return now.getUTCHours() * 60 + now.getUTCMinutes();
  }
}

/**
 * Evaluates whether `now` falls inside user's local quiet hours window.
 * Supports overnight wrap-around windows (e.g. 22:00 [1320] to 07:00 [420]).
 */
export function isWithinQuietHours(params: {
  quietHoursEnabled?: boolean | undefined;
  quietHoursStart?: number | null | undefined;
  quietHoursEnd?: number | null | undefined;
  timezone?: string | null | undefined;
  now?: Date | undefined;
}): boolean {
  if (!params.quietHoursEnabled) return false;
  const start = params.quietHoursStart;
  const end = params.quietHoursEnd;
  if (
    start === null ||
    start === undefined ||
    end === null ||
    end === undefined ||
    start < 0 ||
    start >= 1440 ||
    end < 0 ||
    end >= 1440 ||
    start === end
  ) {
    return false;
  }

  const nowMin = getMinutesOfDayInTimezone(
    params.now ?? new Date(),
    params.timezone || 'Asia/Kolkata',
  );
  return start < end ? nowMin >= start && nowMin < end : nowMin >= start || nowMin < end;
}

export function chunkTokensForFcm<T>(items: readonly T[], maxBatchSize = 500): T[][] {
  const size = Math.max(1, Math.min(500, Math.floor(maxBatchSize)));
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }
  return batches;
}

export function computeNotificationRetryDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(1000 * Math.pow(2, safeAttempt), 60_000);
}

export function computeBroadcastRetryDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(1000 * Math.pow(2, safeAttempt), 30_000);
}

export const CHAT_PRIVACY_SAFE_TITLE = 'New message';
export const CHAT_PRIVACY_SAFE_BODY = 'You have a new message. Tap to view.';

const CHAT_PRIVACY_MASKED_TYPES = new Set(['CHAT_MESSAGE', 'MESSAGE_RECEIVED', 'CHAT_MENTION']);

const SENSITIVE_CHAT_DATA_KEYS = new Set([
  'preview',
  'lastMessagePreview',
  'messageContent',
  'content',
  'body',
  'text',
  'snippet',
  'initialMessage',
]);

export function isPrivacyMaskedChatType(type: string | null | undefined): boolean {
  return typeof type === 'string' && CHAT_PRIVACY_MASKED_TYPES.has(type);
}

export function isSafeInternalPath(path: unknown): path is string {
  if (typeof path !== 'string') return false;
  const trimmed = path.trim();
  return /^\/(?!\/)/.test(trimmed) && !trimmed.includes('\\');
}

export function buildChatMessageDeepLink(
  conversationId?: string | null,
  messageId?: string | null,
): string {
  if (!conversationId || typeof conversationId !== 'string' || !conversationId.trim()) {
    return '/messages';
  }
  const base = `/messages/${encodeURIComponent(conversationId.trim())}`;
  if (messageId && typeof messageId === 'string' && messageId.trim()) {
    return `${base}?messageId=${encodeURIComponent(messageId.trim())}`;
  }
  return base;
}

export function sanitizeNotificationDataForPrivacy(
  type: string,
  data?: Record<string, unknown> | null,
): Record<string, unknown> {
  if (!data || typeof data !== 'object') return {};
  if (!isPrivacyMaskedChatType(type)) {
    return { ...data };
  }
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!SENSITIVE_CHAT_DATA_KEYS.has(key)) {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export interface FormatNotificationPayloadInput {
  type: string;
  actorName?: string | null | undefined;
  actorCount?: number | undefined;
  actorId?: string | null | undefined;
  entityId?: string | null | undefined;
  entityTitle?: string | null | undefined;
  conversationId?: string | null | undefined;
  messageId?: string | null | undefined;
  title?: string | null | undefined;
  body?: string | null | undefined;
  preview?: string | null | undefined;
  deepLink?: string | null | undefined;
  data?: Record<string, unknown> | null | undefined;
}

export interface FormattedNotificationPayload {
  title: string;
  body: string;
  deepLink: string;
  data: Record<string, unknown>;
}

/**
 * Single source of truth for building privacy-safe notification title/body,
 * canonical internal deepLink, and sanitized metadata across API & workers.
 */
export function formatNotificationPayload(
  input: FormatNotificationPayloadInput,
): FormattedNotificationPayload {
  const policy = resolveNotificationPolicy(input.type);
  const copy = formatNotificationCopy({
    type: input.type,
    actorName: input.actorName,
    actorCount: input.actorCount,
    title: input.title,
    body: input.body,
    entityTitle: input.entityTitle,
    preview: input.preview,
  });

  const conversationId =
    (typeof input.conversationId === 'string' && input.conversationId.trim()
      ? input.conversationId.trim()
      : null) ||
    (input.data && typeof input.data.conversationId === 'string' && input.data.conversationId.trim()
      ? input.data.conversationId.trim()
      : null);

  const messageId =
    (typeof input.messageId === 'string' && input.messageId.trim()
      ? input.messageId.trim()
      : null) ||
    (input.data && typeof input.data.messageId === 'string' && input.data.messageId.trim()
      ? input.data.messageId.trim()
      : null);

  const safeData = sanitizeNotificationDataForPrivacy(input.type, input.data);

  let deepLink = '/notifications';
  if (isPrivacyMaskedChatType(input.type) && conversationId) {
    deepLink = buildChatMessageDeepLink(conversationId, messageId);
  } else if (isSafeInternalPath(input.deepLink)) {
    deepLink = input.deepLink.trim();
  } else {
    const assignmentId =
      (typeof safeData.assignmentId === 'string' ? safeData.assignmentId : null) ||
      input.entityId ||
      conversationId;
    deepLink =
      renderPolicyTemplate(
        policy.deepLinkTemplate,
        {
          actorId: input.actorId ?? null,
          entityId: input.entityId ?? conversationId ?? null,
          assignmentId,
          conversationId,
          communityId: input.entityId ?? null,
        },
        '/notifications',
      ) || '/notifications';
  }

  return {
    title: copy.title,
    body: copy.body,
    deepLink: isSafeInternalPath(deepLink) ? deepLink : '/notifications',
    data: {
      ...safeData,
      ...(conversationId ? { conversationId } : {}),
      ...(messageId ? { messageId } : {}),
      deepLink: isSafeInternalPath(deepLink) ? deepLink : '/notifications',
    },
  };
}

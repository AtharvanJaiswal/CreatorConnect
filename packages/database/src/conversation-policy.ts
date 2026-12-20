import type {
  ConversationRequestStatus,
  MediaType,
  MessageDeliveryStatus,
} from '@creatorconnect/contracts';
import {
  ChatRequestDeclinedError,
  ChatRequestPendingError,
  InvalidConversationTransitionError,
} from './errors.js';

export const MAX_INITIAL_REQUEST_MESSAGES = 1;
export const MAX_MESSAGE_ATTACHMENTS = 5;

export type ConversationRequestAction = 'ACCEPT' | 'DECLINE';

export interface ConversationRequestTransition {
  nextStatus: ConversationRequestStatus;
  idempotent: boolean;
}

const REQUEST_TRANSITIONS: Record<
  ConversationRequestStatus,
  Partial<Record<ConversationRequestAction, ConversationRequestTransition>>
> = {
  REQUEST_PENDING: {
    ACCEPT: { nextStatus: 'ACCEPTED', idempotent: false },
    DECLINE: { nextStatus: 'DECLINED', idempotent: false },
  },
  ACCEPTED: {
    ACCEPT: { nextStatus: 'ACCEPTED', idempotent: true },
  },
  DECLINED: {
    DECLINE: { nextStatus: 'DECLINED', idempotent: true },
  },
  NONE: {
    ACCEPT: { nextStatus: 'ACCEPTED', idempotent: false },
    DECLINE: { nextStatus: 'DECLINED', idempotent: false },
  },
};

/**
 * Pure Open/Closed state-machine resolver for conversation chat-request acceptance/decline.
 */
export function resolveConversationRequestTransition(
  currentStatus: ConversationRequestStatus,
  action: ConversationRequestAction,
): ConversationRequestTransition {
  const transition = REQUEST_TRANSITIONS[currentStatus]?.[action];
  if (!transition) {
    throw new InvalidConversationTransitionError(
      `Cannot ${action.toLowerCase()} conversation in requestStatus '${currentStatus}'.`,
    );
  }
  return transition;
}

/**
 * Enforces sender message quota while a direct conversation is in REQUEST_PENDING or DECLINED.
 */
export function assertCanSendInRequestState(params: {
  requestStatus: ConversationRequestStatus;
  initiatedById: string | null;
  senderId: string;
  requestMessageCount: number;
  maxRequestMessages?: number;
}): { incrementRequestCount: boolean } {
  const maxMsgs = params.maxRequestMessages ?? MAX_INITIAL_REQUEST_MESSAGES;

  if (params.requestStatus === 'DECLINED') {
    throw new ChatRequestDeclinedError('This chat request was declined.');
  }

  if (params.requestStatus === 'REQUEST_PENDING') {
    // Only the initiator may send up to maxMsgs before acceptance; recipient replying
    // either accepts explicitly or shouldn't bypass request state via raw send.
    if (params.initiatedById && params.senderId !== params.initiatedById) {
      throw new ChatRequestPendingError(
        'Accept the chat request before replying in this conversation.',
      );
    }
    if (params.requestMessageCount >= maxMsgs) {
      throw new ChatRequestPendingError(
        `You can only send ${maxMsgs} initial message until the recipient accepts your chat request.`,
      );
    }
    return { incrementRequestCount: true };
  }

  return { incrementRequestCount: false };
}

/**
 * Deterministic Single Tick / Double Grey Tick / Double Blue Tick delivery status calculation.
 * Never leaks DELIVERED or READ for unaccepted requests or when read receipts are disabled.
 */
export function computeMessageDeliveryStatus(params: {
  sequence: bigint;
  requestStatus: ConversationRequestStatus;
  recipientLastDeliveredSequence: bigint;
  recipientLastReadSequence: bigint;
  recipientReadReceiptsEnabled?: boolean | undefined;
}): MessageDeliveryStatus {
  if (params.requestStatus !== 'ACCEPTED') {
    return 'SENT';
  }

  const allowReadReceipt = params.recipientReadReceiptsEnabled ?? true;
  if (allowReadReceipt && params.sequence <= params.recipientLastReadSequence) {
    return 'READ';
  }

  if (params.sequence <= params.recipientLastDeliveredSequence) {
    return 'DELIVERED';
  }

  return 'SENT';
}

/**
 * Derives a clean human-readable preview string for inbox & notifications.
 */
export function deriveMessagePreview(
  content: string,
  attachments: ReadonlyArray<{ mediaType?: MediaType | string | null }> = [],
): string {
  const trimmed = (content || '').trim();
  if (trimmed.length > 0) {
    return trimmed.slice(0, 200);
  }

  if (attachments.length === 0) {
    return 'New message';
  }

  if (attachments.length > 1) {
    return `Sent ${attachments.length} attachments`;
  }

  const mediaType = attachments[0]?.mediaType;
  switch (mediaType) {
    case 'IMAGE':
      return 'Sent a photo';
    case 'VIDEO':
      return 'Sent a video';
    case 'AUDIO':
      return 'Sent a voice note';
    case 'DOCUMENT':
      return 'Sent a document';
    default:
      return 'Sent an attachment';
  }
}

/**
 * Encodes composite inbox cursor `(lastSortAt, id)` as base64url for deterministic pagination.
 */
export function encodeConversationInboxCursor(sortAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({
      t: sortAt.toISOString(),
      i: id,
    }),
    'utf-8',
  ).toString('base64url');
}

export function decodeConversationInboxCursor(cursor: string): { sortAt: Date; id: string } | null {
  if (!cursor || typeof cursor !== 'string' || cursor.length > 512) {
    return null;
  }
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.t !== 'string' || typeof parsed.i !== 'string') {
      return null;
    }
    const sortAt = new Date(parsed.t);
    if (isNaN(sortAt.getTime())) {
      return null;
    }
    if (!/^[0-9a-f-]{36}$/i.test(parsed.i)) {
      return null;
    }
    return { sortAt, id: parsed.i };
  } catch {
    return null;
  }
}

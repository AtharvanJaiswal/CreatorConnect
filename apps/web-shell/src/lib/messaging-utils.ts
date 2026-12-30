import type { DirectConversationResponse, MessageResponse } from '@creatorconnect/contracts';
import type {
  ChatFileValidation,
  ConversationFilter,
  DailyRequestQuotaState,
  MessageDayGroup,
  MessageDeliveryState,
  MuteDuration,
  OptimisticAckPayload,
  SafeChatScanResult,
} from '../types/messaging';

export type OptimisticDeliveryState = 'SENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface ChatMessageItem extends MessageResponse {
  localState?: OptimisticDeliveryState | undefined;
  localError?: string | undefined;
}

export interface CircumventionAnalysis {
  hasRisk: boolean;
  reasons: string[];
  maskedText: string;
}

export interface ChatAttachmentValidationResult {
  valid: boolean;
  mediaType: 'IMAGE' | 'DOCUMENT' | 'AUDIO' | null;
  error: string | null;
}

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

const ALLOWED_CHAT_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_CHAT_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);
const CHAT_EXTENSION_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

export function inferChatAttachmentMime(file: Pick<File, 'name' | 'type'>): string {
  const declared = (file.type || '').trim().toLowerCase();
  if (declared && declared !== 'application/octet-stream') {
    return declared === 'image/jpg' ? 'image/jpeg' : declared;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return CHAT_EXTENSION_TO_MIME[ext] ?? declared;
}
const ALLOWED_CHAT_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/webm',
  'audio/wav',
]);

/**
 * Monotonically merges existing, optimistic, and incoming REST/Socket messages:
 * - Replaces optimistic bubbles matching clientMessageId or permanent id.
 * - Deduplicates by stable id.
 * - Sorts ascending by numeric BigInt sequence when available, then (createdAtMs, id).
 */
export function mergeMessagesMonotonic(
  existing: readonly ChatMessageItem[],
  incoming: readonly ChatMessageItem[],
): ChatMessageItem[] {
  const byId = new Map<string, ChatMessageItem>();
  const idByClientMsgId = new Map<string, string>();

  const upsert = (msg: ChatMessageItem) => {
    const existingIdForClient = msg.clientMessageId
      ? idByClientMsgId.get(msg.clientMessageId)
      : undefined;

    if (existingIdForClient && existingIdForClient !== msg.id) {
      byId.delete(existingIdForClient);
    }

    const prev = byId.get(msg.id);
    const merged: ChatMessageItem = prev ? { ...prev, ...msg } : { ...msg };
    byId.set(msg.id, merged);

    if (merged.clientMessageId) {
      idByClientMsgId.set(merged.clientMessageId, merged.id);
    }
  };

  for (const item of existing) upsert(item);
  for (const item of incoming) upsert(item);

  return Array.from(byId.values()).sort((a, b) => {
    const aTime = new Date(a.createdAt).getTime();
    const bTime = new Date(b.createdAt).getTime();
    if (aTime !== bTime) {
      return aTime - bTime;
    }
    const aSeqValid = /^[0-9]+$/.test(a.sequence) && a.sequence !== '0';
    const bSeqValid = /^[0-9]+$/.test(b.sequence) && b.sequence !== '0';
    if (aSeqValid && bSeqValid) {
      const aSeq = BigInt(a.sequence);
      const bSeq = BigInt(b.sequence);
      if (aSeq !== bSeq) return aSeq < bSeq ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  });
}

const PHONE_REGEX = /(?:\+?\d[\d\s\-().]{7,}\d)/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_REGEX = /(?:https?:\/\/|www\.)[^\s]+/gi;
const UPI_REGEX =
  /\b[a-zA-Z0-9.\-_]{2,}@(?:upi|ybl|okaxis|okicici|okhdfcbank|oksbi|paytm|ibl|axl)\b/gi;

/**
 * Client-side Anti-Circumvention Shield for quarantined PENDING message request threads.
 * Detects and masks phone numbers, emails, active URLs, and UPI IDs until accepted.
 */
export function analyzeAndMaskCircumvention(rawText: string): CircumventionAnalysis {
  if (!rawText) {
    return { hasRisk: false, reasons: [], maskedText: '' };
  }

  const reasons: string[] = [];
  let maskedText = rawText;

  if (UPI_REGEX.test(maskedText)) {
    reasons.push('UPI ID');
    maskedText = maskedText.replace(UPI_REGEX, '[UPI shielded until accepted]');
  }
  UPI_REGEX.lastIndex = 0;

  if (EMAIL_REGEX.test(maskedText)) {
    reasons.push('Email address');
    maskedText = maskedText.replace(EMAIL_REGEX, '[Email shielded until accepted]');
  }
  EMAIL_REGEX.lastIndex = 0;

  if (URL_REGEX.test(maskedText)) {
    reasons.push('External link');
    maskedText = maskedText.replace(URL_REGEX, '[Link shielded until accepted]');
  }
  URL_REGEX.lastIndex = 0;

  if (PHONE_REGEX.test(maskedText)) {
    reasons.push('Phone number');
    maskedText = maskedText.replace(PHONE_REGEX, '[Phone shielded until accepted]');
  }
  PHONE_REGEX.lastIndex = 0;

  return {
    hasRisk: reasons.length > 0,
    reasons,
    maskedText,
  };
}

/**
 * Typing indicator throttle controller: emits at most once every `throttleMs` (default 2000ms).
 */
export function createTypingThrottle(
  emitFn: (isTyping: boolean) => void,
  throttleMs: number = 2000,
) {
  let lastEmitMs = 0;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let currentlyTyping = false;

  const stopNow = () => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (currentlyTyping) {
      currentlyTyping = false;
      emitFn(false);
    }
  };

  const notifyKeystroke = (nowMs: number = Date.now()) => {
    if (!currentlyTyping || nowMs - lastEmitMs >= throttleMs) {
      currentlyTyping = true;
      lastEmitMs = nowMs;
      emitFn(true);
    }

    if (idleTimer !== null) {
      clearTimeout(idleTimer);
    }
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (currentlyTyping) {
        currentlyTyping = false;
        emitFn(false);
      }
    }, throttleMs + 1500);
  };

  const dispose = () => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    currentlyTyping = false;
  };

  return { notifyKeystroke, stopNow, dispose };
}

/**
 * Validates chat attachment MIME type and size before requesting a presigned S3 URL.
 */
export function validateChatAttachmentFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
): ChatAttachmentValidationResult {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'svg' || ext === 'html' || ext === 'htm' || ext === 'js' || ext === 'exe') {
    return {
      valid: false,
      mediaType: null,
      error: 'Unsupported or unsafe file extension.',
    };
  }

  if (ALLOWED_CHAT_IMAGE_MIMES.has(mime)) {
    if (file.size > MAX_IMAGE_BYTES) {
      return {
        valid: false,
        mediaType: 'IMAGE',
        error: 'Images must be 25 MB or smaller.',
      };
    }
    return { valid: true, mediaType: 'IMAGE', error: null };
  }

  if (
    ALLOWED_CHAT_DOC_MIMES.has(mime) ||
    ext === 'pdf' ||
    ext === 'doc' ||
    ext === 'docx' ||
    ext === 'txt'
  ) {
    if (file.size > MAX_DOCUMENT_BYTES) {
      return {
        valid: false,
        mediaType: 'DOCUMENT',
        error: 'Documents must be 25 MB or smaller.',
      };
    }
    return { valid: true, mediaType: 'DOCUMENT', error: null };
  }

  if (ALLOWED_CHAT_AUDIO_MIMES.has(mime)) {
    if (file.size > MAX_AUDIO_BYTES) {
      return {
        valid: false,
        mediaType: 'AUDIO',
        error: 'Voice/audio clips must be 15 MB or smaller.',
      };
    }
    return { valid: true, mediaType: 'AUDIO', error: null };
  }

  return {
    valid: false,
    mediaType: null,
    error: `Unsupported file type (${file.type || ext || 'unknown'}). Upload JPG, PNG, WebP, GIF, PDF, or audio.`,
  };
}

/**
 * Generates a client UUID v4 string safely across browsers and Node test environments.
 */
export function createClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Sums total unread messages safely across Primary conversations.
 */
export function computeTotalUnreadCount(
  items: ReadonlyArray<{ unreadCount?: number | undefined }>,
): number {
  return items.reduce((sum, item) => sum + Math.max(0, item.unreadCount ?? 0), 0);
}

// ==============================================================================
// Module I Pure Helpers & Algorithms
// ==============================================================================

export const TYPING_TTL_MS = 2500;
export const MAX_VOICE_NOTE_SECONDS = 120;
export const CHAT_ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;
export const DELETE_FOR_EVERYONE_WINDOW_MS = 15 * 60 * 1000;
export const DAILY_MESSAGE_REQUEST_LIMIT = 3;
export const SAFECHAT_MONITORED_MESSAGES = 3;

const SAFECHAT_PHONE_REGEX = /(?:\+91[\s-]?)?(?:[6-9]\d{4}[\s-]?\d{5}|[6-9]\d{4}[Xx*]{5})\b/i;
const SAFECHAT_EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const SAFECHAT_UPI_REGEX =
  /\b[\w.-]+@(?:okaxis|okhdfcbank|okicici|oksbi|ybl|paytm|upi|ibl|axl)\b|(?:paypal\.me|whatsapp)/i;
const SAFECHAT_URL_REGEX = /(?:https?:\/\/|www\.)[^\s]+/i;

/**
 * SafeChat anti-bypass guard active on the first 3 outbound messages (messageIndex < 3)
 * and on all DLG-56 message requests.
 */
export function scanSafeChatViolation(text: string, messageIndex: number): SafeChatScanResult {
  if (!text || !text.trim() || messageIndex >= SAFECHAT_MONITORED_MESSAGES) {
    return { blocked: false, reason: null, match: null };
  }

  const upiMatch = text.match(SAFECHAT_UPI_REGEX);
  if (upiMatch) {
    return { blocked: true, reason: 'UPI', match: upiMatch[0] };
  }

  const emailMatch = text.match(SAFECHAT_EMAIL_REGEX);
  if (emailMatch) {
    return { blocked: true, reason: 'EMAIL', match: emailMatch[0] };
  }

  const phoneMatch = text.match(SAFECHAT_PHONE_REGEX);
  if (phoneMatch) {
    return { blocked: true, reason: 'PHONE', match: phoneMatch[0] };
  }

  const urlMatch = text.match(SAFECHAT_URL_REGEX);
  if (urlMatch) {
    return { blocked: true, reason: 'EXTERNAL_LINK', match: urlMatch[0] };
  }

  return { blocked: false, reason: null, match: null };
}

/**
 * Reconciles an optimistic message bubble matching clientTempId with authoritative server ack.
 */
export function reconcileOptimisticMessage(
  messages: readonly ChatMessageItem[],
  ack: OptimisticAckPayload,
): ChatMessageItem[] {
  const existingOptimistic = messages.find(
    (m) => m.id === ack.clientTempId || m.clientMessageId === ack.clientTempId,
  );

  const reconciled: ChatMessageItem = existingOptimistic
    ? {
        ...existingOptimistic,
        id: ack.serverId,
        sequence: ack.sequence ?? existingOptimistic.sequence,
        createdAt: ack.createdAt ?? existingOptimistic.createdAt,
        localState: 'SENT',
        localError: undefined,
      }
    : {
        id: ack.serverId,
        conversationId: '',
        senderId: '',
        sequence: ack.sequence ?? '0',
        clientMessageId: ack.clientTempId,
        content: '',
        status: 'SENT',
        attachments: [],
        deletedAt: null,
        createdAt: ack.createdAt ?? new Date().toISOString(),
        updatedAt: ack.createdAt ?? new Date().toISOString(),
        localState: 'SENT',
      };

  const withoutTemp = messages.filter(
    (m) => m.id !== ack.clientTempId && m.clientMessageId !== ack.clientTempId,
  );
  return mergeMessagesMonotonic(withoutTemp, [reconciled]);
}

/**
 * Returns true if the current timestamp is within the 15-minute Delete for Everyone window.
 */
export function canDeleteForEveryone(sentAt: Date | string, now: Date = new Date()): boolean {
  const sentMs = sentAt instanceof Date ? sentAt.getTime() : new Date(sentAt).getTime();
  if (!Number.isFinite(sentMs)) return false;
  const elapsedMs = now.getTime() - sentMs;
  return elapsedMs >= -60_000 && elapsedMs <= DELETE_FOR_EVERYONE_WINDOW_MS;
}

const UNSAFE_CHAT_EXTS = new Set(['svg', 'html', 'htm', 'js', 'exe', 'bat', 'cmd', 'sh']);

/**
 * Module I attachment validator: enforces 25 MB limit and supported MIME types (triggers DLG-63).
 */
export function validateChatAttachment(
  file: Pick<File, 'name' | 'type' | 'size'>,
): ChatFileValidation {
  const mime = (file.type || '').toLowerCase().trim();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (UNSAFE_CHAT_EXTS.has(ext) || mime === 'image/svg+xml' || mime.startsWith('video/')) {
    return {
      valid: false,
      reason: 'MIME',
      error: mime.startsWith('video/')
        ? 'Video uploads are not supported. Only images and documents are allowed.'
        : `File format (${ext || mime}) is not supported for chat attachments.`,
    };
  }

  const resolvedMime = inferChatAttachmentMime(file);
  const isAllowedMime =
    ALLOWED_CHAT_IMAGE_MIMES.has(resolvedMime) ||
    ALLOWED_CHAT_DOC_MIMES.has(resolvedMime) ||
    resolvedMime === 'audio/webm' ||
    resolvedMime === 'audio/mp4' ||
    resolvedMime === 'audio/ogg';

  if (!isAllowedMime) {
    return {
      valid: false,
      reason: 'MIME',
      error: `Unsupported file type (${file.type || ext || 'unknown'}). Upload JPG, PNG, WebP, GIF, PDF, or audio.`,
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > CHAT_ATTACHMENT_MAX_BYTES) {
    return {
      valid: false,
      reason: 'SIZE',
      error: 'Files must be 25 MB or smaller for direct S3 chat uploads.',
    };
  }

  return { valid: true, reason: null, error: null };
}

/**
 * Computes daily free-tier direct message request quota (3/day default, triggers DLG-57).
 */
export function computeDailyRequestQuota(
  used: number,
  limit: number = DAILY_MESSAGE_REQUEST_LIMIT,
  resetAt: Date | string = getNextUtcMidnightIso(),
): DailyRequestQuotaState {
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeUsed = Math.max(0, Math.floor(Number.isFinite(used) ? used : 0));
  const remaining = Math.max(0, safeLimit - safeUsed);
  const resetDate = new Date(resetAt);

  return {
    used: safeUsed,
    limit: safeLimit,
    remaining,
    isExhausted: safeUsed >= safeLimit,
    resetAtIso: Number.isFinite(resetDate.getTime())
      ? resetDate.toISOString()
      : getNextUtcMidnightIso(),
  };
}

function getNextUtcMidnightIso(now: Date = new Date()): string {
  const tomorrow = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0),
  );
  return tomorrow.toISOString();
}

/**
 * Formats voice note seconds as m:ss (e.g. 42 -> "0:42", 120 -> "2:00").
 */
export function formatAudioDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? `0${secs}` : secs}`;
}

function toIstDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return parts;
}

/**
 * Groups messages by IST calendar day into TODAY, YESTERDAY, or formatted IST date headers.
 */
export function groupMessagesByDay<T extends { createdAt: string }>(
  messages: readonly T[],
  now: Date = new Date(),
): MessageDayGroup<T>[] {
  const todayKey = toIstDateKey(now);
  const yesterday = new Date(now.getTime() - 86_400_000);
  const yesterdayKey = toIstDateKey(yesterday);

  const groups = new Map<string, MessageDayGroup<T>>();

  for (const msg of messages) {
    const dt = new Date(msg.createdAt);
    if (!Number.isFinite(dt.getTime())) continue;
    const dayKey = toIstDateKey(dt);
    let group = groups.get(dayKey);
    if (!group) {
      const label =
        dayKey === todayKey
          ? 'TODAY'
          : dayKey === yesterdayKey
            ? 'YESTERDAY'
            : dt
                .toLocaleDateString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
                .toUpperCase();
      group = { dayKey, label, messages: [] };
      groups.set(dayKey, group);
    }
    group.messages.push(msg);
  }

  return Array.from(groups.values());
}

/**
 * Maps local message status & deliveryStatus to Module I delivery tick state.
 */
export function resolveMessageDeliveryState(
  msg: Pick<ChatMessageItem, 'localState' | 'deliveryStatus'>,
): MessageDeliveryState {
  if (msg.localState === 'SENDING') return 'sending';
  if (msg.localState === 'FAILED') return 'failed';
  if (msg.deliveryStatus === 'READ') return 'read';
  if (msg.deliveryStatus === 'DELIVERED') return 'delivered';
  return 'sent';
}

/**
 * Computes mute-until ISO string (or 'FOREVER') from DLG-64 duration option.
 */
export function computeMuteUntilIso(duration: MuteDuration, now: Date = new Date()): string {
  if (duration === '8h') {
    return new Date(now.getTime() + 8 * 3_600_000).toISOString();
  }
  if (duration === '1w') {
    return new Date(now.getTime() + 7 * 86_400_000).toISOString();
  }
  return new Date(now.getTime() + 365 * 10 * 86_400_000).toISOString();
}

/**
 * Pure filter for Inbox tabs (All / Unread / Briefs) + search text.
 */
export function filterConversations(
  conversations: readonly DirectConversationResponse[],
  filter: ConversationFilter,
  searchQuery: string,
  currentUserId?: string,
): DirectConversationResponse[] {
  const q = searchQuery.trim().toLowerCase();
  return conversations.filter((conv) => {
    if (filter === 'unread' && (conv.unreadCount ?? 0) <= 0) {
      return false;
    }
    if (filter === 'briefs' && !conv.assignmentId && !conv.collaborationRequestId) {
      return false;
    }
    if (!q) return true;

    const peer = conv.participants.find((p) => p.userId !== currentUserId) ?? conv.participants[0];
    const haystack = [conv.title, peer?.profile?.displayName, conv.lastMessagePreview]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

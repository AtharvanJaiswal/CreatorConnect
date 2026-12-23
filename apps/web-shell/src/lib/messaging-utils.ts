import type { MessageResponse } from '@creatorconnect/contracts';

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
  mediaType: 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'AUDIO' | null;
  error: string | null;
}

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

const ALLOWED_CHAT_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);
const ALLOWED_CHAT_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_CHAT_DOC_MIMES = new Set(['application/pdf']);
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

  if (ALLOWED_CHAT_VIDEO_MIMES.has(mime)) {
    if (file.size > MAX_VIDEO_BYTES) {
      return {
        valid: false,
        mediaType: 'VIDEO',
        error: 'Videos must be 100 MB or smaller.',
      };
    }
    return { valid: true, mediaType: 'VIDEO', error: null };
  }

  if (ALLOWED_CHAT_DOC_MIMES.has(mime) || ext === 'pdf') {
    if (file.size > MAX_DOCUMENT_BYTES) {
      return {
        valid: false,
        mediaType: 'DOCUMENT',
        error: 'PDF documents must be 15 MB or smaller.',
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
    error: `Unsupported file type (${file.type || ext || 'unknown'}). Upload JPG, PNG, WebP, MP4, WebM, PDF, or audio.`,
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

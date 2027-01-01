import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  type ChatMessageItem,
  analyzeAndMaskCircumvention,
  canDeleteForEveryone,
  CHAT_ATTACHMENT_MAX_BYTES,
  computeDailyRequestQuota,
  computeTotalUnreadCount,
  createTypingThrottle,
  filterConversations,
  formatAudioDuration,
  groupMessagesByDay,
  isMessagingWorkspaceRoute,
  mergeMessagesMonotonic,
  reconcileOptimisticMessage,
  scanSafeChatViolation,
  validateChatAttachment,
  validateChatAttachmentFile,
} from './messaging-utils';

const makeMsg = (overrides: Partial<ChatMessageItem> = {}): ChatMessageItem => ({
  id: 'msg-1',
  conversationId: 'conv-1',
  senderId: 'user-1',
  sequence: '1',
  clientMessageId: 'cid-1',
  content: 'Hello',
  status: 'SENT',
  attachments: [],
  deletedAt: null,
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-22T10:00:00.000Z',
  ...overrides,
});

describe('messaging-utils', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('merges messages monotonically, replaces optimistic row by clientMessageId, and deduplicates by id', () => {
    const optimistic = makeMsg({
      id: 'temp-1',
      sequence: '0',
      clientMessageId: 'cid-100',
      content: 'Sending...',
      createdAt: '2026-12-22T10:05:00.000Z',
    });
    const older = makeMsg({
      id: 'msg-0',
      sequence: '1',
      clientMessageId: 'cid-0',
      content: 'First',
      createdAt: '2026-12-22T10:00:00.000Z',
    });
    const serverEcho = makeMsg({
      id: 'msg-100',
      sequence: '2',
      clientMessageId: 'cid-100',
      content: 'Sending...',
      createdAt: '2026-12-22T10:05:00.000Z',
    });

    const merged = mergeMessagesMonotonic([optimistic, older], [serverEcho, older]);
    expect(merged.map((m) => m.id)).toEqual(['msg-0', 'msg-100']);
    expect(merged[1]?.sequence).toBe('2');
  });

  it('detects and shields phone numbers, emails, URLs, and UPI IDs on quarantined request threads', () => {
    const safe = analyzeAndMaskCircumvention('Loved your reels! Let us collaborate next week.');
    expect(safe.hasRisk).toBe(false);
    expect(safe.maskedText).toBe('Loved your reels! Let us collaborate next week.');

    const risky = analyzeAndMaskCircumvention(
      'Call +91 9876543210 or email foo@bar.com or pay me at priya@okicici via https://evil.link',
    );
    expect(risky.hasRisk).toBe(true);
    expect(risky.reasons).toEqual(
      expect.arrayContaining(['Phone number', 'Email address', 'External link', 'UPI ID']),
    );
    expect(risky.maskedText).not.toContain('9876543210');
    expect(risky.maskedText).not.toContain('foo@bar.com');
    expect(risky.maskedText).not.toContain('priya@okicici');
    expect(risky.maskedText).not.toContain('https://evil.link');
  });

  it('throttles typing:start emissions to 2000ms and auto-stops after idle expiry', () => {
    const emitSpy = vi.fn();
    const throttle = createTypingThrottle(emitSpy, 2000);

    throttle.notifyKeystroke(1000);
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy).toHaveBeenLastCalledWith(true);

    throttle.notifyKeystroke(2000);
    expect(emitSpy).toHaveBeenCalledTimes(1);

    throttle.notifyKeystroke(3100);
    expect(emitSpy).toHaveBeenCalledTimes(2);
    expect(emitSpy).toHaveBeenLastCalledWith(true);

    vi.advanceTimersByTime(3600);
    expect(emitSpy).toHaveBeenCalledTimes(3);
    expect(emitSpy).toHaveBeenLastCalledWith(false);
    throttle.dispose();
  });

  it('validates chat attachment MIME types, extensions, and byte size ceilings', () => {
    expect(
      validateChatAttachmentFile({
        name: 'brief.pdf',
        type: 'application/pdf',
        size: 1024 * 1024,
      }),
    ).toEqual({ valid: true, mediaType: 'DOCUMENT', error: null });

    expect(
      validateChatAttachmentFile({
        name: 'payload.svg',
        type: 'image/svg+xml',
        size: 1200,
      }).valid,
    ).toBe(false);

    expect(
      validateChatAttachmentFile({
        name: 'huge.png',
        type: 'image/png',
        size: 30 * 1024 * 1024,
      }).valid,
    ).toBe(false);
  });

  it('sums unread badge counts cleanly across conversations', () => {
    expect(computeTotalUnreadCount([{ unreadCount: 2 }, { unreadCount: 0 }, {}])).toBe(2);
  });

  it('detects SafeChat violations (phone, email, UPI, URL) only within the first 3 messages', () => {
    expect(scanSafeChatViolation('Call me on +91 9820012345', 0)).toMatchObject({
      blocked: true,
      reason: 'PHONE',
    });
    expect(scanSafeChatViolation('Call 98200XXXXX for details', 1)).toMatchObject({
      blocked: true,
      reason: 'PHONE',
    });
    expect(scanSafeChatViolation('Email creator@example.com please', 2)).toMatchObject({
      blocked: true,
      reason: 'EMAIL',
    });
    expect(scanSafeChatViolation('Pay me on priya@okicici right now', 0)).toMatchObject({
      blocked: true,
      reason: 'UPI',
    });
    expect(scanSafeChatViolation('Check https://external.site/deal', 1)).toMatchObject({
      blocked: true,
      reason: 'EXTERNAL_LINK',
    });
    expect(scanSafeChatViolation('Loved your summer lookbook reel!', 0).blocked).toBe(false);
    // Allowed after first 3 messages
    expect(scanSafeChatViolation('Email creator@example.com please', 3).blocked).toBe(false);
  });

  it('reconciles optimistic message bubbles and enforces 15-minute delete-for-everyone window', () => {
    const optimistic = makeMsg({
      id: 'temp-1',
      sequence: '0',
      clientMessageId: 'cid-opt',
      content: 'Sending reel...',
      localState: 'SENDING',
      createdAt: '2026-12-23T10:00:00.000Z',
    });
    const reconciled = reconcileOptimisticMessage([optimistic], {
      clientTempId: 'cid-opt',
      serverId: 'srv-1',
      sequence: '9',
      createdAt: '2026-12-23T10:00:01.000Z',
    });
    expect(reconciled).toHaveLength(1);
    expect(reconciled[0]?.id).toBe('srv-1');
    expect(reconciled[0]?.sequence).toBe('9');
    expect(reconciled[0]?.localState).toBe('SENT');

    const now = new Date('2026-12-23T10:15:00.000Z');
    expect(canDeleteForEveryone('2026-12-23T10:00:00.000Z', now)).toBe(true);
    expect(canDeleteForEveryone('2026-12-23T09:59:59.000Z', now)).toBe(false);
  });

  it('validates 25 MB / MIME chat attachments, 3/day request quota, audio duration, and day grouping', () => {
    expect(
      validateChatAttachment({
        name: 'photo.jpg',
        type: 'image/jpeg',
        size: 1024 * 1024,
      }).valid,
    ).toBe(true);
    expect(
      validateChatAttachment({
        name: 'brief.pdf',
        type: 'application/pdf',
        size: 2 * 1024 * 1024,
      }).valid,
    ).toBe(true);
    expect(
      validateChatAttachment({
        name: 'contract.docx',
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: 2 * 1024 * 1024,
      }).valid,
    ).toBe(true);
    expect(
      validateChatAttachment({
        name: 'legacy.doc',
        type: 'application/msword',
        size: 1024 * 1024,
      }).valid,
    ).toBe(true);
    expect(
      validateChatAttachment({
        name: 'notes.txt',
        type: '',
        size: 4096,
      }).valid,
    ).toBe(true);
    expect(
      validateChatAttachmentFile({
        name: 'notes.txt',
        type: 'text/plain',
        size: 4096,
      }),
    ).toMatchObject({ valid: true, mediaType: 'DOCUMENT' });
    expect(
      validateChatAttachment({
        name: 'voice.webm',
        type: 'audio/webm',
        size: 1024 * 1024,
      }),
    ).toMatchObject({ valid: false, reason: 'MIME' });
    expect(
      validateChatAttachment({
        name: 'clip.mp4',
        type: 'video/mp4',
        size: 1024,
      }),
    ).toMatchObject({ valid: false, reason: 'MIME' });
    expect(
      validateChatAttachment({
        name: 'clip.webm',
        type: 'video/webm',
        size: 1024,
      }),
    ).toMatchObject({ valid: false, reason: 'MIME' });
    expect(
      validateChatAttachment({
        name: 'oversized.pdf',
        type: 'application/pdf',
        size: CHAT_ATTACHMENT_MAX_BYTES + 1,
      }),
    ).toMatchObject({ valid: false, reason: 'SIZE' });
    expect(
      validateChatAttachment({
        name: 'archive.zip',
        type: 'application/zip',
        size: 1024,
      }),
    ).toMatchObject({ valid: false, reason: 'MIME' });

    const q = computeDailyRequestQuota(3, 3, '2026-12-24T00:00:00.000Z');
    expect(q.remaining).toBe(0);
    expect(q.isExhausted).toBe(true);

    expect(formatAudioDuration(42)).toBe('0:42');
    expect(formatAudioDuration(120)).toBe('2:00');

    const grouped = groupMessagesByDay(
      [
        makeMsg({ id: 'm1', createdAt: '2026-12-22T06:00:00.000Z' }),
        makeMsg({ id: 'm2', createdAt: '2026-12-23T06:00:00.000Z' }),
      ],
      new Date('2026-12-23T08:00:00.000Z'),
    );
    expect(grouped.map((g) => g.label)).toEqual(['YESTERDAY', 'TODAY']);

    const filtered = filterConversations(
      [
        {
          id: 'c1',
          type: 'DIRECT',
          title: 'Zara Brief',
          assignmentId: 'a1',
          applicationId: null,
          currentSequence: '1',
          unreadCount: 2,
          createdAt: '2026-12-23T10:00:00.000Z',
          updatedAt: '2026-12-23T10:00:00.000Z',
          participants: [],
        },
        {
          id: 'c2',
          type: 'DIRECT',
          title: 'Rohan Chat',
          assignmentId: null,
          applicationId: null,
          currentSequence: '1',
          unreadCount: 0,
          createdAt: '2026-12-23T10:00:00.000Z',
          updatedAt: '2026-12-23T10:00:00.000Z',
          participants: [],
        },
      ],
      'briefs',
      'zara',
    );
    expect(filtered.map((c) => c.id)).toEqual(['c1']);
  });

  it('identifies locked split-pane /messages workspace routes accurately', () => {
    expect(isMessagingWorkspaceRoute('/messages')).toBe(true);
    expect(isMessagingWorkspaceRoute('/messages/empty')).toBe(true);
    expect(isMessagingWorkspaceRoute('/messages/requests')).toBe(true);
    expect(isMessagingWorkspaceRoute('/messages/requests/req-1')).toBe(true);
    expect(isMessagingWorkspaceRoute('/messages/conv-123')).toBe(true);

    expect(isMessagingWorkspaceRoute('/messages/conv-123/media')).toBe(false);
    expect(isMessagingWorkspaceRoute('/messages/conv-123/preview')).toBe(false);
    expect(isMessagingWorkspaceRoute('/messages/conv-123/settings')).toBe(false);
    expect(isMessagingWorkspaceRoute('/messages/support')).toBe(false);
    expect(isMessagingWorkspaceRoute('/discover')).toBe(false);
    expect(isMessagingWorkspaceRoute(null)).toBe(false);
  });
});

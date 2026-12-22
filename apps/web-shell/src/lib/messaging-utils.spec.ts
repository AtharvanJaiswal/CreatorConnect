import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { MessageResponse } from '@creatorconnect/contracts';
import {
  analyzeAndMaskCircumvention,
  computeTotalUnreadCount,
  createTypingThrottle,
  mergeMessagesMonotonic,
  validateChatAttachmentFile,
} from './messaging-utils';

const makeMsg = (overrides: Partial<MessageResponse> = {}): MessageResponse => ({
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
});

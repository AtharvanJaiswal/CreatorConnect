import { describe, expect, it } from 'vitest';
import {
  buildChatMessageDeepLink,
  buildNotificationGroupKey,
  CHAT_PRIVACY_SAFE_BODY,
  chunkTokensForFcm,
  computeNotificationIdempotencyKey,
  computeNotificationRetryDelayMs,
  formatNotificationCopy,
  formatNotificationPayload,
  isSafeInternalPath,
  isWithinQuietHours,
  renderPolicyTemplate,
  resolveNotificationPolicy,
  sanitizeNotificationDataForPrivacy,
} from './index.js';

describe('notification-policy & idempotency utilities', () => {
  it('resolves declarative policy metadata and falls back to SYSTEM_ALERT', () => {
    const chatPolicy = resolveNotificationPolicy('CHAT_MESSAGE');
    expect(chatPolicy.category).toBe('chats');
    expect(chatPolicy.aggregationWindowSec).toBe(60);
    expect(chatPolicy.collapseKeyTemplate).toBe('chat:${conversationId}');

    const unknownPolicy = resolveNotificationPolicy('UNKNOWN_FUTURE_TYPE');
    expect(unknownPolicy.category).toBe('system');
    expect(unknownPolicy.priority).toBe('CRITICAL');
  });

  it('formats Instagram-style batched copy for FOLLOW and COMMUNITY_LIKE', () => {
    const singleFollow = formatNotificationCopy({
      type: 'FOLLOW',
      actorName: 'Aarav',
      actorCount: 1,
    });
    expect(singleFollow.body).toBe('Aarav started following you.');

    const groupedFollow = formatNotificationCopy({
      type: 'FOLLOW',
      actorName: 'Aarav',
      actorCount: 5,
    });
    expect(groupedFollow.body).toBe('Aarav and 4 others started following you.');

    const singleOtherLike = formatNotificationCopy({
      type: 'COMMUNITY_LIKE',
      actorName: 'Diya',
      actorCount: 2,
      entityTitle: 'Reels Hooks',
    });
    expect(singleOtherLike.body).toBe('Diya and 1 other liked your post "Reels Hooks".');
  });

  it('builds group keys and safely renders collapse/deep-link templates', () => {
    expect(
      buildNotificationGroupKey({
        recipientId: 'user-1',
        type: 'FOLLOW',
        entityId: 'target-9',
      }),
    ).toBe('user-1:FOLLOW:target-9');

    expect(
      renderPolicyTemplate('/messages/${conversationId}', { conversationId: 'conv-123' }),
    ).toBe('/messages/conv-123');

    expect(renderPolicyTemplate('/messages/${conversationId}', {}, '/notifications')).toBe(
      '/notifications',
    );

    expect(resolveNotificationPolicy('ACCOUNT_VERIFIED').deepLinkTemplate).toBe('/profile');
    expect(resolveNotificationPolicy('KYC_VERIFIED').deepLinkTemplate).toBe('/membership');
    expect(resolveNotificationPolicy('APPLICATION_SHORTLISTED').deepLinkTemplate).toBe(
      '/assignments/applications',
    );
    expect(
      formatNotificationCopy({
        type: 'FOLLOW_REQUEST',
        actorName: 'Aarav',
        actorCount: 1,
      }).body,
    ).toBe('Aarav requested to follow you.');
    expect(
      formatNotificationCopy({
        type: 'APPLICATION_SHORTLISTED',
        entityTitle: 'Summer Reel Shoot',
      }).body,
    ).toBe("You've been shortlisted for Summer Reel Shoot!");
  });

  it('handles overnight midnight-wrapping quiet hours accurately', () => {
    // 23:30 IST = 18:00 UTC -> inside 22:00 (1320) to 07:00 (420)
    const lateNightUtc = new Date('2026-05-01T18:00:00.000Z');
    // 06:15 IST = 00:45 UTC -> inside 22:00 to 07:00
    const earlyMorningUtc = new Date('2026-05-01T00:45:00.000Z');
    // 14:00 IST = 08:30 UTC -> outside 22:00 to 07:00
    const afternoonUtc = new Date('2026-05-01T08:30:00.000Z');

    const settings = {
      quietHoursEnabled: true,
      quietHoursStart: 1320, // 22:00
      quietHoursEnd: 420, // 07:00
      timezone: 'Asia/Kolkata',
    };

    expect(isWithinQuietHours({ ...settings, now: lateNightUtc })).toBe(true);
    expect(isWithinQuietHours({ ...settings, now: earlyMorningUtc })).toBe(true);
    expect(isWithinQuietHours({ ...settings, now: afternoonUtc })).toBe(false);
    expect(isWithinQuietHours({ ...settings, quietHoursEnabled: false, now: lateNightUtc })).toBe(
      false,
    );
  });

  it('chunks FCM device tokens into batches of at most 500', () => {
    const tokens = Array.from({ length: 1205 }, (_, i) => `token_${i}`);
    const chunks = chunkTokensForFcm(tokens, 500);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(500);
    expect(chunks[1]).toHaveLength(500);
    expect(chunks[2]).toHaveLength(205);
  });

  it('computes deterministic SHA-256 idempotency keys and exponential backoff capped at 60s', () => {
    const k1 = computeNotificationIdempotencyKey({
      eventType: 'FOLLOW',
      actorId: 'actor-1',
      recipientId: 'user-2',
      entityId: 'user-2',
      bucketTimestamp: 100,
    });
    const k2 = computeNotificationIdempotencyKey({
      eventType: 'FOLLOW',
      actorId: 'actor-1',
      recipientId: 'user-2',
      entityId: 'user-2',
      bucketTimestamp: 100,
    });
    const k3 = computeNotificationIdempotencyKey({
      eventType: 'FOLLOW',
      actorId: 'actor-1',
      recipientId: 'user-2',
      entityId: 'user-2',
      bucketTimestamp: 101,
    });

    expect(k1).toMatch(/^[a-f0-9]{64}$/);
    expect(k1).toBe(k2);
    expect(k3).not.toBe(k1);

    expect(computeNotificationRetryDelayMs(0)).toBe(1000);
    expect(computeNotificationRetryDelayMs(1)).toBe(2000);
    expect(computeNotificationRetryDelayMs(2)).toBe(4000);
    expect(computeNotificationRetryDelayMs(6)).toBe(60000);
  });

  it('masks chat message content and builds canonical /messages/:conversationId?messageId= deep links', () => {
    expect(isSafeInternalPath('/messages/abc?messageId=123')).toBe(true);
    expect(isSafeInternalPath('//evil.com/phish')).toBe(false);
    expect(isSafeInternalPath('https://evil.com')).toBe(false);

    expect(buildChatMessageDeepLink('conv-1', 'msg-9')).toBe('/messages/conv-1?messageId=msg-9');
    expect(buildChatMessageDeepLink('conv-1', null)).toBe('/messages/conv-1');

    const chatPayload = formatNotificationPayload({
      type: 'CHAT_MESSAGE',
      actorName: 'Rhea',
      conversationId: 'conv-1',
      messageId: 'msg-9',
      preview: 'Secret salary figure 99999',
      body: 'Secret salary figure 99999',
      data: {
        conversationId: 'conv-1',
        messageId: 'msg-9',
        lastMessagePreview: 'Secret salary figure 99999',
      },
    });
    expect(chatPayload.title).toBe('New message from Rhea');
    expect(chatPayload.body).toBe(CHAT_PRIVACY_SAFE_BODY);
    expect(chatPayload.body).not.toContain('Secret salary');
    expect(chatPayload.deepLink).toBe('/messages/conv-1?messageId=msg-9');
    expect(chatPayload.data).not.toHaveProperty('lastMessagePreview');

    const mentionPayload = formatNotificationPayload({
      type: 'CHAT_MENTION',
      actorName: 'Rhea',
      conversationId: 'conv-1',
      messageId: 'msg-10',
      preview: '@athi check this secret contract',
    });
    expect(mentionPayload.body).toBe('Rhea mentioned you in a message. Tap to view.');
    expect(mentionPayload.body).not.toContain('secret contract');
    expect(mentionPayload.deepLink).toBe('/messages/conv-1?messageId=msg-10');

    const sanitized = sanitizeNotificationDataForPrivacy('CHAT_MESSAGE', {
      conversationId: 'conv-1',
      preview: 'leaked',
      content: 'leaked',
    });
    expect(sanitized).toEqual({ conversationId: 'conv-1' });
  });
});

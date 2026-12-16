import { describe, expect, it } from 'vitest';
import {
  decodeCommunityEventCursor,
  decodeCommunityFeedCursor,
  encodeCommunityEventCursor,
  encodeCommunityFeedCursor,
} from '@creatorconnect/contracts';
import { generateUuidV7 } from '@creatorconnect/utils';
import {
  CommunityAccessPolicy,
  normalizeCityName,
  normalizeCommunitySlug,
  resolveMembershipTransition,
} from './community.policy.js';

describe('Module J Community Policy, State Machine, Slugs & Keyset Cursors', () => {
  it('normalizes city names and slugs cleanly while rejecting reserved words', () => {
    expect(normalizeCityName('  Noida  ')).toEqual({
      displayCity: 'Noida',
      normalizedCity: 'noida',
    });
    expect(normalizeCommunitySlug('  Delhi Filmmakers! (2026)  ')).toBe('delhi-filmmakers-2026');
    expect(() => normalizeCommunitySlug('admin')).toThrow();
    expect(() => normalizeCommunitySlug('a')).toThrow();
  });

  it('enforces declarative membership state transitions for OPEN, APPROVAL_REQUIRED, LEAVE, BAN, and UNBAN', () => {
    expect(
      resolveMembershipTransition({
        currentStatus: 'NONE',
        action: 'JOIN',
        joinPolicy: 'OPEN',
      }),
    ).toEqual({ nextStatus: 'ACTIVE', membersDelta: 1, idempotent: false });

    expect(
      resolveMembershipTransition({
        currentStatus: 'ACTIVE',
        action: 'JOIN',
        joinPolicy: 'OPEN',
      }),
    ).toEqual({ nextStatus: 'ACTIVE', membersDelta: 0, idempotent: true });

    expect(
      resolveMembershipTransition({
        currentStatus: 'NONE',
        action: 'JOIN',
        joinPolicy: 'APPROVAL_REQUIRED',
      }),
    ).toEqual({ nextStatus: 'PENDING', membersDelta: 0, idempotent: false });

    expect(
      resolveMembershipTransition({
        currentStatus: 'PENDING',
        action: 'APPROVE',
        joinPolicy: 'APPROVAL_REQUIRED',
      }),
    ).toEqual({ nextStatus: 'ACTIVE', membersDelta: 1, idempotent: false });

    expect(
      resolveMembershipTransition({
        currentStatus: 'ACTIVE',
        action: 'LEAVE',
        joinPolicy: 'OPEN',
      }),
    ).toEqual({ nextStatus: 'LEFT', membersDelta: -1, idempotent: false });

    expect(() =>
      resolveMembershipTransition({
        currentStatus: 'BANNED',
        action: 'JOIN',
        joinPolicy: 'OPEN',
      }),
    ).toThrow();

    expect(
      resolveMembershipTransition({
        currentStatus: 'ACTIVE',
        action: 'BAN',
        joinPolicy: 'OPEN',
      }),
    ).toEqual({ nextStatus: 'BANNED', membersDelta: -1, idempotent: false, requiresReason: true });

    expect(
      resolveMembershipTransition({
        currentStatus: 'BANNED',
        action: 'UNBAN',
        joinPolicy: 'OPEN',
      }),
    ).toEqual({ nextStatus: 'LEFT', membersDelta: 0, idempotent: false, requiresReason: true });
  });

  it('enforces PUBLIC read-only vs PRIVATE hidden & ACTIVE write access rules', () => {
    const publicActive = {
      id: generateUuidV7(),
      visibility: 'PUBLIC' as const,
      joinPolicy: 'OPEN' as const,
      status: 'ACTIVE' as const,
      isDiscoverable: true,
    };
    const privateHidden = {
      id: generateUuidV7(),
      visibility: 'PRIVATE' as const,
      joinPolicy: 'APPROVAL_REQUIRED' as const,
      status: 'ACTIVE' as const,
      isDiscoverable: false,
    };
    const archived = { ...publicActive, status: 'ARCHIVED' as const };

    expect(CommunityAccessPolicy.canReadCommunityContent(publicActive, 'NONE', false)).toBe(true);
    expect(() =>
      CommunityAccessPolicy.assertCanWriteContent(publicActive, { status: 'NONE', role: null }),
    ).toThrow();
    expect(() =>
      CommunityAccessPolicy.assertCanWriteContent(
        publicActive,
        { status: 'ACTIVE', role: 'MEMBER' },
        { postType: 'ANNOUNCEMENT' },
      ),
    ).toThrow();
    expect(() =>
      CommunityAccessPolicy.assertCanWriteContent(
        publicActive,
        { status: 'NONE', role: null },
        { postType: 'ANNOUNCEMENT', isPlatformAdmin: true },
      ),
    ).not.toThrow();

    expect(CommunityAccessPolicy.canViewPrivateCommunityDetail(privateHidden, 'NONE', false)).toBe(
      false,
    );
    expect(CommunityAccessPolicy.canReadCommunityContent(privateHidden, 'PENDING', false)).toBe(
      false,
    );
    expect(CommunityAccessPolicy.canReadCommunityContent(privateHidden, 'ACTIVE', false)).toBe(
      true,
    );

    expect(() => CommunityAccessPolicy.assertCanJoinCommunity(archived)).toThrow();
  });

  it('encodes, decodes, and rejects malformed keyset feed and event cursors', () => {
    const id = generateUuidV7();
    const now = new Date('2026-12-16T12:00:00.000Z');

    const feedCursor = encodeCommunityFeedCursor({ isPinned: true, createdAt: now, id });
    expect(decodeCommunityFeedCursor(feedCursor)).toEqual({
      isPinned: true,
      createdAt: now,
      id,
    });
    expect(decodeCommunityFeedCursor('not-valid-json!')).toBeNull();
    expect(
      decodeCommunityFeedCursor(Buffer.from('{"p":9,"c":"bad","i":"x"}').toString('base64url')),
    ).toBeNull();

    const eventCursor = encodeCommunityEventCursor({ eventDate: now, id });
    expect(decodeCommunityEventCursor(eventCursor)).toEqual({
      eventDate: now,
      id,
    });
    expect(decodeCommunityEventCursor('bad%%%')).toBeNull();
  });
});

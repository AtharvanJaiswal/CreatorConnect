import { describe, expect, it, vi } from 'vitest';
import { DiscoveryModuleDService } from './discovery.module-d.service.js';
import { DiscoveryService } from './discovery.service.js';
import { mediaService } from '../media/media.service.js';
import { MessagingService } from '../messaging/messaging.service.js';

describe('Discovery & Messaging avatar signing and self/admin exclusion (unit)', () => {
  it('autocomplete excludes caller & admins and signs ACTIVE avatarMedia URLs', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'creator-2',
        firstName: 'Ananya',
        lastName: 'Rao',
        email: 'ananya@example.com',
        avatarUrl: null,
        avatarMedia: {
          status: 'ACTIVE',
          storageKey: 'profiles/creator-2/avatar/pic.webp',
        },
        creatorProfile: { locationCity: 'Mumbai' },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
      },
    ]);
    const signSpy = vi
      .spyOn(mediaService, 'getSignedReadUrl')
      .mockResolvedValue('https://cdn.example.com/signed-ananya.webp');

    try {
      const service = new DiscoveryModuleDService({
        user: { findMany },
      } as any);

      const res = await service.autocomplete('ana', 'caller-1');
      expect(findMany).toHaveBeenCalledTimes(1);
      const where = findMany.mock.calls[0]?.[0]?.where;
      expect(where.id).toEqual({ not: 'caller-1' });
      expect(where.adminUserRoles).toEqual({ none: {} });
      expect(where.userRoles).toEqual({ none: { role: { name: 'ADMIN' } } });

      expect(res.profiles).toHaveLength(1);
      expect(res.profiles[0]?.avatarUrl).toBe('https://cdn.example.com/signed-ananya.webp');
    } finally {
      signSpy.mockRestore();
    }
  });

  it('discover excludes callerId from results and resolves signed avatarUrl', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'caller-1',
        firstName: 'Self',
        lastName: 'User',
        email: 'self@example.com',
        avatarUrl: null,
        avatarMedia: null,
        creatorProfile: { categories: [], completionScore: 100, isVerified: false },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
        portfolioItems: [],
      },
      {
        id: 'creator-9',
        firstName: 'Kabir',
        lastName: 'Sen',
        email: 'kabir@example.com',
        avatarUrl: null,
        avatarMedia: {
          status: 'ACTIVE',
          storageKey: 'profiles/creator-9/avatar/pic.webp',
        },
        creatorProfile: { categories: [], completionScore: 90, isVerified: true },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
        portfolioItems: [],
      },
    ]);
    const signSpy = vi
      .spyOn(mediaService, 'getSignedReadUrl')
      .mockResolvedValue('https://cdn.example.com/signed-kabir.webp');

    try {
      const service = new DiscoveryModuleDService({
        user: { findMany },
      } as any);

      const res = await service.discover({} as any, 'caller-1');
      expect(res.items.map((i) => i.userId)).toEqual(['creator-9']);
      expect(res.totalCount).toBe(1);
      expect(res.items[0]?.avatarUrl).toBe('https://cdn.example.com/signed-kabir.webp');

      const where = findMany.mock.calls[0]?.[0]?.where;
      expect(where.adminUserRoles).toEqual({ none: {} });
      expect(where.userRoles).toEqual({ none: { role: { name: 'ADMIN' } } });
    } finally {
      signSpy.mockRestore();
    }
  });

  it('DiscoveryService.searchCreators passes excludeUserId and signs avatar_storage_key', async () => {
    const searchCreators = vi.fn().mockResolvedValue([
      {
        id: 'cp-2',
        user_id: 'u-2',
        first_name: 'Mira',
        last_name: 'Kapoor',
        avatar_url: null,
        avatar_storage_key: 'profiles/u-2/avatar/mira.webp',
        tagline: 'Fashion Reels',
        bio: 'Mumbai creator',
        location_country: 'IN',
        location_city: 'Mumbai',
        is_remote: true,
        starting_rate: 15000,
        currency: 'INR',
        visibility: 'PUBLIC',
        is_verified: true,
        completion_score: 95,
        created_at: new Date('2026-12-01T00:00:00.000Z'),
        updated_at: new Date('2026-12-01T00:00:00.000Z'),
      },
    ]);
    const signSpy = vi
      .spyOn(mediaService, 'getSignedReadUrl')
      .mockResolvedValue('https://cdn.example.com/signed-mira.webp');

    const mockPrisma = {
      creatorProfileCategory: { findMany: vi.fn().mockResolvedValue([]) },
      userSkill: { findMany: vi.fn().mockResolvedValue([]) },
      professionalProfile: { findMany: vi.fn().mockResolvedValue([]) },
      review: { groupBy: vi.fn().mockResolvedValue([]) },
      project: { groupBy: vi.fn().mockResolvedValue([]) },
    };

    try {
      const service = new DiscoveryService({ searchCreators } as any, mockPrisma as any);
      const res = await service.searchCreators({ q: 'Fashion' } as any, 'caller-99');

      expect(searchCreators).toHaveBeenCalledWith(
        expect.objectContaining({ excludeUserId: 'caller-99' }),
      );
      expect(res.items).toHaveLength(1);
      expect(res.items[0]?.avatarUrl).toBe('https://cdn.example.com/signed-mira.webp');
    } finally {
      signSpy.mockRestore();
    }
  });

  it('MessagingService signs active avatarMedia URLs on conversation list and recipient search', async () => {
    const repo = {
      listUserConversations: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'conv-1',
            type: 'DIRECT',
            requestStatus: 'ACCEPTED',
            participants: [
              { userId: 'me-1', profile: { displayName: 'Me', avatarUrl: null } },
              { userId: 'peer-2', profile: { displayName: 'Peer Two', avatarUrl: null } },
            ],
          },
        ],
        nextCursor: null,
        hasMore: false,
      }),
      searchRecipients: vi
        .fn()
        .mockResolvedValue([{ id: 'peer-2', displayName: 'Peer Two', avatarUrl: null }]),
    };

    const prisma = {
      user: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'peer-2',
            avatarUrl: null,
            avatarMedia: { status: 'ACTIVE', storageKey: 'profiles/peer-2/avatar/p2.webp' },
          },
        ]),
      },
    };

    const signSpy = vi
      .spyOn(mediaService, 'getSignedReadUrl')
      .mockResolvedValue('https://cdn.example.com/signed-peer-2.webp');
    const presence = {
      getPresenceForContacts: vi.fn().mockResolvedValue(new Map()),
    };

    try {
      const svc = new MessagingService(
        repo as any,
        {} as any,
        prisma as any,
        {} as any,
        presence as any,
      );

      const convs = await svc.listUserConversations('me-1');
      expect(convs.items[0]?.participants[1]?.profile?.avatarUrl).toBe(
        'https://cdn.example.com/signed-peer-2.webp',
      );

      const recipients = await svc.searchRecipients('me-1', { query: 'Peer' });
      expect(recipients.items[0]?.avatarUrl).toBe('https://cdn.example.com/signed-peer-2.webp');
    } finally {
      signSpy.mockRestore();
    }
  });
});

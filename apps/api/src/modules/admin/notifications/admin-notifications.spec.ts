import { describe, expect, it, vi } from 'vitest';
import { AdminNotificationsService } from './admin-notifications.service.js';

describe('AdminNotificationsService Broadcast Campaigns Unit Tests', () => {
  const adminId = '018f0000-0000-7000-8000-00000000a001';

  it('estimates userCount and deviceCount for VERIFIED_ONLY and CITY audiences', async () => {
    const userCountMock = vi.fn().mockResolvedValue(42);
    const deviceCountMock = vi.fn().mockResolvedValue(19);

    const mockPrisma = {
      user: { count: userCountMock },
      deviceToken: { count: deviceCountMock },
    } as any;

    const svc = new AdminNotificationsService(mockPrisma, { enqueueJob: vi.fn() } as any);
    const verifiedEst = await svc.estimateAudience({
      targetAudience: 'VERIFIED_ONLY',
      channel: 'PUSH',
    });

    expect(verifiedEst).toEqual({
      targetType: 'VERIFIED_ONLY',
      targetAudience: 'VERIFIED_ONLY',
      estimatedCount: 19,
      userCount: 42,
      deviceCount: 19,
    });

    const cityEst = await svc.estimateAudience({
      targetAudience: 'CITY',
      targetCity: 'Mumbai',
      channel: 'BOTH',
    });
    expect(cityEst.estimatedCount).toBe(42);
    expect(userCountMock).toHaveBeenLastCalledWith({
      where: {
        status: 'ACTIVE',
        OR: [
          { creatorProfile: { locationCity: { equals: 'Mumbai', mode: 'insensitive' } } },
          { professionalProfile: { locationCity: { equals: 'Mumbai', mode: 'insensitive' } } },
        ],
      },
    });
  });

  it('creates a broadcast as QUEUED, writes audit log, and enqueues dispatch-broadcast-campaign non-blockingly', async () => {
    const now = new Date('2026-12-31T10:00:00.000Z');
    const enqueueJob = vi.fn().mockResolvedValue(undefined);
    const createAudit = vi.fn().mockResolvedValue({});
    const createCampaign = vi.fn(async ({ data }: any) => ({
      ...data,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      createdAt: now,
      updatedAt: now,
    }));

    const mockPrisma = {
      user: { count: vi.fn().mockResolvedValue(120) },
      deviceToken: { count: vi.fn().mockResolvedValue(85) },
      notificationCampaign: { create: createCampaign },
      auditLog: { create: createAudit },
    } as any;

    const svc = new AdminNotificationsService(mockPrisma, { enqueueJob } as any);

    const created = await svc.createCampaign(
      {
        title: 'CreatorPeep Pro Week',
        body: 'Zero commission on verified campaigns this week!',
        channel: 'BOTH',
        targetAudience: 'CREATORS',
        deepLink: '/assignments',
      },
      adminId,
      { dispatchNow: true },
    );

    expect(created.status).toBe('QUEUED');
    expect(created.channels).toEqual(['PUSH', 'IN_APP']);
    expect(created.channel).toBe('BOTH');
    expect(created.estimatedRecipients).toBe(120);
    expect(created.deliveryRate).toBe(0);
    expect(created.deepLink).toBe('/assignments');
    expect(createAudit).toHaveBeenCalledTimes(1);
    expect(enqueueJob).toHaveBeenCalledWith(
      'dispatch-broadcast-campaign',
      { campaignId: created.id },
      expect.objectContaining({ jobId: `broadcast:${created.id}` }),
    );
  });

  it('rejects CITY campaigns missing targetCity and unsafe javascript: deepLinks', async () => {
    const mockPrisma = {
      user: { count: vi.fn().mockResolvedValue(10) },
      deviceToken: { count: vi.fn().mockResolvedValue(5) },
    } as any;
    const svc = new AdminNotificationsService(mockPrisma, { enqueueJob: vi.fn() } as any);

    await expect(
      svc.createCampaign(
        {
          title: 'City Meetup',
          message: 'Join us in Mumbai this Saturday!',
          targetAudience: 'CITY',
          channel: 'PUSH',
        },
        adminId,
      ),
    ).rejects.toThrow(/targetCity/i);

    await expect(
      svc.createCampaign(
        {
          title: 'Bad Link',
          message: 'Checking link sanitizer',
          targetAudience: 'ALL_USERS',
          channel: 'IN_APP',
          deepLink: 'javascript:alert(1)',
        },
        adminId,
      ),
    ).rejects.toThrow(/deepLink/i);
  });

  it('returns campaign detail with grouped failureBreakdown', async () => {
    const campaignId = '018f0000-0000-7000-8000-00000000b010';
    const now = new Date('2026-12-31T10:00:00.000Z');
    const mockPrisma = {
      notificationCampaign: {
        findUnique: vi.fn().mockResolvedValue({
          id: campaignId,
          title: 'Release Alert',
          message: 'v2 live',
          targetType: 'ALL_USERS',
          targetCity: null,
          deepLink: '/notifications',
          channels: ['PUSH'],
          status: 'COMPLETED',
          scheduledAt: null,
          dispatchedAt: now,
          estimatedRecipients: 10,
          sentCount: 10,
          deliveredCount: 8,
          failedCount: 2,
          createdById: adminId,
          createdAt: now,
          updatedAt: now,
        }),
      },
      broadcastDeliveryLog: {
        groupBy: vi.fn().mockResolvedValue([{ errorCode: 'NO_ACTIVE_DEVICE', _count: { id: 2 } }]),
      },
    } as any;

    const svc = new AdminNotificationsService(mockPrisma, { enqueueJob: vi.fn() } as any);
    const detail = await svc.getCampaignDetail(campaignId);
    expect(detail.deliveryRate).toBe(80);
    expect(detail.failureBreakdown).toEqual([{ errorCode: 'NO_ACTIVE_DEVICE', count: 2 }]);
  });
});

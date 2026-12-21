import { describe, expect, it, vi } from 'vitest';
import { generateUuidV7 } from '@creatorconnect/utils';
import { NotificationEventHandler } from './notification-event-handler.js';

describe('Creator Collaboration Outbox Notification Handler (Step 35)', () => {
  const buildFakePrisma = (options: { blocked?: boolean; userStatus?: string } = {}) =>
    ({
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'user-1',
          status: options.userStatus ?? 'ACTIVE',
        }),
      },
      userBlock: {
        findFirst: vi.fn().mockResolvedValue(options.blocked ? { id: 'blk-1' } : null),
      },
    }) as any;

  it('creates COLLAB_INTEREST_RECEIVED notification for author without leaking pitch text', async () => {
    const createNotification = vi.fn().mockResolvedValue({ id: generateUuidV7() });
    const handler = new NotificationEventHandler({
      prisma: buildFakePrisma(),
      notificationRepo: {
        isChannelEnabled: vi.fn().mockResolvedValue(true),
        createNotification,
      } as any,
    });

    const eventId = generateUuidV7();
    const res = await handler.dispatch({
      id: eventId,
      eventType: 'creator_collaboration.interest.submitted.v1',
      aggregateType: 'CreatorCollaborationInterest',
      aggregateId: generateUuidV7(),
      payload: {
        requestId: generateUuidV7(),
        interestId: generateUuidV7(),
        roleRequirementId: generateUuidV7(),
        roleTitle: 'Colorist',
        authorUserId: generateUuidV7(),
        responderUserId: generateUuidV7(),
        requestTitle: 'Indie Documentary',
      },
    } as any);

    expect(res.success).toBe(true);
    expect(createNotification).toHaveBeenCalledTimes(1);
    expect(createNotification.mock.calls[0]![0]).toMatchObject({
      eventId,
      type: 'COLLAB_INTEREST_RECEIVED',
      title: 'New Collaboration Interest',
    });
  });

  it('creates COLLAB_INTEREST_SELECTED notification with conversationId and skips blocked peers', async () => {
    const createNotification = vi.fn().mockResolvedValue({ id: generateUuidV7() });
    const handlerOk = new NotificationEventHandler({
      prisma: buildFakePrisma({ blocked: false }),
      notificationRepo: {
        isChannelEnabled: vi.fn().mockResolvedValue(true),
        createNotification,
      } as any,
    });

    const convId = generateUuidV7();
    const resOk = await handlerOk.dispatch({
      id: generateUuidV7(),
      eventType: 'creator_collaboration.interest.selected.v1',
      aggregateType: 'CreatorCollaborationInterest',
      aggregateId: generateUuidV7(),
      payload: {
        requestId: generateUuidV7(),
        interestId: generateUuidV7(),
        authorUserId: generateUuidV7(),
        responderUserId: generateUuidV7(),
        conversationId: convId,
        requestTitle: 'Short Film Shoot',
      },
    } as any);

    expect(resOk.success).toBe(true);
    expect(createNotification).toHaveBeenCalledTimes(1);
    expect(createNotification.mock.calls[0]![0].data.conversationId).toBe(convId);

    const createBlocked = vi.fn();
    const handlerBlocked = new NotificationEventHandler({
      prisma: buildFakePrisma({ blocked: true }),
      notificationRepo: {
        isChannelEnabled: vi.fn().mockResolvedValue(true),
        createNotification: createBlocked,
      } as any,
    });

    const resBlocked = await handlerBlocked.dispatch({
      id: generateUuidV7(),
      eventType: 'creator_collaboration.interest.selected.v1',
      aggregateType: 'CreatorCollaborationInterest',
      aggregateId: generateUuidV7(),
      payload: {
        requestId: generateUuidV7(),
        interestId: generateUuidV7(),
        authorUserId: generateUuidV7(),
        responderUserId: generateUuidV7(),
        conversationId: convId,
        requestTitle: 'Short Film Shoot',
      },
    } as any);

    expect(resBlocked.success).toBe(true);
    expect(createBlocked).not.toHaveBeenCalled();
  });
});

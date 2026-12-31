import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NotificationsService } from './notifications.service.js';
import { NotificationNotFoundError, NotificationRepository } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';

describe('NotificationsService Unit Tests', () => {
  let fakeRepo: any;
  let service: NotificationsService;
  const userId = generateUuidV7();
  const notificationId = generateUuidV7();

  beforeEach(() => {
    fakeRepo = {
      listNotifications: vi.fn(),
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
      getPreferences: vi.fn(),
      updatePreferences: vi.fn(),
    };
    service = new NotificationsService(fakeRepo);
  });

  it('delegates listNotifications to repository with user scoping', async () => {
    const mockResult = {
      items: [],
      nextCursor: null,
      hasMore: false,
      unreadCount: 0,
    };
    fakeRepo.listNotifications.mockResolvedValue(mockResult);

    const query = { limit: 15, unreadOnly: true };
    const result = await service.listNotifications(userId, query);

    expect(fakeRepo.listNotifications).toHaveBeenCalledWith({
      userId,
      cursor: undefined,
      limit: 15,
      unreadOnly: true,
    });
    expect(result).toStrictEqual(mockResult);
  });

  it('marks single notification as read if found', async () => {
    const mockItem = {
      id: notificationId,
      userId,
      readAt: new Date().toISOString(),
    };
    fakeRepo.markAsRead.mockResolvedValue(mockItem);

    const result = await service.markAsRead(userId, notificationId);
    expect(fakeRepo.markAsRead).toHaveBeenCalledWith(notificationId, userId);
    expect(result).toBe(mockItem);
  });

  it('throws NotificationNotFoundError if notification is not found or not owned by user', async () => {
    fakeRepo.markAsRead.mockResolvedValue(null);

    await expect(service.markAsRead(userId, notificationId)).rejects.toThrow(
      NotificationNotFoundError,
    );
  });

  it('marks all unread notifications as read and returns count', async () => {
    fakeRepo.markAllAsRead.mockResolvedValue(5);

    const result = await service.markAllAsRead(userId);
    expect(fakeRepo.markAllAsRead).toHaveBeenCalledWith(userId);
    expect(result).toEqual({ success: true, count: 5 });
  });

  it('retrieves user preferences', async () => {
    const mockPrefs = [
      { id: generateUuidV7(), userId, type: 'MESSAGE_RECEIVED', channel: 'IN_APP', enabled: true },
    ];
    fakeRepo.getPreferences.mockResolvedValue(mockPrefs);

    const result = await service.getPreferences(userId);
    expect(fakeRepo.getPreferences).toHaveBeenCalledWith(userId);
    expect(result).toEqual({ items: mockPrefs });
  });

  it('updates user preferences', async () => {
    const updates = {
      preferences: [
        { type: 'MESSAGE_RECEIVED' as const, channel: 'IN_APP' as const, enabled: false },
      ],
    };
    const mockUpdatedPrefs = [
      { id: generateUuidV7(), userId, type: 'MESSAGE_RECEIVED', channel: 'IN_APP', enabled: false },
    ];
    fakeRepo.updatePreferences.mockResolvedValue(mockUpdatedPrefs);

    const result = await service.updatePreferences(userId, updates);
    expect(fakeRepo.updatePreferences).toHaveBeenCalledWith(userId, updates.preferences);
    expect(result).toEqual({ items: mockUpdatedPrefs });
  });

  it('registers and unregisters device tokens, manages unified settings, and enqueues FCM jobs', async () => {
    const registerDeviceToken = vi.fn().mockResolvedValue({
      id: generateUuidV7(),
      userId,
      token: 'fcm-web-token-123456',
      platform: 'WEB',
      deviceLabel: 'Chrome',
      isActive: true,
      lastSeenAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const deactivateDeviceToken = vi.fn().mockResolvedValue(true);
    const getNotificationSettings = vi.fn().mockResolvedValue({
      userId,
      pushEnabled: true,
      followsEnabled: true,
      chatsEnabled: true,
      communityEnabled: true,
      collabsEnabled: true,
      quietHoursEnabled: false,
      quietHoursStart: null,
      quietHoursEnd: null,
      timezone: 'Asia/Kolkata',
      mutedConversations: [],
      updatedAt: new Date().toISOString(),
    });
    const updateNotificationSettings = vi.fn().mockResolvedValue({
      userId,
      pushEnabled: false,
      followsEnabled: true,
      chatsEnabled: true,
      communityEnabled: true,
      collabsEnabled: true,
      quietHoursEnabled: true,
      quietHoursStart: 1320,
      quietHoursEnd: 420,
      timezone: 'Asia/Kolkata',
      mutedConversations: [],
      updatedAt: new Date().toISOString(),
    });
    const enqueueAdd = vi.fn().mockResolvedValue({ id: 'job-1' });
    const fakeCache = {
      getUnreadNotificationCount: vi.fn().mockResolvedValue(null),
      setUnreadNotificationCount: vi.fn().mockResolvedValue(undefined),
      incrementUnreadNotificationCount: vi.fn().mockResolvedValue(undefined),
      decrementUnreadNotificationCount: vi.fn().mockResolvedValue(undefined),
    };

    const extendedService = new NotificationsService(
      {
        ...fakeRepo,
        registerDeviceToken,
        deactivateDeviceToken,
        getNotificationSettings,
        updateNotificationSettings,
      } as any,
      fakeCache as any,
      { add: enqueueAdd } as any,
    );

    const registered = await extendedService.registerDeviceToken(userId, {
      token: 'fcm-web-token-123456',
      platform: 'WEB',
      deviceLabel: 'Chrome',
    });
    expect(registered.platform).toBe('WEB');
    expect(registerDeviceToken).toHaveBeenCalledWith(userId, {
      token: 'fcm-web-token-123456',
      platform: 'WEB',
      deviceLabel: 'Chrome',
    });

    const unregistered = await extendedService.unregisterDeviceToken(
      userId,
      'fcm-web-token-123456',
    );
    expect(unregistered).toEqual({ deleted: true, token: 'fcm-web-token-123456' });

    const settings = await extendedService.getNotificationSettings(userId);
    expect(settings.pushEnabled).toBe(true);

    const updated = await extendedService.updateNotificationSettings(userId, {
      pushEnabled: false,
      quietHoursEnabled: true,
      quietHoursStart: 1320,
      quietHoursEnd: 420,
    });
    expect(updated.quietHoursEnabled).toBe(true);

    await extendedService.enqueueSafe({
      recipientId: userId,
      actorId: generateUuidV7(),
      type: 'FOLLOW',
      entityId: userId,
    });
    expect(enqueueAdd).toHaveBeenCalledWith(
      'dispatch-notification',
      expect.objectContaining({ recipientId: userId, type: 'FOLLOW' }),
      expect.objectContaining({ attempts: 4 }),
    );
  });

  it('refreshes stale Redis unreadCount from authoritative result.unreadCount', async () => {
    const fakeCache = {
      getUnreadNotificationCount: vi.fn().mockResolvedValue(7),
      setUnreadNotificationCount: vi.fn().mockResolvedValue(undefined),
      decrementUnreadNotificationCount: vi.fn().mockResolvedValue(undefined),
    };
    const svc = new NotificationsService(fakeRepo, fakeCache as any);
    fakeRepo.listNotifications.mockResolvedValue({
      items: [{ id: notificationId, type: 'FOLLOW', isRead: false }],
      nextCursor: null,
      hasMore: false,
      unreadCount: 1,
    });

    const result = await svc.listNotifications(userId, { limit: 20 });
    expect(result.unreadCount).toBe(1);
    expect(fakeCache.setUnreadNotificationCount).toHaveBeenCalledWith(userId, 1, 3600);
  });

  it('NotificationRepository excludes CHAT_MESSAGE from listNotifications, getUnreadCount, and markAllAsRead', async () => {
    const queryRaw = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(2);
    const updateMany = vi.fn().mockResolvedValue({ count: 2 });
    const repo = new NotificationRepository({
      $queryRaw: queryRaw,
      notification: { count, updateMany },
    } as any);

    const res = await repo.listNotifications({ userId, limit: 20, unreadOnly: false });
    expect(res.unreadCount).toBe(2);
    const sqlStrings = (queryRaw.mock.calls[0]?.[0] as TemplateStringsArray).join(' ');
    expect(sqlStrings).toContain("type::text <> 'CHAT_MESSAGE'");

    expect(count).toHaveBeenCalledWith({
      where: {
        userId,
        readAt: null,
        type: { not: 'CHAT_MESSAGE' },
      },
    });

    const readAllCount = await repo.markAllAsRead(userId);
    expect(readAllCount).toBe(2);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        userId,
        readAt: null,
        type: { not: 'CHAT_MESSAGE' },
      },
      data: expect.objectContaining({ isRead: true }),
    });
  });
});

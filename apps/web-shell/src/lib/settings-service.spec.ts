import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ApiError, apiClient } from './api-client';
import { normalizeBlockedUserEntry, settingsService } from './settings-service';

describe('settingsService & normalization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes blocked user entries and sanitizes unsafe avatar URLs', () => {
    const cleaned = normalizeBlockedUserEntry({
      id: 'blk-1',
      blockerId: 'usr-me',
      blockedId: 'usr-2',
      reason: 'Spam pitches',
      createdAt: '2026-12-20T10:00:00.000Z',
      displayName: 'Stale Peer',
      avatarUrl: 'blob:http://localhost:64735/deadbeef',
    });

    expect(cleaned.avatarUrl).toBeNull();
    expect(cleaned.displayName).toBe('Stale Peer');
    expect(cleaned.blockedId).toBe('usr-2');
  });

  it('reads and updates messaging privacy via /api/v1/users/me/messaging-privacy', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      userId: 'usr-1',
      showOnlineStatus: false,
      readReceiptsEnabled: true,
    });
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      userId: 'usr-1',
      showOnlineStatus: true,
      readReceiptsEnabled: false,
    });

    const current = await settingsService.getMessagingPrivacy('tok-1');
    expect(current.showOnlineStatus).toBe(false);
    expect(getSpy).toHaveBeenCalledWith('/api/v1/users/me/messaging-privacy', { token: 'tok-1' });

    const updated = await settingsService.updateMessagingPrivacy(
      { showOnlineStatus: true, readReceiptsEnabled: false },
      'tok-1',
    );
    expect(updated.readReceiptsEnabled).toBe(false);
    expect(patchSpy).toHaveBeenCalledWith(
      '/api/v1/users/me/messaging-privacy',
      { showOnlineStatus: true, readReceiptsEnabled: false },
      { token: 'tok-1' },
    );
  });

  it('lists and unblocks users via /api/v1/users/me/blocks and /api/v1/users/:id/block', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      items: [
        {
          id: 'blk-1',
          blockerId: 'usr-1',
          blockedId: 'usr-bad',
          reason: null,
          createdAt: '2026-12-20T10:00:00.000Z',
        },
      ],
      nextCursor: null,
      hasMore: false,
    });
    const delSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue(undefined);

    const list = await settingsService.listBlockedUsers({ limit: 50 }, 'tok-1');
    expect(list.items).toHaveLength(1);
    expect(list.items[0]?.blockedId).toBe('usr-bad');

    await settingsService.unblockUser('usr-bad', 'tok-1');
    expect(delSpy).toHaveBeenCalledWith('/api/v1/users/usr-bad/block', { token: 'tok-1' });
  });

  it('deactivates account with explicit confirmation and handles 404 erasure status cleanly', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      id: 'usr-1',
      status: 'DEACTIVATED',
      deactivatedAt: '2026-12-20T10:00:00.000Z',
    });

    await settingsService.deactivateAccount('  Break time  ', 'tok-1');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/users/me/deactivate',
      { confirmation: true, reason: 'Break time' },
      { token: 'tok-1' },
    );

    vi.spyOn(apiClient, 'get').mockRejectedValue(
      new ApiError(
        'No active privacy request',
        404,
        '/api/v1/privacy/erasure-request/status',
        'GET',
      ),
    );
    const status = await settingsService.getErasureStatus('tok-1');
    expect(status).toBeNull();
  });

  it('initiates, confirms, and cancels GDPR erasure requests', async () => {
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        requestId: 'req-1',
        status: 'PENDING_CONFIRMATION',
        confirmationCode: 'CONF1234',
        coolingOffEndsAt: '2026-12-27T10:00:00.000Z',
      })
      .mockResolvedValueOnce({
        id: 'req-1',
        userId: 'usr-1',
        requestType: 'FULL_ERASURE',
        status: 'COOLING_OFF',
        currentStage: 'COOLING_OFF_ACTIVE',
        createdAt: '2026-12-20T10:00:00.000Z',
        updatedAt: '2026-12-20T10:01:00.000Z',
      })
      .mockResolvedValueOnce({
        id: 'req-1',
        userId: 'usr-1',
        requestType: 'FULL_ERASURE',
        status: 'CANCELLED',
        currentStage: 'REQUEST_CREATED',
        createdAt: '2026-12-20T10:00:00.000Z',
        updatedAt: '2026-12-20T10:02:00.000Z',
      });

    const initiated = await settingsService.requestErasure('Moving on', 'tok-1');
    expect(initiated.confirmationCode).toBe('CONF1234');

    const confirmed = await settingsService.confirmErasure(' CONF1234 ', 'tok-1');
    expect(confirmed.status).toBe('COOLING_OFF');

    const cancelled = await settingsService.cancelErasure('Changed mind', 'tok-1');
    expect(cancelled.status).toBe('CANCELLED');
    expect(postSpy).toHaveBeenCalledTimes(3);
  });
});

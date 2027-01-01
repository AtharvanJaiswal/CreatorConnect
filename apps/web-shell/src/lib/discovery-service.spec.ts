import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './api-client';
import {
  discoveryService,
  initiateProfileDirectMessage,
  resolveProfileRecipientId,
} from './discovery-service';

describe('discoveryService.startDirectConversation & profile message action', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('sends POST /api/v1/conversations with canonical recipientId when starting chat from /profile/[slug]', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      id: '01912952-4a00-7000-8000-000000000999',
      requestStatus: 'ACCEPTED',
    } as never);
    const onNavigate = vi.fn();

    const result = await initiateProfileDirectMessage({
      profile: {
        userId: '01912952-4a00-7000-8000-000000000123',
      },
      token: 'jwt-token-1',
      onNavigate,
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/conversations',
      { recipientId: '01912952-4a00-7000-8000-000000000123' },
      { token: 'jwt-token-1' },
    );
    expect(onNavigate).toHaveBeenCalledWith('/messages/01912952-4a00-7000-8000-000000000999');
    expect(result.ok).toBe(true);
  });

  it('guards against missing or blank recipientId before sending POST /api/v1/conversations', async () => {
    const postSpy = vi.spyOn(apiClient, 'post');

    expect(resolveProfileRecipientId({ userId: '   ' })).toBeNull();
    expect(resolveProfileRecipientId(null)).toBeNull();

    const missingResult = await initiateProfileDirectMessage({
      profile: { userId: '' },
      token: 'jwt-token-1',
    });

    expect(missingResult).toEqual({
      ok: false,
      error: 'Cannot start conversation: target user ID is unavailable for this profile.',
    });
    expect(postSpy).not.toHaveBeenCalled();

    await expect(discoveryService.startDirectConversation('   ', 'jwt-token-1')).rejects.toThrow(
      'Cannot start conversation: target user ID is missing.',
    );
    expect(postSpy).not.toHaveBeenCalled();
  });
});

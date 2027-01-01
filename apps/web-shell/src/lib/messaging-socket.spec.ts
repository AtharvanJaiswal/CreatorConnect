import { describe, expect, it, vi, beforeEach } from 'vitest';

const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
const mockSocket = {
  connected: true,
  on: vi.fn((event: string, fn: (...args: unknown[]) => void) => {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(fn);
  }),
  off: vi.fn((event: string, fn: (...args: unknown[]) => void) => {
    listeners.get(event)?.delete(fn);
  }),
  emit: vi.fn(),
};
const mockRelease = vi.fn();

vi.mock('./use-realtime-chat', () => ({
  getRealtimeServerUrl: () => 'https://realtime.creatorpeep.test',
  getOrCreateSharedSocket: () => ({
    socket: mockSocket,
    release: mockRelease,
  }),
}));

import { createMessagingSocketController } from './messaging-socket';

function triggerSocketEvent(event: string, payload: Record<string, unknown>) {
  for (const fn of listeners.get(event) || []) {
    fn(payload);
  }
}

describe('createMessagingSocketController Phase 3 events', () => {
  beforeEach(() => {
    listeners.clear();
    vi.clearAllMocks();
  });

  it('subscribes to conversation:blocked, message_request:cancelled, and message_request:expired and cleans them up on disconnect', () => {
    const onConversationBlocked = vi.fn();
    const onRequestEvent = vi.fn();

    const controller = createMessagingSocketController('tok-1', {
      onConversationBlocked,
      onRequestEvent,
    });

    expect(controller.isRealtimeConfigured).toBe(true);

    triggerSocketEvent('conversation:blocked', {
      conversationId: 'conv-99',
      blockedId: 'usr-2',
    });
    expect(onConversationBlocked).toHaveBeenCalledWith({
      conversationId: 'conv-99',
      blockedId: 'usr-2',
    });

    triggerSocketEvent('message_request:cancelled', { requestId: 'req-1' });
    triggerSocketEvent('message_request:expired', { requestId: 'req-2' });

    expect(onRequestEvent).toHaveBeenCalledWith('message_request:cancelled', {
      requestId: 'req-1',
    });
    expect(onRequestEvent).toHaveBeenCalledWith('message_request:expired', { requestId: 'req-2' });

    controller.disconnect();
    expect(listeners.get('conversation:blocked')?.size ?? 0).toBe(0);
    expect(listeners.get('message_request:cancelled')?.size ?? 0).toBe(0);
    expect(listeners.get('message_request:expired')?.size ?? 0).toBe(0);
    expect(mockRelease).toHaveBeenCalledTimes(1);
  });
});

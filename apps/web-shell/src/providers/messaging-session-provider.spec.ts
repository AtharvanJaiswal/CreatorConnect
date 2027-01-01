import { describe, expect, it } from 'vitest';
import type { DirectConversationResponse } from '@creatorconnect/contracts';
import type { ChatMessageItem } from '../lib/messaging-utils';
import { applyMessageToConversationList } from './messaging-session-provider';

function makeConv(
  id: string,
  overrides: Partial<DirectConversationResponse> = {},
): DirectConversationResponse {
  return {
    id,
    type: 'DIRECT',
    title: `Chat ${id}`,
    assignmentId: null,
    applicationId: null,
    currentSequence: '10',
    lastMessagePreview: 'Old preview',
    lastMessageAt: '2027-01-01T10:00:00.000Z',
    unreadCount: 0,
    createdAt: '2027-01-01T09:00:00.000Z',
    updatedAt: '2027-01-01T10:00:00.000Z',
    participants: [],
    ...overrides,
  };
}

function makeMsg(conversationId: string, senderId: string, content: string): ChatMessageItem {
  return {
    id: 'msg-99',
    conversationId,
    senderId,
    sequence: '11',
    clientMessageId: 'cid-99',
    content,
    status: 'SENT',
    attachments: [],
    deletedAt: null,
    createdAt: '2027-01-01T11:00:00.000Z',
    updatedAt: '2027-01-01T11:00:00.000Z',
  };
}

describe('applyMessageToConversationList', () => {
  it('moves updated conversation to top and increments unread only for inactive incoming messages', () => {
    const initial = [makeConv('c1'), makeConv('c2', { unreadCount: 1 })];

    const afterInactiveIncoming = applyMessageToConversationList(
      initial,
      makeMsg('c2', 'peer-1', 'New quote ready'),
      { currentUserId: 'me-1', activeConversationId: 'c1' },
    );

    expect(afterInactiveIncoming.map((c) => c.id)).toEqual(['c2', 'c1']);
    expect(afterInactiveIncoming[0]?.lastMessagePreview).toBe('New quote ready');
    expect(afterInactiveIncoming[0]?.unreadCount).toBe(2);

    const afterActiveSend = applyMessageToConversationList(
      afterInactiveIncoming,
      makeMsg('c1', 'me-1', 'Sounds good!'),
      { currentUserId: 'me-1', activeConversationId: 'c1' },
    );

    expect(afterActiveSend.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(afterActiveSend[0]?.lastMessagePreview).toBe('Sounds good!');
    expect(afterActiveSend[0]?.unreadCount).toBe(0);
  });
});

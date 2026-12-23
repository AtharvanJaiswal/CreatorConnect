import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DirectConversationResponse } from '@creatorconnect/contracts';
import { ConversationContextDrawer } from './ConversationContextDrawer';
import { ConversationListItem } from './ConversationListItem';
import { MessageBubble } from './MessageBubble';
import { MessagingActionModal } from './MessagingActionModal';
import type { ChatMessageItem } from '../../lib/messaging-utils';
import type { MessagingDialogId } from '../../types/messaging';

const SAMPLE_CONV: DirectConversationResponse = {
  id: 'conv-1',
  type: 'DIRECT',
  title: null,
  assignmentId: 'assign-12345678',
  applicationId: null,
  currentSequence: '5',
  unreadCount: 2,
  lastMessagePreview: 'Can you send the draft reel by tomorrow?',
  lastMessageSenderId: 'peer-1',
  createdAt: '2026-12-23T09:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
  participants: [
    {
      id: 'p1',
      conversationId: 'conv-1',
      userId: 'me-1',
      role: 'MEMBER',
      lastReadSequence: '3',
      mutedUntil: null,
      leftAt: null,
      joinedAt: '2026-12-23T09:00:00.000Z',
      updatedAt: '2026-12-23T09:00:00.000Z',
    },
    {
      id: 'p2',
      conversationId: 'conv-1',
      userId: 'peer-1',
      role: 'MEMBER',
      lastReadSequence: '5',
      mutedUntil: null,
      leftAt: null,
      joinedAt: '2026-12-23T09:00:00.000Z',
      updatedAt: '2026-12-23T09:00:00.000Z',
      profile: {
        displayName: 'Zara India',
        avatarUrl: null,
        isVerified: true,
        role: 'BRAND',
      },
    },
  ],
};

describe('Module I Messaging Components', () => {
  it('renders ConversationListItem with online indicator, brief tag, unread pill, and typing state', () => {
    const html = renderToStaticMarkup(
      <ConversationListItem
        conversation={SAMPLE_CONV}
        currentUserId="me-1"
        active
        isOnline
        briefTitle="Summer Reels Campaign"
        href="/messages/conv-1"
      />,
    );

    expect(html).toContain('Zara India');
    expect(html).toContain('Brief: Summer Reels Campaign');
    expect(html).toContain('Can you send the draft reel by tomorrow?');
    expect(html).toContain('aria-label="Online"');
    expect(html).toContain('>2<');

    const typingHtml = renderToStaticMarkup(
      <ConversationListItem
        conversation={SAMPLE_CONV}
        currentUserId="me-1"
        isTyping
        href="/messages/conv-1"
      />,
    );
    expect(typingHtml).toContain('typing…');
  });

  it('renders MessageBubble audio waveforms, emerald read ticks, and inline DLG-66 failed state', () => {
    const readAudioMsg: ChatMessageItem = {
      id: 'msg-audio',
      conversationId: 'conv-1',
      senderId: 'me-1',
      sequence: '5',
      clientMessageId: 'cid-5',
      content: 'Voice note',
      status: 'SENT',
      deliveryStatus: 'READ',
      attachments: [
        {
          id: 'att-audio',
          messageId: 'msg-audio',
          mediaAssetId: 'asset-1',
          position: 0,
          fileName: 'voice.webm',
          mimeType: 'audio/webm',
          sizeBytes: 32000,
          createdAt: '2026-12-23T10:00:00.000Z',
        },
      ],
      deletedAt: null,
      createdAt: '2026-12-23T10:00:00.000Z',
      updatedAt: '2026-12-23T10:00:00.000Z',
    };

    const audioHtml = renderToStaticMarkup(<MessageBubble message={readAudioMsg} isOwn />);
    expect(audioHtml).toContain('Voice Note · voice.webm');
    expect(audioHtml).toContain('aria-label="Read"');

    const failedMsg: ChatMessageItem = {
      ...readAudioMsg,
      id: 'temp-1',
      localState: 'FAILED',
      localError: 'Network offline',
      attachments: [],
    };
    const failedHtml = renderToStaticMarkup(
      <MessageBubble
        message={failedMsg}
        isOwn
        onRetryFailed={() => undefined}
        onDeleteFailed={() => undefined}
      />,
    );
    expect(failedHtml).toContain('data-dialog-id="DLG-66"');
    expect(failedHtml).toContain('Retry');
    expect(failedHtml).toContain('Delete');
  });

  it('renders all MessagingActionModal dialogs (DLG-56 to DLG-65, DLG-29, DLG-95, DLG-98)', () => {
    const ids: MessagingDialogId[] = [
      'DLG-56',
      'DLG-57',
      'DLG-58',
      'DLG-59',
      'DLG-60',
      'DLG-61',
      'DLG-62',
      'DLG-63',
      'DLG-64',
      'DLG-65',
      'DLG-29',
      'DLG-95',
      'DLG-98',
    ];

    for (const dialogId of ids) {
      const html = renderToStaticMarkup(
        <MessagingActionModal
          isOpen
          dialogId={dialogId}
          peerName="Zara India"
          dailyRequestsRemaining={2}
          blockedSnippet="Call 9876543210"
          messageCreatedAt={new Date().toISOString()}
          onClose={() => undefined}
        />,
      );
      expect(html).toContain(`data-dialog-id="${dialogId}"`);
    }
  });

  it('renders ConversationContextDrawer with linked brief and R2 item count', () => {
    const html = renderToStaticMarkup(
      <ConversationContextDrawer
        conversationId="conv-1"
        briefTitle="Summer Reels Campaign"
        assignmentId="assign-1"
        budgetInr={15000}
        attachments={[
          {
            id: 'a1',
            messageId: 'm1',
            mediaAssetId: 'ma1',
            position: 0,
            fileName: 'moodboard.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 120000,
            createdAt: '2026-12-23T10:00:00.000Z',
          },
        ]}
      />,
    );

    expect(html).toContain('Summer Reels Campaign');
    expect(html).toContain('₹15,000');
    expect(html).toContain('1 items');
    expect(html).toContain('Open Media Archive →');
  });
});

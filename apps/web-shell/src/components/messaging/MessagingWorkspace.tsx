'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Briefcase,
  MessageSquare,
  MoreVertical,
  Search,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import type {
  DirectConversationResponse,
  MessageAttachmentResponse,
  MessageRequestResponse,
  SendMessageInput,
} from '@creatorconnect/contracts';
import { useAuth } from '../../providers/auth-provider';
import { useScrollToTargetMessage } from '../../hooks/useScrollToTargetMessage';
import {
  useMessagingSessionOptional,
  useMessagingSessionState,
  type MessagingSessionContextValue,
} from '../../providers/messaging-session-provider';
import { apiClient } from '../../lib/api-client';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';
import {
  formatConversationTime,
  getPeerDisplayName,
  getPeerParticipant,
  getPeerParticipantId,
  messagingWorkflowService,
} from '../../lib/messaging-workflow-service';
import {
  createClientMessageId,
  groupMessagesByDay,
  mergeMessagesMonotonic,
  scanSafeChatViolation,
  type ChatMessageItem,
} from '../../lib/messaging-utils';
import { InboxLoadingSkeleton } from './inbox-loading-skeleton';
import { ConversationSidebar } from './ConversationSidebar';
import { ConversationContextDrawer } from './ConversationContextDrawer';
import { PinnedBriefBar } from './PinnedBriefBar';
import { MessageBubble } from './MessageBubble';
import { TypingIndicatorBubble } from './TypingIndicatorBubble';
import { MessageComposer, type UploadedAttachmentChip } from './MessageComposer';
import { AttachmentPreviewModal } from './AttachmentPreviewModal';
import { BlockReportModal } from '../discovery/BlockReportModal';
import { MessagingActionModal, type AttachmentPickerCategory } from './MessagingActionModal';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import type { RequestQueueItemModel } from './RequestQueueCard';
import type { MessagingDialogId } from '../../types/messaging';

export interface MessagingWorkspaceProps {
  mode: 'inbox' | 'conversation' | 'requests' | 'request_detail' | 'empty';
  conversationId?: string | undefined;
  requestId?: string | undefined;
}

export function MessagingWorkspace(props: MessagingWorkspaceProps) {
  const sharedSession = useMessagingSessionOptional();
  if (sharedSession) {
    return <MessagingWorkspaceBody {...props} session={sharedSession} />;
  }
  return <StandaloneMessagingWorkspace {...props} />;
}

function StandaloneMessagingWorkspace(props: MessagingWorkspaceProps) {
  const session = useMessagingSessionState();
  return <MessagingWorkspaceBody {...props} session={session} />;
}

function MessagingWorkspaceBody({
  mode,
  conversationId,
  requestId,
  session,
}: MessagingWorkspaceProps & { session: MessagingSessionContextValue }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const targetMessageId = searchParams?.get('messageId') || null;
  const targetMessageIdRef = useRef<string | null>(targetMessageId);
  targetMessageIdRef.current = targetMessageId;
  const { user, accessToken } = useAuth();
  const {
    primaryThreads,
    pendingConvRequests,
    chatRequests,
    sentChatRequests,
    loadingSidebar,
    sidebarError,
    realtime,
    loadSidebar,
    applyLocalMessageToSidebar,
    markThreadReadLocally,
    registerThreadCallbacks,
  } = session;

  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarTab, setSidebarTab] = useState<'primary' | 'requests'>(
    mode === 'requests' || mode === 'request_detail' ? 'requests' : 'primary',
  );

  // Active thread state
  const [activeConv, setActiveConv] = useState<DirectConversationResponse | null>(null);
  const [activeChatRequest, setActiveChatRequest] = useState<MessageRequestResponse | null>(null);
  const [pinnedBriefTitle, setPinnedBriefTitle] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderMessagesError, setOlderMessagesError] = useState<string | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);

  // Modals & action state
  const [deleteTarget, setDeleteTarget] = useState<ChatMessageItem | null>(null);
  const [actionTarget, setActionTarget] = useState<ChatMessageItem | null>(null);
  const [activeDialog, setActiveDialog] = useState<MessagingDialogId | null>(null);
  const [blockedDraftSnippet, setBlockedDraftSnippet] = useState<string | null>(null);
  const [fileErrorDetail, setFileErrorDetail] = useState<string | null>(null);
  const [replyDraftOverride, setReplyDraftOverride] = useState<string | null>(null);
  const [sayHiTarget, setSayHiTarget] = useState<{ id: string; displayName: string } | null>(null);
  const [declineTarget, setDeclineTarget] = useState<RequestQueueItemModel | null>(null);
  const [showContextDrawer, setShowContextDrawer] = useState(true);
  const [previewAttachment, setPreviewAttachment] = useState<MessageAttachmentResponse | null>(
    null,
  );
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [recipientQuery, setRecipientQuery] = useState('');
  const [recipientResults, setRecipientResults] = useState<
    Array<{
      id: string;
      displayName: string;
      avatarUrl: string | null;
      role?: string;
      isVerified: boolean;
    }>
  >([]);
  const [searchingRecipients, setSearchingRecipients] = useState(false);
  const [requestBusy, setRequestBusy] = useState(false);
  const composerPickerCallbackRef = useRef<((category: AttachmentPickerCategory) => void) | null>(
    null,
  );

  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingConvRequestsRef = useRef(pendingConvRequests);
  pendingConvRequestsRef.current = pendingConvRequests;

  const handleClearTargetMessageParam = useCallback(() => {
    if (!pathname) return;
    const nextParams = new URLSearchParams(searchParams?.toString() || '');
    if (!nextParams.has('messageId')) return;
    nextParams.delete('messageId');
    const query = nextParams.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  const highlightedMessageId = useScrollToTargetMessage({
    targetMessageId,
    messages,
    loadingThread,
    containerRef: messagesScrollRef,
    onClearTargetParam: handleClearTargetMessageParam,
  });

  const activeThreadId = conversationId || null;

  // Auto-select first conversation on /messages when mode === 'inbox' and threads exist
  useEffect(() => {
    if (mode === 'inbox' && !loadingSidebar && !sidebarError) {
      if (primaryThreads.length > 0 && primaryThreads[0]) {
        router.replace(`/messages/${encodeURIComponent(primaryThreads[0].id)}`);
      } else {
        router.replace('/messages/empty');
      }
    }
  }, [mode, loadingSidebar, sidebarError, primaryThreads, router]);

  const loadConversationHistory = useCallback(
    async (convId: string) => {
      if (!accessToken) return;
      setLoadingThread(true);
      setThreadError(null);
      setOlderMessagesError(null);
      setPinnedBriefTitle(null);
      setActiveChatRequest(null);

      try {
        const [conv, msgRes] = await Promise.all([
          messagingWorkflowService.getConversation(convId, accessToken),
          messagingWorkflowService.listMessages(
            convId,
            { limit: 30, direction: 'prev' },
            accessToken,
          ),
        ]);

        setActiveConv(conv);
        const chronological = mergeMessagesMonotonic([], msgRes.items);
        setMessages(chronological);
        setOlderCursor(msgRes.nextCursor);
        setHasMoreOlder(msgRes.hasMore);

        const peerId = getPeerParticipantId(conv, user?.id);
        if (peerId) {
          const blk = await messagingWorkflowService.checkBlockStatus(peerId, accessToken);
          setIsBlocked(blk.isBlocked);
        }

        // Load optional pinned brief title if assignmentId or collaborationRequestId exists
        if (conv.assignmentId) {
          apiClient
            .get<{ title: string }>(`/api/v1/assignments/${conv.assignmentId}`, {
              token: accessToken,
            })
            .then((a) => setPinnedBriefTitle(a.title))
            .catch((err) => {
              console.warn('[messages] Optional linked brief fetch failed:', err);
            });
        } else if (conv.collaborationRequestId) {
          apiClient
            .get<{ title: string }>(
              `/api/v1/creator-collaboration-requests/${conv.collaborationRequestId}`,
              { token: accessToken },
            )
            .then((c) => setPinnedBriefTitle(c.title))
            .catch((err) => {
              console.warn('[messages] Optional linked collab fetch failed:', err);
            });
        }

        // Scroll to bottom on open unless jumping to a specific notification target messageId
        if (!targetMessageIdRef.current) {
          requestAnimationFrame(() => {
            const el = messagesScrollRef.current;
            if (el) el.scrollTop = el.scrollHeight;
          });
        }

        // Mark read ONLY when accepted (never leak read receipt on PENDING request)
        const latest = chronological[chronological.length - 1];
        if (
          latest &&
          (conv.requestStatus === 'ACCEPTED' ||
            !conv.requestStatus ||
            conv.requestStatus === 'NONE') &&
          latest.senderId !== user?.id
        ) {
          markThreadReadLocally(convId);
          messagingWorkflowService
            .markConversationRead(convId, latest.sequence, accessToken)
            .catch((err) => {
              console.warn('[messages] markConversationRead failed:', err);
            });
        }
      } catch (err: unknown) {
        setThreadError(err instanceof Error ? err.message : 'Unable to load conversation.');
      } finally {
        setLoadingThread(false);
      }
    },
    [accessToken, user?.id, markThreadReadLocally],
  );

  // Load either conversation thread or standalone chat request (never retrigger on sidebar updates)
  useEffect(() => {
    if (!accessToken) return;
    if (mode === 'conversation' && activeThreadId) {
      loadConversationHistory(activeThreadId);
    } else if (mode === 'request_detail' && requestId) {
      const pendingConv = pendingConvRequestsRef.current.find((c) => c.id === requestId);
      if (pendingConv) {
        loadConversationHistory(requestId);
        return;
      }
      setLoadingThread(true);
      setThreadError(null);
      messagingWorkflowService
        .getMessageRequest(requestId, accessToken)
        .then((req) => {
          setActiveChatRequest(req);
          setActiveConv(null);
          setMessages([]);
        })
        .catch(() => {
          // Fallback: maybe requestId is a REQUEST_PENDING conversation UUID directly
          loadConversationHistory(requestId);
        })
        .finally(() => {
          setLoadingThread(false);
        });
    }
  }, [mode, activeThreadId, requestId, accessToken, loadConversationHistory]);

  useEffect(() => {
    return registerThreadCallbacks({
      activeConversationId: activeConv?.id ?? activeThreadId ?? null,
      onMessageReceived: (incoming) => {
        if (activeConv && incoming.conversationId === activeConv.id) {
          setMessages((prev) => mergeMessagesMonotonic(prev, [incoming]));
          if (
            incoming.senderId !== user?.id &&
            (activeConv.requestStatus === 'ACCEPTED' ||
              !activeConv.requestStatus ||
              activeConv.requestStatus === 'NONE')
          ) {
            realtime.emitRead(activeConv.id, incoming.sequence);
            markThreadReadLocally(activeConv.id);
            messagingWorkflowService
              .markConversationRead(activeConv.id, incoming.sequence, accessToken ?? undefined)
              .catch((err) => {
                console.warn('[messages] markConversationRead failed:', err);
              });
          }
          requestAnimationFrame(() => {
            const el = messagesScrollRef.current;
            if (el) el.scrollTop = el.scrollHeight;
          });
        }
      },
      onMessageUpdated: (ev) => {
        if (activeConv && ev.conversationId === activeConv.id) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === ev.messageId
                ? { ...m, content: ev.content, status: 'EDITED', updatedAt: ev.updatedAt }
                : m,
            ),
          );
        }
      },
      onMessageDeleted: (ev) => {
        if (activeConv && ev.conversationId === activeConv.id) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === ev.messageId
                ? {
                    ...m,
                    content: '[This message was deleted]',
                    status: 'DELETED',
                    deletedAt: ev.deletedAt,
                  }
                : m,
            ),
          );
        }
      },
      onReceiptUpdate: (type, ev) => {
        if (activeConv && ev.conversationId === activeConv.id && ev.userId !== user?.id) {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.senderId !== user?.id) return m;
              if (BigInt(m.sequence || '0') > BigInt(ev.sequence || '0')) return m;
              if (type === 'read') return { ...m, deliveryStatus: 'READ' };
              if (m.deliveryStatus !== 'READ') return { ...m, deliveryStatus: 'DELIVERED' };
              return m;
            }),
          );
        }
      },
      onReconnectSync: () => {
        if (activeConv) {
          loadConversationHistory(activeConv.id);
        }
      },
      onConversationBlocked: (payload) => {
        const peerId = activeConv
          ? getPeerParticipantId(activeConv, user?.id)
          : activeChatRequest?.senderId || null;
        if (
          (activeConv && payload?.conversationId === activeConv.id) ||
          (peerId && (payload?.blockedId === peerId || payload?.blockerId === peerId))
        ) {
          setIsBlocked(true);
        }
      },
    });
  }, [
    registerThreadCallbacks,
    activeConv,
    activeThreadId,
    activeChatRequest?.senderId,
    user?.id,
    accessToken,
    realtime,
    markThreadReadLocally,
    loadConversationHistory,
  ]);

  // Infinite scroll upward for older messages
  const handleMessagesScroll = async () => {
    const el = messagesScrollRef.current;
    if (!el || !activeConv || !hasMoreOlder || !olderCursor || loadingOlder || !accessToken) {
      return;
    }
    if (el.scrollTop > 120) return;

    const prevHeight = el.scrollHeight;
    const prevTop = el.scrollTop;
    setLoadingOlder(true);
    setOlderMessagesError(null);
    try {
      const olderRes = await messagingWorkflowService.listMessages(
        activeConv.id,
        { cursor: olderCursor, limit: 30, direction: 'prev' },
        accessToken,
      );
      setMessages((prev) => mergeMessagesMonotonic(olderRes.items, prev));
      setOlderCursor(olderRes.nextCursor);
      setHasMoreOlder(olderRes.hasMore);
      requestAnimationFrame(() => {
        const node = messagesScrollRef.current;
        if (node) {
          node.scrollTop = node.scrollHeight - prevHeight + prevTop;
        }
      });
    } catch (err: unknown) {
      console.error('[messages] Failed to load earlier messages:', err);
      setOlderMessagesError(
        err instanceof Error ? err.message : 'Unable to load earlier messages.',
      );
    } finally {
      setLoadingOlder(false);
    }
  };

  const outboundMessageCount = useMemo(
    () => messages.filter((m) => m.senderId === user?.id && m.localState !== 'FAILED').length,
    [messages, user?.id],
  );

  const executeOptimisticSend = async (
    clientMessageId: string,
    content: string,
    attachments: UploadedAttachmentChip[],
    options?: { skipSafeChat?: boolean },
  ) => {
    if (!activeConv || !user?.id || !accessToken) return;

    if (!options?.skipSafeChat && content.trim()) {
      const scan = scanSafeChatViolation(content, outboundMessageCount);
      if (scan.blocked) {
        setBlockedDraftSnippet(content);
        setActiveDialog('DLG-58');
        return;
      }
    }

    const optimistic: ChatMessageItem = {
      id: `temp-${clientMessageId}`,
      conversationId: activeConv.id,
      senderId: user.id,
      sequence: '0',
      clientMessageId,
      content,
      status: 'SENT',
      localState: 'SENDING',
      attachments: attachments.map((a, idx) => ({
        id: a.id,
        messageId: `temp-${clientMessageId}`,
        mediaAssetId: a.id,
        position: idx,
        fileName: a.fileName,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
        createdAt: new Date().toISOString(),
      })),
      deletedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setMessages((prev) => mergeMessagesMonotonic(prev, [optimistic]));
    requestAnimationFrame(() => {
      const el = messagesScrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });

    try {
      const sendPayload: SendMessageInput = content
        ? {
            clientMessageId,
            content,
            ...(attachments.length > 0 ? { mediaAssetIds: attachments.map((a) => a.id) } : {}),
          }
        : {
            clientMessageId,
            mediaAssetIds: attachments.map((a) => a.id),
          };
      const sent = await messagingWorkflowService.sendMessage(
        activeConv.id,
        sendPayload,
        accessToken,
      );
      const finalized = { ...sent, localState: 'SENT' as const };
      setMessages((prev) => mergeMessagesMonotonic(prev, [finalized]));
      applyLocalMessageToSidebar(finalized, activeConv.id);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 403) {
        setActiveDialog('DLG-98');
      }
      const errMsg = err instanceof Error ? err.message : 'Message not sent';
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId
            ? { ...m, localState: 'FAILED', localError: errMsg }
            : m,
        ),
      );
    }
  };

  // Merge both REQUEST_PENDING conversations & standalone /api/v1/chat/requests into unified RequestQueueItemModel[]
  const unifiedRequests = useMemo<RequestQueueItemModel[]>(() => {
    const convItems: RequestQueueItemModel[] = pendingConvRequests.map((c) => {
      const peer = getPeerParticipant(c, user?.id);
      return {
        id: c.id,
        kind: 'conversation_request',
        senderPeerId: peer?.userId ?? null,
        senderName: getPeerDisplayName(c, user?.id),
        senderSubtitle:
          [peer?.profile?.role, peer?.profile?.location].filter(Boolean).join(' · ') ||
          'Direct Message Request',
        senderAvatarUrl: peer?.profile?.avatarUrl,
        isVerified: Boolean(peer?.profile?.isVerified),
        previewText: c.lastMessagePreview || 'Sent you a message request.',
        timeLabel: formatConversationTime(c.lastMessageAt || c.createdAt),
        href: `/messages/requests/${encodeURIComponent(c.id)}`,
      };
    });

    const reqItems: RequestQueueItemModel[] = chatRequests.map((r) => ({
      id: r.id,
      kind: 'message_request',
      senderPeerId: r.senderId,
      senderName: r.senderProfile?.displayName || `User ${r.senderId.slice(0, 8)}`,
      senderSubtitle: r.senderProfile?.role || 'CreatorPeep Member',
      senderAvatarUrl: r.senderProfile?.avatarUrl,
      isVerified: Boolean(r.senderProfile?.isVerified),
      previewText: r.initialMessage || 'Sent you a message request.',
      timeLabel: formatConversationTime(r.createdAt),
      href: `/messages/requests/${encodeURIComponent(r.id)}`,
    }));

    return [...convItems, ...reqItems];
  }, [pendingConvRequests, chatRequests, user?.id]);

  const unifiedSentRequests = useMemo<RequestQueueItemModel[]>(
    () =>
      sentChatRequests.map((r) => ({
        id: r.id,
        kind: 'message_request',
        senderPeerId: r.recipientId,
        senderName: r.senderProfile?.displayName || `Recipient ${r.recipientId.slice(0, 8)}`,
        senderSubtitle: 'Outgoing Request',
        senderAvatarUrl: r.senderProfile?.avatarUrl,
        isVerified: Boolean(r.senderProfile?.isVerified),
        previewText: r.initialMessage || 'Sent message request.',
        timeLabel: formatConversationTime(r.createdAt),
        href: `/messages/requests/${encodeURIComponent(r.id)}`,
      })),
    [sentChatRequests],
  );

  const handleCancelSentRequest = async (item: RequestQueueItemModel) => {
    if (!accessToken || requestBusy) return;
    setRequestBusy(true);
    try {
      await messagingWorkflowService.cancelMessageRequest(item.id, accessToken);
      await loadSidebar();
    } catch (err: unknown) {
      setThreadError(err instanceof Error ? err.message : 'Failed to cancel outgoing request.');
    } finally {
      setRequestBusy(false);
    }
  };

  const handleAcceptRequestItem = async (item: RequestQueueItemModel) => {
    if (!accessToken || requestBusy) return;
    setRequestBusy(true);
    try {
      if (item.kind === 'conversation_request') {
        await messagingWorkflowService.acceptConversation(item.id, accessToken);
        await loadSidebar();
        router.push(`/messages/${encodeURIComponent(item.id)}`);
      } else {
        const res = await messagingWorkflowService.acceptMessageRequest(item.id, accessToken);
        await loadSidebar();
        if (res.conversation?.id) {
          router.push(`/messages/${encodeURIComponent(res.conversation.id)}`);
        } else {
          router.push('/messages');
        }
      }
    } catch (err: unknown) {
      setThreadError(err instanceof Error ? err.message : 'Failed to accept request.');
    } finally {
      setRequestBusy(false);
    }
  };

  const handleDeclineRequestItem = (item: RequestQueueItemModel) => {
    setDeclineTarget(item);
    setActiveDialog('DLG-59');
  };

  const executeConfirmDeclineRequest = async (alsoBlock: boolean) => {
    if (!declineTarget || !accessToken || requestBusy) return;
    setRequestBusy(true);
    try {
      if (declineTarget.kind === 'conversation_request') {
        await messagingWorkflowService.declineConversation(declineTarget.id, {}, accessToken);
      } else {
        await messagingWorkflowService.declineMessageRequest(declineTarget.id, {}, accessToken);
      }
      const blockPeerId = declineTarget.senderPeerId || activePeerId;
      if (alsoBlock && blockPeerId) {
        await messagingWorkflowService
          .blockUser(blockPeerId, 'Declined and blocked request', accessToken)
          .catch(() => {});
      }
      setActiveDialog(null);
      setDeclineTarget(null);
      await loadSidebar();
      if (requestId === declineTarget.id) {
        router.push('/messages/requests');
      }
    } catch (err: unknown) {
      setThreadError(err instanceof Error ? err.message : 'Failed to decline request.');
      setActiveDialog(null);
    } finally {
      setRequestBusy(false);
    }
  };

  // Search recipients for + New Conversation modal
  useEffect(() => {
    if (!newChatOpen || !accessToken) return;
    const q = recipientQuery.trim();
    if (q.length < 1) {
      setRecipientResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setSearchingRecipients(true);
      messagingWorkflowService
        .searchRecipients(q, 15, accessToken)
        .then((res) => {
          if (active) setRecipientResults(res.items);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setSearchingRecipients(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [newChatOpen, recipientQuery, accessToken]);

  const handleStartConversationWithRecipient = async (
    recipientId: string,
    initialText?: string,
  ) => {
    if (!accessToken) return;
    try {
      const conv = await messagingWorkflowService.createDirectConversation(
        { recipientId },
        accessToken,
      );
      if (initialText?.trim()) {
        await messagingWorkflowService.sendMessage(
          conv.id,
          { clientMessageId: createClientMessageId(), content: initialText.trim() },
          accessToken,
        );
      }
      setActiveDialog(null);
      setSayHiTarget(null);
      setNewChatOpen(false);
      setRecipientQuery('');
      await loadSidebar();
      router.push(`/messages/${encodeURIComponent(conv.id)}`);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 429) {
        setActiveDialog('DLG-57');
        return;
      }
      if (status === 403) {
        setActiveDialog('DLG-98');
        return;
      }
      setThreadError(err instanceof Error ? err.message : 'Unable to start conversation.');
    }
  };

  const dayGroups = useMemo(() => groupMessagesByDay(messages), [messages]);
  const sharedThreadAttachments = useMemo(() => {
    const byId = new Map<string, MessageAttachmentResponse>();
    for (const msg of messages) {
      if (msg.status === 'DELETED' || msg.deletedAt) continue;
      for (const att of msg.attachments || []) {
        if (!byId.has(att.id)) byId.set(att.id, att);
      }
    }
    return Array.from(byId.values());
  }, [messages]);

  const isDetailRoute = mode === 'conversation' || mode === 'request_detail';
  const isPendingRequestThread =
    mode === 'request_detail' || activeConv?.requestStatus === 'REQUEST_PENDING';

  const activePeer = activeConv ? getPeerParticipant(activeConv, user?.id) : null;
  const activePeerId = activeConv
    ? getPeerParticipantId(activeConv, user?.id)
    : activeChatRequest?.senderId || null;
  const activePeerName = activeConv
    ? getPeerDisplayName(activeConv, user?.id)
    : activeChatRequest?.senderProfile?.displayName || 'Member';
  const activePeerAvatarUrl = sanitizeRemoteImageUrl(
    activePeer?.profile?.avatarUrl ?? activeChatRequest?.senderProfile?.avatarUrl ?? null,
  );
  const activePeerOnline = activePeerId
    ? Boolean(realtime.presenceMap[activePeerId]?.isOnline)
    : false;
  const activeTyping = activeConv
    ? (realtime.typingUsersByConv[activeConv.id] || []).length > 0
    : false;

  return (
    <div className="w-full max-w-none px-0 h-[calc(100dvh-4rem)] overflow-hidden flex flex-col bg-[#FAF6EF] min-w-0">
      <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-[336px_1fr]">
        {/* Left Sidebar: visible on desktop always, or on mobile when not viewing detail */}
        <div
          className={`min-h-0 overflow-hidden ${isDetailRoute ? 'hidden lg:flex lg:flex-col' : 'flex flex-col'}`}
        >
          {loadingSidebar && primaryThreads.length === 0 && unifiedRequests.length === 0 ? (
            <InboxLoadingSkeleton />
          ) : (
            <ConversationSidebar
              activeTab={sidebarTab}
              onTabChange={(tab) => {
                setSidebarTab(tab);
                if (tab === 'requests' && mode !== 'requests' && mode !== 'request_detail') {
                  router.push('/messages/requests');
                } else if (
                  tab === 'primary' &&
                  (mode === 'requests' || mode === 'request_detail')
                ) {
                  router.push('/messages');
                }
              }}
              conversations={primaryThreads}
              requests={unifiedRequests}
              sentRequests={unifiedSentRequests}
              currentUserId={user?.id}
              activeConversationId={activeConv?.id}
              activeRequestId={requestId || activeChatRequest?.id}
              searchQuery={sidebarSearch}
              onSearchQueryChange={setSidebarSearch}
              sidebarError={sidebarError}
              onRetrySidebar={() => void loadSidebar()}
              presenceMap={realtime.presenceMap}
              typingUsersByConv={realtime.typingUsersByConv}
              requestActionBusy={requestBusy}
              onOpenNewChat={() => setNewChatOpen(true)}
              onAcceptRequest={handleAcceptRequestItem}
              onDeclineRequest={handleDeclineRequestItem}
              onCancelSentRequest={(item) => void handleCancelSentRequest(item)}
            />
          )}
        </div>

        {/* Right Pane */}
        <div
          className={`flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col bg-[#FAF6EF] ${!isDetailRoute && mode !== 'empty' ? 'hidden lg:flex' : 'flex'}`}
        >
          {mode === 'empty' ||
          (!isDetailRoute && mode === 'requests' && unifiedRequests.length === 0) ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
              <div className="w-16 h-16 rounded-[20px] bg-[#FFD64A] border-2 border-[#14110F] grid place-items-center mb-4 shadow-[0_8px_20px_rgba(20,17,15,0.09)]">
                <MessageSquare className="w-7 h-7 text-[#14110F]" aria-hidden="true" />
              </div>
              <h2 className="text-[22px] font-black tracking-[-0.02em] text-[#14110F]">
                {mode === 'requests' ? 'No pending requests' : 'No conversations yet'}
              </h2>
              <p className="text-[13.5px] text-[#6F675E] max-w-sm mt-1.5 mb-5">
                {mode === 'requests'
                  ? 'Incoming message requests from creators and brands you are not yet connected with will appear here.'
                  : 'Connect with brands, apply to paid briefs, or message collaborators to kick off projects.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <Link
                  href="/discover"
                  className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[13px] font-extrabold text-[#14110F]"
                >
                  Explore Collaborators →
                </Link>
                <AuthButton variant="outline" size="sm" onClick={() => setNewChatOpen(true)}>
                  New Message
                </AuthButton>
              </div>
            </div>
          ) : !isDetailRoute && mode === 'requests' ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
              <span className="px-3 py-1 rounded-full bg-[#F3EEFD] text-[#4A377D] text-[11.5px] font-extrabold mb-3">
                Quarantined Requests ({unifiedRequests.length})
              </span>
              <h2 className="text-[20px] font-black text-[#14110F]">Select a Message Request</h2>
              <p className="text-[13px] text-[#6F675E] max-w-sm mt-1">
                Review sender credentials and preview their message safely before accepting.
              </p>
            </div>
          ) : loadingThread ? (
            <div
              aria-busy="true"
              aria-label="Loading thread"
              className="flex-1 p-6 space-y-4 animate-pulse"
            >
              <div className="h-14 rounded-[16px] bg-white border border-[#E7E0D5]" />
              <div className="h-16 w-2/3 rounded-[18px] bg-white border border-[#E7E0D5]" />
              <div className="h-16 w-1/2 ml-auto rounded-[18px] bg-[#FFD64A]/40" />
              <div className="h-16 w-3/5 rounded-[18px] bg-white border border-[#E7E0D5]" />
            </div>
          ) : threadError ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <p className="text-sm font-bold text-[#D8483C]">{threadError}</p>
              <div className="flex gap-2">
                {activeConv ? (
                  <AuthButton
                    variant="primary"
                    size="sm"
                    onClick={() => void loadConversationHistory(activeConv.id)}
                  >
                    Retry
                  </AuthButton>
                ) : null}
                <Link
                  href="/messages"
                  className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] text-xs font-extrabold text-[#14110F]"
                >
                  Back to Messages
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-white border-b border-[#E7E0D5] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Link
                    href={isPendingRequestThread ? '/messages/requests' : '/messages'}
                    aria-label="Back to conversations"
                    className="lg:hidden w-9 h-9 rounded-full border border-[#E7E0D5] grid place-items-center text-[#14110F] shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  </Link>

                  <div className="relative shrink-0">
                    {activePeerAvatarUrl ? (
                      <img
                        src={activePeerAvatarUrl}
                        alt={activePeerName}
                        className="w-10 h-10 rounded-full object-cover border-2 border-white bg-white"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#14110F] text-white grid place-items-center text-[14px] font-black border-2 border-white">
                        {activePeerName.slice(0, 1).toUpperCase() || 'C'}
                      </div>
                    )}
                    {!isPendingRequestThread && activePeerOnline ? (
                      <span className="absolute right-0 bottom-0 w-2.5 h-2.5 rounded-full bg-[#2E9E6B] border-2 border-white" />
                    ) : null}
                  </div>

                  <div className="min-w-0">
                    <div className="text-[15px] font-black text-[#14110F] flex items-center gap-1.5 truncate">
                      <span className="truncate">{activePeerName}</span>
                      {activePeer?.profile?.isVerified ? (
                        <span className="w-2 h-2 rounded-full bg-[#2E9E6B] inline-block shrink-0" />
                      ) : null}
                    </div>
                    <div
                      className={`text-[11.5px] font-bold ${
                        activeTyping || (!isPendingRequestThread && activePeerOnline)
                          ? 'text-[#2E9E6B]'
                          : 'text-[#6F675E]'
                      }`}
                    >
                      {isPendingRequestThread
                        ? 'Pending Message Request · No read receipt sent'
                        : activeTyping
                          ? 'typing…'
                          : activePeerOnline
                            ? `Active now · ${activePeer?.profile?.role || 'Member'}`
                            : realtime.isConnected
                              ? `Connected · ${activePeer?.profile?.role || 'Member'}`
                              : 'Offline sync via REST'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeConv && !isPendingRequestThread ? (
                    <button
                      type="button"
                      onClick={() => setShowContextDrawer((v) => !v)}
                      className="hidden xl:inline-flex items-center justify-center min-h-[32px] px-3 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] hover:border-[#14110F] text-[11.5px] font-extrabold text-[#14110F]"
                    >
                      Context ({sharedThreadAttachments.length})
                    </button>
                  ) : null}

                  {activeConv && !isPendingRequestThread ? (
                    <button
                      type="button"
                      onClick={() => setActiveDialog('DLG-65')}
                      className="hidden sm:inline-flex items-center gap-1 min-h-[32px] px-3 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[11.5px] font-extrabold text-[#14110F]"
                    >
                      <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Turn into Project</span>
                    </button>
                  ) : null}

                  {activeConv ? (
                    <Link
                      href={`/messages/${encodeURIComponent(activeConv.id)}/media`}
                      className="hidden sm:inline-flex items-center justify-center min-h-[32px] px-3.5 rounded-full border border-[#E7E0D5] bg-white hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
                    >
                      Media &amp; Files
                    </Link>
                  ) : null}

                  {activeConv ? (
                    <Link
                      href={`/messages/${encodeURIComponent(activeConv.id)}/settings`}
                      className="hidden sm:inline-flex items-center justify-center min-h-[32px] px-3.5 rounded-full border border-[#E7E0D5] bg-white hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
                    >
                      Settings
                    </Link>
                  ) : null}

                  {activePeerId ? (
                    <button
                      type="button"
                      onClick={() => setSafetyModalOpen(true)}
                      aria-label="Safety, block, or report options"
                      className="w-9 h-9 rounded-full border border-[#E7E0D5] bg-white hover:border-[#14110F] grid place-items-center text-[#14110F]"
                    >
                      <MoreVertical className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* SafeChat & Blocked Banners */}
              {isBlocked && activePeerId ? (
                <div className="shrink-0 bg-[#FDECEB] border-b border-[#F4C3BF] px-5 py-2.5 flex items-center justify-between text-[12px] font-extrabold text-[#D8483C]">
                  <span>You have blocked this user</span>
                  <button
                    type="button"
                    onClick={() => {
                      void messagingWorkflowService
                        .unblockUser(activePeerId, accessToken ?? undefined)
                        .then(() => setIsBlocked(false));
                    }}
                    className="underline"
                  >
                    Unblock
                  </button>
                </div>
              ) : null}

              {!isPendingRequestThread && outboundMessageCount < 3 ? (
                <div className="shrink-0 mx-4 sm:mx-6 mt-3 px-3.5 py-2 rounded-[12px] bg-[#FDECEB] border border-[#F4C3BF] text-[11.5px] font-semibold text-[#7B1E17] flex items-center gap-2">
                  <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>SafeChat Active:</strong> Keep agreements and payments inside
                    CreatorPeep. Contact details in the first 3 messages are shielded.
                  </span>
                </div>
              ) : null}

              {/* Pinned Brief Bar */}
              {activeConv && (activeConv.assignmentId || activeConv.collaborationRequestId) ? (
                <PinnedBriefBar
                  title={pinnedBriefTitle || 'Campaign / Collaboration Brief'}
                  subtitle="Brief-linked thread"
                  href={
                    activeConv.assignmentId
                      ? `/assignments/${encodeURIComponent(activeConv.assignmentId)}`
                      : '/discover'
                  }
                />
              ) : null}

              {/* Thread + Optional Right Context Drawer */}
              <div className="flex-1 flex min-h-0 overflow-hidden">
                <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
                  {/* Scrollable Message History */}
                  <div
                    ref={messagesScrollRef}
                    onScroll={handleMessagesScroll}
                    aria-live="polite"
                    className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 flex flex-col gap-3"
                  >
                    {loadingOlder ? (
                      <div className="text-center text-[11.5px] font-bold text-[#6F675E] py-1">
                        Loading earlier messages…
                      </div>
                    ) : olderMessagesError ? (
                      <div
                        role="alert"
                        className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] px-3 py-2 text-center text-[11.5px] font-semibold text-[#D8483C]"
                      >
                        {olderMessagesError}
                      </div>
                    ) : null}

                    {isPendingRequestThread ? (
                      <div className="rounded-[20px] bg-white border border-[#E7E0D5] p-5 text-center max-w-md mx-auto">
                        {activePeerAvatarUrl ? (
                          <img
                            src={activePeerAvatarUrl}
                            alt={activePeerName}
                            className="w-14 h-14 rounded-full object-cover mx-auto mb-2.5 border-2 border-white shadow-xs bg-white"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-full bg-[#FFB6C8] text-[#14110F] grid place-items-center text-[18px] font-black mx-auto mb-2.5 border-2 border-white shadow-xs">
                            {activePeerName.slice(0, 1).toUpperCase() || 'R'}
                          </div>
                        )}
                        <div className="text-[16px] font-black text-[#14110F]">
                          {activePeerName}
                        </div>
                        <div className="text-[12px] text-[#6F675E] mt-0.5">
                          {activePeer?.profile?.role ||
                            activeChatRequest?.senderProfile?.role ||
                            'CreatorPeep Member'}
                        </div>
                      </div>
                    ) : null}

                    {activeChatRequest && messages.length === 0 ? (
                      <div className="self-start max-w-[82%] sm:max-w-[72%]">
                        <div className="px-4 py-3 rounded-[18px_18px_18px_6px] bg-white border border-[#E7E0D5] text-[13.5px]">
                          {activeChatRequest.initialMessage}
                        </div>
                      </div>
                    ) : null}

                    {dayGroups.map((group) => (
                      <React.Fragment key={group.dayKey}>
                        <div className="text-center my-1">
                          <span className="inline-block px-3 py-1 rounded-full bg-[#F2ECE1] text-[#A39A8F] text-[10px] font-extrabold tracking-[0.08em]">
                            {group.label}
                          </span>
                        </div>
                        {group.messages.map((msg) => (
                          <MessageBubble
                            key={msg.id}
                            message={msg}
                            isOwn={msg.senderId === user?.id}
                            highlighted={highlightedMessageId === msg.id}
                            maskCircumvention={isPendingRequestThread}
                            onDeleteRequest={(m) => {
                              setDeleteTarget(m);
                              setActiveDialog('DLG-60');
                            }}
                            onOpenActions={(m) => {
                              setActionTarget(m);
                              setActiveDialog('DLG-61');
                            }}
                            onPreviewAttachment={(att) => setPreviewAttachment(att)}
                            onDeleteFailed={(failedMsg) => {
                              setMessages((prev) => prev.filter((m) => m.id !== failedMsg.id));
                            }}
                            onRetryFailed={(failedMsg) => {
                              const retryAtts: UploadedAttachmentChip[] = (
                                failedMsg.attachments || []
                              ).map((a) => ({
                                id: a.mediaAssetId,
                                fileName: a.fileName || 'Attachment',
                                mimeType: a.mimeType || 'application/octet-stream',
                                sizeBytes: a.sizeBytes || 0,
                              }));
                              void executeOptimisticSend(
                                failedMsg.clientMessageId,
                                failedMsg.content,
                                retryAtts,
                              );
                            }}
                          />
                        ))}
                      </React.Fragment>
                    ))}

                    {activeTyping && !isPendingRequestThread ? <TypingIndicatorBubble /> : null}

                    {isPendingRequestThread ? (
                      <div className="rounded-[14px] bg-[#FFF8E5] border-[1.5px] border-[#FFD64A] px-4 py-3 text-[12.5px] text-[#5A430D] flex items-start gap-2.5">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <strong>Security Reminder:</strong> Phone numbers, email addresses, active
                          links, and direct payment details are shielded until you accept this
                          request.
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Footer: Locked Decision Bar for Pending Requests vs. Voice Bar / Composer */}
                  {isPendingRequestThread ? (
                    <div className="shrink-0 bg-white border-t border-[#E7E0D5] px-5 py-4 space-y-2.5">
                      <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
                        <AuthButton
                          variant="outline"
                          size="sm"
                          disabled={requestBusy}
                          onClick={() => {
                            if (activeConv) {
                              handleDeclineRequestItem({
                                id: activeConv.id,
                                kind: 'conversation_request',
                                senderName: activePeerName,
                                senderSubtitle: '',
                                isVerified: false,
                                previewText: '',
                                timeLabel: '',
                                href: '',
                              });
                            } else if (activeChatRequest) {
                              handleDeclineRequestItem({
                                id: activeChatRequest.id,
                                kind: 'message_request',
                                senderName: activePeerName,
                                senderSubtitle: '',
                                isVerified: false,
                                previewText: '',
                                timeLabel: '',
                                href: '',
                              });
                            }
                          }}
                        >
                          Decline Request
                        </AuthButton>

                        <AuthButton
                          variant="primary"
                          size="sm"
                          disabled={requestBusy}
                          onClick={() => {
                            if (activeConv) {
                              void handleAcceptRequestItem({
                                id: activeConv.id,
                                kind: 'conversation_request',
                                senderName: activePeerName,
                                senderSubtitle: '',
                                isVerified: false,
                                previewText: '',
                                timeLabel: '',
                                href: '',
                              });
                            } else if (activeChatRequest) {
                              void handleAcceptRequestItem({
                                id: activeChatRequest.id,
                                kind: 'message_request',
                                senderName: activePeerName,
                                senderSubtitle: '',
                                isVerified: false,
                                previewText: '',
                                timeLabel: '',
                                href: '',
                              });
                            }
                          }}
                        >
                          Accept Request
                        </AuthButton>
                      </div>

                      {activePeerId ? (
                        <div className="text-center">
                          <button
                            type="button"
                            onClick={() => setSafetyModalOpen(true)}
                            className="text-[12px] font-extrabold text-[#D8483C] hover:underline"
                          >
                            Block or Report {activePeerName}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <MessageComposer
                      recipientName={activePeerName}
                      token={accessToken}
                      disabled={isBlocked}
                      disabledReason={
                        isBlocked ? 'You cannot message a blocked account' : undefined
                      }
                      draftOverride={replyDraftOverride}
                      onTypingChange={(typing) => {
                        if (activeConv) realtime.emitTyping(activeConv.id, typing);
                      }}
                      onOpenAttachmentSheet={() => setActiveDialog('DLG-62')}
                      onSelectPickerCategoryRef={composerPickerCallbackRef}
                      onInvalidAttachment={(detail) => {
                        setFileErrorDetail(detail);
                        setActiveDialog('DLG-63');
                      }}
                      onSend={({ content, attachments }) =>
                        executeOptimisticSend(createClientMessageId(), content, attachments)
                      }
                    />
                  )}
                </div>

                {activeConv && !isPendingRequestThread && showContextDrawer ? (
                  <div className="hidden xl:flex min-h-0 overflow-hidden">
                    <ConversationContextDrawer
                      conversationId={activeConv.id}
                      briefTitle={pinnedBriefTitle}
                      assignmentId={activeConv.assignmentId}
                      attachments={sharedThreadAttachments}
                    />
                  </div>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Module I Multi-Purpose Action Modal */}
      <MessagingActionModal
        isOpen={activeDialog !== null}
        dialogId={activeDialog ?? 'DLG-58'}
        peerName={sayHiTarget?.displayName || activePeerName}
        blockedSnippet={blockedDraftSnippet ?? undefined}
        fileErrorDetail={fileErrorDetail ?? undefined}
        messageCreatedAt={deleteTarget?.createdAt}
        busy={requestBusy}
        onClose={() => {
          setActiveDialog(null);
          setDeleteTarget(null);
        }}
        onSendMessageRequest={(text) => {
          if (sayHiTarget) {
            void handleStartConversationWithRecipient(sayHiTarget.id, text);
          }
        }}
        onDeclineRequest={(block) => void executeConfirmDeclineRequest(block)}
        onDeleteMessage={async (delMode) => {
          if (!activeConv || !deleteTarget) return;
          if (delMode === 'everyone') {
            await messagingWorkflowService.deleteMessage(
              activeConv.id,
              deleteTarget.id,
              accessToken ?? undefined,
            );
            setMessages((prev) =>
              prev.map((m) =>
                m.id === deleteTarget.id
                  ? {
                      ...m,
                      content: '[This message was deleted]',
                      status: 'DELETED',
                      deletedAt: new Date().toISOString(),
                    }
                  : m,
              ),
            );
          } else {
            setMessages((prev) => prev.filter((m) => m.id !== deleteTarget.id));
          }
          setActiveDialog(null);
          setDeleteTarget(null);
        }}
        onMessageAction={(act) => {
          if (!actionTarget) return;
          if (act === 'reply') {
            setReplyDraftOverride(`Replying to "${actionTarget.content.slice(0, 48)}": `);
          } else if (act === 'copy') {
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
              void navigator.clipboard.writeText(actionTarget.content);
            }
          } else if (act === 'delete') {
            setDeleteTarget(actionTarget);
            setActiveDialog('DLG-60');
          } else if (act === 'report') {
            setSafetyModalOpen(true);
          }
        }}
        onSelectAttachmentCategory={(category) => {
          composerPickerCallbackRef.current?.(category);
        }}
        onTurnIntoProject={async (draft) => {
          setActiveDialog(null);
          await executeOptimisticSend(
            createClientMessageId(),
            `📋 Project Proposal: ${draft.title} · Budget: ₹${new Intl.NumberFormat('en-IN').format(draft.budgetInr)} · Target: ${draft.deadline}`,
            [],
            { skipSafeChat: true },
          );
        }}
        onSecondaryRoute={(href) => router.push(href)}
      />

      {/* Attachment Preview Lightbox */}
      {activeConv ? (
        <AttachmentPreviewModal
          isOpen={Boolean(previewAttachment)}
          conversationId={activeConv.id}
          attachment={previewAttachment}
          token={accessToken}
          senderName={activePeerName}
          onClose={() => setPreviewAttachment(null)}
        />
      ) : null}

      {/* Block or Report Modal */}
      {activePeerId ? (
        <BlockReportModal
          isOpen={safetyModalOpen}
          onClose={() => setSafetyModalOpen(false)}
          targetUserId={activePeerId}
          targetName={activePeerName}
          isBlocked={isBlocked}
          token={accessToken}
          conversationId={activeConv?.id}
          onBlockStateChanged={(blocked) => setIsBlocked(blocked)}
        />
      ) : null}

      {/* New Conversation Composer Modal */}
      <ProfileModal
        isOpen={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="New Conversation"
        description="Search verified creators, brands, or production pros to message."
      >
        <div className="space-y-3">
          <div className="h-10 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] px-3.5 flex items-center gap-2 focus-within:border-[#14110F]">
            <Search className="w-4 h-4 text-[#A39A8F]" aria-hidden="true" />
            <input
              type="text"
              autoFocus
              value={recipientQuery}
              onChange={(e) => setRecipientQuery(e.target.value)}
              placeholder="Search name or role…"
              className="flex-1 bg-transparent text-[13px] text-[#14110F] focus:outline-none"
            />
          </div>

          {searchingRecipients ? (
            <div className="py-4 text-center text-xs text-[#6F675E]">Searching directory…</div>
          ) : recipientResults.length === 0 ? (
            <div className="py-4 text-center text-xs text-[#A39A8F]">
              {recipientQuery.trim()
                ? 'No matching recipients found.'
                : 'Type a collaborator name to begin.'}
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto space-y-1.5">
              {recipientResults.map((rec) => {
                const recAvatarUrl = sanitizeRemoteImageUrl(rec.avatarUrl);
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      setSayHiTarget({ id: rec.id, displayName: rec.displayName });
                      setNewChatOpen(false);
                      setActiveDialog('DLG-56');
                    }}
                    className="w-full text-left p-2.5 rounded-[14px] hover:bg-[#FAF6EF] border border-transparent hover:border-[#E7E0D5] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {recAvatarUrl ? (
                        <img
                          src={recAvatarUrl}
                          alt={rec.displayName}
                          className="w-9 h-9 rounded-full object-cover border border-[#E7E0D5] shrink-0 bg-white"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="w-9 h-9 rounded-full bg-[#14110F] text-white grid place-items-center text-[12px] font-black shrink-0"
                        >
                          {rec.displayName.slice(0, 1).toUpperCase() || 'C'}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13px] font-extrabold text-[#14110F] truncate">
                          {rec.displayName} {rec.isVerified ? '✓' : ''}
                        </div>
                        <div className="text-[11px] text-[#6F675E]">{rec.role || 'Member'}</div>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#FFD64A] text-[11px] font-extrabold text-[#14110F] shrink-0">
                      Message
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </ProfileModal>
    </div>
  );
}

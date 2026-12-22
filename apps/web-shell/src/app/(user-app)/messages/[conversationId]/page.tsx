'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { MessagingWorkspace } from '../../../../components/messaging/MessagingWorkspace';

export default function ConversationThreadPage() {
  const params = useParams<{ conversationId: string }>();
  const conversationId = params?.conversationId
    ? decodeURIComponent(params.conversationId)
    : undefined;

  return <MessagingWorkspace mode="conversation" conversationId={conversationId} />;
}

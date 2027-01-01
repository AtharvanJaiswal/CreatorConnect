'use client';

import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { MessagingWorkspace } from '../../../../components/messaging/MessagingWorkspace';

export default function ConversationThreadPage() {
  const params = useParams<{ conversationId: string }>();
  const conversationId = params?.conversationId
    ? decodeURIComponent(params.conversationId)
    : undefined;

  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#6F675E]">Loading conversation...</div>}>
      <MessagingWorkspace mode="conversation" conversationId={conversationId} />
    </Suspense>
  );
}

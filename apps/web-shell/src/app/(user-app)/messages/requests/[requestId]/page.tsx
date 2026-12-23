'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { MessagingWorkspace } from '../../../../../components/messaging/MessagingWorkspace';

export default function MessageRequestDetailPage() {
  const params = useParams<{ requestId: string }>();
  const requestId = params?.requestId ? decodeURIComponent(params.requestId) : undefined;

  return <MessagingWorkspace mode="request_detail" requestId={requestId} />;
}

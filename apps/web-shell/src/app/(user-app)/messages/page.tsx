'use client';

import React, { Suspense } from 'react';
import { MessagingWorkspace } from '../../../components/messaging/MessagingWorkspace';

export default function MessagesInboxPage() {
  return (
    <div className="w-full max-w-none min-w-0">
      <Suspense fallback={<div className="p-6 text-sm text-[#6F675E]">Loading messages...</div>}>
        <MessagingWorkspace mode="inbox" />
      </Suspense>
    </div>
  );
}

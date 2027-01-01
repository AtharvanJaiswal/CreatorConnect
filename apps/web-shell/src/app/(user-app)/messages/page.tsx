'use client';

import React from 'react';
import { MessagingWorkspace } from '../../../components/messaging/MessagingWorkspace';

export default function MessagesInboxPage() {
  return (
    <div className="w-full max-w-none min-w-0">
      <MessagingWorkspace mode="inbox" />
    </div>
  );
}

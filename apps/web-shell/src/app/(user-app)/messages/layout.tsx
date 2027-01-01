'use client';

import React from 'react';
import { MessagingSessionProvider } from '../../../providers/messaging-session-provider';

export default function MessagesSectionLayout({ children }: { children: React.ReactNode }) {
  return <MessagingSessionProvider>{children}</MessagingSessionProvider>;
}

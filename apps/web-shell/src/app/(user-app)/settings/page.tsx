'use client';

import React from 'react';
import Link from 'next/link';
import {
  Bell,
  ChevronRight,
  EyeOff,
  FileText,
  PauseCircle,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { SettingsShell } from '../../../components/settings/SettingsShell';

interface SettingsCardLink {
  href: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string | undefined }>;
  toneClass: string;
  danger?: boolean;
}

const SETTINGS_LINKS: SettingsCardLink[] = [
  {
    href: '/settings/privacy',
    title: 'Messaging & Visibility Privacy',
    description: 'Control online presence visibility and read receipts in direct chats.',
    icon: EyeOff,
    toneClass: 'bg-[#FFFDF4] border-[#E7E0D5]',
  },
  {
    href: '/settings/blocked-users',
    title: 'Blocked Accounts',
    description: 'Review blocked creators or brands and restore messaging access anytime.',
    icon: ShieldAlert,
    toneClass: 'bg-[#FFFDF4] border-[#E7E0D5]',
  },
  {
    href: '/notifications/preferences',
    title: 'Push & In-App Notifications',
    description: 'Choose which follow, message, community, and payout updates reach you.',
    icon: Bell,
    toneClass: 'bg-[#FFFDF4] border-[#E7E0D5]',
  },
  {
    href: '/settings/legal',
    title: 'Legal & Community Policies',
    description: 'Read CreatorPeep Terms of Service, Privacy Policy, and Community Guidelines.',
    icon: FileText,
    toneClass: 'bg-white border-[#E7E0D5]',
  },
  {
    href: '/settings/deactivate',
    title: 'Deactivate Account',
    description: 'Temporarily pause your profile visibility while keeping your data intact.',
    icon: PauseCircle,
    toneClass: 'bg-[#FFF9EC] border-[#EED096]',
  },
  {
    href: '/settings/delete-account',
    title: 'Delete Account (GDPR Erasure)',
    description: 'Request permanent account deletion with a mandatory cooling-off safeguard.',
    icon: Trash2,
    toneClass: 'bg-[#FFF4F3] border-[#F2BCB8]',
    danger: true,
  },
];

export default function SettingsHubPage() {
  return (
    <SettingsShell
      title="Account & Privacy Settings"
      subtitle="Manage chat privacy, blocked accounts, notifications, policies, and account lifecycle controls."
      badge="SETTINGS"
      backHref="/profile/setup"
      backLabel="Back to Profile Setup"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SETTINGS_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group rounded-[20px] border-[1.5px] p-5 transition-all hover:border-[#14110F] hover:shadow-[0_6px_18px_rgba(20,17,15,0.06)] flex items-start justify-between gap-3 min-w-0 ${item.toneClass}`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-[12px] border grid place-items-center shrink-0 ${
                    item.danger
                      ? 'bg-[#FDECEB] border-[#F2BCB8] text-[#D8483C]'
                      : 'bg-white border-[#E7E0D5] text-[#14110F]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2
                    className={`text-[15px] font-black leading-snug group-hover:underline ${
                      item.danger ? 'text-[#A82C22]' : 'text-[#14110F]'
                    }`}
                  >
                    {item.title}
                  </h2>
                  <p className="text-[12.5px] text-[#6F675E] mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
              <ChevronRight
                className="w-4 h-4 text-[#6F675E] shrink-0 mt-1 group-hover:translate-x-0.5 transition-transform"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    </SettingsShell>
  );
}

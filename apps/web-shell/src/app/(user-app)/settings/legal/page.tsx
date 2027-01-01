'use client';

import React from 'react';
import { FileText, Lock, ShieldCheck } from 'lucide-react';
import { SettingsShell } from '../../../../components/settings/SettingsShell';

const LEGAL_SECTIONS = [
  {
    id: 'terms',
    title: 'Terms of Service',
    icon: FileText,
    updatedAt: 'Updated December 2026',
    points: [
      'CreatorPeep connects independent creators, production professionals, podcasters, and brands across India for vetted collaborations and escrow-backed projects.',
      'Funded project milestones are governed by server-side escrow snapshots calculated using the active commission rate, GST rules, and verified payout accounts.',
      'Bypassing platform safety rules, impersonation, spam solicitation, or off-platform coercion violates CreatorPeep usage terms.',
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy & Data Protection Policy',
    icon: Lock,
    updatedAt: 'GDPR & DPDP Aligned',
    points: [
      'Personal account metadata, payout KYC details, and private media uploads are stored with encryption and short-lived signed access.',
      'Creators and brands control online presence, read receipts, notification delivery channels, and blocked accounts inside Account Settings.',
      'You may request permanent account erasure at any time from Settings → Delete Account, subject to statutory financial and dispute hold checks.',
    ],
  },
  {
    id: 'guidelines',
    title: 'Community Guidelines',
    icon: ShieldCheck,
    updatedAt: 'Zero-Harassment Standard',
    points: [
      'Keep city hub posts constructive, truthful, and relevant to creative production, meetups, equipment insights, or vetted collaboration briefs.',
      'Peer creator collaboration boards prohibit undisclosed payment solicitation, abusive pitches, or unauthorized reposting of portfolio media.',
      'Brands are capped on weekly promotional posts so regional hubs remain creator-first spaces.',
    ],
  },
];

export default function LegalPoliciesSettingsPage() {
  return (
    <SettingsShell
      title="Legal & Community Policies"
      subtitle="Core platform terms, privacy safeguards, and community moderation standards on CreatorPeep."
      badge="POLICIES"
    >
      <div className="space-y-4">
        {LEGAL_SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <section
              key={section.id}
              aria-labelledby={`legal-${section.id}`}
              className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[22px] p-5 sm:p-6 shadow-[0_4px_16px_rgba(20,17,15,0.03)] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[10px] bg-[#FAF6EF] border border-[#E7E0D5] grid place-items-center text-[#14110F]">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <h2 id={`legal-${section.id}`} className="text-[16px] font-black text-[#14110F]">
                    {section.title}
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[10.5px] font-bold text-[#6F675E]">
                  {section.updatedAt}
                </span>
              </div>

              <ul className="space-y-2 text-[13px] text-[#4C453E] leading-relaxed list-disc pl-5">
                {section.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </SettingsShell>
  );
}

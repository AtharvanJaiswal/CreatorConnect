'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Flag, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { communityService } from '../../../../lib/community-service';
import type { ManagedCommunity } from '../../../../types/community';
import { CommunitySubnav } from '../../../../components/community/CommunitySubnav';
import { markRulesAccepted, readRulesAccepted } from '../../../../lib/community-utils';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function CommunityRulesPage() {
  const { user, accessToken } = useAuth();
  const [communities, setCommunities] = useState<ManagedCommunity[]>([]);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    setAccepted(readRulesAccepted(user?.id));
    if (!accessToken) return;
    communityService
      .listCommunities({ limit: 10 }, accessToken)
      .then((res) => setCommunities(res.items || []))
      .catch(() => {
        // Non-fatal
      });
  }, [accessToken, user?.id]);

  const totalMembers = communities.reduce((acc, c) => acc + (c.membersCount || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#F2ECE1] border border-[#E7E0D5] text-[10.5px] font-black mb-1.5">
          J09 · HUB RULES &amp; ABOUT
        </span>
        <h1 className="text-[28px] font-black tracking-[-0.03em] text-[#14110F]">
          Community Guidelines &amp;{' '}
          <em className="font-auth-serif-italic font-normal text-[#C98A16]">Governance</em>
        </h1>
        <p className="text-[13px] text-[#6F675E]">
          How regional hubs stay fair, spam-free, and helpful across every creative discipline.
        </p>
      </div>

      <CommunitySubnav activeTab="RULES" />

      <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-5 items-start">
        <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[22px] p-6 space-y-4">
          <h2 className="text-[17px] font-black text-[#14110F]">3 Core Hub Standards</h2>

          <div className="space-y-3">
            <div className="rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-4">
              <div className="text-[14px] font-black text-[#14110F]">1. Fair Pay (₹ Budgets)</div>
              <p className="text-[12.5px] text-[#6F675E] mt-1">
                Every opportunity post must represent real compensated creative work or transparent
                collaboration terms. Unpaid speculative pitch contests are removed.
              </p>
            </div>

            <div className="rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-4">
              <div className="text-[14px] font-black text-[#14110F]">
                2. Zero Spam &amp; SafeChat Integrity
              </div>
              <p className="text-[12.5px] text-[#6F675E] mt-1">
                Automated trading schemes, mass promotional blasts (brands are capped at 2 promos
                per week), and off-platform phishing links are hidden automatically.
              </p>
            </div>

            <div className="rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-4">
              <div className="text-[14px] font-black text-[#14110F]">3. Respectful Craft</div>
              <p className="text-[12.5px] text-[#6F675E] mt-1">
                Critique work constructively, credit collaborators accurately on shared shoots, and
                keep studio feedback factual.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            {accepted ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[12px] font-extrabold">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Rules acknowledged for posting</span>
              </span>
            ) : (
              <AuthButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  markRulesAccepted(user?.id);
                  setAccepted(true);
                }}
              >
                Agree to Hub Guidelines
              </AuthButton>
            )}

            <Link
              href="/community/new"
              className="text-[12.5px] font-extrabold text-[#14110F] underline"
            >
              Go to Post Composer →
            </Link>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Flag className="w-4 h-4 text-[#D8483C]" aria-hidden="true" />
              <h2 className="text-[15px] font-black text-[#14110F]">How to Report Violations</h2>
            </div>
            <p className="text-[12.5px] text-[#6F675E] leading-relaxed">
              Click the flag icon on any community post or open its detail thread (
              <code className="font-mono text-[11px] bg-[#F2ECE1] px-1 rounded">J05</code>) to file
              a Trust &amp; Safety report (
              <code className="font-mono text-[11px] bg-[#F2ECE1] px-1 rounded">DLG-95</code>). City
              moderators review flagged content with full audit logging.
            </p>
          </section>

          <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2E9E6B]" aria-hidden="true" />
              <h2 className="text-[15px] font-black text-[#14110F]">Hub Moderators &amp; Stats</h2>
            </div>
            <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#14110F]">
              <Users className="w-4 h-4 text-[#C98A16]" aria-hidden="true" />
              <span>
                {communities.length > 0
                  ? `${communities.length} active managed communities · ${totalMembers.toLocaleString('en-IN')} members`
                  : 'Regional hubs are moderated by assigned Hub Curators, City Moderators, and Trust & Safety Super Admins.'}
              </span>
            </div>
            <p className="text-[11.5px] text-[#6F675E]">
              For staff privacy, individual moderator directories are visible only inside the
              authenticated Admin Moderation Console (
              <code className="font-mono text-[11px] bg-[#F2ECE1] px-1 rounded">J10</code>).
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

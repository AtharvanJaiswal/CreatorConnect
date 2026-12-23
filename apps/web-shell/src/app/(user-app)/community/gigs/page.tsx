'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Briefcase, CheckCircle2, MapPin } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { communityService } from '../../../../lib/community-service';
import { enrichCommunityPost, formatRelativeTimeShort } from '../../../../lib/community-utils';
import type { CommunityPost } from '../../../../types/community';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { CommunitySubnav } from '../../../../components/community/CommunitySubnav';
import { CommunityActionModal } from '../../../../components/community/CommunityActionModal';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function CommunityGigsPage() {
  const router = useRouter();
  const { user, accessToken } = useAuth();

  const [gigs, setGigs] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [convertTarget, setConvertTarget] = useState<CommunityPost | null>(null);
  const [convertBusy, setConvertBusy] = useState(false);

  const loadGigs = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await communityService.listPosts({ type: 'OPPORTUNITY', limit: 24 }, accessToken);
      setGigs((res.items || []).map(enrichCommunityPost));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load city opportunities.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadGigs();
  }, [loadGigs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[10.5px] font-black mb-1.5">
            J02 · LOCAL OPPORTUNITIES
          </span>
          <h1 className="text-[28px] font-black tracking-[-0.03em] text-[#14110F]">
            Local Calls &amp;{' '}
            <em className="font-auth-serif-italic font-normal text-[#C98A16]">Gigs</em>
          </h1>
          <p className="text-[13px] text-[#6F675E]">
            Paid shoots, editing briefs, and city collaboration calls posted by community members
            and verified brands.
          </p>
        </div>

        <span className="px-3 py-1 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold">
          {gigs.length} Active
        </span>
      </div>

      <CommunitySubnav activeTab="GIGS" />

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#E7E0D5] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#14110F]"
        >
          {noticeMsg}
        </div>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && gigs.length === 0}
        emptyTitle="No local opportunities posted yet"
        emptyDescription="Post the first paid crew call or gig in your city hub to connect with local talent."
        emptyAction={
          <Link
            href="/community/new?type=OPPORTUNITY"
            className="inline-flex items-center justify-center h-9 px-5 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] text-[12.5px] font-extrabold"
          >
            Post an Opportunity →
          </Link>
        }
        skeletonVariant="grid"
        onRetry={() => void loadGigs()}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {gigs.map((gig) => {
            const isOwner = Boolean(user?.id && user.id === gig.authorId);
            const applyHref = gig.linkedAssignmentId
              ? `/assignments/${gig.linkedAssignmentId}/apply`
              : `/community/posts/${gig.id}`;

            return (
              <article
                key={gig.id}
                className="bg-gradient-to-br from-[#FFF5EE] to-white border-[1.5px] border-[#E7E0D5] border-l-4 border-l-[#FFC9A3] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col h-full"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {gig.linkedAssignment ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[10.5px] font-extrabold">
                        ₹{Math.round(gig.linkedAssignment.budgetMax / 100).toLocaleString('en-IN')}{' '}
                        Fixed
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[10.5px] font-extrabold">
                        Community Call
                      </span>
                    )}
                    {gig.author?.isVerified ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[#14110F] text-[10px] font-black">
                        VERIFIED ✓
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[10.5px] font-semibold text-[#A39A8F]">
                    {formatRelativeTimeShort(gig.createdAt)}
                  </span>
                </div>

                <Link href={`/community/posts/${gig.id}`} className="hover:underline">
                  <h2 className="text-[15px] font-black text-[#14110F] leading-snug">
                    {gig.title}
                  </h2>
                </Link>

                <p className="text-[12px] text-[#6F675E] mt-2 line-clamp-3">{gig.body}</p>

                <div className="mt-3 flex items-center gap-1.5 text-[11px] font-bold text-[#6F675E]">
                  <MapPin className="w-3.5 h-3.5 text-[#C98A16]" aria-hidden="true" />
                  <span>{gig.city}</span>
                  <span>·</span>
                  <span>{gig.author?.name}</span>
                </div>

                <div className="mt-auto pt-4 mt-3 border-t border-[#EFE9DF] flex items-center gap-2">
                  {isOwner && !gig.linkedAssignmentId ? (
                    <AuthButton
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setConvertTarget(gig)}
                    >
                      <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Convert</span>
                    </AuthButton>
                  ) : null}

                  <Link
                    href={applyHref}
                    className="flex-[1.3] inline-flex items-center justify-center gap-1 h-8 px-3 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold hover:bg-[#2A2521]"
                  >
                    <span>{gig.linkedAssignmentId ? 'Apply Now' : 'View Post'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {gig.linkedAssignmentId ? (
                  <div className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-extrabold text-[#2E9E6B]">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    <span>Public assignment active</span>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </ModuleStateView>

      {/* DLG-73 Convert Opportunity to Assignment */}
      <CommunityActionModal
        isOpen={Boolean(convertTarget)}
        dialogId="DLG-73"
        busy={convertBusy}
        opportunityTitle={convertTarget?.title}
        onClose={() => setConvertTarget(null)}
        onConfirmConvertAssignment={async ({ budgetInr, deadlineIso }) => {
          if (!convertTarget || !accessToken) return;
          setConvertBusy(true);
          try {
            const assignment = await communityService.convertOpportunityToAssignment(
              convertTarget,
              { budgetInr, deadlineIso },
              accessToken,
            );
            setNoticeMsg(`Opportunity converted to assignment "${assignment.title}".`);
            setConvertTarget(null);
            router.push(`/assignments/${assignment.id}`);
          } catch (err: unknown) {
            setNoticeMsg(
              err instanceof Error ? err.message : 'Unable to convert opportunity post.',
            );
          } finally {
            setConvertBusy(false);
          }
        }}
      />
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import type { MessageAttachmentResponse } from '@creatorconnect/contracts';
import { categorizeMediaType } from '../../lib/messaging-workflow-service';
import { formatPaiseToInr } from '../../lib/applications-invites-utils';

export interface ConversationContextDrawerProps {
  conversationId: string;
  briefTitle?: string | null | undefined;
  assignmentId?: string | null | undefined;
  projectId?: string | null | undefined;
  budgetInr?: number | null | undefined;
  deliverySummary?: string | null | undefined;
  attachments: ReadonlyArray<MessageAttachmentResponse>;
}

const TILE_PASTELS = ['bg-[#B6E09B]', 'bg-[#A6CCF7]', 'bg-[#C9B6F7]'];

export function ConversationContextDrawer({
  conversationId,
  briefTitle,
  assignmentId,
  projectId,
  budgetInr,
  deliverySummary,
  attachments,
}: ConversationContextDrawerProps) {
  const previewAttachments = attachments.slice(0, 2);
  const remainingCount = Math.max(0, attachments.length - 2);

  return (
    <aside
      aria-label="Conversation brief and shared media context"
      className="w-full lg:w-[310px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l-[1.5px] border-[#EFE9DF] p-5 flex flex-col gap-5"
    >
      <div>
        <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-2">
          Linked Brief
        </div>
        <div className="bg-[#FAF6EF] border-[1.5px] border-[#E7E0D5] rounded-[16px] p-3.5 space-y-2">
          <div className="text-[13.5px] font-black text-[#14110F]">
            {briefTitle ||
              (assignmentId ? `Brief #${assignmentId.slice(0, 8)}` : 'Direct Collaboration Thread')}
          </div>
          {budgetInr || deliverySummary ? (
            <div className="text-[11.5px] text-[#6F675E] space-y-0.5">
              {budgetInr ? (
                <div>
                  Total Budget:{' '}
                  <strong className="text-[#14110F]">{formatPaiseToInr(budgetInr * 100)}</strong>
                </div>
              ) : null}
              {deliverySummary ? (
                <div>
                  Delivery: <strong className="text-[#14110F]">{deliverySummary}</strong>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="text-[11.5px] text-[#6F675E]">
              Active thread workspace and deliverable tracking.
            </div>
          )}

          <Link
            href={
              projectId
                ? `/projects/${encodeURIComponent(projectId)}`
                : assignmentId
                  ? `/assignments/${encodeURIComponent(assignmentId)}`
                  : `/messages/${encodeURIComponent(conversationId)}/settings`
            }
            className="inline-flex items-center justify-center w-full h-8 px-3 rounded-full bg-[#14110F] text-white text-[11.5px] font-extrabold hover:bg-[#2A2521] transition-colors"
          >
            {projectId ? 'Open Workspace →' : assignmentId ? 'View Brief →' : 'Thread Settings →'}
          </Link>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F]">
          <span>Shared R2 Media</span>
          <span className="text-[#14110F]">{attachments.length} items</span>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-2">
          {previewAttachments.length === 0 ? (
            <div className="col-span-3 rounded-[12px] border border-dashed border-[#E7E0D5] bg-[#FAF6EF] px-3 py-4 text-center text-[11.5px] text-[#A39A8F]">
              No shared files yet
            </div>
          ) : (
            <>
              {previewAttachments.map((att, idx) => {
                const kind = categorizeMediaType(att.mimeType, att.fileName);
                const label =
                  kind === 'video'
                    ? 'MP4'
                    : kind === 'pdf'
                      ? 'PDF'
                      : kind === 'image'
                        ? 'IMG'
                        : 'FILE';
                return (
                  <Link
                    key={att.id}
                    href={`/messages/${encodeURIComponent(conversationId)}/media`}
                    className={`aspect-square rounded-[10px] border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black text-[#14110F] ${TILE_PASTELS[idx % TILE_PASTELS.length]}`}
                  >
                    {label}
                  </Link>
                );
              })}
              {remainingCount > 0 ? (
                <Link
                  href={`/messages/${encodeURIComponent(conversationId)}/media`}
                  className="aspect-square rounded-[10px] border-[1.5px] border-[#14110F] bg-[#C9B6F7] grid place-items-center text-[11px] font-black text-[#14110F]"
                >
                  +{remainingCount}
                </Link>
              ) : null}
            </>
          )}
        </div>

        <Link
          href={`/messages/${encodeURIComponent(conversationId)}/media`}
          className="inline-flex items-center justify-center w-full h-8 px-3 mt-2.5 rounded-full bg-[#F2ECE1] border border-[#E7E0D5] text-[11.5px] font-extrabold text-[#14110F] hover:border-[#14110F]"
        >
          Open Media Archive →
        </Link>
      </div>

      <div className="mt-auto bg-[#FAF6EF] border border-[#E7E0D5] rounded-[16px] p-3.5">
        <div className="text-[12px] font-black text-[#14110F]">Storage &amp; Delivery</div>
        <p className="text-[11.5px] text-[#6F675E] mt-1 leading-relaxed">
          Pre-signed direct uploads keep large video drafts, PDF contracts, and voice notes fast and
          verified.
        </p>
      </div>
    </aside>
  );
}

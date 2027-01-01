import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ActionConfirmationModal } from './ActionConfirmationModal';
import { ApplicationStatusTimeline } from './ApplicationStatusTimeline';
import { InviteCard } from './InviteCard';
import { ProposalSummaryCard } from './ProposalSummaryCard';
import { ModuleStateView } from './ModuleStateView';
import type { DialogId, InvitationViewModel } from '../../types/applications-invites';

const SAMPLE_INVITE: InvitationViewModel = {
  raw: {
    id: 'inv-1',
    projectId: 'proj-1',
    inviterId: 'brand-1',
    inviteeId: 'creator-1',
    shortlistId: null,
    status: 'PENDING',
    message: '1x 60s trail run Instagram Reel + 2 Stories.',
    expiresAt: '2099-01-07T00:00:00.000Z',
    respondedAt: null,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    project: {
      id: 'proj-1',
      title: 'Monsoon Trail Run Campaign',
      totalAmount: 3_500_000,
      currency: 'INR',
      status: 'IN_PROGRESS',
    },
    inviter: { id: 'brand-1', displayName: 'Nike India', avatarUrl: null },
    invitee: { id: 'creator-1', displayName: 'Priya Sharma', avatarUrl: null },
  },
  id: 'inv-1',
  projectId: 'proj-1',
  projectTitle: 'Monsoon Trail Run Campaign',
  totalAmountPaise: 3_500_000,
  totalAmountInr: 35000,
  status: 'PENDING',
  message: '1x 60s trail run Instagram Reel + 2 Stories.',
  expiresAt: '2099-01-07T00:00:00.000Z',
  respondedAt: null,
  viewedAt: null,
  declineReason: null,
  expiryState: {
    msLeft: 4 * 86_400_000,
    isExpired: false,
    daysLeft: 4,
    urgency: 'normal',
    label: '4 days left',
  },
  inviterId: 'brand-1',
  inviterName: 'Nike India',
  inviterAvatarUrl: null,
  inviteeId: 'creator-1',
  inviteeName: 'Priya Sharma',
  inviteeAvatarUrl: null,
};

describe('Module H Reusable Components', () => {
  it('renders ProposalSummaryCard with 0% platform fee and exact Net Creator Payout', () => {
    const html = renderToStaticMarkup(
      <ProposalSummaryCard
        briefTitle="Summer Festive Lookbook Reels"
        brandName="Zara India"
        locationLabel="Mumbai"
        briefBudgetLabel="₹15,000"
        proposedRatePaise={1_500_000}
      />,
    );

    expect(html).toContain('Summer Festive Lookbook Reels');
    expect(html).toContain('₹15,000');
    expect(html).toContain('₹0 (0%)');
    expect(html).toContain('Net Creator Payout');
    expect(html).toContain('Submit Proposal →');
  });

  it('renders ApplicationStatusTimeline 4-step stepper and shortlisted chat CTA', () => {
    const html = renderToStaticMarkup(
      <ApplicationStatusTimeline
        briefTitle="Summer Reels Campaign"
        brandName="Zara India"
        status="SHORTLISTED"
        canOpenChat
        onOpenChat={() => undefined}
        steps={[
          {
            key: 'SUBMITTED',
            stepNumber: 1,
            label: 'Proposal Submitted',
            description: '₹15,000 quote',
            timestamp: '2026-12-20T10:00:00.000Z',
            status: 'done',
          },
          {
            key: 'UNDER_REVIEW',
            stepNumber: 2,
            label: 'Brand Reviewed Pitch',
            description: 'Reviewed by team',
            timestamp: '2026-12-21T10:00:00.000Z',
            status: 'done',
          },
          {
            key: 'SHORTLISTED',
            stepNumber: 3,
            label: 'Shortlisted for Hiring',
            description: 'Chat unlocked',
            timestamp: '2026-12-22T10:00:00.000Z',
            status: 'active',
          },
          {
            key: 'ACCEPTED',
            stepNumber: 4,
            label: 'Escrow Deposit & Contract',
            description: 'Pending brand selection',
            timestamp: null,
            status: 'pending',
          },
        ]}
      />,
    );

    expect(html).toContain('Proposal Submitted');
    expect(html).toContain('Brand Reviewed Pitch');
    expect(html).toContain('Shortlisted for Hiring');
    expect(html).toContain('Escrow Deposit &amp; Contract');
    expect(html).toContain('Chat with Zara India →');
  });

  it('reuses InviteCard across both inbox and outbox modes cleanly', () => {
    const inboxHtml = renderToStaticMarkup(<InviteCard invite={SAMPLE_INVITE} variant="inbox" />);
    expect(inboxHtml).toContain('From Nike India');
    expect(inboxHtml).toContain('Monsoon Trail Run Campaign');
    expect(inboxHtml).toContain('₹35,000');
    expect(inboxHtml).toContain('4 days left');

    const acceptedInvite: InvitationViewModel = {
      ...SAMPLE_INVITE,
      status: 'ACCEPTED',
      raw: { ...SAMPLE_INVITE.raw, status: 'ACCEPTED' },
    };
    const outboxHtml = renderToStaticMarkup(
      <InviteCard invite={acceptedInvite} variant="outbox" />,
    );
    expect(outboxHtml).toContain('Priya Sharma');
    expect(outboxHtml).toContain('✓ Accepted');
    expect(outboxHtml).toContain('Open Project Workspace →');
  });

  it('renders all 8 Module H dialogs + 3 gates via ActionConfirmationModal with exact data-dialog-id', () => {
    const dialogIds: DialogId[] = [
      'DLG-48',
      'DLG-49',
      'DLG-50',
      'DLG-51',
      'DLG-52',
      'DLG-53',
      'DLG-54',
      'DLG-55',
      'DLG-20',
      'DLG-21',
      'DLG-36',
    ];

    for (const dialogId of dialogIds) {
      const html = renderToStaticMarkup(
        <ActionConfirmationModal
          isOpen
          dialogId={dialogId}
          brandName="Zara India"
          recipientName="Priya Patel"
          amountLabel="₹22,000"
          daysUntilReset={12}
          onClose={() => undefined}
        />,
      );
      expect(html).toContain(`data-dialog-id="${dialogId}"`);
      if (dialogId === 'DLG-54') {
        expect(html).toContain('Fully booked');
        expect(html).toContain('Budget low');
        expect(html).toContain('Timeline');
      }
    }
  });

  it('renders ModuleStateView loading skeleton and error retry states cleanly', () => {
    const loadingHtml = renderToStaticMarkup(
      <ModuleStateView loading skeletonVariant="split">
        <div>Loaded</div>
      </ModuleStateView>,
    );
    expect(loadingHtml).toContain('aria-busy="true"');

    const errHtml = renderToStaticMarkup(
      <ModuleStateView loading={false} error="Something went wrong" onRetry={() => undefined}>
        <div>Loaded</div>
      </ModuleStateView>,
    );
    expect(errHtml).toContain('Something went wrong');
    expect(errHtml).toContain('Retry');
  });
});

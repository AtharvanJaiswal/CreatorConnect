'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Handshake,
  Info,
  Lock,
  MailCheck,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import {
  DECLINE_REASON_OPTIONS,
  type DeclineReason,
  type DialogId,
} from '../../types/applications-invites';

export interface ActionConfirmationModalProps {
  isOpen: boolean;
  dialogId: DialogId;
  brandName?: string | undefined;
  recipientName?: string | undefined;
  amountLabel?: string | undefined;
  daysUntilReset?: number | undefined;
  appliedDateLabel?: string | undefined;
  detailText?: string | undefined;
  busy?: boolean | undefined;
  onClose: () => void;
  onConfirm?: ((reason?: DeclineReason | null) => Promise<void> | void) | undefined;
  onSecondaryAction?: (() => void) | undefined;
}

interface DialogConfig {
  title: string;
  description: string;
  primaryLabel: string;
  secondaryLabel: string | null;
  primaryVariant: 'primary' | 'danger' | 'outline';
}

function getDialogConfig(props: ActionConfirmationModalProps): DialogConfig {
  const brand = props.brandName || 'the brand';
  const recipient = props.recipientName || 'the creator';
  const amount = props.amountLabel || '';

  switch (props.dialogId) {
    case 'DLG-48':
      return {
        title: 'Proposal Submitted!',
        description: `${brand} has received your pitch and portfolio samples. We will notify you as soon as your proposal moves to review.`,
        primaryLabel: 'View Application →',
        secondaryLabel: 'Keep Browsing',
        primaryVariant: 'primary',
      };
    case 'DLG-49':
      return {
        title: 'Monthly Quota Reached',
        description:
          props.detailText ||
          `All 5 free proposals used this month.${props.daysUntilReset !== undefined ? ` Resets in ${props.daysUntilReset} days.` : ''}`,
        primaryLabel: 'Upgrade to Pro',
        secondaryLabel: 'Close',
        primaryVariant: 'primary',
      };
    case 'DLG-50':
      return {
        title: 'Withdraw Proposal?',
        description:
          'Removes your pitch from the applicant list. Note: withdrawing an accepted engagement later counts as a project cancellation.',
        primaryLabel: 'Withdraw Proposal',
        secondaryLabel: 'Cancel',
        primaryVariant: 'danger',
      };
    case 'DLG-51':
      return {
        title: 'Already Submitted',
        description: `Applied${props.appliedDateLabel ? ` ${props.appliedDateLabel}` : ''}${amount ? ` with ${amount} quote` : ''}. Track status or update pitch details from My Applications.`,
        primaryLabel: 'View Status →',
        secondaryLabel: 'Close',
        primaryVariant: 'outline',
      };
    case 'DLG-52':
      return {
        title: 'Invite Dispatched!',
        description: `${amount ? `${amount} offer ` : 'Private invitation '}sent to ${recipient} (7-day auto-expiry).`,
        primaryLabel: 'Track Sent Invites',
        secondaryLabel: 'Done',
        primaryVariant: 'primary',
      };
    case 'DLG-53':
      return {
        title: 'Accept Collaboration?',
        description: `Accepting initializes your private project workspace${amount ? ` with ${amount} total scope` : ''}.`,
        primaryLabel: 'Accept & Start',
        secondaryLabel: 'Back',
        primaryVariant: 'primary',
      };
    case 'DLG-54':
      return {
        title: 'Decline Invitation',
        description: 'Optionally select a reason so the sender gets helpful context.',
        primaryLabel: 'Decline Invite',
        secondaryLabel: 'Cancel',
        primaryVariant: 'danger',
      };
    case 'DLG-55':
      return {
        title: 'Cancel Pending Invite?',
        description: `Revokes the pending invitation to ${recipient}. You can send a new invite anytime.`,
        primaryLabel: 'Cancel Invite',
        secondaryLabel: 'Keep',
        primaryVariant: 'danger',
      };
    case 'DLG-20':
      return {
        title: 'Complete your profile first',
        description:
          props.detailText ||
          'Finish your Level 1 profile details before applying to assignments so brands can evaluate your fit.',
        primaryLabel: 'Complete Profile →',
        secondaryLabel: 'Later',
        primaryVariant: 'primary',
      };
    case 'DLG-21':
      return {
        title: 'Verification required',
        description:
          props.detailText || 'Complete creator/brand verification to send Paid Hire invitations.',
        primaryLabel: 'Start Verification →',
        secondaryLabel: 'Later',
        primaryVariant: 'primary',
      };
    case 'DLG-36':
      return {
        title: 'Plan limit reached',
        description: props.detailText || 'You reached your current plan invitation quota limit.',
        primaryLabel: 'Upgrade Plan',
        secondaryLabel: 'Close',
        primaryVariant: 'primary',
      };
  }
}

function renderDialogIcon(dialogId: DialogId) {
  switch (dialogId) {
    case 'DLG-48':
      return <CheckCircle2 className="w-6 h-6 text-[#2E9E6B]" aria-hidden="true" />;
    case 'DLG-49':
    case 'DLG-36':
      return <Zap className="w-6 h-6 text-[#C98A16]" aria-hidden="true" />;
    case 'DLG-50':
    case 'DLG-20':
      return <AlertTriangle className="w-6 h-6 text-[#D8483C]" aria-hidden="true" />;
    case 'DLG-51':
      return <Info className="w-6 h-6 text-[#1E66D0]" aria-hidden="true" />;
    case 'DLG-52':
      return <MailCheck className="w-6 h-6 text-[#2E9E6B]" aria-hidden="true" />;
    case 'DLG-53':
      return <Handshake className="w-6 h-6 text-[#14110F]" aria-hidden="true" />;
    case 'DLG-54':
    case 'DLG-55':
      return <XCircle className="w-6 h-6 text-[#D8483C]" aria-hidden="true" />;
    case 'DLG-21':
      return <Lock className="w-6 h-6 text-[#C98A16]" aria-hidden="true" />;
    default:
      return <Sparkles className="w-6 h-6 text-[#C98A16]" aria-hidden="true" />;
  }
}

export function ActionConfirmationModal(props: ActionConfirmationModalProps) {
  const { isOpen, dialogId, busy = false, onClose, onConfirm, onSecondaryAction } = props;
  const [selectedReason, setSelectedReason] = useState<DeclineReason | null>('FULLY_BOOKED');
  const cfg = getDialogConfig(props);

  return (
    <ProfileModal isOpen={isOpen} onClose={onClose} title={cfg.title} description={cfg.description}>
      <div data-dialog-id={dialogId} className="space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] grid place-items-center mx-auto">
          {renderDialogIcon(dialogId)}
        </div>

        {dialogId === 'DLG-54' ? (
          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F]">
              Optional Decline Reason
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DECLINE_REASON_OPTIONS.map((option) => {
                const active = selectedReason === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setSelectedReason(active ? null : option.value)}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-bold transition-colors ${
                      active
                        ? 'bg-[#14110F] text-white'
                        : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-2 pt-1">
          <AuthButton
            type="button"
            variant={cfg.primaryVariant === 'danger' ? 'dark' : cfg.primaryVariant}
            size="sm"
            fullWidth
            loading={busy}
            className={
              cfg.primaryVariant === 'danger'
                ? '!bg-[#D8483C] hover:!bg-[#C03A2E] !text-white !border-transparent'
                : ''
            }
            onClick={() => {
              if (onConfirm) {
                void onConfirm(dialogId === 'DLG-54' ? selectedReason : undefined);
              } else {
                onClose();
              }
            }}
          >
            {cfg.primaryLabel}
          </AuthButton>

          {cfg.secondaryLabel ? (
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              fullWidth
              disabled={busy}
              onClick={() => {
                if (onSecondaryAction) {
                  onSecondaryAction();
                } else {
                  onClose();
                }
              }}
            >
              {cfg.secondaryLabel}
            </AuthButton>
          ) : null}
        </div>
      </div>
    </ProfileModal>
  );
}

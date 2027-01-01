'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BellOff,
  Briefcase,
  CheckCircle2,
  Copy,
  FileText,
  Flag,
  Image as ImageIcon,
  MapPin,
  Reply,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import { canDeleteForEveryone, scanSafeChatViolation } from '../../lib/messaging-utils';
import type { MessagingDialogId, MuteDuration } from '../../types/messaging';

export type AttachmentPickerCategory =
  'MEDIA' | 'PDF' | 'PORTFOLIO' | 'VOICE' | 'MILESTONE' | 'VENUE';

export interface MessagingActionModalProps {
  isOpen: boolean;
  dialogId: MessagingDialogId;
  peerName?: string | undefined;
  dailyRequestsRemaining?: number | undefined;
  blockedSnippet?: string | undefined;
  fileErrorDetail?: string | undefined;
  messageCreatedAt?: string | undefined;
  busy?: boolean | undefined;
  onClose: () => void;
  onSendMessageRequest?: ((text: string) => Promise<void> | void) | undefined;
  onDeclineRequest?: ((blockUser: boolean) => Promise<void> | void) | undefined;
  onDeleteMessage?: ((mode: 'everyone' | 'me') => Promise<void> | void) | undefined;
  onMessageAction?: ((action: 'reply' | 'copy' | 'delete' | 'report') => void) | undefined;
  onSelectAttachmentCategory?: ((category: AttachmentPickerCategory) => void) | undefined;
  onMuteConversation?: ((duration: MuteDuration) => Promise<void> | void) | undefined;
  onTurnIntoProject?:
    | ((draft: { title: string; budgetInr: number; deadline: string }) => Promise<void> | void)
    | undefined;
  onBlockUser?: (() => Promise<void> | void) | undefined;
  onReportConversation?:
    | ((payload: { reason: string; details: string; alsoBlock: boolean }) => Promise<void> | void)
    | undefined;
  onSecondaryRoute?: ((href: string) => void) | undefined;
}

const REPORT_CHIPS = ['Off-platform payment', 'Spam or scam', 'Harassment', 'Fake brief'] as const;

export function MessagingActionModal({
  isOpen,
  dialogId,
  peerName = 'Collaborator',
  dailyRequestsRemaining = 3,
  blockedSnippet,
  fileErrorDetail,
  messageCreatedAt,
  busy = false,
  onClose,
  onSendMessageRequest,
  onDeclineRequest,
  onDeleteMessage,
  onMessageAction,
  onSelectAttachmentCategory,
  onMuteConversation,
  onTurnIntoProject,
  onBlockUser,
  onReportConversation,
  onSecondaryRoute,
}: MessagingActionModalProps) {
  const [hiText, setHiText] = useState('');
  const [hiError, setHiError] = useState<string | null>(null);
  const [muteDuration, setMuteDuration] = useState<MuteDuration>('8h');
  const [briefTitle, setBriefTitle] = useState('');
  const [briefBudget, setBriefBudget] = useState('15000');
  const [briefDeadline, setBriefDeadline] = useState('');
  const [reportChip, setReportChip] = useState<string>(REPORT_CHIPS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportAlsoBlock, setReportAlsoBlock] = useState(false);

  const allowDeleteEveryone = messageCreatedAt ? canDeleteForEveryone(messageCreatedAt) : false;

  const meta: Record<MessagingDialogId, { title: string; description?: string }> = {
    'DLG-56': {
      title: `Say hi to ${peerName}`,
      description: `Do not include links or contact details in your request (${dailyRequestsRemaining} / 3 requests left today).`,
    },
    'DLG-57': {
      title: 'Daily Outreach Limit Reached',
      description:
        'Free creator accounts can initiate up to 3 new direct message threads per day. Resets at 00:00 UTC.',
    },
    'DLG-58': {
      title: 'Contact Details Blocked',
      description:
        'Sharing phone numbers, email addresses, or external payment handles (UPI / PayPal) in the first 3 messages is blocked under SafeChat policy.',
    },
    'DLG-59': {
      title: `Decline request from ${peerName}?`,
      description: 'Declining hides this request. Decline and block stops future requests too.',
    },
    'DLG-60': {
      title: 'Delete Message',
      description: allowDeleteEveryone
        ? 'You can delete this message for everyone (within 15 minutes of sending) or only for yourself.'
        : 'The 15-minute Delete for Everyone window has closed. You can still delete this message for yourself.',
    },
    'DLG-61': {
      title: 'Message Actions',
      description: 'Choose what you want to do with this message.',
    },
    'DLG-62': {
      title: 'Share with Collaborator',
      description: 'Maximum 25 MB per file · S3 Direct Upload.',
    },
    'DLG-63': {
      title: 'File Not Allowed',
      description:
        fileErrorDetail ||
        'Unsupported file type or exceeds the 25 MB limit. Upload JPG, PNG, WebP, GIF, PDF, DOC, DOCX, TXT, or audio.',
    },
    'DLG-64': {
      title: 'Mute Notifications',
      description: 'Silence push and alert notifications for this thread.',
    },
    'DLG-65': {
      title: 'Turn Chat into a Project',
      description: 'Propose structured brief terms so both collaborators confirm scope and escrow.',
    },
    'DLG-66': {
      title: 'Message Not Sent',
      description: 'Could not reach the server. Retry or delete this unsent draft.',
    },
    'DLG-29': {
      title: `Block ${peerName}?`,
      description:
        'Blocking stops bidirectional messages and hides online presence. Active escrow milestones remain visible to Support.',
    },
    'DLG-95': {
      title: 'Report This Conversation',
      description: 'Select a reason so our moderation team can inspect the thread.',
    },
    'DLG-98': {
      title: 'Messaging Restricted',
      description:
        'Your messaging permissions are temporarily restricted due to a trust & safety review.',
    },
  };

  const currentMeta = meta[dialogId];

  const handleSubmitHi = () => {
    const trimmed = hiText.trim();
    if (!trimmed) {
      setHiError('Write a brief introductory note.');
      return;
    }
    if (trimmed.length > 300) {
      setHiError('Introduction must be 300 characters or fewer.');
      return;
    }
    const check = scanSafeChatViolation(trimmed, 0);
    if (check.blocked) {
      setHiError(
        'Phone numbers, emails, external links, and payment handles are blocked in message requests.',
      );
      return;
    }
    setHiError(null);
    void onSendMessageRequest?.(trimmed);
  };

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title={currentMeta.title}
      {...(currentMeta.description ? { description: currentMeta.description } : {})}
    >
      <div data-dialog-id={dialogId} className="space-y-4">
        {dialogId === 'DLG-56' ? (
          <>
            <textarea
              rows={3}
              maxLength={300}
              value={hiText}
              onChange={(e) => setHiText(e.target.value)}
              placeholder={`Introduce yourself and your collaboration idea for ${peerName}…`}
              className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] p-3 text-[13px] text-[#14110F] focus:outline-none"
            />
            <div className="flex items-center justify-between text-[11px] font-mono text-[#A39A8F]">
              <span>SafeChat shielded</span>
              <span>{hiText.trim().length} / 300</span>
            </div>
            {hiError ? <p className="text-[12px] font-semibold text-[#D8483C]">{hiError}</p> : null}
            <div className="flex gap-2">
              <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                variant="primary"
                size="sm"
                fullWidth
                loading={busy}
                onClick={handleSubmitHi}
              >
                Send Request
              </AuthButton>
            </div>
          </>
        ) : null}

        {dialogId === 'DLG-57' ? (
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-[14px] bg-[#FFF5DD] text-[#C98A16] grid place-items-center mx-auto font-black text-[18px]">
              !
            </div>
            <div className="flex flex-col gap-2">
              <AuthButton
                variant="primary"
                size="sm"
                fullWidth
                onClick={() => {
                  onClose();
                  onSecondaryRoute?.('/membership');
                }}
              >
                Upgrade to Pro (₹499/mo) →
              </AuthButton>
              <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
                OK
              </AuthButton>
            </div>
          </div>
        ) : null}

        {dialogId === 'DLG-58' ? (
          <div className="space-y-3">
            {blockedSnippet ? (
              <div className="rounded-[12px] border-[1.5px] border-[#D8483C] bg-[#FDECEB] p-3 text-[12.5px] font-semibold text-[#7B1E17]">
                &ldquo;{blockedSnippet}&rdquo;
              </div>
            ) : null}
            <div className="flex gap-2">
              <AuthButton variant="dark" size="sm" fullWidth onClick={onClose}>
                Edit Message
              </AuthButton>
              <AuthButton
                variant="outline"
                size="sm"
                fullWidth
                onClick={() => {
                  onClose();
                  onSecondaryRoute?.('/messages/support');
                }}
              >
                Learn More
              </AuthButton>
            </div>
          </div>
        ) : null}

        {dialogId === 'DLG-59' ? (
          <div className="flex flex-col gap-2">
            <AuthButton
              variant="outline"
              size="sm"
              fullWidth
              loading={busy}
              onClick={() => void onDeclineRequest?.(false)}
            >
              Decline Only
            </AuthButton>
            <AuthButton
              variant="dark"
              size="sm"
              fullWidth
              loading={busy}
              className="!bg-[#D8483C] hover:!bg-[#C03A2E]"
              onClick={() => void onDeclineRequest?.(true)}
            >
              Decline &amp; Block
            </AuthButton>
            <AuthButton variant="ghost" size="sm" fullWidth onClick={onClose}>
              Cancel
            </AuthButton>
          </div>
        ) : null}

        {dialogId === 'DLG-60' ? (
          <div className="flex flex-col gap-2">
            {allowDeleteEveryone ? (
              <AuthButton
                variant="dark"
                size="sm"
                fullWidth
                loading={busy}
                className="!bg-[#D8483C] hover:!bg-[#C03A2E]"
                onClick={() => void onDeleteMessage?.('everyone')}
              >
                Delete for Everyone
              </AuthButton>
            ) : null}
            <AuthButton
              variant="outline"
              size="sm"
              fullWidth
              loading={busy}
              onClick={() => void onDeleteMessage?.('me')}
            >
              Delete for Me
            </AuthButton>
            <AuthButton variant="ghost" size="sm" fullWidth onClick={onClose}>
              Cancel
            </AuthButton>
          </div>
        ) : null}

        {dialogId === 'DLG-61' ? (
          <div className="grid grid-cols-2 gap-2">
            <AuthButton
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onMessageAction?.('reply');
              }}
            >
              <Reply className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reply</span>
            </AuthButton>
            <AuthButton
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onMessageAction?.('copy');
              }}
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy</span>
            </AuthButton>
            <AuthButton
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onMessageAction?.('delete');
              }}
            >
              <Trash2 className="w-3.5 h-3.5 text-[#D8483C]" aria-hidden="true" />
              <span className="text-[#D8483C]">Delete</span>
            </AuthButton>
            <AuthButton
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onMessageAction?.('report');
              }}
            >
              <Flag className="w-3.5 h-3.5 text-[#D8483C]" aria-hidden="true" />
              <span className="text-[#D8483C]">Report</span>
            </AuthButton>
          </div>
        ) : null}

        {dialogId === 'DLG-62' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              {[
                {
                  key: 'MEDIA' as const,
                  label: 'Photos & Images',
                  bg: 'bg-[#FFB6C8]',
                  Icon: ImageIcon,
                },
                { key: 'PDF' as const, label: 'Document', bg: 'bg-[#B6E09B]', Icon: FileText },
                {
                  key: 'PORTFOLIO' as const,
                  label: 'Portfolio Item',
                  bg: 'bg-[#FFD64A]',
                  Icon: Briefcase,
                },
                {
                  key: 'MILESTONE' as const,
                  label: 'Brief Milestone',
                  bg: 'bg-[#FFC9A3]',
                  Icon: Sparkles,
                },
                { key: 'VENUE' as const, label: 'Studio Venue', bg: 'bg-[#C9B6F7]', Icon: MapPin },
              ].map(({ key, label, bg, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectAttachmentCategory?.(key);
                  }}
                  className="rounded-[14px] bg-[#FAF6EF] border border-[#E7E0D5] hover:border-[#14110F] p-2.5 flex flex-col items-center gap-1.5 text-center transition-colors"
                >
                  <span
                    className={`w-10 h-10 rounded-[12px] border-[1.5px] border-[#14110F] grid place-items-center ${bg}`}
                  >
                    <Icon className="w-4 h-4 text-[#14110F]" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-extrabold text-[#14110F] leading-tight">
                    {label}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[11.5px] text-[#6F675E] text-center">
              Share audio or video via an external link such as Drive or YouTube.
            </p>
            <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
              Cancel
            </AuthButton>
          </div>
        ) : null}

        {dialogId === 'DLG-63' ? (
          <div className="space-y-3 text-center">
            <div className="w-11 h-11 rounded-full bg-[#FDECEB] text-[#D8483C] grid place-items-center mx-auto">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <AuthButton variant="primary" size="sm" fullWidth onClick={onClose}>
              OK
            </AuthButton>
          </div>
        ) : null}

        {dialogId === 'DLG-64' ? (
          <div className="space-y-3">
            <div className="space-y-2">
              {(
                [
                  { id: '8h', label: '8 hours' },
                  { id: '1w', label: '1 week' },
                  { id: 'forever', label: 'Until I turn it on' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMuteDuration(opt.id)}
                  className={`w-full rounded-[13px] px-3.5 py-2.5 text-left text-[13px] font-extrabold border flex items-center justify-between ${
                    muteDuration === opt.id
                      ? 'bg-[#FFF8E1] border-[#14110F] text-[#14110F]'
                      : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <BellOff className="w-4 h-4" aria-hidden="true" />
                    {opt.label}
                  </span>
                  {muteDuration === opt.id ? (
                    <CheckCircle2 className="w-4 h-4 text-[#2E9E6B]" aria-hidden="true" />
                  ) : null}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                variant="primary"
                size="sm"
                fullWidth
                loading={busy}
                onClick={() => void onMuteConversation?.(muteDuration)}
              >
                Mute
              </AuthButton>
            </div>
          </div>
        ) : null}

        {dialogId === 'DLG-65' ? (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="dlg65-title"
                className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1"
              >
                Project Title
              </label>
              <input
                id="dlg65-title"
                type="text"
                value={briefTitle}
                onChange={(e) => setBriefTitle(e.target.value)}
                placeholder="e.g. 2x 4K Instagram Reels + 3 Stories"
                className="w-full h-10 rounded-[12px] border-[1.5px] border-[#E7E0D5] px-3 text-[13px] font-bold text-[#14110F]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="dlg65-budget"
                  className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1"
                >
                  Budget (₹ INR)
                </label>
                <input
                  id="dlg65-budget"
                  type="text"
                  inputMode="numeric"
                  value={briefBudget}
                  onChange={(e) => setBriefBudget(e.target.value.replace(/\D/g, ''))}
                  className="w-full h-10 rounded-[12px] border-[1.5px] border-[#E7E0D5] px-3 text-[13px] font-bold text-[#14110F]"
                />
              </div>
              <div>
                <label
                  htmlFor="dlg65-deadline"
                  className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1"
                >
                  Target Deadline
                </label>
                <input
                  id="dlg65-deadline"
                  type="date"
                  value={briefDeadline}
                  onChange={(e) => setBriefDeadline(e.target.value)}
                  className="w-full h-10 rounded-[12px] border-[1.5px] border-[#E7E0D5] px-3 text-[13px] font-bold text-[#14110F]"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                variant="primary"
                size="sm"
                fullWidth
                loading={busy}
                disabled={!briefTitle.trim()}
                onClick={() =>
                  void onTurnIntoProject?.({
                    title: briefTitle.trim(),
                    budgetInr: Math.max(1, Number(briefBudget) || 15000),
                    deadline: briefDeadline || 'Flexible',
                  })
                }
              >
                Send to Other Person
              </AuthButton>
            </div>
          </div>
        ) : null}

        {dialogId === 'DLG-29' ? (
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-full bg-[#FDECEB] text-[#D8483C] grid place-items-center mx-auto">
              <Ban className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex gap-2">
              <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
                Keep Thread Open
              </AuthButton>
              <AuthButton
                variant="dark"
                size="sm"
                fullWidth
                loading={busy}
                className="!bg-[#D8483C] hover:!bg-[#C03A2E]"
                onClick={() => void onBlockUser?.()}
              >
                Confirm Block
              </AuthButton>
            </div>
          </div>
        ) : null}

        {dialogId === 'DLG-95' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {REPORT_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setReportChip(chip)}
                  className={`px-3 py-1 rounded-full text-[11.5px] font-bold ${
                    reportChip === chip ? 'bg-[#14110F] text-white' : 'bg-[#F2ECE1] text-[#14110F]'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              maxLength={500}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional details to help moderators review…"
              className="w-full rounded-[12px] border border-[#E7E0D5] p-3 text-[12.5px] text-[#14110F]"
            />
            <label className="flex items-center gap-2 text-[12px] font-bold text-[#14110F] cursor-pointer">
              <input
                type="checkbox"
                checked={reportAlsoBlock}
                onChange={(e) => setReportAlsoBlock(e.target.checked)}
                className="rounded border-[#14110F]"
              />
              <span>Also block {peerName}</span>
            </label>
            <div className="flex gap-2">
              <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                variant="dark"
                size="sm"
                fullWidth
                loading={busy}
                className="!bg-[#D8483C] hover:!bg-[#C03A2E]"
                onClick={() =>
                  void onReportConversation?.({
                    reason: reportChip,
                    details: reportDetails.trim(),
                    alsoBlock: reportAlsoBlock,
                  })
                }
              >
                Submit Report
              </AuthButton>
            </div>
          </div>
        ) : null}

        {dialogId === 'DLG-98' ? (
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-full bg-[#FFF5DD] text-[#C98A16] grid place-items-center mx-auto">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex gap-2">
              <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
                OK
              </AuthButton>
              <AuthButton
                variant="primary"
                size="sm"
                fullWidth
                onClick={() => {
                  onClose();
                  onSecondaryRoute?.('/messages/support');
                }}
              >
                Appeal via Support
              </AuthButton>
            </div>
          </div>
        ) : null}
      </div>
    </ProfileModal>
  );
}

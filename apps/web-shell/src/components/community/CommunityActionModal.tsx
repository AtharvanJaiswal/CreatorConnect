'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle2,
  MapPin,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import type {
  CityHub,
  CommunityDialogId,
  EventRsvpGuestChoice,
  UiCommunityPostType,
} from '../../types/community';
import { computeRsvpGuestCount, MAX_FOLLOWED_HUBS } from '../../lib/community-utils';

export interface CommunityActionModalProps {
  isOpen: boolean;
  dialogId: CommunityDialogId;
  busy?: boolean | undefined;
  selectedPostType?: UiCommunityPostType | undefined;
  hiddenRuleBroken?: string | undefined;
  targetCity?: string | undefined;
  availableHubs?: readonly CityHub[] | undefined;
  followedCitiesCount?: number | undefined;
  eventTitle?: string | undefined;
  eventWhenText?: string | undefined;
  isAlreadyGoing?: boolean | undefined;
  initialGuestChoice?: EventRsvpGuestChoice | undefined;
  initialDietaryNote?: string | undefined;
  opportunityTitle?: string | undefined;
  brandWeeklyCount?: number | undefined;
  brandWeeklyLimit?: number | undefined;
  adminTargetTitle?: string | undefined;
  onClose: () => void;
  onSelectPostType?: ((type: UiCommunityPostType) => void) | undefined;
  onConfirmDiscard?: (() => void) | undefined;
  onConfirmDeletePost?: (() => Promise<void> | void) | undefined;
  onSubmitAppeal?: ((note: string) => Promise<void> | void) | undefined;
  onFollowHubFromModal?: ((city: string) => Promise<void> | void) | undefined;
  onNavigateHubs?: (() => void) | undefined;
  onConfirmRsvp?:
    | ((payload: {
        status: 'CONFIRMED' | 'CANCELLED';
        guestChoice: EventRsvpGuestChoice;
        guestCount: number;
        dietaryNote: string;
        reminderEnabled: boolean;
      }) => Promise<void> | void)
    | undefined;
  onConfirmConvertAssignment?:
    ((payload: { budgetInr: number; deadlineIso: string }) => Promise<void> | void) | undefined;
  onAgreeCommunityRules?: (() => void) | undefined;
  onConfirmAdminModerate?:
    | ((payload: { action: 'HIDE' | 'UNHIDE' | 'DELETE'; reason: string }) => Promise<void> | void)
    | undefined;
}

const POST_TYPE_OPTIONS: Array<{
  type: UiCommunityPostType;
  label: string;
  desc: string;
}> = [
  {
    type: 'DISCUSSION',
    label: 'Discussion',
    desc: 'Open creative topic, gear tip, or studio review.',
  },
  {
    type: 'QUESTION',
    label: 'Question',
    desc: 'Ask city peers for rates, crews, or production help.',
  },
  {
    type: 'OPPORTUNITY',
    label: 'Opportunity',
    desc: 'Share a paid local gig, shoot crew need, or call.',
  },
  { type: 'EVENT', label: 'Event', desc: 'Announce a city mixer, workshop, or screening.' },
  { type: 'INTRO', label: 'Intro', desc: 'Introduce yourself and what collaborations you want.' },
];

export function CommunityActionModal({
  isOpen,
  dialogId,
  busy = false,
  selectedPostType = 'DISCUSSION',
  hiddenRuleBroken = 'Spam or off-platform solicitation',
  targetCity = 'Delhi',
  availableHubs = [],
  followedCitiesCount = 0,
  eventTitle = 'City Creator Mixer',
  eventWhenText = 'Upcoming event',
  isAlreadyGoing = false,
  initialGuestChoice = 'just_me',
  initialDietaryNote = '',
  opportunityTitle = 'Local Opportunity Post',
  brandWeeklyCount = 2,
  brandWeeklyLimit = 2,
  adminTargetTitle = 'Reported Community Post',
  onClose,
  onSelectPostType,
  onConfirmDiscard,
  onConfirmDeletePost,
  onSubmitAppeal,
  onFollowHubFromModal,
  onNavigateHubs,
  onConfirmRsvp,
  onConfirmConvertAssignment,
  onAgreeCommunityRules,
  onConfirmAdminModerate,
}: CommunityActionModalProps) {
  const [pickedType, setPickedType] = useState<UiCommunityPostType>(selectedPostType);
  const [appealNote, setAppealNote] = useState('');
  const [hubQuery, setHubQuery] = useState('');
  const [guestChoice, setGuestChoice] = useState<EventRsvpGuestChoice>(initialGuestChoice);
  const [dietaryNote, setDietaryNote] = useState(initialDietaryNote);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [convertBudget, setConvertBudget] = useState('15000');
  const [convertDeadline, setConvertDeadline] = useState(() =>
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );
  const [rulesChecked, setRulesChecked] = useState(false);
  const [adminAction, setAdminAction] = useState<'HIDE' | 'UNHIDE' | 'DELETE'>('HIDE');
  const [adminReason, setAdminReason] = useState('');

  const meta: Record<CommunityDialogId, { title: string; description?: string }> = {
    'DLG-67': {
      title: 'Choose Post Type',
      description: 'Pick the format that best matches what you are sharing with your city hub.',
    },
    'DLG-68': {
      title: 'Discard Post Draft?',
      description: 'Your unsaved title, text, and tags will be lost if you leave now.',
    },
    'DLG-69': {
      title: 'Delete Your Post?',
      description: 'This removes your post and its thread from public city feeds.',
    },
    'DLG-70': {
      title: 'Post Hidden by Moderation',
      description: `A city moderator hid this post (${hiddenRuleBroken}). You can submit an appeal below.`,
    },
    'DLG-71': {
      title:
        followedCitiesCount >= MAX_FOLLOWED_HUBS
          ? `Hub Follow Limit Reached (${followedCitiesCount} of ${MAX_FOLLOWED_HUBS})`
          : 'Follow a City Hub',
      description:
        followedCitiesCount >= MAX_FOLLOWED_HUBS
          ? `Unfollow an existing hub to make room for ${targetCity}.`
          : `Search Indian creative city hubs (up to ${MAX_FOLLOWED_HUBS} hubs).`,
    },
    'DLG-72': {
      title: 'Event RSVP & Guest Sheet',
      description: `${eventTitle} · ${eventWhenText}`,
    },
    'DLG-73': {
      title: 'Convert to Public Assignment?',
      description:
        'Turns your opportunity post into an official CreatorConnect assignment using the same title and brief.',
    },
    'DLG-74': {
      title: 'Weekly Brand Promotion Limit Reached',
      description: `Brand accounts can publish up to ${brandWeeklyLimit} promotional posts per week (${brandWeeklyCount}/${brandWeeklyLimit} used).`,
    },
    'DLG-75': {
      title: 'Community Guidelines',
      description:
        'Before posting in a regional hub, please agree to uphold fair pay, zero spam, and respectful craft.',
    },
    'DLG-A7': {
      title: 'Community Moderation Decision',
      description: `Choose moderation action and log mandatory reason for "${adminTargetTitle}".`,
    },
  };

  const currentMeta = meta[dialogId];
  const filteredHubs = availableHubs.filter((h) => {
    const q = hubQuery.trim().toLowerCase();
    if (!q) return true;
    return h.city.toLowerCase().includes(q) || h.name.toLowerCase().includes(q);
  });

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title={currentMeta.title}
      {...(currentMeta.description ? { description: currentMeta.description } : {})}
    >
      <div data-dialog-id={dialogId} className="space-y-4">
        {dialogId === 'DLG-67' ? (
          <>
            <div className="space-y-2">
              {POST_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => setPickedType(opt.type)}
                  className={`w-full text-left rounded-[14px] border-[1.5px] p-3 transition-colors ${
                    pickedType === opt.type
                      ? 'bg-[#FFFDF4] border-[#14110F]'
                      : 'bg-[#FAF6EF] border-[#E7E0D5] hover:border-[#14110F]/40'
                  }`}
                >
                  <div className="text-[13px] font-black text-[#14110F]">{opt.label}</div>
                  <div className="text-[11.5px] text-[#6F675E] mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  onSelectPostType?.(pickedType);
                  onClose();
                }}
              >
                Select
              </AuthButton>
            </div>
          </>
        ) : null}

        {dialogId === 'DLG-68' ? (
          <div className="flex justify-end gap-2">
            <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
              Keep
            </AuthButton>
            <AuthButton
              type="button"
              size="sm"
              className="bg-[#D8483C] text-white border-[#D8483C]"
              onClick={() => onConfirmDiscard?.()}
            >
              Discard
            </AuthButton>
          </div>
        ) : null}

        {dialogId === 'DLG-69' ? (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#D8483C]">
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>This cannot be undone.</span>
            </span>
            <div className="flex gap-2">
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                type="button"
                size="sm"
                loading={busy}
                className="bg-[#D8483C] text-white border-[#D8483C]"
                onClick={() => void onConfirmDeletePost?.()}
              >
                Delete
              </AuthButton>
            </div>
          </div>
        ) : null}

        {dialogId === 'DLG-70' ? (
          <>
            <div className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] p-3 text-[12px] font-semibold text-[#D8483C]">
              Rule cited: <strong>{hiddenRuleBroken}</strong>
            </div>
            <div>
              <label
                htmlFor="community-appeal-note"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                Appeal Note (Optional if closing)
              </label>
              <textarea
                id="community-appeal-note"
                rows={3}
                value={appealNote}
                onChange={(e) => setAppealNote(e.target.value)}
                placeholder="Explain why your post follows city community rules..."
                className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[12.5px] text-[#14110F]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Close
              </AuthButton>
              <AuthButton
                type="button"
                variant="primary"
                size="sm"
                loading={busy}
                disabled={appealNote.trim().length < 10}
                onClick={() => void onSubmitAppeal?.(appealNote.trim())}
              >
                Appeal
              </AuthButton>
            </div>
          </>
        ) : null}

        {dialogId === 'DLG-71' ? (
          <>
            {followedCitiesCount >= MAX_FOLLOWED_HUBS ? (
              <div className="rounded-[14px] border border-[#EED096] bg-[#FFF5DD] p-3 text-[12px] text-[#6E5118] flex items-start gap-2">
                <AlertTriangle
                  className="w-4 h-4 shrink-0 mt-0.5 text-[#C98A16]"
                  aria-hidden="true"
                />
                <span>
                  You already follow {followedCitiesCount} of {MAX_FOLLOWED_HUBS} city hubs. Manage
                  your followed hubs to replace one with <strong>{targetCity}</strong>.
                </span>
              </div>
            ) : (
              <div>
                <label htmlFor="hub-picker-search" className="sr-only">
                  Search city hubs
                </label>
                <div className="relative mb-2.5">
                  <Search
                    className="w-3.5 h-3.5 text-[#A39A8F] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="hub-picker-search"
                    type="search"
                    value={hubQuery}
                    onChange={(e) => setHubQuery(e.target.value)}
                    placeholder="Search city hubs..."
                    className="w-full pl-9 pr-3 py-2 rounded-full border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] text-[12.5px] text-[#14110F]"
                  />
                </div>
                <div className="max-h-52 overflow-y-auto space-y-1.5">
                  {filteredHubs.map((h) => (
                    <div
                      key={h.slug}
                      className="flex items-center justify-between gap-2 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#14110F]">
                        <MapPin className="w-3.5 h-3.5 text-[#C98A16]" aria-hidden="true" />
                        <span>{h.name}</span>
                      </span>
                      {h.isFollowing ? (
                        <span className="text-[11px] font-extrabold text-[#2E9E6B]">Following</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onFollowHubFromModal?.(h.city)}
                          className="px-3 py-1 rounded-full bg-[#FFD64A] border border-[#14110F] text-[11px] font-extrabold text-[#14110F]"
                        >
                          Follow
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              {onNavigateHubs ? (
                <AuthButton
                  type="button"
                  variant="dark"
                  size="sm"
                  onClick={() => {
                    onNavigateHubs();
                    onClose();
                  }}
                >
                  Manage All Hubs
                </AuthButton>
              ) : null}
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Close
              </AuthButton>
            </div>
          </>
        ) : null}

        {dialogId === 'DLG-72' ? (
          <>
            <div>
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5">
                Guest Count
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['just_me', '+1', '+2'] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setGuestChoice(choice)}
                    className={`h-9 rounded-full border-[1.5px] text-[12px] font-extrabold transition-colors ${
                      guestChoice === choice
                        ? 'bg-[#14110F] border-[#14110F] text-white'
                        : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#14110F]'
                    }`}
                  >
                    {choice === 'just_me' ? 'Just Me' : choice}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="rsvp-dietary-note"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                Dietary Note (Optional · saved locally)
              </label>
              <input
                id="rsvp-dietary-note"
                type="text"
                maxLength={120}
                value={dietaryNote}
                onChange={(e) => setDietaryNote(e.target.value)}
                placeholder="e.g., Vegetarian, dairy-free"
                className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 text-[12.5px] text-[#14110F]"
              />
            </div>

            <label className="flex items-center gap-2 text-[12px] font-bold text-[#14110F]">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="accent-[#14110F]"
              />
              <span>Save reminder preference for this meetup</span>
            </label>

            <div className="flex justify-between gap-2 pt-1">
              {isAlreadyGoing ? (
                <AuthButton
                  type="button"
                  size="sm"
                  loading={busy}
                  className="bg-[#FDECEB] text-[#D8483C] border-[#F2BCB8]"
                  onClick={() =>
                    void onConfirmRsvp?.({
                      status: 'CANCELLED',
                      guestChoice,
                      guestCount: computeRsvpGuestCount(guestChoice),
                      dietaryNote,
                      reminderEnabled,
                    })
                  }
                >
                  Cancel RSVP
                </AuthButton>
              ) : (
                <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                  Close
                </AuthButton>
              )}

              <AuthButton
                type="button"
                variant="primary"
                size="sm"
                loading={busy}
                onClick={() =>
                  void onConfirmRsvp?.({
                    status: 'CONFIRMED',
                    guestChoice,
                    guestCount: computeRsvpGuestCount(guestChoice),
                    dietaryNote,
                    reminderEnabled,
                  })
                }
              >
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Confirm Going</span>
              </AuthButton>
            </div>
          </>
        ) : null}

        {dialogId === 'DLG-73' ? (
          <>
            <div className="rounded-[14px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[12.5px] text-[#14110F]">
              <div className="font-black inline-flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-[#C98A16]" aria-hidden="true" />
                <span>{opportunityTitle}</span>
              </div>
              <p className="text-[11.5px] text-[#6F675E] mt-1">
                Creates a live CreatorConnect assignment so creators can submit proposals cleanly.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="convert-budget-inr"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
                >
                  Budget (INR)
                </label>
                <input
                  id="convert-budget-inr"
                  type="number"
                  min={500}
                  value={convertBudget}
                  onChange={(e) => setConvertBudget(e.target.value)}
                  className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 text-[12.5px] text-[#14110F]"
                />
              </div>
              <div>
                <label
                  htmlFor="convert-deadline-date"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
                >
                  Deadline
                </label>
                <input
                  id="convert-deadline-date"
                  type="date"
                  value={convertDeadline}
                  onChange={(e) => setConvertDeadline(e.target.value)}
                  className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 text-[12.5px] text-[#14110F]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                type="button"
                variant="primary"
                size="sm"
                loading={busy}
                onClick={() =>
                  void onConfirmConvertAssignment?.({
                    budgetInr: Math.max(500, Number(convertBudget) || 15000),
                    deadlineIso: new Date(`${convertDeadline}T18:00:00Z`).toISOString(),
                  })
                }
              >
                Convert
              </AuthButton>
            </div>
          </>
        ) : null}

        {dialogId === 'DLG-74' ? (
          <div className="space-y-3">
            <div className="rounded-[14px] border border-[#EED096] bg-[#FFF5DD] p-3 text-[12px] text-[#6E5118]">
              This limit protects regional creator feeds from commercial flooding. Your next weekly
              slot opens automatically after 7 days.
            </div>
            <div className="flex justify-end">
              <AuthButton type="button" variant="primary" size="sm" onClick={onClose}>
                OK
              </AuthButton>
            </div>
          </div>
        ) : null}

        {dialogId === 'DLG-75' ? (
          <>
            <ul className="space-y-2 text-[12.5px] text-[#14110F]">
              <li className="rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5] p-2.5">
                <strong>1. Fair Pay (₹ budgets):</strong> State clear payment ranges on
                opportunities; no unpaid speculative contests.
              </li>
              <li className="rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5] p-2.5">
                <strong>2. Zero Spam:</strong> No cold promotional blasting or deceptive schemes.
              </li>
              <li className="rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5] p-2.5">
                <strong>3. Respectful Craft:</strong> Give constructive feedback and respect creator
                credits.
              </li>
            </ul>
            <p className="text-[11px] text-[#6F675E]">
              Saved locally until{' '}
              <code className="font-mono text-[10.5px] bg-[#F2ECE1] px-1 rounded">
                rules_accepted_at
              </code>{' '}
              ships on the backend.
            </p>
            <label className="flex items-center gap-2 text-[12.5px] font-bold text-[#14110F]">
              <input
                type="checkbox"
                checked={rulesChecked}
                onChange={(e) => setRulesChecked(e.target.checked)}
                className="accent-[#14110F]"
              />
              <span>I agree to uphold the CreatorConnect Community Guidelines.</span>
            </label>
            <div className="flex justify-end gap-2">
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                type="button"
                variant="primary"
                size="sm"
                disabled={!rulesChecked}
                onClick={() => {
                  onAgreeCommunityRules?.();
                  onClose();
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>I Agree &amp; Continue</span>
              </AuthButton>
            </div>
          </>
        ) : null}

        {dialogId === 'DLG-A7' ? (
          <>
            <div>
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5">
                Moderation Action
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['HIDE', 'UNHIDE', 'DELETE'] as const).map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setAdminAction(act)}
                    className={`h-9 rounded-full border-[1.5px] text-[12px] font-extrabold ${
                      adminAction === act
                        ? 'bg-[#14110F] border-[#14110F] text-[#FFD64A]'
                        : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#14110F]'
                    }`}
                  >
                    {act === 'HIDE' ? 'Hide' : act === 'UNHIDE' ? 'Restore' : 'Delete'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label
                htmlFor="admin-moderation-reason"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                Audit Reason (Required)
              </label>
              <textarea
                id="admin-moderation-reason"
                rows={3}
                value={adminReason}
                onChange={(e) => setAdminReason(e.target.value)}
                placeholder="Document specific policy violation or restore rationale..."
                className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[12.5px] text-[#14110F]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                type="button"
                variant="dark"
                size="sm"
                loading={busy}
                disabled={adminReason.trim().length < 3}
                onClick={() =>
                  void onConfirmAdminModerate?.({
                    action: adminAction,
                    reason: adminReason.trim(),
                  })
                }
              >
                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Confirm Action</span>
              </AuthButton>
            </div>
          </>
        ) : null}
      </div>
    </ProfileModal>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import { AlertOctagon, AlertTriangle, Ban, Mail, Tag, UserPlus } from 'lucide-react';
import { AdminModal } from '../ui/AdminModal';
import { AdminButton } from '../ui/AdminButton';
import { AdminInput, AdminSelect } from '../ui/AdminInput';
import { apiClient } from '../../../lib/api-client';
import { parseAdminApiError } from '../../../lib/admin-error';
import { validateBanConfirmation } from './user-ui-helpers';

const SUSPENSION_REASONS = [
  'Spam',
  'Harassment',
  'Fake Account',
  'Verification Fraud',
  'Payment Fraud',
  'Repeated Policy Violations',
  'Under Investigation',
  'Other',
];

const DURATION_OPTIONS: Array<{ label: string; days: number | null; indefinite?: boolean }> = [
  { label: '1 day', days: 1 },
  { label: '3 days', days: 3 },
  { label: '7 days', days: 7 },
  { label: '14 days', days: 14 },
  { label: '30 days', days: 30 },
  { label: 'Indefinite', days: null, indefinite: true },
];

export interface TargetUserSummary {
  id: string;
  displayName: string;
  handle: string;
  email: string;
}

/* ── ADM-15: Suspend User Modal (Single or Bulk) ── */
export function SuspendUserModal({
  isOpen,
  onClose,
  targetUser,
  bulkUserIds,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  targetUser?: TargetUserSummary | null;
  bulkUserIds?: string[];
  onSuccess: (message: string) => void;
}) {
  const isBulk = Boolean(bulkUserIds && bulkUserIds.length > 0 && !targetUser);
  const [reason, setReason] = useState(SUSPENSION_REASONS[0]!);
  const [notes, setNotes] = useState('');
  const [selectedDurationIdx, setSelectedDurationIdx] = useState(2); // 7 days default
  const [notifyUser, setNotifyUser] = useState(true);
  const [confirmUsername, setConfirmUsername] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason(SUSPENSION_REASONS[0]!);
      setNotes('');
      setSelectedDurationIdx(2);
      setNotifyUser(true);
      setConfirmUsername('');
      setError(null);
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    const durationChoice = DURATION_OPTIONS[selectedDurationIdx] ?? DURATION_OPTIONS[2]!;
    if (!isBulk && targetUser) {
      const candidate = confirmUsername.trim().toLowerCase();
      const expected = [
        targetUser.handle.toLowerCase(),
        targetUser.handle.replace(/^@/, '').toLowerCase(),
        targetUser.email.toLowerCase(),
        targetUser.displayName.toLowerCase(),
      ];
      if (!candidate || !expected.includes(candidate)) {
        setError(`Confirm by typing "${targetUser.handle}" or user email.`);
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);
    try {
      if (isBulk && bulkUserIds) {
        const res = await apiClient.post<{ processed: number }>('/api/v1/admin/users/bulk', {
          userIds: bulkUserIds,
          action: 'SUSPEND',
          reason: notes.trim() ? `${reason}: ${notes.trim()}` : reason,
          durationDays: durationChoice.days,
        });
        onClose();
        onSuccess(`Suspended ${res.processed} selected account(s)`);
      } else if (targetUser) {
        await apiClient.post(`/api/v1/admin/users/${targetUser.id}/suspend`, {
          reason,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          durationDays: durationChoice.days,
          indefinite: Boolean(durationChoice.indefinite),
          notifyUser,
          confirmUsername: confirmUsername.trim(),
        });
        onClose();
        onSuccess(`${targetUser.displayName} suspended successfully`);
      }
    } catch (err) {
      setError(parseAdminApiError(err, 'Failed to suspend user account.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title="Suspend User (ADM-15)"
      subtitle={
        isBulk
          ? `Applying suspension across ${bulkUserIds?.length ?? 0} selected user accounts`
          : targetUser
            ? `${targetUser.displayName} (${targetUser.handle})`
            : undefined
      }
      footer={
        <>
          <AdminButton variant="outline" size="sm" onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton variant="danger" size="sm" loading={isSubmitting} onClick={handleConfirm}>
            Suspend Account{isBulk ? 's' : ''}
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FBE9E7] border border-[#F6C4C0] text-xs font-semibold text-[#D8483C]"
          >
            {error}
          </div>
        )}

        <div className="p-3.5 rounded-2xl bg-[#FBE9E7] border border-[#F6C4C0] flex items-start gap-2.5 text-xs text-[#C4362A]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            Suspending{' '}
            <strong>
              {isBulk ? `${bulkUserIds?.length ?? 0} selected accounts` : targetUser?.displayName}
            </strong>{' '}
            will block access immediately. They will see a suspension notice and cannot sign in or
            apply to briefs.
          </p>
        </div>

        <AdminSelect
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          options={SUSPENSION_REASONS.map((r) => ({ value: r, label: r }))}
        />

        <div>
          <label
            htmlFor="suspend-notes"
            className="block text-xs font-semibold text-[#14110F] mb-1.5"
          >
            Additional Notes
          </label>
          <textarea
            id="suspend-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional context for internal audit records..."
            className="w-full rounded-2xl bg-white border border-[#E7E0D5] p-3 text-sm text-[#14110F] focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
          />
        </div>

        <fieldset>
          <legend className="block text-xs font-semibold text-[#14110F] mb-2">Duration</legend>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {DURATION_OPTIONS.map((opt, idx) => {
              const selected = idx === selectedDurationIdx;
              return (
                <label
                  key={opt.label}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    selected
                      ? 'border-[#14110F] bg-[#FFF8D6] text-[#14110F]'
                      : 'border-[#E7E0D5] bg-white text-[#6F675E] hover:bg-[#FAF6EF]'
                  }`}
                >
                  <input
                    type="radio"
                    name="suspend-duration"
                    checked={selected}
                    onChange={() => setSelectedDurationIdx(idx)}
                    className="accent-[#14110F]"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="flex items-center justify-between py-2 px-3 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5]">
          <div>
            <div className="text-xs font-bold text-[#14110F]">Notify user</div>
            <div className="text-[11px] text-[#6F675E]">
              Send in-app notification with suspension reason
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={notifyUser}
              onChange={(e) => setNotifyUser(e.target.checked)}
              aria-label="Notify user about suspension"
              className="sr-only peer"
            />
            <span className="w-10 h-6 bg-[#D8D1C6] rounded-full peer peer-checked:bg-[#2E9E6B] transition-colors after:content-[''] after:absolute after:top-1 after:left-1 after:w-4 after:h-4 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-4" />
          </label>
        </div>

        {!isBulk && targetUser && (
          <AdminInput
            label={`Confirm by typing username (${targetUser.handle})`}
            value={confirmUsername}
            onChange={(e) => setConfirmUsername(e.target.value)}
            placeholder={targetUser.handle}
          />
        )}
      </div>
    </AdminModal>
  );
}

/* ── Lift Suspension / Reactivate Modal ── */
export function ReactivateUserModal({
  isOpen,
  onClose,
  targetUser,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  targetUser: TargetUserSummary | null;
  onSuccess: (message: string) => void;
}) {
  const [reason, setReason] = useState('Restriction lifted following administrative review.');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('Restriction lifted following administrative review.');
      setError(null);
    }
  }, [isOpen]);

  const handleConfirm = async () => {
    if (!targetUser) return;
    if (reason.trim().length < 3) {
      setError('Audit reason must be at least 3 characters.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await apiClient.post(`/api/v1/admin/users/${targetUser.id}/reactivate`, {
        reason: reason.trim(),
      });
      onClose();
      onSuccess(`Suspension lifted for ${targetUser.displayName}`);
    } catch (err) {
      setError(parseAdminApiError(err, 'Failed to reactivate user.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title="Lift Suspension / Reactivate Account"
      subtitle={targetUser ? `${targetUser.displayName} (${targetUser.handle})` : undefined}
      footer={
        <>
          <AdminButton variant="outline" size="sm" onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton variant="primary" size="sm" loading={isSubmitting} onClick={handleConfirm}>
            Lift Suspension
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FBE9E7] border border-[#F6C4C0] text-xs font-semibold text-[#D8483C]"
          >
            {error}
          </div>
        )}
        <p className="text-xs text-[#6F675E] leading-relaxed">
          Restores active platform access, discovery visibility, and authentication sessions.
          Recorded immutably in the platform audit log.
        </p>
        <div>
          <label
            htmlFor="reactivate-reason"
            className="block text-xs font-semibold text-[#14110F] mb-1.5"
          >
            Justification Reason <span className="text-[#D8483C]">*</span>
          </label>
          <textarea
            id="reactivate-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-2xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
          />
        </div>
      </div>
    </AdminModal>
  );
}

/* ── ADM-16: Permanent Ban Modal ── */
export function BanUserModal({
  isOpen,
  onClose,
  targetUser,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  targetUser: TargetUserSummary | null;
  onSuccess: (message: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setConfirmPhrase('');
      setError(null);
    }
  }, [isOpen]);

  const handleBan = async () => {
    if (!targetUser) return;
    const validationErr = validateBanConfirmation(
      reason,
      confirmPhrase,
      targetUser.displayName,
      targetUser.email,
    );
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await apiClient.post(`/api/v1/admin/users/${targetUser.id}/ban`, {
        reason: reason.trim(),
        confirmPhrase: confirmPhrase.trim(),
      });
      onClose();
      onSuccess(`Permanent ban applied to ${targetUser.displayName}`);
    } catch (err) {
      setError(parseAdminApiError(err, 'Permanent ban request failed.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      titleVariant="danger"
      title="Permanent Ban"
      subtitle={targetUser ? `${targetUser.displayName} (${targetUser.handle})` : undefined}
      footer={
        <>
          <AdminButton variant="outline" size="sm" onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton
            variant="danger"
            size="sm"
            loading={isSubmitting}
            icon={<Ban className="w-3.5 h-3.5" />}
            onClick={handleBan}
          >
            Execute Permanent Ban
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FBE9E7] border border-[#F6C4C0] text-xs font-semibold text-[#D8483C]"
          >
            {error}
          </div>
        )}

        <div className="p-3.5 rounded-2xl bg-[#FBE9E7] border border-[#F6C4C0] flex items-start gap-2.5 text-xs text-[#C4362A]">
          <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>This action is permanent and irreversible.</strong> Banning{' '}
            <strong>{targetUser?.displayName}</strong> revokes all active access and marks the
            account on the permanent moderation blocklist.
          </div>
        </div>

        <div>
          <label htmlFor="ban-reason" className="block text-xs font-semibold text-[#14110F] mb-1.5">
            Reason for permanent ban (required, min. 20 chars)
          </label>
          <textarea
            id="ban-reason"
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Describe the verified policy violation or fraud evidence in detail..."
            className="w-full rounded-2xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#D8483C]"
          />
          <p className="text-[11px] text-[#6F675E] mt-1">
            {reason.trim().length} / 20 minimum characters
          </p>
        </div>

        <AdminInput
          label={`Confirm by typing: BAN ${targetUser?.displayName || ''}`}
          value={confirmPhrase}
          onChange={(e) => setConfirmPhrase(e.target.value)}
          placeholder={`BAN ${targetUser?.displayName || ''}`}
        />
      </div>
    </AdminModal>
  );
}

/* ── Invite Platform User Modal (+ Add User) ── */
export function InviteUserModal({
  isOpen,
  onClose,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('CREATOR');
  const [phone, setPhone] = useState('');
  const [cityState, setCityState] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFullName('');
      setEmail('');
      setRole('CREATOR');
      setPhone('');
      setCityState('');
      setError(null);
    }
  }, [isOpen]);

  const handleInvite = async () => {
    if (fullName.trim().length < 2 || !email.includes('@')) {
      setError('Full name and a valid email address are required.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await apiClient.post('/api/v1/admin/users', {
        fullName: fullName.trim(),
        email: email.trim(),
        role,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(cityState.trim() ? { cityState: cityState.trim() } : {}),
      });
      onClose();
      onSuccess(`User invitation created for ${email.trim()}`);
    } catch (err) {
      setError(parseAdminApiError(err, 'Failed to invite platform user.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title="Invite Platform User"
      subtitle="Creates an active platform user profile and assigns their initial role"
      footer={
        <>
          <AdminButton variant="outline" size="sm" onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton
            variant="dark"
            size="sm"
            loading={isSubmitting}
            icon={<UserPlus className="w-3.5 h-3.5" />}
            onClick={handleInvite}
          >
            Send Invite
          </AdminButton>
        </>
      }
    >
      <div className="space-y-3.5">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FBE9E7] border border-[#F6C4C0] text-xs font-semibold text-[#D8483C]"
          >
            {error}
          </div>
        )}
        <AdminInput
          label="Full Name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. Ananya Iyer"
          autoComplete="name"
          required
        />
        <AdminInput
          label="Email Address"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="user@creatorconnect.in"
          autoComplete="email"
          required
        />
        <AdminSelect
          label="Initial Role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          options={[
            { value: 'CREATOR', label: 'Creator / Influencer' },
            { value: 'PROFESSIONAL', label: 'Production Professional' },
            { value: 'BRAND', label: 'Brand / Company' },
            { value: 'PODCASTER', label: 'Podcaster' },
          ]}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <AdminInput
            label="Phone (Optional)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98201 00000"
            autoComplete="tel"
          />
          <AdminInput
            label="City, State (Optional)"
            value={cityState}
            onChange={(e) => setCityState(e.target.value)}
            placeholder="Mumbai, MH"
          />
        </div>
      </div>
    </AdminModal>
  );
}

/* ── Send Admin Direct Message Modal (Single or Bulk) ── */
export function DirectMessageModal({
  isOpen,
  onClose,
  targetUser,
  bulkUserIds,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  targetUser?: TargetUserSummary | null;
  bulkUserIds?: string[];
  onSuccess: (message: string) => void;
}) {
  const isBulk = Boolean(bulkUserIds && bulkUserIds.length > 0 && !targetUser);
  const [subject, setSubject] = useState('Official notice from CreatorConnect Operations');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSubject('Official notice from CreatorConnect Operations');
      setMessage('');
      setError(null);
    }
  }, [isOpen]);

  const handleSend = async () => {
    if (subject.trim().length < 2 || message.trim().length < 5) {
      setError('Subject and message body (min 5 chars) are required.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      if (isBulk && bulkUserIds) {
        const res = await apiClient.post<{ processed: number }>('/api/v1/admin/users/bulk', {
          userIds: bulkUserIds,
          action: 'NOTIFY',
          subject: subject.trim(),
          message: message.trim(),
        });
        onClose();
        onSuccess(`Delivered notification to ${res.processed} selected user(s)`);
      } else if (targetUser) {
        await apiClient.post(`/api/v1/admin/users/${targetUser.id}/message`, {
          subject: subject.trim(),
          message: message.trim(),
        });
        onClose();
        onSuccess(`Message delivered to ${targetUser.displayName}`);
      }
    } catch (err) {
      setError(parseAdminApiError(err, 'Failed to deliver administrative message.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title="Send Admin Direct Message"
      subtitle={
        isBulk
          ? `Broadcasting notification to ${bulkUserIds?.length ?? 0} selected user(s)`
          : targetUser
            ? `Recipient: ${targetUser.displayName} (${targetUser.email})`
            : undefined
      }
      footer={
        <>
          <AdminButton variant="outline" size="sm" onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton
            variant="dark"
            size="sm"
            loading={isSubmitting}
            icon={<Mail className="w-3.5 h-3.5" />}
            onClick={handleSend}
          >
            Deliver Message
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FBE9E7] border border-[#F6C4C0] text-xs font-semibold text-[#D8483C]"
          >
            {error}
          </div>
        )}
        <AdminInput
          label="Subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          required
        />
        <div>
          <label htmlFor="dm-body" className="block text-xs font-semibold text-[#14110F] mb-1.5">
            Message Content
          </label>
          <textarea
            id="dm-body"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your official message to the user..."
            className="w-full rounded-2xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
          />
        </div>
      </div>
    </AdminModal>
  );
}

/* ── Add Internal Admin Tag Modal (Single or Bulk) ── */
export function AddTagModal({
  isOpen,
  onClose,
  targetUser,
  bulkUserIds,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  targetUser?: TargetUserSummary | null;
  bulkUserIds?: string[];
  onSuccess: (message: string) => void;
}) {
  const isBulk = Boolean(bulkUserIds && bulkUserIds.length > 0 && !targetUser);
  const [tag, setTag] = useState('');
  const [color, setColor] = useState('amber');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTag('');
      setColor('amber');
      setError(null);
    }
  }, [isOpen]);

  const handleSave = async () => {
    if (!tag.trim()) {
      setError('Tag label is required.');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      if (isBulk && bulkUserIds) {
        const res = await apiClient.post<{ processed: number }>('/api/v1/admin/users/bulk', {
          userIds: bulkUserIds,
          action: 'TAG',
          tag: tag.trim(),
        });
        onClose();
        onSuccess(`Assigned tag "${tag.trim()}" to ${res.processed} user(s)`);
      } else if (targetUser) {
        await apiClient.post(`/api/v1/admin/users/${targetUser.id}/tags`, {
          tag: tag.trim(),
          color,
        });
        onClose();
        onSuccess(`Added tag "${tag.trim()}"`);
      }
    } catch (err) {
      setError(parseAdminApiError(err, 'Failed to add internal admin tag.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Internal Admin Tag"
      subtitle="Private internal label — never shown to end-users"
      footer={
        <>
          <AdminButton variant="outline" size="sm" onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton
            variant="primary"
            size="sm"
            loading={isSubmitting}
            icon={<Tag className="w-3.5 h-3.5" />}
            onClick={handleSave}
          >
            Save Tag
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FBE9E7] border border-[#F6C4C0] text-xs font-semibold text-[#D8483C]"
          >
            {error}
          </div>
        )}
        <AdminInput
          label="Tag Label"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          placeholder="e.g. VIP Creator, High Priority, Identity Verified"
        />
        {!isBulk && (
          <AdminSelect
            label="Badge Color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            options={[
              { value: 'amber', label: 'Warm Amber' },
              { value: 'green', label: 'Success Green' },
              { value: 'blue', label: 'Info Blue' },
              { value: 'danger', label: 'Alert Red' },
            ]}
          />
        )}
      </div>
    </AdminModal>
  );
}

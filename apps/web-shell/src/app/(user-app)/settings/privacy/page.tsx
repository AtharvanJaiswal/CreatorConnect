'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { settingsService } from '../../../../lib/settings-service';
import { SettingsShell } from '../../../../components/settings/SettingsShell';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function PrivacySettingsPage() {
  const { accessToken } = useAuth();
  const [showOnlineStatus, setShowOnlineStatus] = useState(true);
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadPrivacy = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const privacy = await settingsService.getMessagingPrivacy(accessToken);
      setShowOnlineStatus(privacy.showOnlineStatus);
      setReadReceiptsEnabled(privacy.readReceiptsEnabled);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load privacy preferences.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadPrivacy();
  }, [loadPrivacy]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      const updated = await settingsService.updateMessagingPrivacy(
        { showOnlineStatus, readReceiptsEnabled },
        accessToken,
      );
      setShowOnlineStatus(updated.showOnlineStatus);
      setReadReceiptsEnabled(updated.readReceiptsEnabled);
      setSavedNotice('Messaging privacy preferences saved.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save privacy preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsShell
      title="Messaging & Visibility Privacy"
      subtitle="Control whether peers can see when you are active or when you have read their messages."
      badge="PRIVACY"
    >
      <form
        onSubmit={handleSave}
        className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 shadow-[0_4px_18px_rgba(20,17,15,0.04)] space-y-5"
      >
        {loading ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-16 rounded-[14px] bg-[#FAF6EF] animate-pulse" />
            <div className="h-16 rounded-[14px] bg-[#FAF6EF] animate-pulse" />
          </div>
        ) : (
          <div className="space-y-3">
            <label className="flex items-start justify-between gap-4 rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-4 cursor-pointer">
              <div>
                <div className="text-[14px] font-black text-[#14110F]">Show Online Status</div>
                <p className="text-[12.5px] text-[#6F675E] mt-0.5">
                  Display your live online badge and last-seen indicator in active chats.
                </p>
              </div>
              <input
                type="checkbox"
                checked={showOnlineStatus}
                onChange={(e) => setShowOnlineStatus(e.target.checked)}
                className="mt-1 h-5 w-5 accent-[#14110F] shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-4 rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-4 cursor-pointer">
              <div>
                <div className="text-[14px] font-black text-[#14110F]">Send Read Receipts</div>
                <p className="text-[12.5px] text-[#6F675E] mt-0.5">
                  Let conversation participants know when you have viewed incoming messages.
                </p>
              </div>
              <input
                type="checkbox"
                checked={readReceiptsEnabled}
                onChange={(e) => setReadReceiptsEnabled(e.target.checked)}
                className="mt-1 h-5 w-5 accent-[#14110F] shrink-0"
              />
            </label>
          </div>
        )}

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] font-bold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        {savedNotice ? (
          <div
            role="status"
            className="rounded-[12px] border border-[#B6E09B] bg-[#F2FAF3] px-3.5 py-2.5 text-[12.5px] font-bold text-[#2E9E6B] inline-flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{savedNotice}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <AuthButton type="submit" variant="primary" size="md" loading={saving} disabled={loading}>
            Save Privacy Settings
          </AuthButton>
        </div>
      </form>
    </SettingsShell>
  );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { settingsService, type BlockedUserEntry } from '../../../../lib/settings-service';
import { sanitizeRemoteImageUrl } from '../../../../lib/responsive-utils';
import { SettingsShell } from '../../../../components/settings/SettingsShell';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function BlockedUsersSettingsPage() {
  const { accessToken } = useAuth();
  const [items, setItems] = useState<BlockedUserEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadBlocks = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await settingsService.listBlockedUsers({ limit: 100 }, accessToken);
      setItems(res.items);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load blocked accounts.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadBlocks();
  }, [loadBlocks]);

  const handleUnblock = async (entry: BlockedUserEntry) => {
    if (!accessToken) return;
    setBusyId(entry.blockedId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await settingsService.unblockUser(entry.blockedId, accessToken);
      setItems((prev) => prev.filter((item) => item.blockedId !== entry.blockedId));
      setNoticeMsg('Account unblocked. You can now exchange messages again.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unblock account.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SettingsShell
      title="Blocked Accounts"
      subtitle="Accounts listed here cannot message you or appear in direct collaboration invites."
      badge="SAFETY"
    >
      <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 shadow-[0_4px_18px_rgba(20,17,15,0.04)] space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] font-bold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        {noticeMsg ? (
          <div
            role="status"
            className="rounded-[12px] border border-[#B6E09B] bg-[#F2FAF3] px-3.5 py-2.5 text-[12.5px] font-bold text-[#2E9E6B]"
          >
            {noticeMsg}
          </div>
        ) : null}

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-16 rounded-[14px] bg-[#FAF6EF] animate-pulse" />
            <div className="h-16 rounded-[14px] bg-[#FAF6EF] animate-pulse" />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-[18px] border border-[#E7E0D5] bg-[#FAF6EF] p-6 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-white border border-[#E7E0D5] grid place-items-center mx-auto">
              <ShieldCheck className="w-5 h-5 text-[#2E9E6B]" aria-hidden="true" />
            </div>
            <h2 className="text-[15px] font-black text-[#14110F]">No Blocked Accounts</h2>
            <p className="text-[12.5px] text-[#6F675E] max-w-md mx-auto">
              You have not blocked any creators or brands. You can block a user anytime from any
              chat thread or profile.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((entry) => {
              const safeAvatar = sanitizeRemoteImageUrl(entry.avatarUrl);
              const label =
                entry.displayName ||
                (entry.handle ? `@${entry.handle}` : null) ||
                `Account ${entry.blockedId.slice(0, 8)}`;
              const initials = label.slice(0, 2).toUpperCase();
              return (
                <li
                  key={entry.id}
                  className="rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {safeAvatar ? (
                      <img
                        src={safeAvatar}
                        alt={label}
                        className="w-10 h-10 rounded-full object-cover border-[1.5px] border-[#14110F] shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black text-[#14110F] shrink-0">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[14px] font-black text-[#14110F] truncate">{label}</div>
                      <div className="text-[11.5px] text-[#6F675E]">
                        Blocked on {new Date(entry.createdAt).toLocaleDateString('en-IN')}
                        {entry.reason ? ` · ${entry.reason}` : ''}
                      </div>
                    </div>
                  </div>
                  <AuthButton
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={busyId === entry.blockedId}
                    onClick={() => void handleUnblock(entry)}
                  >
                    Unblock
                  </AuthButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </SettingsShell>
  );
}

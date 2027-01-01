'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../providers/auth-provider';
import { submitAddRoleSync } from '../../../../lib/add-role-service';
import { ROLE_DETAIL_CONFIGS, type RoleDetailConfig } from '../../../../lib/profile-config';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';

export default function AddRolePage() {
  const router = useRouter();
  const { user, accessToken, refreshUser } = useAuth();
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeRoles = Array.isArray(user?.roles) ? user.roles : [];

  const handleRoleAction = async (cfg: RoleDetailConfig) => {
    setNotice(null);
    setErrorMsg(null);

    if (activeRoles.includes(cfg.role)) {
      router.push(cfg.role === 'BRAND' ? '/brand/home' : cfg.href);
      return;
    }

    if (!accessToken) {
      setErrorMsg('Please sign in again before adding another role.');
      return;
    }

    setBusyRole(cfg.role);
    try {
      const outcome = await submitAddRoleSync({
        config: cfg,
        accessToken,
        refreshUser,
      });

      if (outcome.redirectTo) {
        router.push(outcome.redirectTo);
      } else if (outcome.notice) {
        setNotice(outcome.notice);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : `Unable to add ${cfg.title} role.`);
    } finally {
      setBusyRole(null);
    }
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Add Another Role"
        title="Add Another Role"
        subtitle="Combine Creator, Professional, Podcaster, or Brand workflows under your CreatorPeep identity."
      />

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F2BCB8] bg-[#FDECEB] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="mb-4 rounded-[14px] border border-[#F2D874] bg-[#FFF8E6] px-4 py-3 text-[12.5px] font-semibold text-[#7C5804]"
        >
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {ROLE_DETAIL_CONFIGS.map((cfg) => {
          const isActive = activeRoles.includes(cfg.role);
          const isPending = busyRole === cfg.role;
          return (
            <div
              key={cfg.role}
              className="border border-[#E7E0D5] rounded-[20px] p-5 bg-white shadow-[0_3px_12px_rgba(20,17,15,0.04)]"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <strong className="text-[15px] font-extrabold text-[#14110F]">{cfg.title}</strong>
                {isActive ? (
                  <span className="px-3 py-1 rounded-full bg-[#EAF7F0] text-[#2E9E6B] text-[11.5px] font-bold">
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(busyRole)}
                    onClick={() => void handleRoleAction(cfg)}
                    className="px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] text-[11.5px] font-bold hover:bg-[#F0C52F] transition-colors disabled:opacity-50"
                  >
                    {isPending ? 'Syncing…' : '+ Add Role'}
                  </button>
                )}
              </div>

              <p className="text-[12.5px] text-[#6F675E] mb-3">{cfg.description}</p>

              {isActive ? (
                <AuthButton
                  variant="outline"
                  size="sm"
                  onClick={() => router.push(cfg.role === 'BRAND' ? '/brand/home' : cfg.href)}
                >
                  Open {cfg.title} →
                </AuthButton>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mt-6">
        <AuthButton variant="outline" onClick={() => router.push('/profile/setup')}>
          ← Back to Profile Setup
        </AuthButton>
      </div>
    </div>
  );
}

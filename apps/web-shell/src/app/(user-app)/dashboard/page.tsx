'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { UserResponse } from '@creatorconnect/contracts';
import { Sparkles, UserCheck } from 'lucide-react';
import { useAuth } from '../../../providers/auth-provider';
import { apiClient } from '../../../lib/api-client';
import { AuthButton } from '../../../components/auth/AuthButton';

export default function UserDashboardPage() {
  const router = useRouter();
  const { user, accessToken } = useAuth();
  const [profile, setProfile] = useState<UserResponse | null>(user);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setProfile(user);
      setErrorMsg(null);
      return;
    }
    let active = true;
    if (!accessToken) return;

    apiClient
      .get<UserResponse>('/api/v1/users/me', { token: accessToken })
      .then((fresh) => {
        if (active) {
          setProfile(fresh);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to refresh profile.');
        }
      });

    return () => {
      active = false;
    };
  }, [accessToken, user]);

  const activeUser = profile || user;
  const displayName =
    [activeUser?.firstName, activeUser?.lastName].filter(Boolean).join(' ').trim() ||
    activeUser?.email ||
    'Creator';

  return (
    <div className="space-y-6">
      <section className="rounded-[28px] bg-[#FFD64A] p-6 sm:p-8 border-[1.5px] border-[#E7E0D5] shadow-[0_8px_28px_rgba(20,17,15,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14110F] text-[#FFD64A] text-[10.5px] font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>Workspace Ready</span>
            </div>
            <h1 className="text-[28px] sm:text-[34px] font-black tracking-[-0.025em] text-[#14110F] mt-3">
              Hello, <em className="font-auth-serif-italic text-[36px]">{displayName}</em>
            </h1>
            <p className="text-[13.5px] text-[#14110F]/80 mt-1">
              Manage your profile, verified roles, and portfolio deliverables from one studio.
            </p>
          </div>

          <AuthButton variant="dark" onClick={() => router.push('/profile/setup')}>
            Open Profile Setup
          </AuthButton>
        </div>
      </section>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[16px] border border-[#F6C4C0] bg-[#FDECEB] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-6">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#6F675E] mb-3">
            <UserCheck className="w-4 h-4 text-[#2E9E6B]" aria-hidden="true" />
            <span>Account Status</span>
          </div>
          <div className="text-lg font-black text-[#14110F]">{activeUser?.status || 'ACTIVE'}</div>
          <p className="text-xs text-[#6F675E] mt-1">{activeUser?.email}</p>
        </div>

        <div className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-6">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#6F675E] mb-3">
            Assigned Roles
          </div>
          <div className="flex flex-wrap gap-2">
            {(activeUser?.roles || []).map((role) => (
              <span
                key={role}
                className="px-3 py-1 rounded-full bg-[#FFF8DF] border border-[#F2D874] text-xs font-extrabold text-[#14110F]"
              >
                {role}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

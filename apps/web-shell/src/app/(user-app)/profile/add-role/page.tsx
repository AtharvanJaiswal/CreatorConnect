'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../providers/auth-provider';
import { ROLE_DETAIL_CONFIGS, type RoleDetailConfig } from '../../../../lib/profile-config';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';

export default function AddRolePage() {
  const router = useRouter();
  const { user } = useAuth();
  const [notice, setNotice] = useState<string | null>(null);

  const activeRoles = Array.isArray(user?.roles) ? user.roles : [];
  const isBrandAccount = activeRoles.includes('BRAND');

  const handleRoleAction = (cfg: RoleDetailConfig) => {
    setNotice(null);
    if (cfg.separableOnly) {
      setNotice(
        'Brand / Company accounts cannot be merged into Creator accounts. Please register a dedicated Brand account via /signup/role.',
      );
      return;
    }

    if (activeRoles.includes(cfg.role)) {
      router.push(cfg.href);
      return;
    }

    if (isBrandAccount) {
      setNotice('Brand accounts stay isolated from Creator, Professional, and Podcaster roles.');
      return;
    }

    setNotice(
      `Self-service role expansion for ${cfg.title} is pending a dedicated backend endpoint in apps/api (POST /api/v1/auth/sync assigns roles during initial onboarding only).`,
    );
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Add Another Role"
        title="Add Another Role"
        subtitle="Combine Creator, Professional, and Podcaster roles under one account."
      />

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
          return (
            <div
              key={cfg.role}
              className={`border border-[#E7E0D5] rounded-[20px] p-5 ${
                cfg.separableOnly
                  ? 'bg-[#F2ECE1]'
                  : 'bg-white shadow-[0_3px_12px_rgba(20,17,15,0.04)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <strong className="text-[15px] font-extrabold text-[#14110F]">{cfg.title}</strong>
                {isActive ? (
                  <span className="px-3 py-1 rounded-full bg-[#EAF7F0] text-[#2E9E6B] text-[11.5px] font-bold">
                    Active
                  </span>
                ) : cfg.separableOnly ? (
                  <span className="px-3 py-1 rounded-full bg-white text-[#14110F] text-[11.5px] font-bold border border-[#E7E0D5]">
                    Separate Account
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRoleAction(cfg)}
                    className="px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] text-[11.5px] font-bold hover:bg-[#F0C52F] transition-colors"
                  >
                    + Add Role
                  </button>
                )}
              </div>

              <p className="text-[12.5px] text-[#6F675E] mb-3">{cfg.description}</p>

              {isActive ? (
                <AuthButton variant="outline" size="sm" onClick={() => router.push(cfg.href)}>
                  Configure {cfg.title} →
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

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { SelfSelectableRole } from '@creatorconnect/contracts';
import { AuthBrandHeader, CenteredAuthStage } from '../../../../components/auth/SplitAuthLayout';
import { ROLE_CARDS, RoleCard } from '../../../../components/auth/RoleCard';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { readPreferredRole, savePreferredRole } from '../../../../lib/onboarding-session';

/**
 * WEB-05: Account Type Selection
 */
export default function SignupRolePage() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<SelfSelectableRole | null>(null);

  useEffect(() => {
    const saved = readPreferredRole();
    if (saved) {
      setSelectedRole(saved);
    }
  }, []);

  const handleContinue = () => {
    if (!selectedRole) return;
    savePreferredRole(selectedRole);
    router.push('/signup/mobile');
  };

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[580px]">
      <AuthBrandHeader
        rightSlot={
          <span className="text-[11px] font-bold text-[#A39A8F] uppercase tracking-wider">
            Step 1 of 2
          </span>
        }
      />

      <div className="mt-6">
        <h1 className="text-[28px] sm:text-[32px] font-black tracking-[-0.025em] leading-[1.12] text-[#14110F]">
          How will you use{' '}
          <em className="font-auth-serif-italic text-[32px] sm:text-[36px]">CreatorConnect?</em>
        </h1>
        <p className="text-[13.5px] text-[#6F675E] mt-2 mb-5">
          You can add more roles later from your profile.
        </p>

        <div
          role="radiogroup"
          aria-label="Account role selection"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6"
        >
          {ROLE_CARDS.map((card) => (
            <RoleCard
              key={card.role}
              config={card}
              selected={selectedRole === card.role}
              onSelect={(role) => setSelectedRole(role)}
            />
          ))}
        </div>

        <AuthButton variant="primary" fullWidth disabled={!selectedRole} onClick={handleContinue}>
          Continue →
        </AuthButton>

        <p className="text-center text-[12px] text-[#6F675E] mt-4">
          Already registered?{' '}
          <Link
            href="/login"
            className="font-extrabold text-[#14110F] underline underline-offset-2"
          >
            Log in
          </Link>
        </p>
      </div>
    </CenteredAuthStage>
  );
}

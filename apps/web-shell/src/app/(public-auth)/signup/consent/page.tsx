'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { CenteredAuthStage } from '../../../../components/auth/SplitAuthLayout';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { GateDialog } from '../../../../components/common/GateDialog';
import { isAdultAtLeast18 } from '../../../../lib/catalogue-rules';
import { hasAcceptedAgeConsent, saveAgeConsentAccepted } from '../../../../lib/onboarding-session';

/**
 * B09: Age (18+) & Consent Gate before profile onboarding (C01).
 */
export default function SignupAgeConsentPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [dob, setDob] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [under18Open, setUnder18Open] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user && hasAcceptedAgeConsent()) {
      router.replace('/onboarding/profile-setup');
    }
  }, [isLoading, user, router]);

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const check = isAdultAtLeast18(dob);
    if (!check.validFormat) {
      setErrorMsg('Enter a valid calendar date of birth (YYYY-MM-DD).');
      return;
    }

    if (!check.isAdult) {
      // Strictly block without saving any DOB or consent record
      setUnder18Open(true);
      return;
    }

    if (!termsAccepted || !privacyAccepted) {
      setErrorMsg('Accept the Terms of Service and Privacy Policy to continue.');
      return;
    }

    saveAgeConsentAccepted();
    router.replace('/onboarding/profile-setup');
  };

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[460px]">
      <div className="w-11 h-11 rounded-[14px] bg-[#FFD64A] border border-[#14110F] grid place-items-center mb-4">
        <ShieldCheck className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
      </div>

      <h1 className="text-[25px] font-black tracking-tight text-[#14110F]">
        Age &amp; <em className="font-auth-serif-italic text-[29px]">Consent</em>
      </h1>
      <p className="text-[13px] text-[#6F675E] mt-1.5 mb-5">
        Confirm you are 18+ and accept our platform policies before setting up your profile.
      </p>

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] px-3.5 py-2.5 text-[12px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleContinue} className="space-y-4">
        <div>
          <label
            htmlFor="consent-dob"
            className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
          >
            Date of birth *
          </label>
          <input
            id="consent-dob"
            type="date"
            required
            value={dob}
            onChange={(e) => {
              setDob(e.target.value);
              setErrorMsg(null);
            }}
            className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] bg-white text-[13.5px] font-semibold text-[#14110F]"
          />
        </div>

        <div className="space-y-2.5 rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5] p-4 text-[12.5px]">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5 accent-[#14110F]"
            />
            <span className="font-semibold text-[#14110F]">
              I accept the CreatorConnect Terms of Service *
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={privacyAccepted}
              onChange={(e) => setPrivacyAccepted(e.target.checked)}
              className="mt-0.5 accent-[#14110F]"
            />
            <span className="font-semibold text-[#14110F]">
              I have read and accept the Privacy Policy *
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={marketingConsent}
              onChange={(e) => setMarketingConsent(e.target.checked)}
              className="mt-0.5 accent-[#14110F]"
            />
            <span className="text-[#6F675E]">
              Optional: Receive campaign digests and product updates
            </span>
          </label>
        </div>

        <p className="text-[11px] text-[#A39A8F]">
          Note: Age check runs locally in your session; dedicated backend{' '}
          <code className="font-mono">dob</code> &amp; marketing consent storage in{' '}
          <code className="font-mono">PATCH /api/v1/users/me</code> is pending backend schema
          support.
        </p>

        <AuthButton type="submit" variant="primary" fullWidth>
          Verify &amp; Continue →
        </AuthButton>
      </form>

      <GateDialog
        isOpen={under18Open}
        kind="UNDER_18"
        onClose={() => setUnder18Open(false)}
        onPrimaryAction={() => {
          setUnder18Open(false);
          setDob('');
        }}
      />
    </CenteredAuthStage>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SocialPlatformType } from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import { profileService } from '../../../../../lib/profile-service';
import { AuthButton } from '../../../../../components/auth/AuthButton';
import { AuthTextField } from '../../../../../components/auth/AuthTextField';
import { ProfilePageHeader } from '../../../../../components/profile/ProfileHeader';
import { VerificationCodeBox } from '../../../../../components/profile/VerificationCodeBox';
import {
  BusinessDocDropzone,
  type QueuedVerificationDoc,
} from '../../../../../components/profile/BusinessDocDropzone';

export default function VerificationRequestPage() {
  const router = useRouter();
  const { user, accessToken } = useAuth();

  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isBrand = roles.includes('BRAND');

  // Creator bio-code state
  const [platform, setPlatform] = useState<SocialPlatformType>('INSTAGRAM');
  const [handle, setHandle] = useState('');
  const [challengeCode, setChallengeCode] = useState<string | null>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [submittingCreator, setSubmittingCreator] = useState(false);
  const [creatorError, setCreatorError] = useState<string | null>(null);

  // Brand document state
  const [businessName, setBusinessName] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [docs, setDocs] = useState<QueuedVerificationDoc[]>([]);
  const [submittingBrand, setSubmittingBrand] = useState(false);
  const [brandError, setBrandError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    if (typeof window !== 'undefined') {
      const savedGstin = window.sessionStorage.getItem('cc_brand_gstin_draft');
      if (savedGstin) setRegNumber(savedGstin);
    }

    Promise.all([
      profileService.listSocialVerifications(accessToken).catch(() => null),
      profileService.getMeProfiles(accessToken).catch(() => null),
    ]).then(([socialRes, meProfiles]) => {
      if (!active) return;

      const latestAccount = socialRes?.accounts?.[0];
      if (latestAccount) {
        setPlatform(latestAccount.platform);
        setHandle(latestAccount.handle);
      }

      const issuedVerification = socialRes?.verifications?.find(
        (v) => v.status === 'CODE_ISSUED' && v.challengeCode,
      );
      if (issuedVerification?.challengeCode) {
        setChallengeCode(issuedVerification.challengeCode);
        setPlatform(issuedVerification.platform);
        setHandle(issuedVerification.submittedHandle);
      }

      if (meProfiles?.brand?.companyName) {
        setBusinessName(meProfiles.brand.companyName);
      }
      const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
      if (userName) setContactPerson(userName);
    });

    return () => {
      active = false;
    };
  }, [accessToken, user?.firstName, user?.lastName]);

  const handleGenerateChallenge = async () => {
    setCreatorError(null);
    if (!handle.trim()) {
      setCreatorError('Enter your @handle before generating a verification code.');
      return;
    }

    setGeneratingCode(true);
    try {
      const challenge = await profileService.createBioChallenge(
        platform,
        handle.trim(),
        accessToken,
      );
      setChallengeCode(challenge.challengeCode);
    } catch (err: unknown) {
      setCreatorError(
        err instanceof Error ? err.message : 'Unable to generate verification bio code.',
      );
    } finally {
      setGeneratingCode(false);
    }
  };

  const handleSubmitCreatorVerification = async () => {
    setCreatorError(null);
    if (!handle.trim() || !challengeCode) {
      setCreatorError('Generate your one-time bio code first.');
      return;
    }

    setSubmittingCreator(true);
    try {
      await profileService.verifyBioChallenge(
        {
          platform,
          handle: handle.trim(),
          challengeCode,
        },
        accessToken,
      );
      router.push('/profile/verification/result');
    } catch (err: unknown) {
      setCreatorError(
        err instanceof Error ? err.message : 'Verification submission could not be completed.',
      );
    } finally {
      setSubmittingCreator(false);
    }
  };

  const handleSubmitBrandDocs = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandError(null);

    if (!businessName.trim() || !regNumber.trim() || !contactPerson.trim()) {
      setBrandError('Business name, registration/GSTIN number, and contact person are required.');
      return;
    }
    if (docs.length === 0) {
      setBrandError('Please upload at least one PDF, JPG, or PNG verification document.');
      return;
    }

    setSubmittingBrand(true);
    try {
      const uploadedNames: string[] = [];
      for (const item of docs) {
        const asset = await profileService.uploadVerificationDocument(item.file, accessToken);
        uploadedNames.push(`${asset.originalName} (${asset.storageKey})`);
      }

      await profileService.submitBrandVerification(
        {
          businessName: businessName.trim(),
          regNumber: regNumber.trim().toUpperCase(),
          person: contactPerson.trim(),
          documents: uploadedNames,
        },
        accessToken,
      );

      router.push('/profile/verification/result');
    } catch (err: unknown) {
      setBrandError(
        err instanceof Error ? err.message : 'Could not upload or submit business documents.',
      );
    } finally {
      setSubmittingBrand(false);
    }
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Verification / Submit"
        title="Submit Verification"
        subtitle="Verify account ownership via your social bio code or upload encrypted business documents."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
          <span className="inline-flex px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[11px] font-bold mb-3">
            For Creators
          </span>
          <h2 className="text-[18px] font-black text-[#14110F] mb-1">Add One-Time Bio Code</h2>
          <p className="text-[12.5px] text-[#6F675E] mb-4">
            Paste this code into your linked Instagram or YouTube bio, then submit for review.
          </p>

          {creatorError ? (
            <div
              role="alert"
              className="mb-3 rounded-[12px] border border-[#F6C4C0] bg-[#FDF0EE] px-3.5 py-2.5 text-[12px] font-semibold text-[#D8483C]"
            >
              {creatorError}
            </div>
          ) : null}

          <div className="space-y-3">
            <div>
              <label
                htmlFor="verif-platform"
                className="block text-[11px] font-bold text-[#14110F] mb-1.5"
              >
                Platform
              </label>
              <select
                id="verif-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatformType)}
                className="w-full h-[44px] px-3.5 rounded-[14px] border-[1.5px] border-[#E7E0D5] bg-white text-[13.5px] font-medium"
              >
                <option value="INSTAGRAM">Instagram</option>
                <option value="YOUTUBE">YouTube</option>
              </select>
            </div>

            <AuthTextField
              id="verif-handle"
              label="Account Handle"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@nikhil.creates"
            />

            {challengeCode ? (
              <VerificationCodeBox code={challengeCode} />
            ) : (
              <AuthButton
                variant="dark"
                size="sm"
                fullWidth
                loading={generatingCode}
                onClick={handleGenerateChallenge}
              >
                Generate Bio Verification Code
              </AuthButton>
            )}

            <AuthButton
              variant="primary"
              fullWidth
              disabled={!challengeCode}
              loading={submittingCreator}
              onClick={handleSubmitCreatorVerification}
            >
              I&apos;ve Added the Code · Submit →
            </AuthButton>
          </div>
        </section>

        <section
          className={`bg-white border rounded-[20px] p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)] ${
            isBrand ? 'border-[#14110F]' : 'border-[#E7E0D5]'
          }`}
        >
          <span className="inline-flex px-3 py-1 rounded-full bg-[#C9B6F7]/25 text-[#4A377D] text-[11px] font-bold mb-3">
            For Brands
          </span>
          <h2 className="text-[18px] font-black text-[#14110F] mb-1">Upload Business Documents</h2>
          <p className="text-[12.5px] text-[#6F675E] mb-4">
            Encrypted &amp; private. Never shown publicly.
          </p>

          {brandError ? (
            <div
              role="alert"
              className="mb-3 rounded-[12px] border border-[#F6C4C0] bg-[#FDF0EE] px-3.5 py-2.5 text-[12px] font-semibold text-[#D8483C]"
            >
              {brandError}
            </div>
          ) : null}

          <form onSubmit={handleSubmitBrandDocs} className="space-y-3">
            <AuthTextField
              id="brand-verif-name"
              label="Registered Business Name"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="NovaPulse Electronics"
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <AuthTextField
                id="brand-verif-reg"
                label="GSTIN / Registration No."
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value.toUpperCase())}
                placeholder="07AAACN1234F1Z5"
                required
              />
              <AuthTextField
                id="brand-verif-person"
                label="Authorized Contact"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Authorized Representative"
                required
              />
            </div>

            <BusinessDocDropzone
              files={docs}
              disabled={submittingBrand}
              onAddFiles={(added) => {
                setDocs((prev) => [
                  ...prev,
                  ...added.map((file, idx) => ({
                    id: `${Date.now()}-${idx}-${file.name}`,
                    file,
                    name: file.name,
                    size: file.size,
                    mimeType: file.type,
                  })),
                ]);
              }}
              onRemoveFile={(id) => setDocs((prev) => prev.filter((item) => item.id !== id))}
            />

            <AuthButton type="submit" variant="primary" fullWidth loading={submittingBrand}>
              Submit Documents →
            </AuthButton>
          </form>
        </section>
      </div>
    </div>
  );
}

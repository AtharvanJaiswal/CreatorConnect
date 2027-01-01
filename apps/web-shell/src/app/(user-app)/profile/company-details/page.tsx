'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService } from '../../../../lib/profile-service';
import { isValidHttpsUrl } from '../../../../lib/brand-profile-service';
import { validateGstin } from '../../../../lib/profile-validation';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';
import { UnsavedChangesModal } from '../../../../components/profile/UnsavedChangesModal';
import { useUnsavedChangesGuard } from '../../../../components/profile/useUnsavedChangesGuard';

const GSTIN_SESSION_KEY = 'cc_brand_gstin_draft';

export default function BrandCompanyDetailsPage() {
  const { accessToken } = useAuth();

  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [gstin, setGstin] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [websiteErr, setWebsiteErr] = useState<string | null>(null);
  const [gstinErr, setGstinErr] = useState<string | null>(null);

  const guard = useUnsavedChangesGuard({ companyName, industry, websiteUrl, gstin });

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    const savedGstin =
      typeof window !== 'undefined' ? window.sessionStorage.getItem(GSTIN_SESSION_KEY) || '' : '';

    profileService
      .getMeProfiles(accessToken)
      .then((res) => {
        if (!active) return;
        const b = res.brand;
        const nextName = b?.companyName || '';
        const nextIndustry = b?.industry || '';
        const nextWebsite = b?.websiteUrl || '';

        setCompanyName(nextName);
        setIndustry(nextIndustry);
        setWebsiteUrl(nextWebsite);
        setGstin(savedGstin);
        guard.markSavedSnapshot({
          companyName: nextName,
          industry: nextIndustry,
          websiteUrl: nextWebsite,
          gstin: savedGstin,
        });
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load brand details.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setWebsiteErr(null);
    setGstinErr(null);

    if (!companyName.trim()) {
      setErrorMsg('Company name is required.');
      return;
    }

    if (websiteUrl.trim() && !isValidHttpsUrl(websiteUrl.trim())) {
      setWebsiteErr('Website URL must start with https://');
      return;
    }

    const normalizedGstin = gstin.trim().toUpperCase();
    const gstValidation = validateGstin(normalizedGstin);
    if (gstValidation) {
      setGstinErr(gstValidation);
      return;
    }

    setSaving(true);
    try {
      await profileService.updateBrandProfile(
        {
          companyName: companyName.trim(),
          ...(industry.trim() ? { industry: industry.trim() } : {}),
          ...(websiteUrl.trim() ? { websiteUrl: websiteUrl.trim() } : {}),
        },
        accessToken,
      );

      if (typeof window !== 'undefined') {
        if (normalizedGstin) {
          window.sessionStorage.setItem(GSTIN_SESSION_KEY, normalizedGstin);
        } else {
          window.sessionStorage.removeItem(GSTIN_SESSION_KEY);
        }
      }

      guard.markSavedSnapshot({
        companyName: companyName.trim(),
        industry: industry.trim(),
        websiteUrl: websiteUrl.trim(),
        gstin: normalizedGstin,
      });
      guard.navigateWithGuard('/profile/verification');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save brand details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Brand Company Details"
        title="Brand Company Details"
        subtitle="Provide your official brand identity and private GSTIN for verified billing."
      />

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading company details…</span>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)] space-y-4"
        >
          <AuthTextField
            id="brand-company-name"
            label="Company Name"
            maxLength={150}
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="NovaPulse Electronics"
            required
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AuthTextField
              id="brand-industry"
              label="Industry"
              maxLength={100}
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="Consumer Tech"
            />

            <AuthTextField
              id="brand-website"
              label="Website URL"
              type="url"
              value={websiteUrl}
              onChange={(e) => {
                setWebsiteUrl(e.target.value);
                setWebsiteErr(null);
              }}
              error={websiteErr}
              placeholder="https://novapulse.in"
            />
          </div>

          <AuthTextField
            id="brand-gstin"
            label="GSTIN (Private)"
            labelRight={
              <span className="inline-flex items-center gap-1 text-[#6F675E] font-semibold">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Private
              </span>
            }
            maxLength={15}
            value={gstin}
            onChange={(e) => {
              setGstin(e.target.value.toUpperCase());
              setGstinErr(null);
            }}
            error={gstinErr}
            placeholder="07AAACN1234F1Z5"
            hint="Used during Brand Verification (sent via POST /api/v1/profiles/verification/brand). PUT /api/v1/profiles/brand does not store GSTIN separately."
          />

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E7E0D5]">
            <AuthButton variant="outline" onClick={() => guard.navigateWithGuard('/profile/setup')}>
              ← Back to Setup
            </AuthButton>
            <AuthButton type="submit" variant="primary" loading={saving}>
              Save &amp; Continue →
            </AuthButton>
          </div>
        </form>
      )}

      <UnsavedChangesModal
        isOpen={guard.modalOpen}
        onKeepEditing={guard.keepEditing}
        onDiscard={guard.discardAndNavigate}
      />
    </div>
  );
}

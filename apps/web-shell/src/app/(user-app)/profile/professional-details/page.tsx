'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService } from '../../../../lib/profile-service';
import { isValidHttpsUrl } from '../../../../lib/brand-profile-service';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';
import { UnsavedChangesModal } from '../../../../components/profile/UnsavedChangesModal';
import { useUnsavedChangesGuard } from '../../../../components/profile/useUnsavedChangesGuard';

export default function ProfessionalDetailsPage() {
  const { accessToken } = useAuth();

  const [specialization, setSpecialization] = useState('');
  const [toolsRaw, setToolsRaw] = useState('');
  const [portfolioLink, setPortfolioLink] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [portfolioErr, setPortfolioErr] = useState<string | null>(null);

  const guard = useUnsavedChangesGuard({ specialization, toolsRaw, portfolioLink });

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    profileService
      .getMeProfiles(accessToken)
      .then((res) => {
        if (!active) return;
        const p = res.professional;
        const nextSpec = p?.headline || '';
        const nextTools = (p?.equipmentList || []).join(', ');
        setSpecialization(nextSpec);
        setToolsRaw(nextTools);
        guard.markSavedSnapshot({
          specialization: nextSpec,
          toolsRaw: nextTools,
          portfolioLink: '',
        });
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load professional details.');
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
    setPortfolioErr(null);

    if (portfolioLink.trim() && !isValidHttpsUrl(portfolioLink.trim())) {
      setPortfolioErr('Portfolio link must be a valid https:// URL.');
      return;
    }

    const equipmentList = toolsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 50);

    setSaving(true);
    try {
      await profileService.updateProfessionalProfile(
        {
          ...(specialization.trim() ? { headline: specialization.trim() } : {}),
          equipmentList,
        },
        accessToken,
      );

      guard.markSavedSnapshot({ specialization, toolsRaw, portfolioLink });
      guard.navigateWithGuard('/profile/social-accounts');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save professional details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Professional Details"
        title="Professional Details"
        subtitle="Showcase your production specialization, software tools, and work reel."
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
          <span>Loading professional profile…</span>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)] space-y-4"
        >
          <AuthTextField
            id="pro-specialization"
            label="Specialization"
            maxLength={160}
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            placeholder="Commercial Video Editor"
            required
          />

          <AuthTextField
            id="pro-tools"
            label="Tools & Software"
            hint="Comma-separated list (synced to equipmentList)."
            value={toolsRaw}
            onChange={(e) => setToolsRaw(e.target.value)}
            placeholder="DaVinci Resolve, Premiere Pro"
          />

          <AuthTextField
            id="pro-portfolio"
            label="Portfolio Link"
            type="url"
            value={portfolioLink}
            onChange={(e) => {
              setPortfolioLink(e.target.value);
              setPortfolioErr(null);
            }}
            error={portfolioErr}
            placeholder="https://portfolio.yourstudio.in"
            hint="Note: Specialization and Tools sync via PUT /api/v1/profiles/professional; external portfolio link field is pending backend schema support."
          />

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E7E0D5]">
            <AuthButton
              variant="outline"
              onClick={() => guard.navigateWithGuard('/profile/category-skills')}
            >
              ← Category &amp; Skills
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

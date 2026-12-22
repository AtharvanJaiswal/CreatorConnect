'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService } from '../../../../lib/profile-service';
import { formatInrCurrency, validateInrRateRange } from '../../../../lib/profile-validation';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';
import { UnsavedChangesModal } from '../../../../components/profile/UnsavedChangesModal';
import { useUnsavedChangesGuard } from '../../../../components/profile/useUnsavedChangesGuard';

const AVAILABILITY_OPTIONS = [
  'Available this week',
  'Available next week',
  'Booked this month',
  'Open for select retainers',
];

export default function CreatorDetailsPage() {
  const { accessToken } = useAuth();

  const [tagline, setTagline] = useState('');
  const [startingRateRaw, setStartingRateRaw] = useState('');
  const [upperRateRaw, setUpperRateRaw] = useState('');
  const [availability, setAvailability] = useState(AVAILABILITY_OPTIONS[0]!);
  const [showPublicRates, setShowPublicRates] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rateErrors, setRateErrors] = useState<{ start?: string | null; upper?: string | null }>(
    {},
  );

  const guard = useUnsavedChangesGuard({
    tagline,
    startingRateRaw,
    upperRateRaw,
    availability,
    showPublicRates,
  });

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    profileService
      .getMeProfiles(accessToken)
      .then((res) => {
        if (!active) return;
        const c = res.creator;
        const nextTagline = c?.tagline || '';
        const nextStart =
          c?.startingRate !== null && c?.startingRate !== undefined ? String(c.startingRate) : '';
        const nextPublic = (c?.visibility ?? 'PUBLIC') === 'PUBLIC';

        setTagline(nextTagline);
        setStartingRateRaw(nextStart);
        setShowPublicRates(nextPublic);
        guard.markSavedSnapshot({
          tagline: nextTagline,
          startingRateRaw: nextStart,
          upperRateRaw: '',
          availability: AVAILABILITY_OPTIONS[0]!,
          showPublicRates: nextPublic,
        });
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load creator details.');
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

  const parsedStart = startingRateRaw.trim() === '' ? null : Number(startingRateRaw);
  const parsedUpper = upperRateRaw.trim() === '' ? null : Number(upperRateRaw);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setRateErrors({});

    const rangeCheck = validateInrRateRange(parsedStart, parsedUpper);
    if (!rangeCheck.valid) {
      setRateErrors({
        start: rangeCheck.startingError,
        upper: rangeCheck.upperError,
      });
      return;
    }

    setSaving(true);
    try {
      await profileService.updateCreatorProfile(
        {
          ...(tagline.trim() ? { tagline: tagline.trim() } : {}),
          ...(parsedStart !== null ? { startingRate: parsedStart, currency: 'INR' } : {}),
          visibility: showPublicRates ? 'PUBLIC' : 'UNLISTED',
        },
        accessToken,
      );

      guard.markSavedSnapshot({
        tagline: tagline.trim(),
        startingRateRaw,
        upperRateRaw,
        availability,
        showPublicRates,
      });
      guard.navigateWithGuard('/profile/social-accounts');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save creator details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Creator Details"
        title="Creator Details"
        subtitle="Set your creator tagline, collaboration pricing range in INR, and booking availability."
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
          <span>Loading creator profile…</span>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)] space-y-4"
        >
          <AuthTextField
            id="creator-tagline"
            label="Creator Tagline"
            maxLength={160}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Honest smartphone & gadget reviews for Indian buyers"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AuthTextField
              id="creator-starting-rate"
              label="Starting Rate (₹ INR)"
              type="text"
              inputMode="numeric"
              prefixNode="₹"
              value={startingRateRaw}
              onChange={(e) => {
                setStartingRateRaw(e.target.value.replace(/\D/g, ''));
                setRateErrors({});
              }}
              error={rateErrors.start ?? null}
              {...(parsedStart !== null
                ? { hint: `Formatted: ${formatInrCurrency(parsedStart)}` }
                : {})}
              placeholder="8000"
              required
            />

            <AuthTextField
              id="creator-upper-rate"
              label="Upper Typical Rate (₹ INR)"
              type="text"
              inputMode="numeric"
              prefixNode="₹"
              value={upperRateRaw}
              onChange={(e) => {
                setUpperRateRaw(e.target.value.replace(/\D/g, ''));
                setRateErrors({});
              }}
              error={rateErrors.upper ?? null}
              {...(parsedUpper !== null
                ? { hint: `Formatted: ${formatInrCurrency(parsedUpper)}` }
                : {})}
              placeholder="15000"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label
                htmlFor="creator-availability"
                className="block text-[11px] font-bold text-[#14110F] mb-1.5"
              >
                Availability
              </label>
              <select
                id="creator-availability"
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="w-full h-[46px] px-3.5 rounded-[16px] border-[1.5px] border-[#E7E0D5] bg-white text-[13.5px] font-medium text-[#14110F]"
              >
                {AVAILABILITY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="text-[11px] font-bold text-[#14110F] mb-1.5">
                Public Rate Visibility
              </div>
              <AuthButton
                type="button"
                variant={showPublicRates ? 'dark' : 'outline'}
                fullWidth
                onClick={() => setShowPublicRates((v) => !v)}
              >
                {showPublicRates
                  ? '✓ Show Rate Range on Public Profile'
                  : 'Rate Range Hidden (Unlisted)'}
              </AuthButton>
            </div>
          </div>

          <p className="text-[11px] text-[#A39A8F]">
            Tagline, starting INR rate, and public visibility sync to{' '}
            <code>PUT /api/v1/profiles/creator</code>; upper typical rate &amp; weekly availability
            labels are pending dedicated backend fields.
          </p>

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

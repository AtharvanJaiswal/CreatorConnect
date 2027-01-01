'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService } from '../../../../lib/profile-service';
import { CREATOR_HUB_CITIES, SUPPORTED_LANGUAGES } from '../../../../lib/profile-config';
import { computeCityCooldown, validateBioText } from '../../../../lib/profile-validation';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { ProfileAvatarUploader } from '../../../../components/media/ProfileAvatarUploader';
import { ProfileBannerUploader } from '../../../../components/profile/ProfileBannerUploader';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';
import { ProfileModal } from '../../../../components/profile/ProfileModal';
import { UnsavedChangesModal } from '../../../../components/profile/UnsavedChangesModal';
import { useUnsavedChangesGuard } from '../../../../components/profile/useUnsavedChangesGuard';

const CITY_COOLDOWN_STORAGE_KEY = 'cc_city_updated_at';

export default function BasicInfoPage() {
  const { user, accessToken, refreshUser } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [languages, setLanguages] = useState<string[]>([]);
  const [cityUpdatedAt, setCityUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bioError, setBioError] = useState<string | null>(null);

  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [draftCity, setDraftCity] = useState('');
  const [languagesModalOpen, setLanguagesModalOpen] = useState(false);

  const formSnapshot = { displayName, bio, city };
  const guard = useUnsavedChangesGuard(formSnapshot);

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    const storedCityTs =
      typeof window !== 'undefined' ? window.localStorage.getItem(CITY_COOLDOWN_STORAGE_KEY) : null;
    if (storedCityTs) {
      setCityUpdatedAt(storedCityTs);
    }

    Promise.all([
      user ? Promise.resolve(user) : profileService.getMeUser(accessToken),
      profileService.getMeProfiles(accessToken),
    ])
      .then(([meUser, meProfiles]) => {
        if (!active) return;
        const name = [meUser.firstName, meUser.lastName].filter(Boolean).join(' ').trim();
        const serverBio =
          meProfiles.creator?.bio ||
          meProfiles.professional?.bio ||
          meProfiles.brand?.bio ||
          meProfiles.podcaster?.description ||
          '';
        const serverCity =
          meProfiles.creator?.locationCity || meProfiles.professional?.locationCity || '';
        const serverBannerUrl =
          meProfiles.creator?.bannerUrl ||
          meProfiles.professional?.bannerUrl ||
          meProfiles.brand?.bannerUrl ||
          meProfiles.podcaster?.bannerUrl ||
          null;

        setDisplayName(name);
        setBio(serverBio);
        setCity(serverCity);
        setBannerUrl(serverBannerUrl);
        setDraftCity(serverCity || CREATOR_HUB_CITIES[0]!);
        guard.markSavedSnapshot({ displayName: name, bio: serverBio, city: serverCity });
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load basic information.');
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

  const cooldown = computeCityCooldown(cityUpdatedAt);
  const roles = Array.isArray(user?.roles) ? user.roles : [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBioError(null);

    const trimmedName = displayName.trim();
    if (!trimmedName || trimmedName.length > 50) {
      setErrorMsg('Display name must be between 1 and 50 characters.');
      return;
    }

    const bioValidationErr = validateBioText(bio, 500);
    if (bioValidationErr) {
      setBioError(bioValidationErr);
      return;
    }

    const nameParts = trimmedName.split(/\s+/);
    const firstName = nameParts[0]!;
    const lastName = nameParts.slice(1).join(' ');

    setSaving(true);
    try {
      const updatedUser = await profileService.updateMeUser(
        {
          firstName,
          ...(lastName ? { lastName } : {}),
        },
        accessToken,
      );

      if (roles.includes('CREATOR')) {
        await profileService.updateCreatorProfile(
          {
            bio: bio.trim(),
            locationCountry: 'IN',
            ...(city.trim() ? { locationCity: city.trim() } : {}),
          },
          accessToken,
        );
      } else if (roles.includes('PROFESSIONAL')) {
        await profileService.updateProfessionalProfile(
          {
            bio: bio.trim(),
            locationCountry: 'IN',
            ...(city.trim() ? { locationCity: city.trim() } : {}),
          },
          accessToken,
        );
      }

      await refreshUser(updatedUser);
      guard.markSavedSnapshot({ displayName: trimmedName, bio: bio.trim(), city: city.trim() });
      guard.navigateWithGuard('/profile/category-skills');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save basic information.');
    } finally {
      setSaving(false);
    }
  };

  const handleCitySave = () => {
    if (cooldown.isLocked || !draftCity.trim()) return;
    const nextCity = draftCity.trim();
    if (nextCity !== city) {
      const nowIso = new Date().toISOString();
      setCity(nextCity);
      setCityUpdatedAt(nowIso);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(CITY_COOLDOWN_STORAGE_KEY, nowIso);
      }
    }
    setCityModalOpen(false);
  };

  const toggleLanguage = (lang: string) => {
    setLanguages((prev) => {
      if (prev.includes(lang)) {
        return prev.filter((item) => item !== lang);
      }
      if (prev.length >= 5) return prev;
      return [...prev, lang];
    });
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Basic Information"
        title="Basic Information"
        subtitle="Your public display name, bio, hub city, and content languages."
      />

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading basic info…</span>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)] space-y-5"
        >
          <div className="pb-5 border-b border-[#E7E0D5] space-y-5">
            <ProfileBannerUploader
              initialBannerUrl={bannerUrl}
              token={accessToken}
              onBannerUpdated={(nextUrl) => {
                setBannerUrl(nextUrl);
                void refreshUser();
              }}
            />

            <ProfileAvatarUploader
              initialAvatarUrl={user?.avatarUrl ?? null}
              displayName={displayName || user?.email || 'User'}
              token={accessToken}
              onAvatarUpdated={() => {
                void refreshUser();
              }}
            />
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="rounded-[14px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
            >
              {errorMsg}
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AuthTextField
              id="basic-display-name"
              label="Display Name"
              labelRight={
                <span className="text-[#A39A8F] font-semibold">{displayName.length} / 50</span>
              }
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your public name"
              required
            />

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-bold text-[#14110F]">
                  Location &amp; Creator Hub
                </span>
                <span className="text-[11px] font-bold text-[#C98A16]">
                  {cooldown.isLocked ? `Locked (${cooldown.daysLeft}d left)` : '1 change / 30 days'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-[46px] px-3.5 rounded-[16px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] flex items-center text-[13.5px] text-[#6F675E]">
                  {city || 'Select creator hub city'}
                </div>
                <AuthButton
                  variant="outline"
                  onClick={() => {
                    setDraftCity(city || CREATOR_HUB_CITIES[0]!);
                    setCityModalOpen(true);
                  }}
                >
                  Change
                </AuthButton>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="basic-bio" className="text-[11px] font-bold text-[#14110F]">
                About / Bio
              </label>
              <span className="text-[11px] font-semibold text-[#A39A8F]">{bio.length} / 500</span>
            </div>
            <textarea
              id="basic-bio"
              rows={4}
              maxLength={500}
              value={bio}
              onChange={(e) => {
                const nextBio = e.target.value;
                setBio(nextBio);
                setBioError(validateBioText(nextBio, 500));
              }}
              aria-invalid={bioError ? 'true' : 'false'}
              placeholder="Share your niche, production style, and audience focus..."
              className={`w-full rounded-[14px] border-[1.5px] px-3.5 py-2.5 text-[13.5px] text-[#14110F] outline-none transition-colors ${
                bioError
                  ? 'border-[#D8483C] bg-[#FDF0EE]'
                  : 'border-[#E7E0D5] bg-white focus:border-[#14110F]'
              }`}
            />
            {bioError ? (
              <p role="alert" className="mt-1.5 text-[11.5px] font-semibold text-[#D8483C]">
                {bioError}
              </p>
            ) : (
              <p className="mt-1.5 text-[11.5px] text-[#6F675E]">
                Phone numbers, email addresses, and external URLs are not permitted in your bio.
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[12.5px] font-extrabold text-[#14110F]">
                Languages Spoken ({languages.length} of 5)
              </span>
              <button
                type="button"
                onClick={() => setLanguagesModalOpen(true)}
                className="text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
              >
                + Add language
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {languages.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => toggleLanguage(lang)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[12px] font-bold text-[#14110F]"
                >
                  <span>{lang}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setLanguagesModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F2ECE1] text-[12px] font-bold text-[#14110F] hover:bg-[#E7E0D5]"
              >
                + Add language
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-[#A39A8F]">
              Note: Display name, bio, and hub city sync with the backend API; server-side language
              persistence is pending backend support.
            </p>
          </div>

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

      <ProfileModal
        isOpen={cityModalOpen}
        title="Change Creator Hub City"
        description="You can change your city once every 30 days to keep local brand discovery accurate."
        onClose={() => setCityModalOpen(false)}
      >
        <div className="space-y-4">
          {cooldown.isLocked && cooldown.nextEligibleAt ? (
            <div className="rounded-[12px] bg-[#FFF8E6] border border-[#F2D874] px-3.5 py-2.5 text-[12px] font-semibold text-[#C98A16]">
              City locked for {cooldown.daysLeft} more days. Next eligible date:{' '}
              {new Date(cooldown.nextEligibleAt).toLocaleDateString()}.
            </div>
          ) : null}

          <select
            aria-label="Select creator hub city"
            disabled={cooldown.isLocked}
            value={draftCity}
            onChange={(e) => setDraftCity(e.target.value)}
            className="w-full h-[44px] px-3.5 rounded-[14px] border-[1.5px] border-[#E7E0D5] bg-white text-[13.5px] font-medium text-[#14110F] disabled:bg-[#F2ECE1] disabled:text-[#A39A8F]"
          >
            {CREATOR_HUB_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-end gap-2">
            <AuthButton variant="outline" size="sm" onClick={() => setCityModalOpen(false)}>
              Cancel
            </AuthButton>
            <AuthButton
              variant="primary"
              size="sm"
              disabled={cooldown.isLocked}
              onClick={handleCitySave}
            >
              Save City
            </AuthButton>
          </div>
        </div>
      </ProfileModal>

      <ProfileModal
        isOpen={languagesModalOpen}
        title="Languages Spoken (1–5)"
        description="Choose languages you create content in."
        onClose={() => setLanguagesModalOpen(false)}
      >
        <div className="flex flex-wrap gap-2 mb-5">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const selected = languages.includes(lang);
            const disabled = !selected && languages.length >= 5;
            return (
              <button
                key={lang}
                type="button"
                disabled={disabled}
                onClick={() => toggleLanguage(lang)}
                className={`px-3 py-1.5 rounded-full text-[12px] font-bold transition-colors ${
                  selected
                    ? 'bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F]'
                    : disabled
                      ? 'bg-[#F2ECE1] text-[#A39A8F] cursor-not-allowed'
                      : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                }`}
              >
                {selected ? `✓ ${lang}` : lang}
              </button>
            );
          })}
        </div>
        <div className="flex justify-end">
          <AuthButton variant="primary" size="sm" onClick={() => setLanguagesModalOpen(false)}>
            Done
          </AuthButton>
        </div>
      </ProfileModal>

      <UnsavedChangesModal
        isOpen={guard.modalOpen}
        onKeepEditing={guard.keepEditing}
        onDiscard={guard.discardAndNavigate}
      />
    </div>
  );
}

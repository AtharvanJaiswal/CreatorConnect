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

export default function PodcastDetailsPage() {
  const { accessToken } = useAuth();

  const [podcastName, setPodcastName] = useState('');
  const [rssFeedUrl, setRssFeedUrl] = useState('');
  const [releaseCadence, setReleaseCadence] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);

  const guard = useUnsavedChangesGuard({ podcastName, rssFeedUrl, releaseCadence });

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    profileService
      .getMeProfiles(accessToken)
      .then((res) => {
        if (!active) return;
        const p = res.podcaster;
        const nextName = p?.podcastName || '';
        const nextUrl = p?.rssFeedUrl || '';
        const nextCadence = p?.guestGuidelines || '';

        setPodcastName(nextName);
        setRssFeedUrl(nextUrl);
        setReleaseCadence(nextCadence);
        guard.markSavedSnapshot({
          podcastName: nextName,
          rssFeedUrl: nextUrl,
          releaseCadence: nextCadence,
        });
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load podcast details.');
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
    setUrlError(null);

    if (!podcastName.trim()) {
      setErrorMsg('Podcast show name is required.');
      return;
    }

    if (rssFeedUrl.trim() && !isValidHttpsUrl(rssFeedUrl.trim())) {
      setUrlError('Show URL must be a valid https:// URL.');
      return;
    }

    setSaving(true);
    try {
      await profileService.updatePodcasterProfile(
        {
          podcastName: podcastName.trim(),
          ...(rssFeedUrl.trim() ? { rssFeedUrl: rssFeedUrl.trim() } : {}),
          ...(releaseCadence.trim() ? { guestGuidelines: releaseCadence.trim() } : {}),
        },
        accessToken,
      );

      guard.markSavedSnapshot({ podcastName, rssFeedUrl, releaseCadence });
      guard.navigateWithGuard('/profile/social-accounts');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save podcast details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Podcast Details"
        title="Podcast Details"
        subtitle="Configure your podcast show name, distribution URL, and publishing cadence."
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
          <span>Loading podcast profile…</span>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)] space-y-4"
        >
          <AuthTextField
            id="podcast-show-name"
            label="Podcast Show Name"
            maxLength={150}
            value={podcastName}
            onChange={(e) => setPodcastName(e.target.value)}
            placeholder="Tech Pulse India"
            required
          />

          <AuthTextField
            id="podcast-show-url"
            label="Spotify / YouTube URL"
            type="url"
            value={rssFeedUrl}
            onChange={(e) => {
              setRssFeedUrl(e.target.value);
              setUrlError(null);
            }}
            error={urlError}
            placeholder="https://open.spotify.com/show/..."
          />

          <AuthTextField
            id="podcast-cadence"
            label="Release Cadence"
            maxLength={500}
            value={releaseCadence}
            onChange={(e) => setReleaseCadence(e.target.value)}
            placeholder="Weekly · Thursdays"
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

'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import type { ProfileVisibility } from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import { portfolioService } from '../../../../../lib/portfolio-service';
import {
  CLOUD_PROVIDERS,
  VISIBILITY_OPTIONS,
  type CloudProviderId,
} from '../../../../../lib/portfolio-config';
import {
  classifyCloudProviderUrl,
  openSafeExternalUrl,
  setBrandTagInTags,
} from '../../../../../lib/portfolio-utils';
import { CloudProviderPicker } from '../../../../../components/portfolio/CloudProviderPicker';
import { BrandTagBadge } from '../../../../../components/portfolio/BrandTagBadge';
import { TagVerifiedBrandModal } from '../../../../../components/portfolio/TagVerifiedBrandModal';
import { DriveAccessGuidanceModal } from '../../../../../components/portfolio/DriveAccessGuidanceModal';
import { PortfolioQuotaModal } from '../../../../../components/portfolio/PortfolioQuotaModal';
import { PortfolioWorkerGuard } from '../../../../../components/portfolio/PortfolioWorkerGuard';
import { UnsavedChangesModal } from '../../../../../components/profile/UnsavedChangesModal';
import { PageContainer } from '../../../../../components/layout/PageContainer';
import { useUnsavedChangesGuard } from '../../../../../components/profile/useUnsavedChangesGuard';
import { AuthButton } from '../../../../../components/auth/AuthButton';

export default function AddCloudLinkPage() {
  const router = useRouter();
  const { user, accessToken, isLoading: authLoading } = useAuth();

  const [step, setStep] = useState<1 | 2>(1);
  const [provider, setProvider] = useState<CloudProviderId>('GOOGLE_DRIVE');
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState<ProfileVisibility>('PUBLIC');
  const [description, setDescription] = useState('');
  const [brandName, setBrandName] = useState<string | null>(null);
  const [tagsText, setTagsText] = useState('');

  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [quotaUsed, setQuotaUsed] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const guard = useUnsavedChangesGuard({
    provider,
    url,
    title,
    visibility,
    description,
    brandName,
    tagsText,
  });

  useEffect(() => {
    guard.markSavedSnapshot({
      provider: 'GOOGLE_DRIVE',
      url: '',
      title: '',
      visibility: 'PUBLIC',
      description: '',
      brandName: null,
      tagsText: '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authLoading || !accessToken || !user?.id) return;
    portfolioService
      .listOwnerItems(user.id, accessToken)
      .then((res) => setQuotaUsed(res.quotaUsed))
      .catch(() => {});
  }, [authLoading, accessToken, user?.id]);

  const handleUrlChange = (nextUrl: string) => {
    setUrl(nextUrl);
    setErrorMsg(null);
    const classified = classifyCloudProviderUrl(nextUrl);
    if (classified.provider) {
      setProvider(classified.provider);
    }
  };

  const handleContinueStep2 = () => {
    const check = classifyCloudProviderUrl(url);
    if (!check.valid) {
      setErrorMsg(check.error || 'Enter a valid https:// URL.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Enter a project title.');
      return;
    }
    setErrorMsg(null);
    setStep(2);
  };

  const commitSave = async () => {
    if (!accessToken) {
      router.push('/login?redirect=/portfolio/add/link');
      return;
    }
    const check = classifyCloudProviderUrl(url);
    if (!check.valid || !check.normalizedUrl) {
      setErrorMsg(check.error || 'Invalid cloud URL.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const baseTags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 18);
      const finalTags = setBrandTagInTags(baseTags, brandName);

      await portfolioService.createItem(
        {
          title: title.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
          externalUrl: check.normalizedUrl,
          visibility,
          tags: finalTags,
        },
        accessToken,
      );

      guard.markSavedSnapshot({
        provider,
        url,
        title,
        visibility,
        description,
        brandName,
        tagsText,
      });
      router.push('/portfolio');
    } catch (err: unknown) {
      if (portfolioService.isQuotaLimitError(err)) {
        setQuotaModalOpen(true);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save cloud link.');
      }
    } finally {
      setSaving(false);
    }
  };

  const selectedProviderCfg = CLOUD_PROVIDERS.find((p) => p.id === provider) || CLOUD_PROVIDERS[0]!;

  return (
    <PortfolioWorkerGuard>
      <PageContainer variant="narrow" padded={false} className="pb-12">
        <button
          type="button"
          onClick={() => guard.navigateWithGuard('/portfolio')}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to My Portfolio</span>
        </button>

        <section className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 sm:p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[20px] font-black text-[#14110F]">Link Cloud Folder</h1>
            <span className="px-3 py-1 rounded-full bg-[#F2ECE1] text-[11.5px] font-bold text-[#14110F]">
              Step {step} of 2
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="h-1 rounded-full bg-[#14110F]" />
            <div className={`h-1 rounded-full ${step === 2 ? 'bg-[#14110F]' : 'bg-[#E7E0D5]'}`} />
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] p-3 text-[12.5px] font-semibold text-[#D8483C]"
            >
              {errorMsg}
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-4">
              <CloudProviderPicker
                selectedProvider={provider}
                onSelectProvider={setProvider}
                url={url}
              />

              <div>
                <label
                  htmlFor="cloud-folder-url"
                  className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Public Folder / File URL *
                </label>
                <input
                  id="cloud-folder-url"
                  type="url"
                  value={url}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  placeholder={selectedProviderCfg.placeholderUrl}
                  className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] bg-white text-[13px] font-semibold text-[#14110F]"
                />
              </div>

              <div>
                <label
                  htmlFor="cloud-title"
                  className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Project Title *
                </label>
                <input
                  id="cloud-title"
                  type="text"
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Full Campaign Master Archive"
                  className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] bg-white text-[13.5px] font-semibold text-[#14110F]"
                />
              </div>

              <div>
                <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
                  Visibility
                </span>
                <div className="flex flex-wrap gap-2">
                  {VISIBILITY_OPTIONS.map((v) => (
                    <button
                      key={v.value}
                      type="button"
                      onClick={() => setVisibility(v.value)}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-bold ${
                        visibility === v.value
                          ? 'bg-[#14110F] text-white'
                          : 'bg-[#F2ECE1] text-[#14110F]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <AuthButton
                type="button"
                variant="primary"
                size="md"
                fullWidth
                onClick={handleContinueStep2}
              >
                Continue to Tags &amp; Attribution →
              </AuthButton>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="cloud-desc"
                  className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Project Notes &amp; Deliverables Included
                </label>
                <textarea
                  id="cloud-desc"
                  rows={4}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe footage resolution, licensing, camera gear, or cut versions…"
                  className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] p-3 text-[13px] text-[#14110F]"
                />
              </div>

              <div>
                <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
                  Verified Brand Partnership
                </span>
                <div className="rounded-[13px] border-[1.5px] border-[#FFE486] bg-[#FFF9E6] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  {brandName ? (
                    <BrandTagBadge brandName={brandName} />
                  ) : (
                    <span className="text-[12.5px] font-semibold text-[#6F675E]">
                      Optional — link a verified brand partner
                    </span>
                  )}
                  <div className="flex items-center gap-2">
                    {brandName ? (
                      <button
                        type="button"
                        onClick={() => setBrandName(null)}
                        className="text-[11.5px] font-bold text-[#D8483C]"
                      >
                        Clear
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setBrandModalOpen(true)}
                      className="text-[12px] font-extrabold text-[#14110F] hover:underline"
                    >
                      {brandName ? 'Change →' : 'Select Brand →'}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="cloud-tags"
                  className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Tags (comma-separated)
                </label>
                <input
                  id="cloud-tags"
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="Commercials, OTT, 4K"
                  className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] text-[13px] text-[#14110F]"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <AuthButton type="button" variant="outline" size="md" onClick={() => setStep(1)}>
                  Back
                </AuthButton>
                <AuthButton
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={saving}
                  className="flex-1"
                  onClick={() => setGuidanceOpen(true)}
                >
                  {saving ? 'Saving Folder Link…' : 'Save Folder Link'}
                </AuthButton>
              </div>
            </div>
          )}
        </section>

        <TagVerifiedBrandModal
          isOpen={brandModalOpen}
          token={accessToken}
          onClose={() => setBrandModalOpen(false)}
          onSelectBrand={setBrandName}
        />

        <DriveAccessGuidanceModal
          isOpen={guidanceOpen}
          url={url}
          onClose={() => setGuidanceOpen(false)}
          onOpenLinkToCheck={() => {
            openSafeExternalUrl(url);
          }}
          onSaveAnyway={() => {
            setGuidanceOpen(false);
            commitSave();
          }}
        />

        <PortfolioQuotaModal
          isOpen={quotaModalOpen}
          used={quotaUsed}
          limit={null}
          onClose={() => setQuotaModalOpen(false)}
        />

        <UnsavedChangesModal
          isOpen={guard.modalOpen}
          onKeepEditing={guard.keepEditing}
          onDiscard={guard.discardAndNavigate}
        />
      </PageContainer>
    </PortfolioWorkerGuard>
  );
}

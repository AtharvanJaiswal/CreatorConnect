'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import type { PortfolioItemResponse, ProfileVisibility } from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import { portfolioService } from '../../../../../lib/portfolio-service';
import { VISIBILITY_OPTIONS } from '../../../../../lib/portfolio-config';
import {
  classifyCloudProviderUrl,
  extractBrandTags,
  extractRegularTags,
  setBrandTagInTags,
} from '../../../../../lib/portfolio-utils';
import { BrandTagBadge } from '../../../../../components/portfolio/BrandTagBadge';
import { TagVerifiedBrandModal } from '../../../../../components/portfolio/TagVerifiedBrandModal';
import { DeletePortfolioModal } from '../../../../../components/portfolio/DeletePortfolioModal';
import { PortfolioMediaUploader } from '../../../../../components/media/PortfolioMediaUploader';
import { UnsavedChangesModal } from '../../../../../components/profile/UnsavedChangesModal';
import { useUnsavedChangesGuard } from '../../../../../components/profile/useUnsavedChangesGuard';
import { AuthButton } from '../../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../../components/layout/PageContainer';

function EditPortfolioItemInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const itemId = searchParams?.get('id') || '';
  const { accessToken, isLoading: authLoading } = useAuth();

  const [item, setItem] = useState<PortfolioItemResponse | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [brandName, setBrandName] = useState<string | null>(null);
  const [tagsText, setTagsText] = useState('');
  const [visibility, setVisibility] = useState<ProfileVisibility>('PUBLIC');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const guard = useUnsavedChangesGuard({
    title,
    description,
    externalUrl,
    brandName,
    tagsText,
    visibility,
  });

  useEffect(() => {
    if (authLoading) return;
    if (!itemId) {
      setLoading(false);
      return;
    }
    if (!accessToken) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    portfolioService
      .getItem(itemId, accessToken)
      .then((loaded) => {
        if (!active) return;
        const initBrand = extractBrandTags(loaded.tags || [])[0] || null;
        const initTags = extractRegularTags(loaded.tags || []).join(', ');
        const initDesc = loaded.description || '';
        const initExt = loaded.externalUrl || '';

        setItem(loaded);
        setTitle(loaded.title);
        setDescription(initDesc);
        setExternalUrl(initExt);
        setBrandName(initBrand);
        setTagsText(initTags);
        setVisibility(loaded.visibility);
        guard.markSavedSnapshot({
          title: loaded.title,
          description: initDesc,
          externalUrl: initExt,
          brandName: initBrand,
          tagsText: initTags,
          visibility: loaded.visibility,
        });
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load portfolio item.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, itemId, accessToken]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !accessToken) return;

    if (!title.trim()) {
      setErrorMsg('Project title is required.');
      return;
    }

    if (externalUrl.trim()) {
      const check = classifyCloudProviderUrl(externalUrl);
      if (!check.valid) {
        setErrorMsg(check.error || 'External URL must be a valid https:// link.');
        return;
      }
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const regularTags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 18);
      const finalTags = setBrandTagInTags(regularTags, brandName);

      await portfolioService.updateItem(
        item.id,
        {
          title: title.trim(),
          description: description.trim(),
          ...(externalUrl.trim() ? { externalUrl: externalUrl.trim() } : {}),
          visibility,
          tags: finalTags,
        },
        accessToken,
      );

      guard.markSavedSnapshot({
        title,
        description,
        externalUrl,
        brandName,
        tagsText,
        visibility,
      });
      router.push('/portfolio');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!item || !accessToken) return;
    await portfolioService.deleteItem(item.id, accessToken);
    router.push('/portfolio');
  };

  return (
    <PageContainer variant="narrow" padded={false} className="pb-12">
      <button
        type="button"
        onClick={() => guard.navigateWithGuard('/portfolio')}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to My Portfolio</span>
      </button>

      {loading ? (
        <div className="h-72 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
      ) : !itemId || !item ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-8 text-center space-y-3">
          <h1 className="text-[19px] font-black text-[#14110F]">
            {errorMsg || 'Select a portfolio project to edit'}
          </h1>
          <p className="text-[13px] text-[#6F675E]">
            Choose any project from your portfolio workspace to edit metadata, visibility, or brand
            tags.
          </p>
          <Link
            href="/portfolio"
            className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
          >
            Go to My Portfolio →
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 sm:p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[20px] font-black text-[#14110F]">Edit Project</h1>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="text-[12px] font-extrabold text-[#D8483C] hover:underline"
            >
              Delete Item
            </button>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] p-3 text-[12.5px] font-semibold text-[#D8483C]"
            >
              {errorMsg}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="edit-title"
              className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
            >
              Project Title
            </label>
            <input
              id="edit-title"
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] text-[13.5px] font-semibold text-[#14110F]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-desc"
              className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
            >
              Description
            </label>
            <textarea
              id="edit-desc"
              rows={4}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] p-3 text-[13px] text-[#14110F]"
            />
          </div>

          {item.externalUrl !== null ? (
            <div>
              <label
                htmlFor="edit-external-url"
                className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
              >
                Cloud Folder URL
              </label>
              <input
                id="edit-external-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] text-[13px] font-mono text-[#14110F]"
              />
            </div>
          ) : null}

          <div>
            <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
              Verified Brand Partnership
            </span>
            <div className="rounded-[13px] border-[1.5px] border-[#FFE486] bg-[#FFF9E6] px-3.5 py-2.5 flex items-center justify-between gap-2">
              {brandName ? (
                <BrandTagBadge brandName={brandName} />
              ) : (
                <span className="text-[12.5px] font-semibold text-[#6F675E]">No brand tagged</span>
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
                  Change →
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-tags"
              className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
            >
              Tags
            </label>
            <input
              id="edit-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Commercials, OTT, 4K"
              className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] text-[13px] text-[#14110F]"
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

          <div>
            <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-2">
              Attached Media
            </span>
            <PortfolioMediaUploader
              portfolioItemId={item.id}
              initialVisibility={visibility}
              initialMedia={item.media ?? []}
              token={accessToken}
              onVisibilityChanged={(nextVis) => setVisibility(nextVis)}
            />
          </div>

          <AuthButton type="submit" variant="primary" size="md" fullWidth disabled={saving}>
            {saving ? 'Saving Changes…' : 'Save Changes'}
          </AuthButton>
        </form>
      )}

      <TagVerifiedBrandModal
        isOpen={brandModalOpen}
        token={accessToken}
        onClose={() => setBrandModalOpen(false)}
        onSelectBrand={setBrandName}
      />

      <DeletePortfolioModal
        isOpen={deleteOpen}
        projectTitle={title || 'this project'}
        onClose={() => setDeleteOpen(false)}
        onConfirmDelete={handleDelete}
      />

      <UnsavedChangesModal
        isOpen={guard.modalOpen}
        onKeepEditing={guard.keepEditing}
        onDiscard={guard.discardAndNavigate}
      />
    </PageContainer>
  );
}

export default function EditPortfolioItemPage() {
  return (
    <Suspense
      fallback={
        <PageContainer variant="narrow" padded={false}>
          <div className="h-72 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
        </PageContainer>
      }
    >
      <EditPortfolioItemInner />
    </Suspense>
  );
}

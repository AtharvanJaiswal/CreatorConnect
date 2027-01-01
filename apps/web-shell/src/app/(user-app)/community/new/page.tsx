'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ImagePlus, Info, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { apiClient } from '../../../../lib/api-client';
import { communityService } from '../../../../lib/community-service';
import {
  BRAND_WEEKLY_PROMO_LIMIT,
  COMMUNITY_BODY_MAX,
  computeBrandPromoQuota,
  countAuthorPostsLast7Days,
  extractUserPrimaryCity,
  markRulesAccepted,
  readRulesAccepted,
  slugifyCity,
  validateCommunityPostInput,
} from '../../../../lib/community-utils';
import type {
  CommunityDialogId,
  ManagedCommunity,
  UiCommunityPostType,
} from '../../../../types/community';
import { CommunityActionModal } from '../../../../components/community/CommunityActionModal';
import { AuthButton } from '../../../../components/auth/AuthButton';
import {
  DIRECT_UPLOAD_HELPER_NOTE,
  WEB_DIRECT_IMAGE_ACCEPT,
} from '../../../../lib/external-media-links';

const COMPOSER_TYPES: Array<{ key: UiCommunityPostType; label: string }> = [
  { key: 'DISCUSSION', label: 'Discussion' },
  { key: 'QUESTION', label: 'Question' },
  { key: 'OPPORTUNITY', label: 'Opportunity' },
  { key: 'EVENT', label: 'Event' },
  { key: 'INTRO', label: 'Intro' },
];

function NewCommunityPostContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, accessToken } = useAuth();

  const initialType =
    (searchParams?.get('type')?.toUpperCase() as UiCommunityPostType) || 'DISCUSSION';
  const initialCity = searchParams?.get('city') || '';

  const [postType, setPostType] = useState<UiCommunityPostType>(
    COMPOSER_TYPES.some((t) => t.key === initialType) ? initialType : 'DISCUSSION',
  );
  const [city, setCity] = useState(initialCity);
  const [selectedCommunityId, setSelectedCommunityId] = useState('');
  const [managedCommunities, setManagedCommunities] = useState<ManagedCommunity[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string | undefined;
    body?: string | undefined;
    tags?: string | undefined;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [brandPostsThisWeek, setBrandPostsThisWeek] = useState(0);
  const [activeDialog, setActiveDialog] = useState<CommunityDialogId | null>(null);
  const [uploadedAssetId, setUploadedAssetId] = useState<string | null>(null);
  const [uploadedImageName, setUploadedImageName] = useState<string | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isBrandUser = Array.isArray(user?.roles) && user.roles.includes('BRAND');
  const brandPromoQuota = computeBrandPromoQuota(brandPostsThisWeek, BRAND_WEEKLY_PROMO_LIMIT);

  const loadComposerContext = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [profileRes, followedRes, managedRes, recentPostsRes] = await Promise.all([
        apiClient
          .get<{ locationCity?: string | null }>('/api/v1/profiles/me', { token: accessToken })
          .catch(() => ({ locationCity: null })),
        communityService.getFollowedHubs(accessToken).catch(() => ({ cities: [] as string[] })),
        communityService.listCommunities({ limit: 50 }, accessToken).catch(() => ({
          items: [] as ManagedCommunity[],
          nextCursor: null,
          hasMore: false,
          total: 0,
        })),
        isBrandUser
          ? communityService.listPosts({ limit: 30 }, accessToken).catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] }),
      ]);

      const activeCommunities = (managedRes.items || []).filter((c) => c.status === 'ACTIVE');
      setManagedCommunities(activeCommunities);

      if (!initialCity) {
        const resolved = extractUserPrimaryCity(
          profileRes?.locationCity,
          followedRes?.cities || [],
        );
        if (resolved) setCity(resolved);
      }

      if (isBrandUser && user?.id) {
        setBrandPostsThisWeek(countAuthorPostsLast7Days(recentPostsRes.items || [], user.id));
      }

      if (!readRulesAccepted(user?.id)) {
        setActiveDialog('DLG-75');
      }
    } catch {
      // Non-fatal composer context fetch
    }
  }, [accessToken, initialCity, isBrandUser, user?.id]);

  useEffect(() => {
    void loadComposerContext();
  }, [loadComposerContext]);

  const handleDiscard = () => {
    if (title.trim() || body.trim() || tagsRaw.trim()) {
      setActiveDialog('DLG-68');
    } else {
      router.push('/community');
    }
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !accessToken) return;

    setUploadingImage(true);
    setUploadError(null);
    setUploadProgress(0);
    try {
      const asset = await communityService.uploadCommunityPostImage(file, accessToken, (pct) => {
        setUploadProgress(pct);
      });
      setUploadedAssetId(asset.id);
      setUploadedImageName(asset.originalName || file.name);
      setUploadedPreviewUrl(asset.thumbnailUrl || asset.previewUrl || asset.url || null);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload post image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!readRulesAccepted(user?.id)) {
      setActiveDialog('DLG-75');
      return;
    }

    if (isBrandUser && brandPromoQuota.isExhausted) {
      setActiveDialog('DLG-74');
      return;
    }

    const validation = validateCommunityPostInput({ title, body, tags: tagsRaw });
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }
    setFieldErrors({});

    if (!accessToken) {
      setSubmitError('Please sign in to publish a community post.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await communityService.createPost(
        {
          title: title.trim(),
          body: body.trim(),
          type: postType,
          ...(selectedCommunityId ? { communityId: selectedCommunityId } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(uploadedAssetId ? { mediaAssetId: uploadedAssetId } : {}),
          tags: validation.sanitizedTags,
        },
        accessToken,
      );
      router.push(`/community/posts/${created.id}`);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to publish community post.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[920px] mx-auto space-y-5 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleDiscard}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#14110F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to City Community</span>
        </button>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E0D5] text-[10.5px] font-mono font-bold text-[#6F675E]">
          J06 · COMPOSER
        </span>
      </div>

      <form
        onSubmit={handlePublish}
        className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-6 sm:p-7 shadow-[0_6px_24px_rgba(20,17,15,0.04)] space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-[22px] font-black text-[#14110F]">New Community Post</h1>
            <p className="text-[12.5px] text-[#6F675E]">
              Share local collaborations, studio tips, paid crew calls, or city meetups.
            </p>
          </div>
          {isBrandUser ? (
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${
                brandPromoQuota.isExhausted
                  ? 'bg-[#FDECEB] text-[#D8483C]'
                  : 'bg-[#FFF5DD] text-[#C98A16]'
              }`}
            >
              Brand Promo Quota: {brandPromoQuota.used} / {brandPromoQuota.limit} this week
            </span>
          ) : null}
        </div>

        {/* Post Type Selector + DLG-67 Sheet Trigger */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]">
              Post Type
            </span>
            <button
              type="button"
              onClick={() => setActiveDialog('DLG-67')}
              className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-[#14110F] underline"
            >
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              <span>Compare Post Types</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {COMPOSER_TYPES.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPostType(opt.key)}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold border-[1.5px] transition-colors ${
                  postType === opt.key
                    ? 'bg-[#14110F] border-[#14110F] text-white'
                    : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Community / City Hub Selection (Populated dynamically from live API) */}
        <div>
          <label
            htmlFor="composer-city"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
          >
            Community / City Hub
          </label>
          <select
            id="composer-city"
            value={selectedCommunityId || city}
            onChange={(e) => {
              const val = e.target.value;
              const match = managedCommunities.find((c) => c.id === val);
              if (match) {
                setSelectedCommunityId(match.id);
                setCity(match.city);
              } else {
                setSelectedCommunityId('');
                setCity(val);
              }
            }}
            className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3.5 py-2.5 text-[13px] font-semibold text-[#14110F]"
          >
            <option value="">Use my profile primary city</option>
            {managedCommunities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.city})
              </option>
            ))}
            {city &&
            !managedCommunities.some((c) => c.city.toLowerCase() === city.toLowerCase()) ? (
              <option value={city}>{city} Hub</option>
            ) : null}
          </select>
          {managedCommunities.length === 0 ? (
            <p className="text-[11px] text-[#6F675E] mt-1">
              No active communities yet — posts will route to your city feed if set.
            </p>
          ) : null}
        </div>

        {/* Title */}
        <div>
          <label
            htmlFor="composer-title"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
          >
            Title *
          </label>
          <input
            id="composer-title"
            type="text"
            required
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: undefined }));
            }}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? 'composer-title-error' : undefined}
            placeholder="Best natural-light studios near Sector 62?"
            className="w-full rounded-[13px] border-[1.5px] border-[#14110F] bg-[#FAF6EF] px-3.5 py-2.5 text-[13.5px] font-bold text-[#14110F]"
          />
          {fieldErrors.title ? (
            <p id="composer-title-error" className="text-[11.5px] font-bold text-[#D8483C] mt-1">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>

        {/* Body + Live Mono Counter */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="composer-body"
              className="text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]"
            >
              Details *
            </label>
            <span
              data-testid="composer-body-counter"
              className={`font-mono text-[11px] font-bold ${
                body.trim().length > COMMUNITY_BODY_MAX ? 'text-[#D8483C]' : 'text-[#A39A8F]'
              }`}
            >
              {body.trim().length} / {COMMUNITY_BODY_MAX}
            </span>
          </div>
          <textarea
            id="composer-body"
            rows={5}
            required
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              if (fieldErrors.body) setFieldErrors((p) => ({ ...p, body: undefined }));
            }}
            aria-invalid={Boolean(fieldErrors.body)}
            aria-describedby={fieldErrors.body ? 'composer-body-error' : undefined}
            placeholder="Share full context, location details, dates, or budget range..."
            className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-3.5 text-[13px] text-[#14110F]"
          />
          {fieldErrors.body ? (
            <p id="composer-body-error" className="text-[11.5px] font-bold text-[#D8483C] mt-1">
              {fieldErrors.body}
            </p>
          ) : null}
          <p className="text-[11px] text-[#6F675E] mt-1.5">{DIRECT_UPLOAD_HELPER_NOTE}</p>
        </div>

        {/* Hashtags */}
        <div>
          <label
            htmlFor="composer-tags"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
          >
            Hashtags (up to 5, comma-separated)
          </label>
          <input
            id="composer-tags"
            type="text"
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            placeholder="noida-studios, lighting, fashion"
            className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3.5 py-2 text-[12.5px] text-[#14110F]"
          />
          {fieldErrors.tags ? (
            <p className="text-[11.5px] font-bold text-[#D8483C] mt-1">{fieldErrors.tags}</p>
          ) : null}
        </div>

        {/* Community Image Upload (JPEG / PNG / WebP, max 10 MiB) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]">
              Attach Image (Optional · JPEG, PNG, WebP · Max 10 MiB)
            </span>
            {uploadedAssetId ? (
              <button
                type="button"
                onClick={() => {
                  setUploadedAssetId(null);
                  setUploadedImageName(null);
                  setUploadedPreviewUrl(null);
                }}
                className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-[#D8483C]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove Image</span>
              </button>
            ) : null}
          </div>

          <label className="flex items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-dashed border-[#C9C0B5] bg-[#FAF6EF] px-4 py-3 cursor-pointer hover:border-[#14110F] transition-colors">
            <div className="flex items-center gap-2.5 min-w-0">
              <ImagePlus className="w-4 h-4 text-[#C98A16] shrink-0" aria-hidden="true" />
              <span className="text-[12.5px] font-bold text-[#14110F] truncate">
                {uploadingImage
                  ? `Uploading & scanning image (${uploadProgress}%)…`
                  : uploadedImageName
                    ? `Attached: ${uploadedImageName}`
                    : 'Choose an image to attach to this community post'}
              </span>
            </div>
            <span className="px-3 py-1 rounded-full bg-white border border-[#E7E0D5] text-[11px] font-extrabold text-[#14110F] shrink-0">
              Browse
            </span>
            <input
              type="file"
              accept={WEB_DIRECT_IMAGE_ACCEPT}
              disabled={uploadingImage || submitting}
              onChange={(e) => void handleImageSelect(e)}
              className="sr-only"
            />
          </label>

          {uploadedPreviewUrl ? (
            <div className="rounded-[14px] border border-[#E7E0D5] bg-[#FAF6EF] p-2">
              <img
                src={uploadedPreviewUrl}
                alt={uploadedImageName || 'Uploaded post preview'}
                className="max-h-56 w-auto rounded-[10px] object-contain"
              />
            </div>
          ) : null}

          {uploadError ? (
            <p role="alert" className="text-[11.5px] font-bold text-[#D8483C]">
              {uploadError}
            </p>
          ) : null}

          <div className="rounded-[14px] border-[1.5px] border-[#EED096] bg-gradient-to-r from-[#FFF5DD] to-[#FDF6E8] px-3.5 py-2.5 text-[11.5px] text-[#6E5118] flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#C98A16]" aria-hidden="true" />
            <span>
              Community uploads support <strong>JPEG, PNG, and WebP images</strong> up to 10 MiB
              (automatically scanned &amp; EXIF-stripped). Paste YouTube/Drive links in post details
              for videos or documents.
            </span>
          </div>
        </div>

        {submitError ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] p-3 text-[12.5px] font-bold text-[#D8483C]"
          >
            {submitError}
          </div>
        ) : null}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <AuthButton type="button" variant="outline" size="sm" onClick={handleDiscard}>
            Discard Draft
          </AuthButton>
          <div className="flex items-center gap-2">
            <Link
              href="/community/rules"
              className="text-[11.5px] font-bold text-[#6F675E] underline"
            >
              Read Hub Rules
            </Link>
            <AuthButton type="submit" variant="primary" size="md" loading={submitting}>
              Publish Post →
            </AuthButton>
          </div>
        </div>
      </form>

      {/* Dialogs DLG-67, DLG-68, DLG-74, DLG-75 */}
      <CommunityActionModal
        isOpen={Boolean(activeDialog)}
        dialogId={activeDialog || 'DLG-67'}
        selectedPostType={postType}
        brandWeeklyCount={brandPromoQuota.used}
        brandWeeklyLimit={brandPromoQuota.limit}
        onClose={() => setActiveDialog(null)}
        onSelectPostType={(nextType) => setPostType(nextType)}
        onConfirmDiscard={() => {
          setActiveDialog(null);
          router.push(city ? `/community/${slugifyCity(city)}` : '/community');
        }}
        onAgreeCommunityRules={() => {
          markRulesAccepted(user?.id);
          setActiveDialog(null);
        }}
      />
    </div>
  );
}

export default function NewCommunityPostPage() {
  return (
    <Suspense
      fallback={
        <div
          aria-busy="true"
          className="max-w-[760px] mx-auto h-96 rounded-[24px] bg-white border border-[#E7E0D5] animate-pulse"
        />
      }
    >
      <NewCommunityPostContent />
    </Suspense>
  );
}

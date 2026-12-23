'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { PortfolioItemResponse, PublicProfileResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import { portfolioService } from '../../../../../lib/portfolio-service';
import { discoveryService } from '../../../../../lib/discovery-service';
import { messagingWorkflowService } from '../../../../../lib/messaging-workflow-service';
import { VISIBILITY_OPTIONS } from '../../../../../lib/portfolio-config';
import {
  classifyCloudProviderUrl,
  extractBrandTags,
  extractRegularTags,
  formatPortfolioBytes,
  openSafeExternalUrl,
} from '../../../../../lib/portfolio-utils';
import { BrandTagBadge } from '../../../../../components/portfolio/BrandTagBadge';
import { ExternalLinkErrorModal } from '../../../../../components/portfolio/ExternalLinkErrorModal';
import { AuthButton } from '../../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../../components/layout/PageContainer';

export default function PortfolioItemViewerPage() {
  const params = useParams<{ slug: string; itemId: string }>();
  const router = useRouter();
  const slug = params?.slug ? decodeURIComponent(params.slug) : '';
  const itemId = params?.itemId ? decodeURIComponent(params.itemId) : '';
  const { user, accessToken } = useAuth();

  const [item, setItem] = useState<PortfolioItemResponse | null>(null);
  const [creator, setCreator] = useState<PublicProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [linkErrorOpen, setLinkErrorOpen] = useState(false);
  const [startingChat, setStartingChat] = useState(false);

  useEffect(() => {
    if (!itemId) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    Promise.all([
      portfolioService.getItem(itemId, accessToken),
      slug
        ? discoveryService
            .getPublicProfileBySlugOrId(slug, accessToken)
            .then((r) => r.profile)
            .catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([loadedItem, loadedProfile]) => {
        if (!active) return;
        setItem(loadedItem);
        setCreator(loadedProfile);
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
  }, [itemId, slug, accessToken]);

  const handleOpenExternal = () => {
    if (!item?.externalUrl) return;
    const launched = openSafeExternalUrl(item.externalUrl);
    if (!launched) {
      setLinkErrorOpen(true);
    }
  };

  const handleMessageCreator = async () => {
    const targetUserId = creator?.userId || item?.userId;
    if (!targetUserId) return;
    if (!accessToken) {
      router.push('/login?redirect=/messages');
      return;
    }
    setStartingChat(true);
    try {
      const conv = await messagingWorkflowService.createDirectConversation(
        { recipientId: targetUserId },
        accessToken,
      );
      router.push(`/messages/${encodeURIComponent(conv.id)}`);
    } catch {
      router.push('/messages');
    } finally {
      setStartingChat(false);
    }
  };

  const isBrandViewer = Boolean(user?.roles?.includes('BRAND'));
  const hireHref = isBrandViewer ? '/brand/briefs/new' : '/assignments';
  const primaryMedia = item?.media?.[0]?.mediaAsset;
  const mediaUrl = primaryMedia?.url || primaryMedia?.previewUrl || primaryMedia?.thumbnailUrl;
  const cloud = item?.externalUrl ? classifyCloudProviderUrl(item.externalUrl) : null;
  const vis = item ? VISIBILITY_OPTIONS.find((v) => v.value === item.visibility) : null;
  const brandTags = item ? extractBrandTags(item.tags || []) : [];
  const regularTags = item ? extractRegularTags(item.tags || []) : [];
  const totalBytes = item
    ? (item.media || []).reduce((sum, m) => sum + (m.mediaAsset?.byteSize || 0), 0)
    : 0;

  return (
    <PageContainer padded={false} className="pb-12">
      <Link
        href={slug ? `/portfolio/${encodeURIComponent(slug)}` : '/portfolio'}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Portfolio Showcase</span>
      </Link>

      {loading ? (
        <div className="h-80 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
      ) : errorMsg || !item ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 text-center space-y-3">
          <h1 className="text-[20px] font-black text-[#14110F]">Portfolio item unavailable</h1>
          <p className="text-[13px] text-[#6F675E]">
            {errorMsg || 'This showcase project does not exist or is set to private.'}
          </p>
          <Link
            href="/discover"
            className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
          >
            Explore Talent →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Preview Stage */}
          <div className="lg:col-span-7 rounded-[20px] bg-gradient-to-br from-[#14110F] to-[#2B2622] min-h-[320px] relative flex flex-col items-center justify-center p-6 text-white overflow-hidden">
            {totalBytes > 0 || item.media.length > 0 ? (
              <span className="absolute top-3.5 left-3.5 px-3 py-1 rounded-full bg-white/15 text-[10.5px] font-extrabold">
                {item.media.length} {item.media.length === 1 ? 'item' : 'items'}
                {totalBytes > 0 ? ` · ${formatPortfolioBytes(totalBytes)}` : ''}
              </span>
            ) : null}

            {cloud?.providerConfig ? (
              <span
                className={`absolute top-3.5 right-3.5 px-3 py-1 rounded-full text-[10.5px] font-extrabold ${cloud.providerConfig.badgeColorClass}`}
              >
                📁 {cloud.providerConfig.shortLabel}
              </span>
            ) : null}

            {primaryMedia?.mediaType === 'VIDEO' && primaryMedia.url ? (
              <video
                src={primaryMedia.url}
                controls
                className="w-full max-h-[380px] rounded-[14px]"
              />
            ) : primaryMedia?.mediaType === 'AUDIO' && primaryMedia.url ? (
              <audio src={primaryMedia.url} controls className="w-full max-w-[420px]" />
            ) : mediaUrl ? (
              <img
                src={mediaUrl}
                alt={item.title}
                className="w-full max-h-[380px] object-contain rounded-[14px]"
              />
            ) : (
              <>
                <div className="w-[66px] h-[66px] rounded-full bg-[#FFD64A]/20 border-[1.5px] border-[#FFD64A] grid place-items-center text-[24px] text-[#FFD64A] mb-3">
                  ▶
                </div>
                <div className="text-[14px] font-bold text-white/85 text-center">
                  {cloud?.providerConfig
                    ? `${cloud.providerConfig.name} Folder Preview`
                    : 'External Showcase Link'}
                </div>
              </>
            )}
          </div>

          {/* Right Metadata Card */}
          <aside className="lg:col-span-5 bg-white border border-[#E7E0D5] rounded-[20px] p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(20,17,15,0.035)]">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {brandTags.map((b) => (
                  <BrandTagBadge key={b} brandName={b} />
                ))}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${vis?.badgeClass || 'bg-[#E7F6EE] text-[#2E9E6B]'}`}
                >
                  {vis?.label || item.visibility}
                </span>
                {item.displayOrder === 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[#14110F] text-[11px] font-extrabold">
                    ★ Pinned
                  </span>
                ) : null}
              </div>

              <h1 className="text-[22px] font-black tracking-tight text-[#14110F] leading-snug">
                {item.title}
              </h1>

              {item.description ? (
                <p className="text-[13px] text-[#6F675E] leading-relaxed whitespace-pre-wrap">
                  {item.description}
                </p>
              ) : null}

              {regularTags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {regularTags.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-1 rounded-full bg-[#F2ECE1] text-[#14110F] text-[11.5px] font-bold"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              ) : null}

              {item.externalUrl ? (
                <AuthButton
                  type="button"
                  variant="outline"
                  size="sm"
                  fullWidth
                  onClick={handleOpenExternal}
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>↗ Open Folder in Browser</span>
                </AuthButton>
              ) : null}
            </div>

            <div className="flex gap-2.5 pt-3 border-t border-[#EFE9DF]">
              <AuthButton
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                disabled={startingChat}
                onClick={handleMessageCreator}
              >
                {startingChat ? 'Opening Chat…' : 'Message Creator'}
              </AuthButton>
              <Link
                href={hireHref}
                className="flex-1 inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
              >
                Hire for Work
              </Link>
            </div>
          </aside>
        </div>
      )}

      <ExternalLinkErrorModal
        isOpen={linkErrorOpen}
        url={item?.externalUrl || ''}
        onClose={() => setLinkErrorOpen(false)}
      />
    </PageContainer>
  );
}

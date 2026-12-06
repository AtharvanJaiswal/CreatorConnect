'use client';

import React, { useRef, useState } from 'react';
import {
  ImagePlus,
  ArrowUp,
  ArrowDown,
  Trash2,
  RefreshCw,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Globe,
} from 'lucide-react';
import type {
  MediaAssetResponse,
  MediaProcessingStage,
  PortfolioMediaResponse,
} from '@creatorconnect/contracts';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  attachMediaToPortfolio,
  deleteMediaAsset,
  detachPortfolioMediaItem,
  executeMediaUploadFlow,
  formatBytes,
  inspectSelectedImage,
  reorderPortfolioMediaItems,
  updatePortfolioVisibility,
} from '../../lib/media-upload';

export interface PortfolioAttachmentDraft {
  localId: string;
  file?: File | undefined;
  previewUrl?: string | undefined;
  originalName: string;
  byteSize: number;
  width?: number | null | undefined;
  height?: number | null | undefined;
  stage: MediaProcessingStage | 'CANCELLED';
  percent: number;
  error?: string | undefined;
  mediaAssetId?: string | undefined;
  portfolioMediaId?: string | undefined;
  signedUrl?: string | null | undefined;
}

export interface PortfolioMediaUploaderProps {
  portfolioItemId: string;
  initialVisibility?: 'PUBLIC' | 'UNLISTED' | 'PRIVATE';
  initialMedia?: PortfolioMediaResponse[];
  token?: string | null;
  maxImages?: number;
  onChanged?: () => void;
  onVisibilityChanged?: (visibility: 'PUBLIC' | 'UNLISTED' | 'PRIVATE') => void;
}

function mapServerMediaToDraft(pm: PortfolioMediaResponse): PortfolioAttachmentDraft {
  return {
    localId: pm.id,
    originalName: pm.mediaAsset.originalName,
    byteSize: pm.mediaAsset.byteSize,
    width: pm.mediaAsset.width,
    height: pm.mediaAsset.height,
    stage:
      pm.mediaAsset.status === 'ACTIVE'
        ? 'READY'
        : pm.mediaAsset.status === 'REJECTED_INVALID'
          ? 'REJECTED'
          : pm.mediaAsset.processingStage || 'SCANNING',
    percent: pm.mediaAsset.status === 'ACTIVE' ? 100 : 96,
    mediaAssetId: pm.mediaAssetId,
    portfolioMediaId: pm.id,
    signedUrl: pm.mediaAsset.thumbnailUrl || pm.mediaAsset.url,
  };
}

export function PortfolioMediaUploader({
  portfolioItemId,
  initialVisibility = 'PRIVATE',
  initialMedia = [],
  token = null,
  maxImages = 10,
  onChanged,
  onVisibilityChanged,
}: PortfolioMediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());

  const [items, setItems] = useState<PortfolioAttachmentDraft[]>(() =>
    initialMedia.map(mapServerMediaToDraft),
  );
  const [visibility, setVisibility] = useState<'PUBLIC' | 'UNLISTED' | 'PRIVATE'>(
    initialVisibility,
  );
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  const hasPendingOrFailed = items.some((it) => it.stage !== 'READY');
  const readyCount = items.filter((it) => it.stage === 'READY').length;
  const canPublish = readyCount > 0 && !hasPendingOrFailed && !isPublishing;

  const updateDraft = (localId: string, patch: Partial<PortfolioAttachmentDraft>) => {
    setItems((prev) => prev.map((it) => (it.localId === localId ? { ...it, ...patch } : it)));
  };

  const runUpload = async (draft: PortfolioAttachmentDraft, displayOrder: number) => {
    if (!draft.file) return;
    const controller = new AbortController();
    controllersRef.current.set(draft.localId, controller);

    try {
      const readyAsset: MediaAssetResponse = await executeMediaUploadFlow({
        file: draft.file,
        purpose: 'PORTFOLIO_IMAGE',
        portfolioId: portfolioItemId,
        token,
        signal: controller.signal,
        onStateChange: (st) => {
          updateDraft(draft.localId, {
            stage: st.stage === 'IDLE' ? 'UPLOADING' : st.stage,
            percent: st.percent,
            ...(st.assetId ? { mediaAssetId: st.assetId } : {}),
            ...(st.error ? { error: st.error } : {}),
          });
        },
      });

      const attached = await attachMediaToPortfolio(
        portfolioItemId,
        readyAsset.id,
        displayOrder,
        token,
      );

      updateDraft(draft.localId, {
        stage: 'READY',
        percent: 100,
        mediaAssetId: readyAsset.id,
        portfolioMediaId: attached.id,
        signedUrl:
          attached.mediaAsset.thumbnailUrl || attached.mediaAsset.url || readyAsset.thumbnailUrl,
        width: readyAsset.width,
        height: readyAsset.height,
        error: undefined,
      });
      onChanged?.();
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        updateDraft(draft.localId, { stage: 'CANCELLED', percent: 0, error: 'Upload cancelled.' });
        return;
      }
      updateDraft(draft.localId, {
        stage: 'FAILED',
        percent: 0,
        error: err?.message || 'Upload failed.',
      });
    } finally {
      controllersRef.current.delete(draft.localId);
    }
  };

  const handleSelectFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setBannerError(null);
    setBannerSuccess(null);

    if (items.length + fileList.length > maxImages) {
      setBannerError(`Maximum ${maxImages} portfolio images supported per item.`);
      return;
    }

    for (let idx = 0; idx < fileList.length; idx += 1) {
      const file = fileList[idx]!;
      const inspection = await inspectSelectedImage(file, 'PORTFOLIO_IMAGE');
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const previewUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : undefined;

      const draft: PortfolioAttachmentDraft = {
        localId,
        file,
        ...(previewUrl ? { previewUrl } : {}),
        originalName: file.name,
        byteSize: file.size,
        width: inspection.width ?? null,
        height: inspection.height ?? null,
        stage: inspection.valid ? 'UPLOADING' : 'REJECTED',
        percent: inspection.valid ? 5 : 0,
        ...(inspection.error ? { error: inspection.error } : {}),
      };

      const order = items.length + idx;
      setItems((prev) => [...prev, draft]);

      if (inspection.valid) {
        void runUpload(draft, order);
      }
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(targetIndex, 0, moved);
    setItems(reordered);
    setBannerError(null);

    const attachedItems = reordered
      .map((it, order) =>
        it.portfolioMediaId ? { id: it.portfolioMediaId, displayOrder: order } : null,
      )
      .filter((x): x is { id: string; displayOrder: number } => Boolean(x));

    if (attachedItems.length > 0) {
      try {
        await reorderPortfolioMediaItems(portfolioItemId, attachedItems, token);
        setBannerSuccess('Portfolio media order saved.');
        onChanged?.();
      } catch (err: any) {
        setBannerError(err?.message || 'Failed to reorder portfolio images.');
      }
    }
  };

  const handleRemove = async (draft: PortfolioAttachmentDraft) => {
    setBannerError(null);
    setBannerSuccess(null);

    const running = controllersRef.current.get(draft.localId);
    if (running) running.abort();

    try {
      if (draft.portfolioMediaId && draft.mediaAssetId) {
        await detachPortfolioMediaItem(portfolioItemId, draft.mediaAssetId, token);
        await deleteMediaAsset(draft.mediaAssetId, token);
      } else if (draft.mediaAssetId) {
        await deleteMediaAsset(draft.mediaAssetId, token);
      }

      if (draft.previewUrl) URL.revokeObjectURL(draft.previewUrl);
      setItems((prev) => prev.filter((it) => it.localId !== draft.localId));
      onChanged?.();
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to remove portfolio media safely.');
    }
  };

  const handlePublish = async () => {
    if (!canPublish) return;
    setIsPublishing(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await updatePortfolioVisibility(portfolioItemId, 'PUBLIC', token);
      setVisibility('PUBLIC');
      setBannerSuccess('Portfolio item published cleanly with all READY S3 assets.');
      onVisibilityChanged?.('PUBLIC');
      onChanged?.();
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to publish portfolio item.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <section
      aria-label="Portfolio Media Gallery Uploader"
      className="rounded-2xl border border-[#E7E0D5] bg-white p-5 space-y-4 font-sans-body"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-[#14110F]">
            Portfolio Images ({readyCount}/{items.length} READY)
          </h3>
          <p className="text-xs text-[#6F675E]">
            Add JPEG, PNG, or WebP images up to 10 MB. Reorder or remove attachments; publishing is
            enabled once all images pass scanning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
            onChange={handleSelectFiles}
            className="sr-only"
            id={`portfolio-media-file-input-${portfolioItemId}`}
            aria-label="Add portfolio images"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] text-xs font-bold text-[#14110F] hover:bg-[#F2ECE1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD64A]"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            Add Images
          </button>

          <button
            type="button"
            onClick={handlePublish}
            disabled={!canPublish}
            data-testid="portfolio-publish-button"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14110F] text-white text-xs font-bold hover:bg-[#2A2420] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD64A] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Globe className="w-3.5 h-3.5" />
            {visibility === 'PUBLIC' && readyCount > 0 && !hasPendingOrFailed
              ? 'Published (PUBLIC)'
              : isPublishing
                ? 'Publishing...'
                : 'Publish Portfolio'}
          </button>
        </div>
      </div>

      {bannerError && (
        <p role="alert" className="text-xs font-semibold text-[#D8483C]">
          {bannerError}
        </p>
      )}
      {bannerSuccess && (
        <p role="status" className="text-xs font-semibold text-[#1F7A4D]">
          {bannerSuccess}
        </p>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E7E0D5] bg-[#FAF6EF] py-8 text-center text-xs text-[#6F675E]">
          No images attached yet. Add at least one verified image before publishing.
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item, idx) => {
            const thumb = item.signedUrl || item.previewUrl;
            const isBusy =
              item.stage === 'UPLOADING' ||
              item.stage === 'SCANNING' ||
              item.stage === 'PROCESSING';

            return (
              <li
                key={item.localId}
                data-testid={`portfolio-media-row-${idx}`}
                className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF]"
              >
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-white border border-[#E7E0D5] shrink-0 flex items-center justify-center">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={item.originalName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="w-5 h-5 text-[#6F675E]" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#14110F] truncate">
                      {item.originalName}
                    </span>
                    <span
                      data-testid={`portfolio-item-stage-${idx}`}
                      className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border border-[#E7E0D5] bg-white text-[#14110F]"
                    >
                      {isBusy && (
                        <Loader2 className="w-3 h-3 animate-spin motion-reduce:animate-none" />
                      )}
                      {item.stage === 'READY' && (
                        <CheckCircle2 className="w-3 h-3 text-[#1F7A4D]" />
                      )}
                      {(item.stage === 'FAILED' || item.stage === 'REJECTED') && (
                        <AlertTriangle className="w-3 h-3 text-[#D8483C]" />
                      )}
                      {item.stage}
                    </span>
                  </div>

                  <div className="text-[11px] text-[#6F675E] flex flex-wrap gap-3">
                    <span>{formatBytes(item.byteSize)}</span>
                    {item.width && item.height && (
                      <span>
                        {item.width}x{item.height} px
                      </span>
                    )}
                    {isBusy && <span>{item.percent}%</span>}
                  </div>

                  {item.error && (
                    <p className="text-[11px] font-semibold text-[#D8483C]">{item.error}</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isBusy && (
                    <button
                      type="button"
                      onClick={() => controllersRef.current.get(item.localId)?.abort()}
                      aria-label={`Cancel ${item.originalName}`}
                      className="p-1.5 rounded-lg border border-[#E7E0D5] bg-white hover:bg-[#F2ECE1]"
                    >
                      <X className="w-3.5 h-3.5 text-[#14110F]" />
                    </button>
                  )}

                  {(item.stage === 'FAILED' || item.stage === 'CANCELLED') && item.file && (
                    <button
                      type="button"
                      onClick={() => void runUpload(item, idx)}
                      aria-label={`Retry ${item.originalName}`}
                      className="p-1.5 rounded-lg bg-[#FFD64A] hover:bg-[#F5C736]"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#14110F]" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    aria-label={`Move ${item.originalName} up`}
                    className="p-1.5 rounded-lg border border-[#E7E0D5] bg-white hover:bg-[#F2ECE1] disabled:opacity-40"
                  >
                    <ArrowUp className="w-3.5 h-3.5 text-[#14110F]" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    aria-label={`Move ${item.originalName} down`}
                    className="p-1.5 rounded-lg border border-[#E7E0D5] bg-white hover:bg-[#F2ECE1] disabled:opacity-40"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-[#14110F]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemove(item)}
                    aria-label={`Remove ${item.originalName}`}
                    className="p-1.5 rounded-lg border border-[#F6C4C0] bg-[#FBE9E7] hover:bg-[#F7DCD9]"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#D8483C]" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

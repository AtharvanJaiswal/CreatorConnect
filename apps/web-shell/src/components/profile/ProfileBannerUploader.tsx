'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { MediaAssetResponse } from '@creatorconnect/contracts';
import {
  AlertTriangle,
  CheckCircle2,
  Crop,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BANNER_ALLOWED_MIME_TYPES,
  BANNER_TARGET_HEIGHT,
  BANNER_TARGET_WIDTH,
  computeBannerCropRect,
  cropImageToBannerBlob,
  validateBannerSourceFile,
} from '../../lib/banner-crop';
import {
  bindBannerToUser,
  executeBannerUploadFlow,
  removeProfileBanner,
  type UploadProgressState,
} from '../../lib/media-upload';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface ProfileBannerUploaderProps {
  initialBannerUrl?: string | null | undefined;
  token?: string | null | undefined;
  onBannerUpdated?: ((newBannerUrl: string | null, asset?: MediaAssetResponse) => void) | undefined;
}

export function ProfileBannerUploader({
  initialBannerUrl = null,
  token = null,
  onBannerUpdated,
}: ProfileBannerUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [confirmedBannerUrl, setConfirmedBannerUrl] = useState<string | null>(
    sanitizeRemoteImageUrl(initialBannerUrl),
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [focalYPercent, setFocalYPercent] = useState<number>(50);
  const [uploadState, setUploadState] = useState<UploadProgressState>({
    stage: 'IDLE',
    percent: 0,
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const clearPreviewCanvas = () => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    setConfirmedBannerUrl(sanitizeRemoteImageUrl(initialBannerUrl));
  }, [initialBannerUrl]);

  useEffect(() => {
    if (!selectedFile) {
      clearPreviewCanvas();
      return;
    }
    if (typeof createImageBitmap !== 'function') return;

    let cancelled = false;
    void createImageBitmap(selectedFile)
      .then((bitmap) => {
        if (cancelled) {
          bitmap.close();
          return;
        }
        const canvas = previewCanvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const crop = computeBannerCropRect(bitmap.width, bitmap.height, 50, focalYPercent);
            ctx.fillStyle = '#14110F';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(
              bitmap,
              crop.sx,
              crop.sy,
              crop.sw,
              crop.sh,
              0,
              0,
              canvas.width,
              canvas.height,
            );
          }
        }
        bitmap.close();
      })
      .catch(() => {
        // Ignore transient decode errors while updating local canvas preview
      });

    return () => {
      cancelled = true;
    };
  }, [selectedFile, focalYPercent]);

  const isBusy =
    uploadState.stage === 'UPLOADING' ||
    uploadState.stage === 'SCANNING' ||
    uploadState.stage === 'PROCESSING';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    setErrorMessage(null);

    const check = validateBannerSourceFile(file);
    if (!check.valid) {
      setErrorMessage(check.error || 'Invalid banner file.');
      setSelectedFile(null);
      clearPreviewCanvas();
      return;
    }

    setSelectedFile(file);
    setFocalYPercent(50);
  };

  const handleCancelSelection = () => {
    clearPreviewCanvas();
    setSelectedFile(null);
    setErrorMessage(null);
  };

  const handleCropAndUpload = async () => {
    if (!selectedFile || isBusy) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const croppedFile = await cropImageToBannerBlob(selectedFile, {
        focalYPercent,
        targetWidth: BANNER_TARGET_WIDTH,
        targetHeight: BANNER_TARGET_HEIGHT,
      });

      const asset = await executeBannerUploadFlow({
        file: croppedFile,
        token,
        signal: controller.signal,
        onStateChange: setUploadState,
      });

      await bindBannerToUser(asset.id, token);

      const nextUrl = sanitizeRemoteImageUrl(asset.previewUrl || asset.url || asset.thumbnailUrl);
      setConfirmedBannerUrl(nextUrl);
      clearPreviewCanvas();
      setSelectedFile(null);
      setStatusMessage('Cover banner cropped to 1584×396 and updated.');
      onBannerUpdated?.(nextUrl, asset);
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setUploadState({ stage: 'CANCELLED', percent: 0 });
        setErrorMessage('Banner upload cancelled.');
      } else {
        setUploadState({
          stage: 'FAILED',
          percent: 0,
          error: err instanceof Error ? err.message : 'Banner upload failed.',
        });
        setErrorMessage(err instanceof Error ? err.message : 'Banner upload failed.');
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleRemoveBanner = async () => {
    if (isRemoving || isBusy) return;
    setIsRemoving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await removeProfileBanner(token);
      setConfirmedBannerUrl(null);
      handleCancelSelection();
      setStatusMessage('Profile banner reset to default CreatorPeep gradient.');
      onBannerUpdated?.(null);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to remove profile banner.');
    } finally {
      setIsRemoving(false);
    }
  };

  const safeConfirmedBannerUrl = sanitizeRemoteImageUrl(confirmedBannerUrl);

  return (
    <div className="space-y-3" data-testid="profile-banner-uploader">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-extrabold text-[#14110F]">
            Profile Cover Banner (4:1 · {BANNER_TARGET_WIDTH}×{BANNER_TARGET_HEIGHT})
          </h3>
          <p className="text-[11.5px] text-[#6F675E]">
            JPG, PNG, or WebP up to 8 MB · automatically cropped client-side to LinkedIn-style 4:1
            dimensions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={BANNER_ALLOWED_MIME_TYPES.join(',')}
            onChange={handleFileChange}
            disabled={isBusy || isRemoving}
            className="hidden"
            aria-label="Choose profile banner image"
          />

          <button
            type="button"
            disabled={isBusy || isRemoving}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#FAF6EF] border border-[#14110F] text-[12px] font-extrabold text-[#14110F] hover:bg-[#F2ECE1] disabled:opacity-50"
          >
            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{confirmedBannerUrl ? 'Change Banner' : 'Upload Banner'}</span>
          </button>

          {confirmedBannerUrl && !selectedFile ? (
            <button
              type="button"
              disabled={isBusy || isRemoving}
              onClick={() => void handleRemoveBanner()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#FDECEB] border border-[#F2BCB8] text-[12px] font-extrabold text-[#D8483C] hover:bg-[#fbd7d4] disabled:opacity-50"
            >
              {isRemoving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Reset Default</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* 4:1 Aspect Ratio Preview Box */}
      <div className="relative w-full aspect-[4/1] rounded-[18px] overflow-hidden border-[1.5px] border-[#E7E0D5] bg-gradient-to-r from-[#14110F] via-[#2B2520] to-[#3B3228]">
        {selectedFile ? (
          <canvas
            ref={previewCanvasRef}
            width={BANNER_TARGET_WIDTH}
            height={BANNER_TARGET_HEIGHT}
            role="img"
            aria-label="Selected profile banner 4:1 preview"
            className="w-full h-full object-cover"
          />
        ) : safeConfirmedBannerUrl ? (
          <img
            src={safeConfirmedBannerUrl}
            alt="Profile banner preview"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center px-4 text-center">
            <span className="text-[12px] font-bold text-[#FAF6EF]/80">
              Default CreatorPeep Dark Header Gradient (1584 × 396)
            </span>
          </div>
        )}

        {selectedFile ? (
          <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-[#FFD64A] flex items-end justify-between p-2.5 bg-black/15">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#14110F]/85 text-[#FFD64A] text-[10.5px] font-extrabold">
              <Crop className="w-3 h-3" aria-hidden="true" />
              <span>
                4:1 Crop Guide ({BANNER_TARGET_WIDTH}×{BANNER_TARGET_HEIGHT})
              </span>
            </span>
          </div>
        ) : null}
      </div>

      {selectedFile ? (
        <div className="rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <label htmlFor="banner-focal-y" className="font-bold text-[#14110F]">
              Vertical Crop Focus ({focalYPercent}%)
            </label>
            <input
              id="banner-focal-y"
              type="range"
              min={0}
              max={100}
              value={focalYPercent}
              onChange={(e) => setFocalYPercent(Number(e.target.value))}
              disabled={isBusy}
              className="w-44 accent-[#14110F]"
            />
          </div>

          {isBusy ? (
            <div className="space-y-1.5">
              <div className="h-2 rounded-full bg-[#E7E0D5] overflow-hidden">
                <div
                  className="h-full bg-[#FFD64A] transition-all"
                  style={{ width: `${uploadState.percent}%` }}
                />
              </div>
              <div className="text-[11px] font-bold text-[#6F675E]">
                {uploadState.stage === 'UPLOADING'
                  ? `Uploading cropped banner (${uploadState.percent}%)…`
                  : 'Scanning & optimizing 4:1 banner…'}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelSelection}
                className="h-8 px-3 rounded-full bg-white border border-[#E7E0D5] text-[11.5px] font-bold text-[#6F675E]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCropAndUpload()}
                className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-[#FFD64A] border border-[#14110F] text-[11.5px] font-extrabold text-[#14110F]"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Crop &amp; Save Banner</span>
              </button>
            </div>
          )}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] px-3 py-2 text-[12px] font-bold text-[#D8483C] flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          className="rounded-[12px] border border-[#B6E09B] bg-[#F2FAF3] px-3 py-2 text-[12px] font-bold text-[#2E9E6B] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      ) : null}
    </div>
  );
}

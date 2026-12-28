'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Upload, X, RefreshCw, Trash2, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import type { MediaAssetResponse } from '@creatorconnect/contracts';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  bindAvatarToUser,
  executeMediaUploadFlow,
  formatBytes,
  inspectSelectedImage,
  removeUserAvatar,
  type ClientImageInspection,
  type UploadProgressState,
} from '../../lib/media-upload';

export interface ProfileAvatarUploaderProps {
  initialAvatarUrl?: string | null;
  displayName?: string;
  token?: string | null;
  onAvatarUpdated?: (newAvatarUrl: string | null, asset?: MediaAssetResponse) => void;
}

export function ProfileAvatarUploader({
  initialAvatarUrl = null,
  displayName = 'User',
  token = null,
  onAvatarUpdated,
}: ProfileAvatarUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Authoritative confirmed avatar URL preserved until replacement reaches READY
  const [confirmedAvatarUrl, setConfirmedAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [hasPendingPreview, setHasPendingPreview] = useState(false);
  const [inspection, setInspection] = useState<ClientImageInspection | null>(null);
  const [uploadState, setUploadState] = useState<UploadProgressState>({
    stage: 'IDLE',
    percent: 0,
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const isBusy =
    uploadState.stage === 'UPLOADING' ||
    uploadState.stage === 'SCANNING' ||
    uploadState.stage === 'PROCESSING';

  const clearPreviewUrl = () => {
    setHasPendingPreview(false);
    const canvas = previewCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  useEffect(() => {
    if (!hasPendingPreview || !isBusy || !selectedFile) return;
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
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          }
        }
        bitmap.close();
      })
      .catch(() => {
        // Ignore transient decode failures during preview rendering
      });

    return () => {
      cancelled = true;
    };
  }, [hasPendingPreview, isBusy, selectedFile]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    clearPreviewUrl();
    setStatusMessage(null);
    setSelectedFile(file);

    const check = await inspectSelectedImage(file, 'PROFILE_AVATAR');
    setInspection(check);

    if (!check.valid) {
      setUploadState({
        stage: 'REJECTED',
        percent: 0,
        error: check.error || 'Invalid image file.',
      });
      return;
    }

    setHasPendingPreview(true);

    await startUpload(file);
  };

  const startUpload = async (fileToUpload: File) => {
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setUploadState({ stage: 'UPLOADING', percent: 5 });
      const readyAsset = await executeMediaUploadFlow({
        file: fileToUpload,
        purpose: 'PROFILE_AVATAR',
        token,
        signal: controller.signal,
        onStateChange: (next) => setUploadState(next),
      });

      const updatedUser = await bindAvatarToUser(readyAsset.id, token);
      const nextUrl = updatedUser.avatarUrl || readyAsset.previewUrl || readyAsset.url || null;

      clearPreviewUrl();
      setConfirmedAvatarUrl(nextUrl);
      setSelectedFile(null);
      setUploadState({
        stage: 'READY',
        percent: 100,
        assetId: readyAsset.id,
        asset: readyAsset,
      });
      setStatusMessage('Profile avatar scanned, stripped of EXIF metadata, and updated.');
      onAvatarUpdated?.(nextUrl, readyAsset);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setUploadState({ stage: 'CANCELLED', percent: 0, error: 'Upload cancelled.' });
        return;
      }
      setUploadState({
        stage: 'FAILED',
        percent: 0,
        error: err?.message || 'Profile avatar upload failed.',
      });
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleRetry = async () => {
    if (!selectedFile || !inspection?.valid) return;
    await startUpload(selectedFile);
  };

  const handleRemove = async () => {
    setIsRemoving(true);
    setStatusMessage(null);
    try {
      await removeUserAvatar(token);
      clearPreviewUrl();
      setSelectedFile(null);
      setInspection(null);
      setConfirmedAvatarUrl(null);
      setUploadState({ stage: 'IDLE', percent: 0 });
      setStatusMessage('Profile avatar removed.');
      onAvatarUpdated?.(null);
    } catch (err: any) {
      setUploadState({
        stage: 'FAILED',
        percent: 0,
        error: err?.message || 'Could not remove avatar.',
      });
    } finally {
      setIsRemoving(false);
    }
  };

  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'U';

  return (
    <section
      aria-label="Profile Picture Uploader"
      className="rounded-2xl border border-[#E7E0D5] bg-white p-5 space-y-4 font-sans-body"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {/* Current authoritative avatar — stays intact until new upload reaches READY */}
        <div className="flex items-center gap-4">
          <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-[#E7E0D5] bg-[#FAF6EF] flex items-center justify-center shrink-0">
            {confirmedAvatarUrl ? (
              <img
                src={confirmedAvatarUrl}
                alt={`${displayName} current avatar`}
                data-testid="current-avatar-img"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-lg font-extrabold text-[#14110F]" data-testid="avatar-initials">
                {initials}
              </span>
            )}
          </div>

          {hasPendingPreview && isBusy && (
            <div className="flex flex-col items-center gap-1">
              <canvas
                ref={previewCanvasRef}
                width={48}
                height={48}
                role="img"
                aria-label="Pending replacement preview"
                data-testid="pending-avatar-preview"
                className="w-12 h-12 rounded-full object-cover border border-[#FFD64A] opacity-80"
              />
              <span className="text-[10px] font-semibold text-[#6F675E]">Pending</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#14110F]">Profile Picture (S3 Private)</h3>
            <p className="text-xs text-[#6F675E]">
              JPEG, PNG, or WebP up to 5 MB (min 64x64 px). Previous photo stays live until security
              scan passes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
              onChange={handleFileChange}
              className="sr-only"
              id="profile-avatar-file-input"
              aria-label="Select profile image file"
              disabled={isBusy || isRemoving}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={isBusy || isRemoving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14110F] text-white text-xs font-bold hover:bg-[#2A2420] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD64A] disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              Select Image
            </button>

            {isBusy && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E7E0D5] bg-white text-xs font-bold text-[#14110F] hover:bg-[#FAF6EF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD64A]"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}

            {(uploadState.stage === 'FAILED' || uploadState.stage === 'CANCELLED') &&
              selectedFile &&
              inspection?.valid && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FFD64A] text-[#14110F] text-xs font-bold hover:bg-[#F5C736] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14110F]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              )}

            {confirmedAvatarUrl && !isBusy && (
              <button
                type="button"
                onClick={handleRemove}
                disabled={isRemoving}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#F6C4C0] bg-[#FBE9E7] text-xs font-bold text-[#D8483C] hover:bg-[#F7DCD9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8483C] disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isRemoving ? 'Removing...' : 'Remove'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dimension & File Size Feedback */}
      {inspection && (
        <div
          className="text-xs text-[#6F675E] bg-[#FAF6EF] border border-[#E7E0D5] rounded-xl px-3 py-2 flex flex-wrap gap-4"
          data-testid="avatar-file-feedback"
        >
          <span>Size: {formatBytes(inspection.byteSize)}</span>
          {inspection.width && inspection.height && (
            <span>
              Dimensions: {inspection.width} x {inspection.height} px
            </span>
          )}
          <span>Type: {inspection.mimeType || 'unknown'}</span>
        </div>
      )}

      {/* Progress & Stage Indicator */}
      {uploadState.stage !== 'IDLE' && (
        <div className="space-y-1.5" role="status" aria-live="polite">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-[#14110F]">
              {isBusy && (
                <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
              )}
              {uploadState.stage === 'READY' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#1F7A4D]" />
              )}
              {(uploadState.stage === 'FAILED' || uploadState.stage === 'REJECTED') && (
                <AlertTriangle className="w-3.5 h-3.5 text-[#D8483C]" />
              )}
              Stage: <span data-testid="avatar-upload-stage">{uploadState.stage}</span>
            </span>
            <span>{uploadState.percent}%</span>
          </div>
          <div className="w-full h-2 bg-[#F2ECE1] rounded-full overflow-hidden">
            <div
              role="progressbar"
              aria-valuenow={uploadState.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-full bg-[#14110F] transition-all duration-200"
              style={{ width: `${uploadState.percent}%` }}
            />
          </div>
        </div>
      )}

      {uploadState.error && (
        <p role="alert" className="text-xs font-semibold text-[#D8483C]">
          {uploadState.error}
        </p>
      )}
      {statusMessage && (
        <p role="status" className="text-xs font-semibold text-[#1F7A4D]">
          {statusMessage}
        </p>
      )}
    </section>
  );
}

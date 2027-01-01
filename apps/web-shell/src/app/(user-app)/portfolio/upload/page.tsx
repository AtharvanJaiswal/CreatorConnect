'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, UploadCloud, X } from 'lucide-react';
import type { MediaType, ProfileVisibility } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { portfolioService } from '../../../../lib/portfolio-service';
import { MEDIA_CATEGORIES, VISIBILITY_OPTIONS } from '../../../../lib/portfolio-config';
import {
  formatPortfolioBytes,
  transitionUploadQueueItem,
  validateUploadFileForCategory,
  type UploadQueueItem,
} from '../../../../lib/portfolio-utils';
import { UploadQueueRow } from '../../../../components/portfolio/UploadQueueRow';
import { PortfolioQuotaModal } from '../../../../components/portfolio/PortfolioQuotaModal';
import { PortfolioWorkerGuard } from '../../../../components/portfolio/PortfolioWorkerGuard';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../components/layout/PageContainer';
import { DIRECT_UPLOAD_HELPER_NOTE } from '../../../../lib/external-media-links';

interface QueueEntry {
  item: UploadQueueItem;
  file: File;
}

export default function PortfolioMediaUploadPage() {
  const router = useRouter();
  const { accessToken } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MediaType>('IMAGE');
  const [visibility, setVisibility] = useState<ProfileVisibility>('PUBLIC');
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);

  const selectedCatCfg = MEDIA_CATEGORIES.find((c) => c.id === category) || MEDIA_CATEGORIES[0]!;

  const updateQueueItem = (id: string, updater: (prev: UploadQueueItem) => UploadQueueItem) => {
    setQueue((prev) =>
      prev.map((entry) => (entry.item.id === id ? { ...entry, item: updater(entry.item) } : entry)),
    );
  };

  const executeUpload = async (entry: QueueEntry) => {
    if (!accessToken) {
      router.push('/login?redirect=/portfolio/upload');
      return;
    }

    const controller = new AbortController();
    abortControllersRef.current.set(entry.item.id, controller);

    updateQueueItem(entry.item.id, (it) => transitionUploadQueueItem(it, { type: 'START' }));

    try {
      const result = await portfolioService.uploadAndCreatePortfolioItem({
        file: entry.file,
        mediaType: entry.item.mediaType,
        title: entry.item.title,
        visibility: entry.item.visibility,
        token: accessToken,
        signal: controller.signal,
        onProgress: ({ loadedBytes, percent, etaSeconds }) => {
          updateQueueItem(entry.item.id, (it) =>
            transitionUploadQueueItem(it, {
              type: 'PROGRESS',
              loadedBytes,
              percent,
              etaSeconds,
            }),
          );
        },
        onProcessing: (assetId) => {
          updateQueueItem(entry.item.id, (it) =>
            transitionUploadQueueItem(it, { type: 'PROCESSING', assetId }),
          );
        },
      });

      updateQueueItem(entry.item.id, (it) =>
        transitionUploadQueueItem(it, {
          type: 'COMPLETE',
          assetId: result.asset.id,
          portfolioItemId: result.item.id,
        }),
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (portfolioService.isQuotaLimitError(err)) {
        setQuotaModalOpen(true);
      }
      if (code === 'UPLOAD_URL_EXPIRED') {
        updateQueueItem(entry.item.id, (it) => transitionUploadQueueItem(it, { type: 'EXPIRE' }));
      } else if (err instanceof DOMException && err.name === 'AbortError') {
        updateQueueItem(entry.item.id, (it) =>
          transitionUploadQueueItem(it, { type: 'FAIL', error: 'Paused by user — click Retry' }),
        );
      } else {
        updateQueueItem(entry.item.id, (it) =>
          transitionUploadQueueItem(it, {
            type: 'FAIL',
            error: err instanceof Error ? err.message : 'Upload failed — retry from byte 0',
          }),
        );
      }
    } finally {
      abortControllersRef.current.delete(entry.item.id);
    }
  };

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    const validation = validateUploadFileForCategory(file, category);
    if (!validation.valid) {
      setErrorMsg(validation.error);
      return;
    }
    setErrorMsg(null);
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleStartUpload = () => {
    if (!selectedFile) {
      setErrorMsg('Choose a file to upload.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Enter a project title.');
      return;
    }

    const validation = validateUploadFileForCategory(selectedFile, category);
    if (!validation.valid) {
      setErrorMsg(validation.error);
      return;
    }

    setErrorMsg(null);
    const entry: QueueEntry = {
      file: selectedFile,
      item: {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        fileName: selectedFile.name,
        byteSize: selectedFile.size,
        mimeType: selectedFile.type || 'application/octet-stream',
        mediaType: category,
        title: title.trim(),
        visibility,
        stage: 'QUEUED',
        percent: 0,
        loadedBytes: 0,
        etaSeconds: null,
      },
    };

    setQueue((prev) => [entry, ...prev]);
    setSelectedFile(null);
    setTitle('');
    void executeUpload(entry);
  };

  const handlePause = (id: string) => {
    abortControllersRef.current.get(id)?.abort();
  };

  const handleRetry = (id: string) => {
    const entry = queue.find((q) => q.item.id === id);
    if (entry) {
      void executeUpload(entry);
    }
  };

  return (
    <PortfolioWorkerGuard>
      <PageContainer padded={false} className="pb-12">
        <Link
          href="/portfolio"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to My Portfolio</span>
        </Link>

        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <h1 className="text-[25px] font-black tracking-tight text-[#14110F]">
              Upload Portfolio Media
            </h1>
            <p className="text-[13.5px] text-[#6F675E] mt-0.5">
              {DIRECT_UPLOAD_HELPER_NOTE}{' '}
              <Link href="/portfolio/add/link" className="font-bold text-[#14110F] underline">
                Share external video / Drive link →
              </Link>
            </p>
          </div>

          <span className="px-3 py-1 rounded-full bg-[#F2ECE1] text-[11.5px] font-bold text-[#14110F]">
            Limits · JPG/PNG/WebP 25 MB · PDF/DOC/DOCX/TXT 25 MB
          </span>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] p-3.5 text-[13px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {/* Left: Picker & Metadata */}
          <section className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(20,17,15,0.035)]">
            <div className="space-y-4">
              <label className="block border-2 border-dashed border-[#E7E0D5] hover:border-[#14110F] rounded-[18px] p-6 text-center bg-[#FAF6EF] cursor-pointer transition-colors">
                <UploadCloud className="w-7 h-7 mx-auto text-[#6F675E] mb-1.5" aria-hidden="true" />
                <div className="text-[13.5px] font-extrabold text-[#14110F]">
                  Drag &amp; drop files or browse computer
                </div>
                <div className="text-[11.5px] text-[#A39A8F] mt-0.5">
                  Active policy: {selectedCatCfg.limitLabel} (raw ceiling before compression)
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={selectedCatCfg.acceptAttr}
                  onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>

              {selectedFile ? (
                <div className="rounded-[14px] bg-[#FAF6EF] border border-[#E7E0D5] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-extrabold text-[#14110F] truncate">
                      {selectedFile.name}
                    </div>
                    <div className="text-[11px] font-mono text-[#A39A8F]">
                      {formatPortfolioBytes(selectedFile.size)} · {selectedFile.type || category}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Clear selected file"
                    onClick={() => setSelectedFile(null)}
                    className="text-[#A39A8F] hover:text-[#14110F]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="upload-title"
                  className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Project Title *
                </label>
                <input
                  id="upload-title"
                  type="text"
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Holi Campaign Reel 2026"
                  className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] text-[13.5px] font-semibold text-[#14110F]"
                />
              </div>

              <div>
                <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
                  Media Category &amp; Visibility
                </span>
                <div className="flex flex-wrap gap-2 mb-2">
                  {MEDIA_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setCategory(cat.id);
                        setErrorMsg(null);
                      }}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-bold ${
                        category === cat.id
                          ? 'bg-[#14110F] text-white'
                          : 'bg-[#F2ECE1] text-[#14110F]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {VISIBILITY_OPTIONS.map((v) => (
                    <button
                      key={v.value}
                      type="button"
                      onClick={() => setVisibility(v.value)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                        visibility === v.value
                          ? 'bg-[#E7F6EE] text-[#2E9E6B] border border-[#2E9E6B]/30'
                          : 'bg-[#FAF6EF] text-[#6F675E] border border-[#E7E0D5]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <AuthButton
              type="button"
              variant="dark"
              size="md"
              fullWidth
              onClick={handleStartUpload}
            >
              Start Upload
            </AuthButton>
          </section>

          {/* Right: Upload & Processing Queue */}
          <section className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(20,17,15,0.035)]">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-black text-[#14110F]">
                  Upload &amp; Processing Queue
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F3EEFD] text-[#4A377D] text-[11.5px] font-bold">
                  {queue.length} {queue.length === 1 ? 'file' : 'files'}
                </span>
              </div>

              {queue.length === 0 ? (
                <div className="rounded-[16px] border border-dashed border-[#E7E0D5] bg-[#FAF6EF] p-8 text-center text-[13px] text-[#6F675E]">
                  Queue is empty. Pick a media file and click <strong>Start Upload</strong> to
                  stream directly to S3.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {queue.map((entry) => (
                    <UploadQueueRow
                      key={entry.item.id}
                      item={entry.item}
                      onPause={handlePause}
                      onRetry={handleRetry}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2.5 pt-2">
              <AuthButton
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => fileInputRef.current?.click()}
              >
                Add Another
              </AuthButton>
              <AuthButton
                type="button"
                variant="dark"
                size="sm"
                className="flex-1"
                onClick={() => router.push('/portfolio')}
              >
                Done
              </AuthButton>
            </div>
          </section>
        </div>

        <PortfolioQuotaModal
          isOpen={quotaModalOpen}
          used={queue.length}
          limit={null}
          onClose={() => setQuotaModalOpen(false)}
        />
      </PageContainer>
    </PortfolioWorkerGuard>
  );
}

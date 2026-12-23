'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { PortfolioBannerPreview } from '../../../../components/portfolio/PortfolioBannerPreview';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../components/layout/PageContainer';

export default function PortfolioBannerPage() {
  const { user } = useAuth();
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
    };
  }, [previewObjectUrl]);

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    user?.email?.split('@')[0] ||
    'Creator';

  const handlePickBanner = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const nextUrl = URL.createObjectURL(file);
    setPreviewObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
  };

  return (
    <PageContainer variant="narrow" padded={false} className="pb-12">
      <Link
        href="/portfolio"
        className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to My Portfolio</span>
      </Link>

      <section className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 sm:p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[20px] font-black text-[#14110F]">Portfolio Banner</h1>
          <span className="px-3 py-1 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[11.5px] font-bold">
            Preview Only
          </span>
        </div>

        <PortfolioBannerPreview
          displayName={displayName}
          avatarUrl={user?.avatarUrl ?? null}
          previewImageUrl={previewObjectUrl}
        />

        <div
          role="status"
          className="rounded-[14px] bg-[#FFF5DD] border-[1.5px] border-[#F2D8A7] p-3.5 space-y-1"
        >
          <div className="text-[12.5px] font-extrabold text-[#C98A16]">
            ⚠ Banner saving not yet supported
          </div>
          <p className="text-[11.5px] text-[#6F675E] leading-relaxed">
            Profile service does not yet expose a <code className="font-mono">cover_url</code>{' '}
            field. Changes remain preview-only until backend support is live.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F] cursor-pointer">
            <span>🖼️ Photo Gallery</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePickBanner}
              className="sr-only"
            />
          </label>
          <label className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F] cursor-pointer">
            <span>📷 Camera</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePickBanner}
              className="sr-only"
            />
          </label>
        </div>

        <p className="text-[11.5px] text-[#A39A8F] text-center">
          Recommended: 1500 × 500 px · Local preview only
        </p>

        <div className="flex gap-2.5 pt-2">
          <AuthButton
            type="button"
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => setPreviewObjectUrl(null)}
          >
            Remove Banner
          </AuthButton>
          <button
            type="button"
            disabled
            title="Profile service does not yet expose cover_url persistence."
            className="flex-1 min-h-[36px] px-4 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold opacity-45 cursor-not-allowed"
          >
            Save Banner
          </button>
        </div>
      </section>
    </PageContainer>
  );
}

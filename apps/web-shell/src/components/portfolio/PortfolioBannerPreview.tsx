'use client';

import React from 'react';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface PortfolioBannerPreviewProps {
  displayName: string;
  avatarUrl?: string | null | undefined;
  previewImageUrl?: string | null | undefined;
}

export function PortfolioBannerPreview({
  displayName,
  avatarUrl,
  previewImageUrl,
}: PortfolioBannerPreviewProps) {
  const safeAvatarUrl = sanitizeRemoteImageUrl(avatarUrl);
  const initial = displayName.trim().slice(0, 1).toUpperCase() || 'C';

  return (
    <div className="rounded-[16px] overflow-hidden border border-[#E7E0D5] bg-[#FAF6EF]">
      <div
        className="h-[108px] relative z-[1] bg-gradient-to-br from-[#C9B6F7] via-[#A6CCF7] to-[#B6E09B] bg-cover bg-center"
        style={previewImageUrl ? { backgroundImage: `url(${previewImageUrl})` } : undefined}
      >
        <span className="absolute right-2.5 bottom-2 px-2.5 py-0.5 rounded-full bg-[#14110F]/65 text-white text-[10px] font-bold">
          {previewImageUrl ? 'Local Preview' : 'Default Gradient Banner'}
        </span>
      </div>

      <div className="px-4 pb-3 flex items-center gap-3 relative z-[4]">
        <div className="w-[62px] h-[62px] rounded-full bg-[#FFD64A] border-[3px] border-white -mt-[34px] grid place-items-center text-[20px] font-black text-[#14110F] shadow-[0_6px_16px_rgba(20,17,15,0.14)] overflow-hidden shrink-0">
          {safeAvatarUrl ? (
            <img src={safeAvatarUrl} alt={displayName} className="w-full h-full object-cover" />
          ) : (
            initial
          )}
        </div>
        <div className="pt-1 text-[12px] font-extrabold text-[#14110F]">
          Uncropped round avatar overlay preview
        </div>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export function ProfilePreviewCard({
  displayName,
  roleLabel,
  city,
  bio,
  categories,
  avatarUrl,
  isVerified,
}: {
  displayName: string;
  roleLabel: string;
  city: string;
  bio: string;
  categories: string[];
  avatarUrl?: string | null;
  isVerified: boolean;
}) {
  const safeAvatarUrl = sanitizeRemoteImageUrl(avatarUrl);
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <aside
      id="preview"
      className="rounded-[20px] border border-[#E7E0D5] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)]"
      style={{ background: 'linear-gradient(180deg, #FFFFFF 0%, #FAF6EF 100%)' }}
    >
      <div className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#A39A8F] mb-3">
        Public Profile Preview
      </div>

      <div className="flex items-center gap-3 mb-3">
        {safeAvatarUrl ? (
          <img
            src={safeAvatarUrl}
            alt={`${displayName} avatar`}
            className="w-[54px] h-[54px] rounded-full object-cover border-2 border-[#14110F]"
          />
        ) : (
          <div className="w-[54px] h-[54px] rounded-full bg-[#FFD64A] border-2 border-[#14110F] grid place-items-center text-[18px] font-black text-[#14110F] shrink-0">
            {initials || 'CC'}
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[16px] font-black text-[#14110F] truncate">{displayName}</span>
            {isVerified ? (
              <ShieldCheck
                className="w-4 h-4 text-[#2E9E6B] shrink-0"
                aria-label="Level 2 Verified"
              />
            ) : null}
          </div>
          <div className="text-[12px] text-[#6F675E]">
            {roleLabel} {city ? `· ${city}` : ''}
          </div>
        </div>
      </div>

      <p className="text-[12.5px] text-[#6F675E] mb-3 leading-relaxed">
        {bio.trim() || 'Add a concise bio so brands and creators understand your niche and style.'}
      </p>

      {categories.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 mb-3.5">
          {categories.map((cat) => (
            <span
              key={cat}
              className="px-2.5 py-1 rounded-full bg-[#F2ECE1] text-[#14110F] text-[11.5px] font-bold"
            >
              {cat}
            </span>
          ))}
        </div>
      ) : null}

      <div className="pt-3 border-t border-[#E7E0D5] text-[12px] text-[#6F675E]">
        {isVerified ? (
          <span>
            <strong className="text-[#2E9E6B]">Level 2 Verified:</strong> Verified badge active and
            20 daily message requests unlocked.
          </span>
        ) : (
          <span>
            <strong className="text-[#14110F]">Next milestone:</strong> Link a social account and
            verify to raise daily message requests from 5 to 20.
          </span>
        )}
      </div>
    </aside>
  );
}

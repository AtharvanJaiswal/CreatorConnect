'use client';

import React, { useMemo } from 'react';
import { ExternalLink, Film, FolderOpen, Link2 } from 'lucide-react';
import { extractExternalMediaLinksFromText } from '../../lib/external-media-links';

export interface ExternalLinkCardsProps {
  text: string | null | undefined;
  compact?: boolean | undefined;
}

export function ExternalLinkCards({ text, compact = false }: ExternalLinkCardsProps) {
  const links = useMemo(() => extractExternalMediaLinksFromText(text), [text]);

  if (links.length === 0) return null;

  return (
    <div className={compact ? 'mt-2 space-y-1.5' : 'mt-3 space-y-2'}>
      {links.map((item) => {
        const isVideo = item.provider === 'YOUTUBE' || item.provider === 'VIMEO';
        const isDrive = item.provider === 'GOOGLE_DRIVE' || item.provider === 'DROPBOX';

        return (
          <a
            key={item.url}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] hover:border-[#14110F] px-3 py-2 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-7 h-7 rounded-[9px] grid place-items-center shrink-0 border border-[#14110F]/15 ${
                  isVideo
                    ? 'bg-[#FFE5E5] text-[#C62828]'
                    : isDrive
                      ? 'bg-[#E3F2FD] text-[#1565C0]'
                      : 'bg-white text-[#14110F]'
                }`}
              >
                {isVideo ? (
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                ) : isDrive ? (
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-[11.5px] font-extrabold text-[#14110F] truncate">
                  {item.label} · {item.hostname}
                </div>
                <div className="text-[10.5px] text-[#6F675E] truncate">{item.url}</div>
              </div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[#6F675E] shrink-0" aria-hidden="true" />
          </a>
        );
      })}
    </div>
  );
}

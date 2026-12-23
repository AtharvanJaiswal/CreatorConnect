'use client';

import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import { portfolioService } from '../../lib/portfolio-service';

export interface TagVerifiedBrandModalProps {
  isOpen: boolean;
  token: string | null;
  onClose: () => void;
  onSelectBrand: (brandName: string) => void;
}

export function TagVerifiedBrandModal({
  isOpen,
  token,
  onClose,
  onSelectBrand,
}: TagVerifiedBrandModalProps) {
  const [query, setQuery] = useState('');
  const [brands, setBrands] = useState<ModuleDProfileCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    portfolioService
      .searchVerifiedBrands(query, token)
      .then((res) => {
        if (active) setBrands(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to search verified brands.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, query, token]);

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Tag Verified Brand"
      description="Search verified brand partners from CreatorConnect discovery."
    >
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#A39A8F] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search verified brands…"
            className="w-full h-9 pl-9 pr-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[12.5px] text-[#14110F]"
          />
        </div>

        {errorMsg ? (
          <div className="text-[12px] font-semibold text-[#D8483C]">{errorMsg}</div>
        ) : loading ? (
          <div className="py-5 text-center text-[12px] text-[#6F675E]">
            Searching verified brands…
          </div>
        ) : brands.length === 0 ? (
          <div className="py-5 text-center text-[12px] text-[#6F675E]">
            No verified brands match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="max-h-[240px] overflow-y-auto space-y-2 pr-1">
            {brands.map((brand) => (
              <div
                key={brand.id}
                className="flex items-center justify-between gap-2.5 p-2.5 rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-[7px] bg-[#14110F] text-[#FFD64A] grid place-items-center text-[11px] font-black shrink-0">
                    {brand.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-extrabold text-[#14110F] truncate">
                      {brand.name}
                    </div>
                    <div className="text-[10.5px] font-bold text-[#2E9E6B]">
                      ✓ Platform verified
                    </div>
                  </div>
                </div>
                <AuthButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onSelectBrand(brand.name);
                    onClose();
                  }}
                >
                  Select
                </AuthButton>
              </div>
            ))}
          </div>
        )}
      </div>
    </ProfileModal>
  );
}

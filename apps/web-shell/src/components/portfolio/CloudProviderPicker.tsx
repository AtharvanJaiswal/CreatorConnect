'use client';

import React from 'react';
import { CLOUD_PROVIDERS, type CloudProviderId } from '../../lib/portfolio-config';
import { classifyCloudProviderUrl } from '../../lib/portfolio-utils';

export interface CloudProviderPickerProps {
  selectedProvider: CloudProviderId;
  onSelectProvider: (provider: CloudProviderId) => void;
  url: string;
}

export function CloudProviderPicker({
  selectedProvider,
  onSelectProvider,
  url,
}: CloudProviderPickerProps) {
  const classified = url.trim() ? classifyCloudProviderUrl(url) : null;

  return (
    <div className="space-y-3">
      <div>
        <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
          Cloud Provider
        </span>
        <div className="flex flex-wrap gap-2">
          {CLOUD_PROVIDERS.map((provider) => {
            const active = selectedProvider === provider.id;
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => onSelectProvider(provider.id)}
                className={`px-3 py-1 rounded-full text-[11.5px] font-bold transition-colors ${
                  active
                    ? 'bg-[#14110F] text-white'
                    : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                }`}
              >
                {provider.name}
              </button>
            );
          })}
        </div>
      </div>

      {classified && !classified.valid ? (
        <div
          role="alert"
          className="rounded-[11px] bg-[#FDECEB] border border-[#F6C4C0] px-3 py-2 text-[11.5px] font-bold text-[#D8483C]"
        >
          {classified.error}
        </div>
      ) : (
        <div className="rounded-[11px] bg-[#FFF5DD] border border-[#F2D8A7] px-3 py-2 text-[11.5px] font-bold text-[#8A5D0A]">
          ⚠ Automated link reachability check unavailable — confirm sharing is set to &ldquo;Anyone
          with the link&rdquo;.
        </div>
      )}
    </div>
  );
}

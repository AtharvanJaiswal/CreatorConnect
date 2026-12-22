'use client';

import React from 'react';
import type { CategoryResponse } from '@creatorconnect/contracts';

export function CategoryChipPicker({
  categories,
  selectedIds,
  onToggle,
  maxSelection = 3,
}: {
  categories: CategoryResponse[];
  selectedIds: string[];
  onToggle: (categoryId: string) => void;
  maxSelection?: number;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Primary categories">
      {categories.map((cat) => {
        const selected = selectedIds.includes(cat.id);
        const disabled = !selected && selectedIds.length >= maxSelection;
        return (
          <button
            key={cat.id}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onToggle(cat.id)}
            className={[
              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-bold transition-all',
              selected
                ? 'bg-[#FFD64A] text-[#14110F] border-[1.5px] border-[#14110F]'
                : disabled
                  ? 'bg-[#F2ECE1] text-[#A39A8F] border border-[#E7E0D5] cursor-not-allowed'
                  : 'bg-white text-[#14110F] border border-[#E7E0D5] hover:border-[#14110F]',
            ].join(' ')}
          >
            {selected ? <span aria-hidden="true">✓</span> : null}
            <span>{cat.name}</span>
          </button>
        );
      })}
    </div>
  );
}

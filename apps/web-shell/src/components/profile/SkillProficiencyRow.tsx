'use client';

import React from 'react';
import type { SkillProficiency } from '@creatorconnect/contracts';
import { formatSkillProficiencyLabel } from '../../lib/profile-validation';

export function SkillProficiencyRow({
  name,
  selected,
  proficiency,
  disabledAdd,
  onToggle,
  onCycleProficiency,
}: {
  name: string;
  selected: boolean;
  proficiency?: SkillProficiency | undefined;
  disabledAdd?: boolean;
  onToggle: () => void;
  onCycleProficiency: () => void;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-[15px] border px-4 py-3 transition-colors ${
        selected
          ? 'border-[#14110F] bg-[#FFFDF7]'
          : 'border-[#E7E0D5] bg-white hover:border-[#14110F]/60'
      }`}
    >
      <button
        type="button"
        disabled={!selected && disabledAdd}
        onClick={onToggle}
        className="flex items-center gap-2.5 text-left min-w-0 flex-1 disabled:opacity-50"
      >
        <span
          aria-hidden="true"
          className={`w-7 h-7 rounded-full grid place-items-center text-[13px] font-black shrink-0 ${
            selected
              ? 'bg-[#EAF7F0] text-[#2E9E6B]'
              : 'bg-[#F2ECE1] text-[#A39A8F] border-[1.5px] border-[#E7E0D5]'
          }`}
        >
          {selected ? '✓' : '+'}
        </span>
        <span className="text-[13.5px] font-extrabold text-[#14110F] truncate">{name}</span>
      </button>

      {selected && proficiency ? (
        <button
          type="button"
          onClick={onCycleProficiency}
          title="Click to cycle proficiency level"
          className="px-3 py-1 rounded-full bg-[#C9B6F7]/25 text-[#4A377D] text-[11.5px] font-bold hover:bg-[#C9B6F7]/40 transition-colors shrink-0"
        >
          {formatSkillProficiencyLabel(proficiency)} ↻
        </button>
      ) : (
        <span className="text-[12px] text-[#A39A8F] shrink-0">Tap to add</span>
      )}
    </div>
  );
}

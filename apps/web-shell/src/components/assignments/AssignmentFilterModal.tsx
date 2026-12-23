'use client';

import React, { useState } from 'react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import { BUDGET_FILTER_TIERS, LOCATION_FILTER_OPTIONS } from '../../lib/assignments-config';
import type { AssignmentUrlFilters } from '../../lib/assignments-utils';

export interface AssignmentFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  filters: AssignmentUrlFilters;
  totalMatching?: number | undefined;
  onApply: (next: AssignmentUrlFilters) => void;
}

export function AssignmentFilterModal({
  isOpen,
  onClose,
  filters,
  totalMatching,
  onApply,
}: AssignmentFilterModalProps) {
  const [draft, setDraft] = useState<AssignmentUrlFilters>(filters);

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Filter Assignments"
      description="Narrow paid briefs by INR budget tier and shoot location."
    >
      <div className="space-y-4">
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-2">
            Budget Range (INR)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {BUDGET_FILTER_TIERS.map((tier) => {
              const tierMin = 'min' in tier ? tier.min : undefined;
              const tierMax = 'max' in tier ? tier.max : undefined;
              const active =
                (draft.budgetMin ?? undefined) === tierMin &&
                (draft.budgetMax ?? undefined) === tierMax;

              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    const next: AssignmentUrlFilters = { ...draft };
                    if (tierMin !== undefined) next.budgetMin = tierMin;
                    else delete next.budgetMin;
                    if (tierMax !== undefined) next.budgetMax = tierMax;
                    else delete next.budgetMax;
                    setDraft(next);
                  }}
                  className={`px-3 py-1 rounded-full text-[12px] font-bold transition-colors ${
                    active
                      ? 'bg-[#14110F] text-white'
                      : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-2">
            Location
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LOCATION_FILTER_OPTIONS.map((loc) => {
              const active =
                loc.id === 'Remote'
                  ? Boolean(draft.isRemote) && !draft.location
                  : (draft.location || '') === loc.id && !draft.isRemote;

              return (
                <button
                  key={loc.label}
                  type="button"
                  onClick={() => {
                    const next: AssignmentUrlFilters = { ...draft };
                    delete next.location;
                    delete next.isRemote;
                    if (loc.id === 'Remote') next.isRemote = true;
                    else if (loc.id) next.location = loc.id;
                    setDraft(next);
                  }}
                  className={`px-3 py-1 rounded-full text-[12px] font-bold transition-colors ${
                    active
                      ? 'bg-[#14110F] text-white'
                      : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                  }`}
                >
                  {loc.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2 pt-2">
          <AuthButton
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const reset: AssignmentUrlFilters = {};
              setDraft(reset);
              onApply(reset);
              onClose();
            }}
            className="flex-1"
          >
            Reset
          </AuthButton>
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="flex-[1.5]"
          >
            Apply Filters{typeof totalMatching === 'number' ? ` (${totalMatching})` : ''}
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}

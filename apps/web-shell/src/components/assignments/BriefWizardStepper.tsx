'use client';

import React from 'react';
import { WIZARD_STEPS } from '../../lib/assignments-config';

export interface BriefWizardStepperProps {
  currentStep: 1 | 2 | 3 | 4 | 5;
  onStepSelect?: ((step: 1 | 2 | 3 | 4 | 5) => void) | undefined;
}

export function BriefWizardStepper({ currentStep, onStepSelect }: BriefWizardStepperProps) {
  return (
    <nav aria-label="Post Paid Brief Steps" className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-5">
      {WIZARD_STEPS.map((item) => {
        const isDone = item.step < currentStep;
        const isActive = item.step === currentStep;
        const clickable = isDone && Boolean(onStepSelect);

        return (
          <button
            key={item.step}
            type="button"
            disabled={!clickable}
            aria-current={isActive ? 'step' : undefined}
            onClick={() => {
              if (clickable) onStepSelect?.(item.step as 1 | 2 | 3 | 4 | 5);
            }}
            className={`px-3 py-2 rounded-[12px] text-[11.5px] font-extrabold text-center border transition-colors ${
              isActive
                ? 'bg-[#14110F] text-[#FFD64A] border-[#14110F]'
                : isDone
                  ? 'bg-[#E7F6EE] text-[#2E9E6B] border-[#B6E09B] hover:brightness-95 cursor-pointer'
                  : 'bg-white text-[#A39A8F] border-[#E7E0D5] cursor-default'
            }`}
          >
            {item.title}
            {isDone ? ' ✓' : ''}
          </button>
        );
      })}
    </nav>
  );
}

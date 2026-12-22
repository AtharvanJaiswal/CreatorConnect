'use client';

import React from 'react';

export function StepDotsIndicator({
  activeIndex,
  total = 3,
  inactiveColorClass = 'bg-[#D8D1C6]',
  className = '',
}: {
  activeIndex: number;
  total?: number;
  inactiveColorClass?: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 ${className}`}
      role="progressbar"
      aria-valuenow={activeIndex + 1}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-label={`Step ${activeIndex + 1} of ${total}`}
    >
      {Array.from({ length: total }).map((_, idx) => {
        const isActive = idx === activeIndex;
        return (
          <span
            key={idx}
            className={`h-[7px] rounded-full transition-all duration-200 ${
              isActive ? 'w-6 bg-[#14110F]' : `w-[7px] ${inactiveColorClass}`
            }`}
          />
        );
      })}
    </div>
  );
}

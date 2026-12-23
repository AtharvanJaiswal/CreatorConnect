'use client';

import React from 'react';

export interface TypingIndicatorBubbleProps {
  label?: string | undefined;
}

export function TypingIndicatorBubble({
  label = 'Participant is typing',
}: TypingIndicatorBubbleProps) {
  return (
    <div className="self-start flex items-center" role="status" aria-label={label}>
      <div className="inline-flex items-center gap-1.5 px-4 py-3 rounded-[18px_18px_18px_6px] bg-white border border-[#E7E0D5] shadow-[0_2px_10px_rgba(20,17,15,0.035)]">
        <span className="cc-typing-dot w-[7px] h-[7px] rounded-full bg-[#14110F]" />
        <span
          className="cc-typing-dot w-[7px] h-[7px] rounded-full bg-[#14110F]"
          style={{ animationDelay: '0.16s' }}
        />
        <span
          className="cc-typing-dot w-[7px] h-[7px] rounded-full bg-[#14110F]"
          style={{ animationDelay: '0.32s' }}
        />
      </div>
    </div>
  );
}

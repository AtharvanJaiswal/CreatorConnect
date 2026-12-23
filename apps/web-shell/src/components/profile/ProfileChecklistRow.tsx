'use client';

import React from 'react';
import Link from 'next/link';

export function ProfileChecklistRow({
  title,
  subtitle,
  completed,
  href,
}: {
  title: string;
  subtitle: string;
  completed: boolean;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-white border border-[#E7E0D5] rounded-[15px] px-4 py-3.5 min-h-[52px] hover:border-[#14110F] transition-colors min-w-0"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span
          aria-hidden="true"
          className={`w-7 h-7 rounded-full grid place-items-center text-[13px] font-black shrink-0 ${
            completed
              ? 'bg-[#EAF7F0] text-[#2E9E6B]'
              : 'bg-[#F2ECE1] text-[#A39A8F] border-[1.5px] border-[#E7E0D5]'
          }`}
        >
          {completed ? '✓' : '○'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-extrabold text-[#14110F] break-words">{title}</div>
          <div className="text-[12px] text-[#6F675E] break-words sm:truncate">{subtitle}</div>
        </div>
      </div>

      <span
        className={`text-[12.5px] font-extrabold shrink-0 min-h-[36px] inline-flex items-center ${
          completed ? 'text-[#6F675E]' : 'text-[#14110F]'
        }`}
      >
        {completed ? 'Edit →' : 'Start →'}
      </span>
    </Link>
  );
}

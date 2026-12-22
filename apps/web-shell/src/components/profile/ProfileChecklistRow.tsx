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
      className="flex items-center justify-between gap-3 bg-white border border-[#E7E0D5] rounded-[15px] px-4 py-3.5 hover:border-[#14110F] transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0">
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
        <div className="min-w-0">
          <div className="text-[14px] font-extrabold text-[#14110F]">{title}</div>
          <div className="text-[12px] text-[#6F675E] truncate">{subtitle}</div>
        </div>
      </div>

      <span
        className={`text-[12.5px] font-extrabold shrink-0 ${
          completed ? 'text-[#6F675E]' : 'text-[#14110F]'
        }`}
      >
        {completed ? 'Edit →' : 'Start →'}
      </span>
    </Link>
  );
}

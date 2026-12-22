'use client';

import React from 'react';
import Link from 'next/link';
import { CcLogoSquare } from '../ui/cc-brand';

export function AuthBrandHeader({
  dark = false,
  rightSlot,
}: {
  dark?: boolean;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Link
        href="/"
        className={`inline-flex items-center gap-2 font-auth-sans font-black text-[14px] tracking-[-0.02em] ${
          dark ? 'text-[#FAF6EF]' : 'text-[#14110F]'
        }`}
      >
        <CcLogoSquare
          size="sm"
          className={dark ? 'bg-[#FFD64A] text-[#14110F]' : 'bg-[#14110F] text-[#FAF6EF]'}
        />
        <span>CreatorConnect</span>
      </Link>
      {rightSlot ? <div>{rightSlot}</div> : null}
    </div>
  );
}

export function SplitAuthLayout({
  heroBgClass = 'bg-[#FFD64A]',
  heroDark = false,
  heroFooter,
  heroContent,
  children,
}: {
  heroBgClass?: string;
  heroDark?: boolean;
  heroFooter?: React.ReactNode;
  heroContent: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen w-full bg-[#FAF6EF] font-auth-sans grid grid-cols-1 lg:grid-cols-[48fr_52fr]">
      <section
        className={`relative overflow-hidden p-6 sm:p-8 lg:p-10 flex flex-col justify-between min-h-[260px] lg:min-h-screen ${heroBgClass} ${
          heroDark ? 'text-[#FAF6EF]' : 'text-[#14110F]'
        }`}
      >
        <AuthBrandHeader dark={heroDark} />
        <div className="relative z-10 my-auto py-8">{heroContent}</div>
        <div
          className={`relative z-10 text-[11px] font-bold ${
            heroDark ? 'text-[#FAF6EF]/60' : 'text-[#14110F]/70'
          }`}
        >
          {heroFooter}
        </div>
      </section>

      <section className="bg-[#FAF6EF] px-6 py-8 sm:px-10 lg:px-14 flex flex-col justify-center">
        <div className="w-full max-w-[440px] mx-auto flex flex-col min-h-[380px] justify-center">
          {children}
        </div>
      </section>
    </main>
  );
}

export function CenteredAuthStage({
  children,
  cardMaxWidthClass = 'max-w-[420px]',
}: {
  children: React.ReactNode;
  cardMaxWidthClass?: string;
}) {
  return (
    <main className="min-h-screen w-full bg-[#FAF6EF] font-auth-sans px-4 py-8 sm:px-6 flex flex-col items-center justify-center">
      <div
        className={`w-full ${cardMaxWidthClass} bg-white border-[1.5px] border-[#E7E0D5] rounded-[28px] p-6 sm:p-8 shadow-[0_8px_28px_rgba(20,17,15,0.06)]`}
      >
        {children}
      </div>
    </main>
  );
}

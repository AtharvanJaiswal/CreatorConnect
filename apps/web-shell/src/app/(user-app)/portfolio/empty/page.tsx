'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageContainer } from '../../../../components/layout/PageContainer';

export default function PortfolioEmptyPage() {
  return (
    <PageContainer variant="narrow" padded={false} className="py-2 pb-12">
      <Link
        href="/portfolio"
        className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Portfolio Workspace</span>
      </Link>

      <section className="bg-[#FAF6EF] border border-[#E7E0D5] rounded-[24px] p-10 text-center flex flex-col items-center justify-center shadow-[0_2px_10px_rgba(20,17,15,0.035)]">
        <span className="px-3 py-1 rounded-full bg-[#F2ECE1] text-[11.5px] font-bold text-[#14110F] mb-4 font-mono">
          /portfolio/empty · 0 items
        </span>

        <div className="w-[74px] h-[74px] rounded-[24px] bg-[#B6E09B] border-2 border-[#14110F] grid place-items-center text-[30px] mb-4 shadow-[0_2px_10px_rgba(20,17,15,0.035)]">
          💼
        </div>

        <h1 className="text-[22px] font-black text-[#14110F] mb-2">Showcase your best craft</h1>
        <p className="text-[13.5px] text-[#6F675E] max-w-[340px] mb-6">
          Upload a reel, photo series, or link a public cloud folder to start building your
          portfolio.
        </p>

        <div className="flex flex-col gap-2.5 w-full max-w-[290px]">
          <Link
            href="/portfolio/add/link"
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[13px] font-extrabold text-[#14110F] transition-colors"
          >
            🔗 Link Public Cloud Folder
          </Link>
          <Link
            href="/portfolio/upload"
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-full bg-white border border-[#14110F] hover:bg-[#F2ECE1] text-[13px] font-extrabold text-[#14110F] transition-colors"
          >
            ⬆ Upload Media Directly
          </Link>
        </div>
      </section>
    </PageContainer>
  );
}

'use client';

import React from 'react';

export function ProfilePageHeader({
  crumb,
  title,
  subtitle,
  action,
}: {
  crumb: string;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <div className="text-[12px] font-semibold text-[#6F675E] mb-1">{crumb}</div>
        <h1 className="text-[26px] font-black tracking-[-0.03em] leading-[1.15] text-[#14110F]">
          {title}
        </h1>
        <p className="text-[13.5px] text-[#6F675E] mt-1">{subtitle}</p>
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  );
}

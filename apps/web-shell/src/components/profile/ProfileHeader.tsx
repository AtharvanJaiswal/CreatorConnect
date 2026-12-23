'use client';

import React from 'react';
import { ResponsiveActionBar } from '../layout/ResponsiveActionBar';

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
    <ResponsiveActionBar
      eyebrow={<div className="text-[12px] font-semibold text-[#6F675E]">{crumb}</div>}
      title={title}
      subtitle={subtitle}
      actions={action}
      className="mb-6"
    />
  );
}

import React from 'react';

export interface ResponsiveActionBarProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  className?: string;
  headingAs?: 'h1' | 'h2';
}

export function ResponsiveActionBar({
  title,
  subtitle,
  actions,
  eyebrow,
  className = '',
  headingAs = 'h1',
}: ResponsiveActionBarProps) {
  const Heading = headingAs;

  return (
    <div
      className={`flex flex-col lg:flex-row lg:items-end justify-between gap-4 min-w-0 ${className}`.trim()}
    >
      <div className="min-w-0 flex-1">
        {eyebrow ? <div className="mb-1.5">{eyebrow}</div> : null}
        <Heading className="cc-h1 font-black tracking-[-0.03em] text-[#14110F] text-balance break-words">
          {title}
        </Heading>
        {subtitle ? (
          <p className="text-[13.5px] sm:text-[14px] text-[#6F675E] mt-1 max-w-[68ch]">
            {subtitle}
          </p>
        ) : null}
      </div>

      {actions ? (
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full lg:w-auto lg:shrink-0">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

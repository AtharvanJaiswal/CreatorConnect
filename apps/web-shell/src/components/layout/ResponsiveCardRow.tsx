import React from 'react';

export interface ResponsiveCardRowProps {
  media?: React.ReactNode;
  body: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  align?: 'start' | 'center';
}

export function ResponsiveCardRow({
  media,
  body,
  actions,
  className = '',
  align = 'center',
}: ResponsiveCardRowProps) {
  const alignClass = align === 'start' ? 'sm:items-start' : 'sm:items-center';

  return (
    <div
      className={`flex flex-col sm:flex-row sm:justify-between ${alignClass} gap-3.5 min-w-0 ${className}`.trim()}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        {media ? <div className="shrink-0">{media}</div> : null}
        <div className="min-w-0 flex-1">{body}</div>
      </div>

      {actions ? (
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto sm:shrink-0">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export const BREAKPOINTS = {
  mobileSm: 360,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  wide: 1600,
} as const;

export type PageContainerVariant = 'default' | 'narrow' | 'wide' | 'fluid';

export const PAGE_CONTAINER_MAX_WIDTH: Record<PageContainerVariant, number | null> = {
  narrow: 860,
  default: 1440,
  wide: 1600,
  fluid: null,
};

/**
 * Generates a responsive CSS clamp() value interpolating linearly between
 * `minPx` at `minViewportPx` and `maxPx` at `maxViewportPx` (in rem + vw).
 */
export function clampFluidPx(
  minPx: number,
  maxPx: number,
  minViewportPx: number = BREAKPOINTS.mobileSm,
  maxViewportPx: number = 1440,
): string {
  if (minPx === maxPx || maxViewportPx === minViewportPx) {
    return `${Number((minPx / 16).toFixed(4))}rem`;
  }
  const lowPx = Math.min(minPx, maxPx);
  const highPx = Math.max(minPx, maxPx);
  const slope = (maxPx - minPx) / (maxViewportPx - minViewportPx);
  const interceptPx = minPx - slope * minViewportPx;
  const interceptRem = Number((interceptPx / 16).toFixed(4));
  const slopeVw = Number((slope * 100).toFixed(4));
  const minRem = Number((lowPx / 16).toFixed(4));
  const maxRem = Number((highPx / 16).toFixed(4));
  const sign = slopeVw >= 0 ? '+' : '-';
  return `clamp(${minRem}rem, ${interceptRem}rem ${sign} ${Math.abs(slopeVw)}vw, ${maxRem}rem)`;
}

/**
 * Returns standard responsive Tailwind grid column classes ensuring 1 column on
 * 360px viewports and balanced multi-column expansion on wide desktops.
 */
export function getResponsiveGridCols(
  variant: 'cards' | 'stats-3' | 'stats-4' | 'split' | 'two-col',
): string {
  switch (variant) {
    case 'cards':
      return 'grid-cols-1 xl:grid-cols-2';
    case 'two-col':
      return 'grid-cols-1 md:grid-cols-2';
    case 'stats-3':
      return 'grid-cols-1 sm:grid-cols-3';
    case 'stats-4':
      return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
    case 'split':
      return 'grid-cols-1 lg:grid-cols-[minmax(320px,1fr)_1.3fr]';
  }
}

const LOCAL_OR_LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1']);

/**
 * Rejects stale `blob:` URLs and `localhost` / loopback URLs stored in user records
 * so UI components fall back cleanly to initials/placeholder visuals.
 */
export function sanitizeRemoteImageUrl(url?: string | null): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('blob:') || lower.startsWith('file:') || lower.startsWith('javascript:')) {
    return null;
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (LOCAL_OR_LOOPBACK_HOSTS.has(host) || host.endsWith('.local')) {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

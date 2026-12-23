import { describe, expect, it } from 'vitest';
import {
  BREAKPOINTS,
  clampFluidPx,
  getResponsiveGridCols,
  PAGE_CONTAINER_MAX_WIDTH,
  sanitizeRemoteImageUrl,
} from './responsive-utils';

describe('responsive-utils', () => {
  it('exposes mobile-first breakpoints and container max widths', () => {
    expect(BREAKPOINTS.mobileSm).toBe(360);
    expect(BREAKPOINTS.lg).toBe(1024);
    expect(BREAKPOINTS.wide).toBe(1600);

    expect(PAGE_CONTAINER_MAX_WIDTH.narrow).toBe(860);
    expect(PAGE_CONTAINER_MAX_WIDTH.default).toBe(1440);
    expect(PAGE_CONTAINER_MAX_WIDTH.wide).toBe(1600);
    expect(PAGE_CONTAINER_MAX_WIDTH.fluid).toBeNull();
  });

  it('computes valid CSS clamp() strings with rem and vw units', () => {
    const h1 = clampFluidPx(24, 34, 360, 1440);
    expect(h1).toMatch(/^clamp\(1\.5rem, .+vw, 2\.125rem\)$/);

    const flat = clampFluidPx(16, 16);
    expect(flat).toBe('1rem');
  });

  it('returns responsive grid class sets starting at 1 column for mobile', () => {
    expect(getResponsiveGridCols('cards')).toContain('grid-cols-1');
    expect(getResponsiveGridCols('cards')).toContain('xl:grid-cols-2');

    expect(getResponsiveGridCols('stats-3')).toBe('grid-cols-1 sm:grid-cols-3');
    expect(getResponsiveGridCols('stats-4')).toBe('grid-cols-1 sm:grid-cols-2 lg:grid-cols-4');
    expect(getResponsiveGridCols('split')).toBe(
      'grid-cols-1 lg:grid-cols-[minmax(320px,1fr)_1.3fr]',
    );
  });

  it('sanitizes stale blob and localhost/127.0.0.1 image URLs while preserving valid remote URLs', () => {
    expect(
      sanitizeRemoteImageUrl('blob:http://localhost:64735/15eadfb7-54d5-4427-a2ec-bcc66e5d72f1'),
    ).toBeNull();
    expect(sanitizeRemoteImageUrl('http://localhost:3000/avatar.png')).toBeNull();
    expect(sanitizeRemoteImageUrl('http://127.0.0.1:8080/photo.jpg')).toBeNull();
    expect(sanitizeRemoteImageUrl('')).toBeNull();
    expect(sanitizeRemoteImageUrl(null)).toBeNull();

    expect(sanitizeRemoteImageUrl('https://cdn.example.com/avatars/user-1.webp')).toBe(
      'https://cdn.example.com/avatars/user-1.webp',
    );
    expect(sanitizeRemoteImageUrl('/images/default-avatar.png')).toBe('/images/default-avatar.png');
  });
});

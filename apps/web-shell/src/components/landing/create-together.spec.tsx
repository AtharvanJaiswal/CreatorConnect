import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import { CreateTogetherLanding } from './CreateTogetherLanding';
import {
  LANDING_ROLES,
  LOGO_CHAR_SRC,
  ORBIT_FRONT_ANGLE,
  ORBIT_SCALE_CONFIG,
  buildRoleLoginHref,
  computeOrbitItemPose,
  computeOrbitPoint,
  getOrbitGeometry,
} from './landing-roles';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: null,
    session: null,
    isLoading: false,
    isNewUser: false,
    authError: null,
  }),
}));

describe('CreateTogetherLanding (WEB-01)', () => {
  it('defines all 6 creative roles with extracted static assets and zero inline base64', () => {
    expect(LANDING_ROLES).toHaveLength(6);
    expect(LANDING_ROLES.map((r) => r.id)).toEqual([
      'photographer',
      'creator',
      'videographer',
      'director',
      'editor',
      'podcaster',
    ]);
    expect(LOGO_CHAR_SRC).toBe('/images/landing/logo-char.png');
    for (const role of LANDING_ROLES) {
      expect(role.img).toMatch(/^\/images\/landing\/role-[a-z]+\.png$/);
      expect(role.img).not.toContain('data:image');
      expect(buildRoleLoginHref(role.id)).toBe(`/login?role=${role.id}`);
    }
  });

  it('computes safe front orbital scale and keeps items above/below Dynamic Island safe zone', () => {
    const front = computeOrbitItemPose({
      index: 0,
      currentAngle: ORBIT_FRONT_ANGLE,
      rx: 348,
      ry: 142,
      minFrontY: 132,
      staticMode: true,
    });
    const back = computeOrbitItemPose({
      index: 3,
      currentAngle: ORBIT_FRONT_ANGLE,
      rx: 348,
      ry: 142,
      minFrontY: 132,
      staticMode: true,
    });
    const frontCleared = computeOrbitItemPose({
      index: 0,
      currentAngle: ORBIT_FRONT_ANGLE,
      rx: 348,
      ry: 142,
      minFrontY: 170,
      staticMode: true,
    });
    expect(front.scale).toBeCloseTo(ORBIT_SCALE_CONFIG.maxScale, 2);
    expect(front.opacity).toBeCloseTo(1, 2);
    expect(front.y).toBeCloseTo(150, 2);
    expect(frontCleared.y).toBeCloseTo(170 - ORBIT_SCALE_CONFIG.centerLiftPx, 2);
    expect(back.scale).toBeCloseTo(ORBIT_SCALE_CONFIG.baseDepthScale, 2);
    expect(back.opacity).toBeCloseTo(0.56, 2);
    expect(front.zIndex).toBeGreaterThan(back.zIndex);
    expect(front.transform).toContain('translate3d(');
  });

  it('computes mobile (<768px) and desktop (>=768px) orbit geometry from ORBIT_STAGE_CONFIG cleanly', () => {
    expect(computeOrbitPoint(0, 140, 64)).toEqual({ x: 140, y: 0 });

    const mobileSmall = getOrbitGeometry({ viewportWidth: 360, arenaWidth: 360, arenaHeight: 244 });
    expect(mobileSmall.isMobile).toBe(true);
    expect(mobileSmall.rx).toBeCloseTo(129.6, 1);
    expect(mobileSmall.ry).toBe(68);
    expect(mobileSmall.iconSizePx).toBe(46);

    const mobileWide = getOrbitGeometry({ viewportWidth: 640, arenaWidth: 640, arenaHeight: 244 });
    expect(mobileWide.isMobile).toBe(true);
    expect(mobileWide.rx).toBe(140);
    expect(mobileWide.ry).toBe(68);

    const desktop = getOrbitGeometry({ viewportWidth: 1280, arenaWidth: 940, arenaHeight: 470 });
    expect(desktop.isMobile).toBe(false);
    expect(desktop.rx).toBe(348);
    expect(desktop.ry).toBe(142);
    expect(desktop.iconSizePx).toBe(118);
  });

  it('renders SSR HTML cleanly with semantic tabs, static image paths, direct auth links, and strict CSP hygiene', () => {
    const html = renderToStaticMarkup(<CreateTogetherLanding />);

    expect(html).toContain('Instant Web Workspace');
    expect(html).toContain('create together');
    expect(html).toContain('/images/landing/logo-char.png');
    expect(html).toContain('/images/landing/role-photographer.png');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/signup/role"');
    expect(html).toContain('href="/login?role=photographer"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-label="Pause orbit animation"');
    expect(html).not.toContain('data:image/png;base64');
    expect(html).not.toContain('/admin/login');
  });
});

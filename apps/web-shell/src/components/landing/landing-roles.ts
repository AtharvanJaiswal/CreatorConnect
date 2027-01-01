export type LandingRoleId =
  'photographer' | 'creator' | 'videographer' | 'director' | 'editor' | 'podcaster';

export interface LandingRoleConfig {
  id: LandingRoleId;
  label: string;
  img: string;
  copy: string;
  cta: string;
  short: string;
}

export const LOGO_CHAR_SRC = '/images/landing/logo-char.png';
export const LOGIN_ROUTE = '/login';
export const SIGNUP_ROUTE = '/signup/role';

export function buildRoleLoginHref(roleId: LandingRoleId): string {
  return `${LOGIN_ROUTE}?role=${encodeURIComponent(roleId)}`;
}

export const LANDING_ROLES: readonly LandingRoleConfig[] = [
  {
    id: 'photographer',
    label: 'Photographer',
    img: '/images/landing/role-photographer.png',
    copy: 'Shoot crisp brand campaigns, product lookbooks, and editorial portraits—booked directly with escrow-protected payouts.',
    cta: 'Book or Join as Photographer →',
    short: 'Editorial & product shoots',
  },
  {
    id: 'creator',
    label: 'Creator',
    img: '/images/landing/role-creator.png',
    copy: 'Turn your audience into a thriving studio. Land direct brand deals, collab with crews, and get paid cleanly on the web.',
    cta: 'Enter as Creator →',
    short: 'Direct brand deals & escrow',
  },
  {
    id: 'videographer',
    label: 'Videographer',
    img: '/images/landing/role-videographer.png',
    copy: 'Bring stories to life on set with cinema crews, brand film briefs, and guaranteed milestone releases—zero bidding wars.',
    cta: 'Explore Videographer Work →',
    short: 'Cinema shoots & brand films',
  },
  {
    id: 'director',
    label: 'Director',
    img: '/images/landing/role-director.png',
    copy: 'Lead shoots from storyboard to final cut—assemble editors, cameras, and talent across PAN India + your city hub.',
    cta: 'Build a Crew as Director →',
    short: 'Storyboards & crew direction',
  },
  {
    id: 'editor',
    label: 'Editor',
    img: '/images/landing/role-editor.png',
    copy: 'Lock recurring editing retainers with creators, podcasters, and brands looking for sharp cuts, pacing, and color grade.',
    cta: 'Get Booked as Editor →',
    short: 'Timeline cuts & color grading',
  },
  {
    id: 'podcaster',
    label: 'Podcaster',
    img: '/images/landing/role-podcaster.png',
    copy: 'Grow shows, book standout guests, hire audio engineers, and close recurring episode sponsorships in one calm workspace.',
    cta: 'Grow Your Podcast →',
    short: 'Guests, audio & sponsorships',
  },
];

export const ORBIT_COUNT = LANDING_ROLES.length;
export const ORBIT_STEP_RAD = (Math.PI * 2) / ORBIT_COUNT;
export const ORBIT_FRONT_ANGLE = Math.PI / 2;
export const ORBIT_ANGULAR_SPEED = (Math.PI * 2) / 10800;
export const MOBILE_ORBIT_BREAKPOINT_PX = 768;

export const ORBIT_STAGE_CONFIG = {
  mobile: {
    maxRx: 140,
    rxViewportFactor: 0.36,
    minRy: 58,
    maxRy: 68,
    ryArenaFactor: 0.28,
    iconSizePx: 46,
  },
  desktop: {
    maxRx: 348,
    rxArenaFactor: 0.375,
    maxRy: 142,
    ryArenaFactor: 0.34,
    iconSizePx: 118,
  },
} as const;

export const ORBIT_SCALE_CONFIG = {
  baseDepthScale: 0.62,
  depthScaleRange: 0.42,
  centerBoost: 0.24,
  centerExponent: 3,
  centerLiftPx: 8,
  maxScale: 0.62 + 0.42 + 0.24,
} as const;

export interface OrbitPoint {
  x: number;
  y: number;
}

export function computeOrbitPoint(angleRad: number, rx: number, ry: number): OrbitPoint {
  return {
    x: Math.cos(angleRad) * rx,
    y: Math.sin(angleRad) * ry,
  };
}

export interface OrbitGeometry {
  isMobile: boolean;
  rx: number;
  ry: number;
  iconSizePx: number;
}

export function getOrbitGeometry(params: {
  viewportWidth: number;
  arenaWidth: number;
  arenaHeight: number;
}): OrbitGeometry {
  const { viewportWidth, arenaWidth, arenaHeight } = params;
  const isMobile = viewportWidth > 0 && viewportWidth < MOBILE_ORBIT_BREAKPOINT_PX;

  if (isMobile) {
    const mobileCfg = ORBIT_STAGE_CONFIG.mobile;
    const rx = Math.min(viewportWidth * mobileCfg.rxViewportFactor, mobileCfg.maxRx);
    const ry = Math.max(
      mobileCfg.minRy,
      Math.min(mobileCfg.maxRy, arenaHeight * mobileCfg.ryArenaFactor),
    );
    return { isMobile: true, rx, ry, iconSizePx: mobileCfg.iconSizePx };
  }

  const desktopCfg = ORBIT_STAGE_CONFIG.desktop;
  const rx = Math.min(desktopCfg.maxRx, arenaWidth * desktopCfg.rxArenaFactor);
  const ry = Math.min(desktopCfg.maxRy, arenaHeight * desktopCfg.ryArenaFactor);
  return { isMobile: false, rx, ry, iconSizePx: desktopCfg.iconSizePx };
}

export interface OrbitPose {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  zIndex: number;
  transform: string;
}

export function computeOrbitItemPose(params: {
  index: number;
  currentAngle: number;
  rx: number;
  ry: number;
  minFrontY: number;
  nowMs?: number;
  staticMode?: boolean;
}): OrbitPose {
  const { index, currentAngle, rx, ry, minFrontY, nowMs = 0, staticMode = false } = params;
  const angle = currentAngle + index * ORBIT_STEP_RAD;
  const point = computeOrbitPoint(angle, rx, ry);
  const x = point.x;
  const z = (Math.sin(angle) + 1) / 2;
  const frontness = Math.pow(z, 2.2);
  const focusWeight = Math.pow(z, ORBIT_SCALE_CONFIG.centerExponent);
  const depthScale = ORBIT_SCALE_CONFIG.baseDepthScale + ORBIT_SCALE_CONFIG.depthScaleRange * z;
  const centerBoost = ORBIT_SCALE_CONFIG.centerBoost * focusWeight;
  const scale = depthScale + centerBoost;
  const centerLift = -ORBIT_SCALE_CONFIG.centerLiftPx * focusWeight;
  const rawY = point.y - 12 + frontness * 28;
  const safeY = Math.max(rawY, minFrontY);
  const y = rawY * (1 - frontness) + safeY * frontness + centerLift;
  const opacity = 0.56 + z * 0.44;
  const zIndex = Math.round(4 + z * 22);
  const sway = staticMode ? 0 : Math.sin(nowMs * 0.002 + index * 1.1) * 3.5;
  const tilt = staticMode
    ? 0
    : Math.cos(nowMs * 0.0014 + index * 1.4) * (2.6 + (1 - frontness) * 1.8);

  return {
    x,
    y,
    scale,
    opacity,
    zIndex,
    transform: `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${(y + sway).toFixed(1)}px), 0) rotate(${tilt.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
  };
}

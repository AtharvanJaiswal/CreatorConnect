import type { UserResponse } from '@creatorconnect/contracts';

export const DEFAULT_HOME_ROUTE_BY_ROLE = {
  CREATOR: '/home',
  BRAND: '/brand/home',
  ADMIN: '/home',
} as const;

export interface PostLoginUserLike {
  roles?: readonly string[] | null | undefined;
  isNewUser?: boolean | null | undefined;
  needsConsent?: boolean | null | undefined;
  onboardingCompleted?: boolean | null | undefined;
}

/**
 * Open-redirect safety check: strictly allows same-origin relative paths
 * matching /^\/(?!\/)/ and rejects protocol-relative, backslash, scheme, or control characters.
 */
export function isSafeInternalRedirectPath(path: unknown): path is string {
  if (typeof path !== 'string') return false;
  const trimmed = path.trim();
  return (
    /^\/(?!\/)/.test(trimmed) &&
    !trimmed.includes('\\') &&
    !/[\r\n\0]/.test(trimmed) &&
    !trimmed.includes('://')
  );
}

/**
 * Validates a relative redirect path for non-login flows while blocking open redirects,
 * auth loop routes (/login, /auth/*), and admin routes (/admin/*).
 */
export function sanitizeInternalRedirectPath(
  nextPath: string | null | undefined,
  fallback = '/home',
): string {
  const safeFallback = isSafeInternalRedirectPath(fallback) ? fallback.trim() : '/home';
  if (!isSafeInternalRedirectPath(nextPath)) {
    return safeFallback;
  }
  const trimmed = nextPath.trim();
  if (
    trimmed.startsWith('/admin') ||
    trimmed === '/login' ||
    trimmed.startsWith('/login?') ||
    trimmed.startsWith('/auth/')
  ) {
    return safeFallback;
  }
  return trimmed;
}

/**
 * Resolves the canonical Home route (/home or /brand/home) from user roles.
 */
export function resolveDefaultHomeRoute(
  user?: Pick<UserResponse, 'roles'> | PostLoginUserLike | null,
): string {
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  if (roles.includes('BRAND')) {
    return DEFAULT_HOME_ROUTE_BY_ROLE.BRAND;
  }
  if (roles.includes('ADMIN')) {
    return DEFAULT_HOME_ROUTE_BY_ROLE.ADMIN;
  }
  return DEFAULT_HOME_ROUTE_BY_ROLE.CREATOR;
}

/**
 * Deterministic post-login redirect resolver:
 * Always routes onboarded users straight to their canonical Home route
 * (/home for Creator/Professional/Podcaster/Admin, /brand/home for Brand),
 * ignoring stale or external `requestedNext` values (/profile/setup, /discover,
 * /messages, /welcome/*, /login, https://evil.com, //evil.com).
 * Routes to /signup/consent only when explicitly flagged as not yet onboarded / missing consent.
 */
export function resolvePostLoginRoute(
  user?: (Pick<UserResponse, 'roles'> & PostLoginUserLike) | PostLoginUserLike | null,
  requestedNext?: string | null,
): string {
  void sanitizeInternalRedirectPath(requestedNext, '/home');

  if (
    user?.isNewUser === true ||
    user?.needsConsent === true ||
    user?.onboardingCompleted === false
  ) {
    return '/signup/consent';
  }

  return resolveDefaultHomeRoute(user);
}

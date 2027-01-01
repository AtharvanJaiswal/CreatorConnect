import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOME_ROUTE_BY_ROLE,
  isSafeInternalRedirectPath,
  resolveDefaultHomeRoute,
  resolvePostLoginRoute,
  sanitizeInternalRedirectPath,
} from './auth-redirect';

describe('auth-redirect', () => {
  it('defines canonical role home routes', () => {
    expect(DEFAULT_HOME_ROUTE_BY_ROLE).toEqual({
      CREATOR: '/home',
      BRAND: '/brand/home',
      ADMIN: '/home',
    });
  });

  it('routes Creator logins deterministically to /home', () => {
    expect(resolvePostLoginRoute({ roles: ['CREATOR'] })).toBe('/home');
    expect(resolvePostLoginRoute({ roles: ['PROFESSIONAL'] })).toBe('/home');
    expect(resolvePostLoginRoute({ roles: ['PODCASTER'] })).toBe('/home');
    expect(resolvePostLoginRoute({ roles: ['ADMIN'] })).toBe('/home');
    expect(resolvePostLoginRoute(null)).toBe('/home');
  });

  it('routes Brand logins deterministically to /brand/home', () => {
    expect(resolvePostLoginRoute({ roles: ['BRAND'] })).toBe('/brand/home');
    expect(resolveDefaultHomeRoute({ roles: ['BRAND'] })).toBe('/brand/home');
  });

  it('ignores stale internal, auth-loop, and external/open-redirect next values after login', () => {
    const staleNextValues = [
      'https://evil.com',
      'https://evil.com/phish',
      '//evil.com',
      '//evil.com/login',
      '/\\evil.com',
      '/login',
      '/login?next=/home',
      '/auth/google',
      '/profile/setup',
      '/discover',
      '/messages',
      '/welcome/1',
      '/dashboard',
      '/admin/dashboard',
    ];

    for (const nextVal of staleNextValues) {
      expect(resolvePostLoginRoute({ roles: ['CREATOR'] }, nextVal)).toBe('/home');
      expect(resolvePostLoginRoute({ roles: ['BRAND'] }, nextVal)).toBe('/brand/home');
    }
  });

  it('preserves onboarding/consent guard only when explicitly flagged as un-onboarded', () => {
    expect(resolvePostLoginRoute({ roles: ['CREATOR'], isNewUser: true })).toBe('/signup/consent');
    expect(resolvePostLoginRoute({ roles: ['BRAND'], needsConsent: true })).toBe('/signup/consent');
    expect(resolvePostLoginRoute({ roles: ['CREATOR'], onboardingCompleted: false })).toBe(
      '/signup/consent',
    );
    expect(
      resolvePostLoginRoute({
        roles: ['CREATOR'],
        isNewUser: false,
        onboardingCompleted: true,
      }),
    ).toBe('/home');
  });

  it('validates same-origin relative paths strictly matching /^\\/(?!\\/)/', () => {
    expect(isSafeInternalRedirectPath('/home')).toBe(true);
    expect(isSafeInternalRedirectPath('/brand/home?tab=active')).toBe(true);
    expect(isSafeInternalRedirectPath('https://evil.com')).toBe(false);
    expect(isSafeInternalRedirectPath('//evil.com')).toBe(false);
    expect(isSafeInternalRedirectPath('/\\evil.com')).toBe(false);

    expect(sanitizeInternalRedirectPath('https://evil.com', '/home')).toBe('/home');
    expect(sanitizeInternalRedirectPath('//evil.com', '/home')).toBe('/home');
    expect(sanitizeInternalRedirectPath('/login', '/home')).toBe('/home');
    expect(sanitizeInternalRedirectPath('/admin/users', '/home')).toBe('/home');
    expect(sanitizeInternalRedirectPath('/discover/collabs', '/home')).toBe('/discover/collabs');
  });
});

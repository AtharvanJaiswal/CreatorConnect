import React from 'react';
import { NextRequest } from 'next/server';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { middleware } from '../middleware';
import { buildGoogleOAuthRedirectUrl } from '../lib/auth-validation';
import {
  clearOAuthNextPath,
  readOAuthNextPath,
  saveOAuthNextPath,
} from '../lib/onboarding-session';

let mockSearchParams = new URLSearchParams();
const mockReplace = vi.fn();
const mockSignInWithGoogle = vi.fn();
const mockExchangeOAuthCode = vi.fn();
const mockRefreshUser = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => mockSearchParams,
}));

vi.mock('../providers/auth-provider', () => ({
  useAuth: () => ({
    signInWithGoogle: mockSignInWithGoogle,
    exchangeOAuthCode: mockExchangeOAuthCode,
    refreshUser: mockRefreshUser,
    session: null,
    user: null,
    isLoading: false,
    isNewUser: false,
    authError: null,
  }),
}));

import GoogleAuthHandoffPage from '../app/(public-auth)/auth/google/page';
import SplashPage from '../app/(public-auth)/page';

describe('Google OAuth Handoff & Loop Prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
  });

  it('constructs exact same-origin /auth/callback redirectTo without localhost or query strings', () => {
    expect(buildGoogleOAuthRedirectUrl('https://creatorconnect-web.vercel.app/')).toBe(
      'https://creatorconnect-web.vercel.app/auth/callback',
    );
    expect(buildGoogleOAuthRedirectUrl('http://localhost:3002')).toBe(
      'http://localhost:3002/auth/callback',
    );
  });

  it('renders error alert, Retry button, and Back to Login when ?error= is returned (never connecting loop)', () => {
    mockSearchParams = new URLSearchParams(
      'error=access_denied&error_description=User%20cancelled',
    );
    const html = renderToStaticMarkup(<GoogleAuthHandoffPage />);

    expect(html).toContain('Google Sign-In Issue');
    expect(html).toContain('User cancelled');
    expect(html).toContain('Retry Google Sign-In');
    expect(html).toContain('Back to Login');
    expect(html).not.toContain('Connecting to Google…');
    expect(mockSignInWithGoogle).not.toHaveBeenCalled();
  });

  it('renders Completing Sign-In state when PKCE ?code= is returned without re-launching OAuth', () => {
    mockSearchParams = new URLSearchParams('code=pkce-auth-code-123');
    const html = renderToStaticMarkup(<GoogleAuthHandoffPage />);

    expect(html).toContain('Completing Sign-In…');
    expect(html).toContain('Back to Login');
    expect(html).not.toContain('Connecting to Google…');
    expect(mockSignInWithGoogle).not.toHaveBeenCalled();
  });

  it('renders initial Connecting state with Back to Login button when no callback params exist', () => {
    const html = renderToStaticMarkup(<GoogleAuthHandoffPage />);
    expect(html).toContain('Connecting to Google…');
    expect(html).toContain('Back to Login');
  });

  it('rejects /admin/* or protocol-relative OAuth next paths cleanly', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });

    try {
      saveOAuthNextPath('/admin/dashboard');
      expect(readOAuthNextPath()).toBeNull();

      saveOAuthNextPath('//evil.example');
      expect(readOAuthNextPath()).toBeNull();

      saveOAuthNextPath('/dashboard');
      expect(readOAuthNextPath()).toBe('/dashboard');

      clearOAuthNextPath();
      expect(readOAuthNextPath()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('forwards fallback /?code= to /auth/callback and /?error= to /auth/google in middleware with security headers', () => {
    const codeReq = new NextRequest('https://creatorconnect-web.vercel.app/?code=test_check');
    const codeRes = middleware(codeReq);
    expect(codeRes.status).toBe(307);
    expect(codeRes.headers.get('location')).toBe(
      'https://creatorconnect-web.vercel.app/auth/callback?code=test_check',
    );
    expect(codeRes.headers.get('X-Frame-Options')).toBe('DENY');

    const errorReq = new NextRequest(
      'https://creatorconnect-web.vercel.app/?error=access_denied&error_description=User%20cancelled',
    );
    const errorRes = middleware(errorReq);
    expect(errorRes.status).toBe(307);
    expect(errorRes.headers.get('location')).toBe(
      'https://creatorconnect-web.vercel.app/auth/google?error=access_denied&error_description=User%20cancelled',
    );

    const normalRootReq = new NextRequest('https://creatorconnect-web.vercel.app/');
    const normalRootRes = middleware(normalRootReq);
    expect(normalRootRes.status).toBe(200);
    expect(normalRootRes.headers.get('location')).toBeNull();
  });

  it('renders SplashPage cleanly without /admin links while session profile load is pending', () => {
    const html = renderToStaticMarkup(<SplashPage />);
    expect(html).toContain('CREATORCONNECT');
    expect(html).not.toContain('/admin/login');
  });
});

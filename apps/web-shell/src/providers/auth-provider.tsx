'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Session } from '@supabase/supabase-js';
import type { UserResponse } from '@creatorconnect/contracts';
import { createClient } from '../lib/supabase';
import { ApiError, apiClient } from '../lib/api-client';
import { buildGoogleOAuthRedirectUrl, parseLoginIdentifier } from '../lib/auth-validation';
import { resolvePostLoginRoute, sanitizeInternalRedirectPath } from '../lib/auth-redirect';
import {
  clearBlockedAccountInfo,
  clearOAuthNextPath,
  clearPreferredRole,
  readPreferredRole,
  saveBlockedAccountInfo,
  saveOAuthNextPath,
  savePreferredRole,
} from '../lib/onboarding-session';
import { detectBlockedAccountStatus } from '../lib/catalogue-rules';
import { unregisterStoredPushTokenOnSignOut } from '../lib/notifications-client';
import type { SelfSelectableRole } from '@creatorconnect/contracts';

interface AuthResult {
  error: string | null;
  status?: number | undefined;
  isNewUser?: boolean | undefined;
  user?: UserResponse | null | undefined;
}

interface AuthContextType {
  user: UserResponse | null;
  session: Session | null;
  accessToken: string | null;
  isLoading: boolean;
  isNewUser: boolean;
  authError: string | null;
  sessionExpired: boolean;
  login: (identifier: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string, preferredRole?: string) => Promise<AuthResult>;
  sendMobileOtp: (phoneE164: string) => Promise<AuthResult>;
  verifyMobileOtp: (
    phoneE164: string,
    token: string,
    preferredRole?: string,
  ) => Promise<AuthResult>;
  resendVerificationEmail: (email: string) => Promise<AuthResult>;
  signInWithGoogle: (nextPath?: string) => Promise<AuthResult>;
  exchangeOAuthCode: (code: string) => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshUser: (prefetchedUser?: UserResponse | null) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getTestAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as { __TEST_ACCESS_TOKEN__?: string }).__TEST_ACCESS_TOKEN__ ||
    localStorage.getItem('creatorconnect_test_access_token')
  );
}

const AUTH_REQUEST_TIMEOUT_MS = 12_000;

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs = AUTH_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readProblemDetail(res: Response, fallback: string): Promise<string> {
  try {
    const problem = (await res.json()) as { detail?: string; message?: string };
    return problem?.detail || problem?.message || fallback;
  } catch {
    return fallback;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [supabase] = useState(() => createClient());
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<UserResponse | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isNewUser, setIsNewUser] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);
  const hadSessionRef = useRef<boolean>(false);
  const wasAuthenticatedRef = useRef<boolean>(false);
  const tokenRef = useRef<string | null>(null);
  const resolvedTokenRef = useRef<string | null>(null);
  const resolvedAuthSubRef = useRef<string | null>(null);
  const userRef = useRef<UserResponse | null>(null);
  const inflightProfileRef = useRef<{ token: string; promise: Promise<AuthResult> } | null>(null);

  tokenRef.current = accessToken;
  userRef.current = user;

  // Bind ApiClient token resolution to active AuthProvider session with test-token fallback
  apiClient.setTokenGetter(() => tokenRef.current || getTestAccessToken());

  const runFetchUserProfile = async (
    token: string,
    explicitPreferredRole?: string,
  ): Promise<AuthResult> => {
    try {
      let failedStatus: number | null = null;
      let failedDetail: string | null = null;

      try {
        const data = await apiClient.get<UserResponse>('/api/v1/users/me', {
          token,
          timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
          maxRetries: 0,
        });
        clearBlockedAccountInfo();
        resolvedTokenRef.current = token;
        setUser(data);
        setIsNewUser(false);
        setAuthError(null);
        setSessionExpired(false);
        hadSessionRef.current = true;
        return { error: null, isNewUser: false, user: data };
      } catch (err: unknown) {
        if (err instanceof ApiError) {
          failedStatus = err.status;
          failedDetail = err.problem?.detail || err.message;
        } else {
          throw err;
        }
      }

      if (failedStatus === 401) {
        // Identity not synced yet -> attempt sync with backend (bounded by timeout)
        const roleToSync = explicitPreferredRole || readPreferredRole() || undefined;
        const syncRes = await fetchWithTimeout('/api/v1/auth/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(roleToSync ? { preferredRole: roleToSync } : {}),
        });

        if (syncRes.ok) {
          const syncData = await syncRes.json();
          const createdNewUser = Boolean(syncData.isNewUser);
          clearBlockedAccountInfo();
          resolvedTokenRef.current = token;
          apiClient.primeMeCache('/api/v1/users/me', syncData.user, token);
          setUser(syncData.user);
          setIsNewUser(createdNewUser);
          setAuthError(null);
          setSessionExpired(false);
          hadSessionRef.current = true;
          clearPreferredRole();
          return { error: null, isNewUser: createdNewUser, user: syncData.user };
        }

        if (syncRes.status === 409) {
          const conflictDetail = await readProblemDetail(
            syncRes,
            'This account is already registered with another identity.',
          );
          setUser(null);
          setAuthError(conflictDetail);
          return { error: conflictDetail, status: 409 };
        }

        failedStatus = syncRes.status;
        failedDetail = await readProblemDetail(
          syncRes,
          `Authentication check rejected (HTTP ${syncRes.status})`,
        );
        if (hadSessionRef.current) {
          setSessionExpired(true);
        }
      }

      // 403 (suspended/deactivated) or unrecoverable 401/500: clear user state strictly
      const statusCode = failedStatus ?? 500;
      const detail = failedDetail || `Authentication check rejected (HTTP ${statusCode})`;
      resolvedTokenRef.current = null;
      setUser(null);
      setAuthError(detail);
      const blocked = detectBlockedAccountStatus(statusCode, detail);
      if (blocked) {
        saveBlockedAccountInfo({
          status: blocked,
          detail,
          recordedAt: new Date().toISOString(),
        });
      }
      return { error: detail, status: statusCode };
    } catch (err: unknown) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      const detail = isTimeout
        ? 'Account sync timed out while contacting the server. Please try again.'
        : 'Unable to verify account identity with the backend API.';
      resolvedTokenRef.current = null;
      setUser(null);
      setAuthError(detail);
      return { error: detail };
    }
  };

  const fetchUserProfile = (
    token: string,
    explicitPreferredRole?: string,
    forceRefresh = false,
  ): Promise<AuthResult> => {
    if (!forceRefresh && resolvedTokenRef.current === token && !explicitPreferredRole) {
      return Promise.resolve({ error: null, isNewUser: false });
    }
    if (!forceRefresh && inflightProfileRef.current?.token === token) {
      return inflightProfileRef.current.promise;
    }
    const promise = runFetchUserProfile(token, explicitPreferredRole).finally(() => {
      if (inflightProfileRef.current?.promise === promise) {
        inflightProfileRef.current = null;
      }
    });
    inflightProfileRef.current = { token, promise };
    return promise;
  };

  useEffect(() => {
    const testToken = getTestAccessToken();

    if (testToken) {
      setAccessToken(testToken);
      tokenRef.current = testToken;
      fetchUserProfile(testToken).finally(() => {
        setIsLoading(false);
      });
      return;
    }

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      setSession(initialSession);
      if (initialSession?.access_token) {
        setAccessToken(initialSession.access_token);
        tokenRef.current = initialSession.access_token;
        resolvedAuthSubRef.current = initialSession.user?.id ?? null;
        fetchUserProfile(initialSession.access_token).finally(() => {
          setIsLoading(false);
        });
      } else {
        setIsLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      setSession(currentSession);
      if (currentSession?.access_token) {
        setAccessToken(currentSession.access_token);
        tokenRef.current = currentSession.access_token;
        const nextAuthSub = currentSession.user?.id ?? null;

        if (
          event === 'TOKEN_REFRESHED' &&
          nextAuthSub &&
          resolvedAuthSubRef.current === nextAuthSub &&
          userRef.current
        ) {
          // Carry forward verified profile across background JWT rotation without firing another /users/me call
          resolvedTokenRef.current = currentSession.access_token;
          apiClient.primeMeCache('/api/v1/users/me', userRef.current, currentSession.access_token);
          setIsLoading(false);
          return;
        }

        if (nextAuthSub) {
          resolvedAuthSubRef.current = nextAuthSub;
        }

        if (
          event === 'INITIAL_SESSION' ||
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED'
        ) {
          // Defer backend/Supabase calls outside onAuthStateChange so auth locks never deadlock,
          // and keep isLoading=true until fetchUserProfile completes (deduplicated via inflightProfileRef / resolvedTokenRef).
          const token = currentSession.access_token;
          const forceRefresh = event === 'USER_UPDATED';
          setTimeout(() => {
            void fetchUserProfile(token, undefined, forceRefresh).finally(() => {
              setIsLoading(false);
            });
          }, 0);
          return;
        }
      } else {
        if (event === 'SIGNED_OUT' && hadSessionRef.current) {
          setSessionExpired(false);
          hadSessionRef.current = false;
        } else if (!currentSession && hadSessionRef.current) {
          setSessionExpired(true);
        }
        setAccessToken(null);
        tokenRef.current = null;
        setUser(null);
        setIsNewUser(false);
      }
      setIsLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  const login = async (identifier: string, password: string): Promise<AuthResult> => {
    try {
      const parsed = parseLoginIdentifier(identifier);
      const credentials =
        parsed?.kind === 'phone'
          ? { phone: parsed.value, password }
          : { email: parsed?.value || identifier.trim(), password };

      const { data, error } = await supabase.auth.signInWithPassword(credentials);

      if (error) {
        return { error: error.message, status: (error as { status?: number }).status };
      }

      if (data.session) {
        setSession(data.session);
        setAccessToken(data.session.access_token);
        tokenRef.current = data.session.access_token;
        setSessionExpired(false);
        const profileRes = await fetchUserProfile(data.session.access_token);
        return profileRes;
      }

      return { error: null };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Login failed' };
    }
  };

  const signUp = async (
    email: string,
    password: string,
    preferredRole?: string,
  ): Promise<AuthResult> => {
    try {
      const effectiveRole = preferredRole || readPreferredRole() || undefined;
      if (effectiveRole) {
        savePreferredRole(effectiveRole as SelfSelectableRole);
      }

      const emailRedirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined;

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        ...(emailRedirectTo ? { options: { emailRedirectTo } } : {}),
      });

      if (error) {
        return { error: error.message, status: (error as { status?: number }).status };
      }

      // Supabase returns an empty identities array when email signup hits an existing confirmed user
      if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
        return { error: 'User already registered', status: 409 };
      }

      if (data.session?.access_token) {
        setSession(data.session);
        setAccessToken(data.session.access_token);
        tokenRef.current = data.session.access_token;

        const syncRes = await fetchWithTimeout('/api/v1/auth/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify(effectiveRole ? { preferredRole: effectiveRole } : {}),
        });

        if (syncRes.status === 409) {
          const problem = await syncRes.json().catch(() => null);
          return {
            error: problem?.detail || 'Account already exists',
            status: 409,
          };
        }

        if (!syncRes.ok) {
          return {
            error: await readProblemDetail(syncRes, `Account sync failed (HTTP ${syncRes.status})`),
            status: syncRes.status,
          };
        }

        clearPreferredRole();
        await fetchUserProfile(data.session.access_token, effectiveRole);
        return { error: null, isNewUser: true };
      }

      return { error: null, isNewUser: true };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Registration failed' };
    }
  };

  const sendMobileOtp = async (phoneE164: string): Promise<AuthResult> => {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone: phoneE164,
      });
      if (error) {
        return { error: error.message, status: (error as { status?: number }).status };
      }
      return { error: null };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Failed to send verification code' };
    }
  };

  const verifyMobileOtp = async (
    phoneE164: string,
    token: string,
    preferredRole?: string,
  ): Promise<AuthResult> => {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone: phoneE164,
        token,
        type: 'sms',
      });

      if (error) {
        return { error: error.message, status: (error as { status?: number }).status };
      }

      if (data.session?.access_token) {
        setSession(data.session);
        setAccessToken(data.session.access_token);
        tokenRef.current = data.session.access_token;
        setSessionExpired(false);
        return fetchUserProfile(data.session.access_token, preferredRole);
      }

      return { error: 'Verification succeeded without an active session.' };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'OTP verification failed' };
    }
  };

  const resendVerificationEmail = async (email: string): Promise<AuthResult> => {
    try {
      const emailRedirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined;
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        ...(emailRedirectTo ? { options: { emailRedirectTo } } : {}),
      });
      if (error) {
        return { error: error.message, status: (error as { status?: number }).status };
      }
      return { error: null };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Failed to resend verification email' };
    }
  };

  const signInWithGoogle = async (nextPath = '/home'): Promise<AuthResult> => {
    try {
      const safeNext = sanitizeInternalRedirectPath(nextPath, '/home');
      saveOAuthNextPath(safeNext);
      const redirectTo =
        typeof window !== 'undefined'
          ? buildGoogleOAuthRedirectUrl(window.location.origin)
          : undefined;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        ...(redirectTo ? { options: { redirectTo } } : {}),
      });
      if (error) {
        return { error: error.message, status: (error as { status?: number }).status };
      }
      return { error: null };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Google sign-in failed' };
    }
  };

  const exchangeOAuthCode = async (code: string): Promise<AuthResult> => {
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    try {
      const resolveSession = async (): Promise<{
        session: Session | null;
        error: { message: string; status?: number | undefined } | null;
      }> => {
        const existing = await supabase.auth.getSession();
        if (existing.data.session) {
          return { session: existing.data.session, error: null };
        }

        const exchanged = await supabase.auth.exchangeCodeForSession(code);
        if (exchanged.data?.session) {
          return { session: exchanged.data.session, error: null };
        }

        // Handle race when @supabase/ssr detectSessionInUrl already consumed the PKCE code
        const afterRace = await supabase.auth.getSession();
        if (afterRace.data.session) {
          return { session: afterRace.data.session, error: null };
        }

        return {
          session: null,
          error: {
            message:
              exchanged.error?.message ||
              'Unable to complete Google authentication. Please try again.',
            status: (exchanged.error as { status?: number } | null)?.status,
          },
        };
      };

      const timeoutPromise = new Promise<{
        session: Session | null;
        error: { message: string; status?: number | undefined } | null;
      }>((resolve) => {
        timeoutHandle = setTimeout(
          () =>
            resolve({
              session: null,
              error: {
                message: 'Google verification timed out. Please try again.',
                status: 408,
              },
            }),
          15_000,
        );
      });

      const resolved = await Promise.race([resolveSession(), timeoutPromise]);
      if (!resolved.session) {
        return {
          error:
            resolved.error?.message ||
            'Unable to complete Google authentication. Please try again.',
          status: resolved.error?.status,
        };
      }

      const activeSession = resolved.session;
      setSession(activeSession);
      setAccessToken(activeSession.access_token);
      tokenRef.current = activeSession.access_token;
      setSessionExpired(false);

      const syncResult = await fetchUserProfile(activeSession.access_token);
      if (syncResult.error) {
        clearOAuthNextPath();
      }
      return syncResult;
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err.message : 'Google sign-in verification failed.',
      };
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  };

  const requestPasswordReset = async (email: string): Promise<AuthResult> => {
    try {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        redirectTo ? { redirectTo } : undefined,
      );
      if (error) {
        return { error: error.message, status: (error as { status?: number }).status };
      }
      return { error: null };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Unable to send reset link' };
    }
  };

  const updatePassword = async (newPassword: string): Promise<AuthResult> => {
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: error.message, status: (error as { status?: number }).status };
      }
      return { error: null };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Unable to update password' };
    }
  };

  const signOut = async () => {
    const tokenForPushCleanup = resolvedTokenRef.current ?? tokenRef.current;
    hadSessionRef.current = false;
    resolvedTokenRef.current = null;
    resolvedAuthSubRef.current = null;
    await unregisterStoredPushTokenOnSignOut(tokenForPushCleanup);
    apiClient.clearMeCache();
    setSessionExpired(false);
    clearBlockedAccountInfo();
    await supabase.auth.signOut();
    if (typeof window !== 'undefined') {
      delete (window as { __TEST_ACCESS_TOKEN__?: string }).__TEST_ACCESS_TOKEN__;
      localStorage.removeItem('creatorconnect_test_access_token');
    }
    setSession(null);
    setAccessToken(null);
    tokenRef.current = null;
    setUser(null);
    setIsNewUser(false);
    setAuthError(null);
  };

  // Auto-redirect when transitioning from unauthenticated -> authenticated on /login or /
  useEffect(() => {
    const isAuthenticated = Boolean(!isLoading && user);
    const transitionedToAuth = !wasAuthenticatedRef.current && isAuthenticated;
    wasAuthenticatedRef.current = isAuthenticated;

    if (!transitionedToAuth || !user) return;
    if (pathname !== '/login' && pathname !== '/') return;
    if (typeof window !== 'undefined' && pathname === '/') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('code') || params.has('error') || params.has('error_description')) {
        return;
      }
    }
    router.replace(resolvePostLoginRoute({ ...user, isNewUser }));
  }, [isLoading, user, isNewUser, pathname, router]);

  const refreshUser = async (prefetchedUser?: UserResponse | null) => {
    const activeToken = tokenRef.current || getTestAccessToken();
    if (
      prefetchedUser &&
      typeof prefetchedUser === 'object' &&
      'email' in prefetchedUser &&
      'roles' in prefetchedUser
    ) {
      setUser(prefetchedUser);
      userRef.current = prefetchedUser;
      if (activeToken) {
        resolvedTokenRef.current = activeToken;
        apiClient.primeMeCache('/api/v1/users/me', prefetchedUser, activeToken);
      }
      return;
    }

    resolvedTokenRef.current = null;
    apiClient.clearMeCache();
    if (activeToken) {
      await fetchUserProfile(activeToken, undefined, true);
    } else {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        accessToken,
        isLoading,
        isNewUser,
        authError,
        sessionExpired,
        login,
        signUp,
        sendMobileOtp,
        verifyMobileOtp,
        resendVerificationEmail,
        signInWithGoogle,
        exchangeOAuthCode,
        requestPasswordReset,
        updatePassword,
        signOut,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

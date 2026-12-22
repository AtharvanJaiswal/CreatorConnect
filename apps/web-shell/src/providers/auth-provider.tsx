'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { UserResponse } from '@creatorconnect/contracts';
import { createClient } from '../lib/supabase';
import { apiClient } from '../lib/api-client';
import { parseLoginIdentifier } from '../lib/auth-validation';
import {
  clearBlockedAccountInfo,
  clearPreferredRole,
  readPreferredRole,
  saveBlockedAccountInfo,
  savePreferredRole,
} from '../lib/onboarding-session';
import { detectBlockedAccountStatus } from '../lib/catalogue-rules';
import type { SelfSelectableRole } from '@creatorconnect/contracts';

interface AuthResult {
  error: string | null;
  status?: number | undefined;
  isNewUser?: boolean | undefined;
}

interface AuthContextType {
  user: UserResponse | null;
  session: Session | null;
  accessToken: string | null;
  isLoading: boolean;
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
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getTestAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as { __TEST_ACCESS_TOKEN__?: string }).__TEST_ACCESS_TOKEN__ ||
    localStorage.getItem('creatorconnect_test_access_token')
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState(() => createClient());
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<UserResponse | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);
  const hadSessionRef = useRef<boolean>(false);
  const tokenRef = useRef<string | null>(null);

  tokenRef.current = accessToken;

  // Bind ApiClient token resolution to active AuthProvider session with test-token fallback
  apiClient.setTokenGetter(() => tokenRef.current || getTestAccessToken());

  const fetchUserProfile = async (
    token: string,
    explicitPreferredRole?: string,
  ): Promise<AuthResult> => {
    try {
      const res = await fetch('/api/v1/users/me', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.ok) {
        const data: UserResponse = await res.json();
        clearBlockedAccountInfo();
        setUser(data);
        setAuthError(null);
        setSessionExpired(false);
        hadSessionRef.current = true;
        return { error: null, isNewUser: false };
      }

      if (res.status === 401) {
        // Identity not synced yet -> attempt sync with backend
        const roleToSync = explicitPreferredRole || readPreferredRole() || undefined;
        const syncRes = await fetch('/api/v1/auth/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(roleToSync ? { preferredRole: roleToSync } : {}),
        });

        if (syncRes.ok) {
          const syncData = await syncRes.json();
          setUser(syncData.user);
          setAuthError(null);
          setSessionExpired(false);
          hadSessionRef.current = true;
          clearPreferredRole();
          return { error: null, isNewUser: Boolean(syncData.isNewUser) };
        }

        if (syncRes.status === 409) {
          let conflictDetail = 'This account is already registered with another identity.';
          try {
            const problem = await syncRes.json();
            if (problem?.detail) conflictDetail = problem.detail;
          } catch {
            // Ignore parse failures
          }
          setUser(null);
          setAuthError(conflictDetail);
          return { error: conflictDetail, status: 409 };
        }

        if (hadSessionRef.current) {
          setSessionExpired(true);
        }
      }

      // 403 (suspended/deactivated) or unrecoverable 401/500: clear user state strictly
      let detail = `Authentication check rejected (HTTP ${res.status})`;
      try {
        const problem = await res.json();
        if (problem?.detail) detail = problem.detail;
      } catch {
        // Ignore parse failures
      }
      setUser(null);
      setAuthError(detail);
      const blocked = detectBlockedAccountStatus(res.status, detail);
      if (blocked) {
        saveBlockedAccountInfo({
          status: blocked,
          detail,
          recordedAt: new Date().toISOString(),
        });
      }
      return { error: detail, status: res.status };
    } catch {
      const detail = 'Unable to verify staff identity with the backend API.';
      setUser(null);
      setAuthError(detail);
      return { error: detail };
    }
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
        fetchUserProfile(initialSession.access_token).finally(() => {
          setIsLoading(false);
        });
      } else {
        setIsLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, currentSession) => {
      setSession(currentSession);
      if (currentSession?.access_token) {
        setAccessToken(currentSession.access_token);
        tokenRef.current = currentSession.access_token;
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          await fetchUserProfile(currentSession.access_token);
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
        if (profileRes.error) {
          return profileRes;
        }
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

        const syncRes = await fetch('/api/v1/auth/sync', {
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

  const signInWithGoogle = async (nextPath = '/onboarding/profile-setup'): Promise<AuthResult> => {
    try {
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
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
    hadSessionRef.current = false;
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
    setAuthError(null);
  };

  const refreshUser = async () => {
    const activeToken = tokenRef.current || getTestAccessToken();
    if (activeToken) {
      await fetchUserProfile(activeToken);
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
        authError,
        sessionExpired,
        login,
        signUp,
        sendMobileOtp,
        verifyMobileOtp,
        resendVerificationEmail,
        signInWithGoogle,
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

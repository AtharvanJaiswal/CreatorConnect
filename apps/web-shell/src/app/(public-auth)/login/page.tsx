'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../providers/auth-provider';
import { SplitAuthLayout } from '../../../components/auth/SplitAuthLayout';
import { AuthTextField } from '../../../components/auth/AuthTextField';
import { AuthButton } from '../../../components/auth/AuthButton';
import { GateDialog } from '../../../components/common/GateDialog';
import { detectBlockedAccountStatus } from '../../../lib/catalogue-rules';
import { parseLoginIdentifier, sanitizeRedirectPath } from '../../../lib/auth-validation';

const MAX_LOGIN_ATTEMPTS = 5;

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, user, isLoading, isNewUser } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<{ identifier?: boolean; password?: boolean }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    const err = searchParams.get('error_description') || searchParams.get('error');
    if (!err) return null;
    if (err === 'missing_auth_code' || err === 'auth_callback_failed') {
      return 'Authentication could not be completed. Please log in.';
    }
    return err;
  });
  const [attemptsLeft, setAttemptsLeft] = useState<number>(MAX_LOGIN_ATTEMPTS);
  const [suspendedDetail, setSuspendedDetail] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Redirect already-authenticated users cleanly away from /login
  useEffect(() => {
    if (isLoading || !user || suspendedDetail) return;
    const rawNext = sanitizeRedirectPath(searchParams.get('next'), '/dashboard');
    const safeTarget = rawNext.startsWith('/admin') ? '/dashboard' : rawNext;
    router.replace(isNewUser ? '/signup/consent' : safeTarget);
  }, [isLoading, user, isNewUser, suspendedDetail, searchParams, router]);

  const parsed = parseLoginIdentifier(identifier);
  const identifierError =
    touched.identifier && !parsed
      ? 'Enter a valid email address or 10-digit Indian mobile number.'
      : null;
  const passwordError = touched.password && password.length === 0 ? 'Password is required.' : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ identifier: true, password: true });
    setErrorMsg(null);

    if (!parsed || !password) {
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await login(identifier, password);
      if (res.error) {
        const blocked = detectBlockedAccountStatus(res.status, res.error);
        if (blocked) {
          setSuspendedDetail(res.error);
          return;
        }
        const nextLeft = Math.max(0, attemptsLeft - 1);
        setAttemptsLeft(nextLeft);
        setErrorMsg(
          `Incorrect details (${nextLeft} ${nextLeft === 1 ? 'attempt' : 'attempts'} left). ${res.error}`,
        );
        return;
      }

      // Isolate user portal: never route into /admin/* from public login
      const rawNext = sanitizeRedirectPath(searchParams.get('next'), '/dashboard');
      const safeTarget = rawNext.startsWith('/admin') ? '/dashboard' : rawNext;
      router.replace(safeTarget);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SplitAuthLayout
      heroBgClass="bg-[#FFD64A]"
      heroFooter="CreatorConnect Web v1.0"
      heroContent={
        <div className="cc-anim-float relative bg-[#14110F] text-[#FAF6EF] rounded-[20px] p-5 overflow-hidden max-w-sm">
          <div
            aria-hidden="true"
            className="absolute -top-7 -right-6 w-24 h-24 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,214,74,0.3) 0%, rgba(255,214,74,0) 70%)',
            }}
          />
          <div className="text-[10px] font-extrabold tracking-[0.08em] text-[#FFD64A] uppercase">
            STUDIO WORKSPACE
          </div>
          <div className="text-[18px] font-black mt-1.5 leading-snug">
            Manage briefs, pitches &amp; payouts on desktop.
          </div>
        </div>
      }
    >
      <h1 className="text-[26px] sm:text-[28px] font-black tracking-[-0.02em] text-[#14110F]">
        Welcome <em className="font-auth-serif-italic text-[30px]">back</em>
      </h1>
      <p className="text-[13px] text-[#6F675E] mt-1 mb-5">Log in to continue to CreatorConnect.</p>

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] px-3.5 py-2.5 text-[12px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <AuthTextField
          id="login-identifier"
          name="email"
          label="Email or mobile"
          type="text"
          autoComplete="username"
          spellCheck={false}
          placeholder="you@creatorconnect.in or 9876543210"
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            setErrorMsg(null);
          }}
          onBlur={() => setTouched((t) => ({ ...t, identifier: true }))}
          error={identifierError}
          required
        />

        <AuthTextField
          id="login-password"
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          showPasswordToggle
          placeholder="••••••••"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setErrorMsg(null);
          }}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          error={passwordError}
          labelRight={
            <Link href="/forgot-password" className="font-extrabold text-[#14110F] hover:underline">
              Forgot password?
            </Link>
          }
          required
        />

        <AuthButton type="submit" variant="primary" fullWidth loading={isSubmitting}>
          Log In
        </AuthButton>
      </form>

      <div className="flex items-center gap-2.5 my-4 text-[11px] font-bold text-[#A39A8F]">
        <span className="h-px flex-1 bg-[#EFE9DF]" />
        <span>or</span>
        <span className="h-px flex-1 bg-[#EFE9DF]" />
      </div>

      <AuthButton
        variant="google"
        size="sm"
        fullWidth
        onClick={() => {
          const rawNext = sanitizeRedirectPath(searchParams.get('next'), '/dashboard');
          const safeTarget = rawNext.startsWith('/admin') ? '/dashboard' : rawNext;
          router.push(`/auth/google?next=${encodeURIComponent(safeTarget)}`);
        }}
      >
        Continue with Google
      </AuthButton>

      <p className="text-center text-[12px] text-[#6F675E] mt-5">
        Don&apos;t have an account?{' '}
        <Link
          href="/signup/role"
          className="font-extrabold text-[#14110F] underline underline-offset-2"
        >
          Create account
        </Link>
      </p>

      <GateDialog
        isOpen={Boolean(suspendedDetail)}
        kind="SUSPENDED"
        detailText={suspendedDetail || undefined}
        onClose={() => setSuspendedDetail(null)}
        primaryHref="/account/blocked"
      />
    </SplitAuthLayout>
  );
}

/**
 * WEB-11: User Login
 */
export default function UserLoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}

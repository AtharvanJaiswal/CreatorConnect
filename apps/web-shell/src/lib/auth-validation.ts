export type PasswordStrengthTone = 'error' | 'warning' | 'success';

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  tone: PasswordStrengthTone;
  label: string;
  rules: {
    minLength8: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
    minLength12: boolean;
  };
}

const INDIAN_MOBILE_10_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalizes a 10-digit Indian mobile number (or +91 / 91 prefixed) to E.164 (+91XXXXXXXXXX).
 * Returns null if the number does not match /^[6-9]\d{9}$/.
 */
export function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (INDIAN_MOBILE_10_REGEX.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    if (INDIAN_MOBILE_10_REGEX.test(local)) {
      return `+91${local}`;
    }
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    const local = digits.slice(1);
    if (INDIAN_MOBILE_10_REGEX.test(local)) {
      return `+91${local}`;
    }
  }
  return null;
}

export function isValidEmail(raw: string): boolean {
  return EMAIL_REGEX.test(raw.trim());
}

export type ParsedLoginIdentifier =
  { kind: 'email'; value: string } | { kind: 'phone'; value: string } | null;

export function parseLoginIdentifier(raw: string): ParsedLoginIdentifier {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    return isValidEmail(trimmed) ? { kind: 'email', value: trimmed.toLowerCase() } : null;
  }
  const phone = normalizeIndianPhone(trimmed);
  return phone ? { kind: 'phone', value: phone } : null;
}

/**
 * Deterministic password strength scoring:
 * S = I(len >= 8) + I(/\d/) + I(/[^A-Za-z0-9]/) + I(len >= 12) in {0..4}
 * S >= 3 -> success, S == 2 -> warning, S <= 1 -> error.
 */
export function scorePasswordStrength(password: string): PasswordStrengthResult {
  const minLength8 = password.length >= 8;
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const minLength12 = password.length >= 12;

  const score = ((minLength8 ? 1 : 0) +
    (hasNumber ? 1 : 0) +
    (hasSpecial ? 1 : 0) +
    (minLength12 ? 1 : 0)) as 0 | 1 | 2 | 3 | 4;

  const tone: PasswordStrengthTone = score >= 3 ? 'success' : score === 2 ? 'warning' : 'error';
  const label =
    score === 4
      ? 'Strong password'
      : score === 3
        ? 'Good password'
        : score === 2
          ? 'Fair password'
          : 'Weak password';

  return {
    score,
    tone,
    label,
    rules: {
      minLength8,
      hasNumber,
      hasSpecial,
      minLength12,
    },
  };
}

/**
 * Open-redirect guard: strictly accepts relative paths starting with "/"
 * and never "//", "/\", schemes, or control characters.
 */
export function sanitizeRedirectPath(
  nextPath: string | null | undefined,
  fallback = '/dashboard',
): string {
  if (!nextPath || typeof nextPath !== 'string') {
    return fallback;
  }
  const trimmed = nextPath.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\r\n\0]/.test(trimmed) ||
    trimmed.includes('://')
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Builds the exact same-origin server-side OAuth callback URL without query params so
 * PKCE code exchange runs deterministically on the server in /auth/callback.
 */
export function buildGoogleOAuthRedirectUrl(origin: string): string {
  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  return `${normalizedOrigin}/auth/callback`;
}

export function isDuplicateAccountError(message: string, status?: number): boolean {
  if (status === 409) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('already registered') ||
    lower.includes('already exists') ||
    lower.includes('identityemailconflict') ||
    lower.includes('user_already_exists')
  );
}

export function isRateLimitedOtpError(message: string, status?: number): boolean {
  if (status === 429) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('over_sms_send_rate_limit') ||
    lower.includes('for security purposes, you can only request this after')
  );
}

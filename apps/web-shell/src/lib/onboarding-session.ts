import type { SelfSelectableRole } from '@creatorconnect/contracts';

const PREFERRED_ROLE_KEY = 'cc_onboarding_preferred_role';
const PENDING_PHONE_KEY = 'cc_onboarding_pending_phone';
const PENDING_EMAIL_KEY = 'cc_onboarding_pending_email';
const ONBOARDING_SEEN_KEY = 'cc_onboarding_seen';
const AGE_CONSENT_KEY = 'cc_age_consent_accepted';
const OTP_LOCKOUT_UNTIL_KEY = 'cc_otp_lockout_until';
const BLOCKED_ACCOUNT_KEY = 'cc_blocked_account_info';
const OAUTH_NEXT_PATH_KEY = 'cc_oauth_next_path';

const VALID_ROLES: SelfSelectableRole[] = ['CREATOR', 'PROFESSIONAL', 'BRAND', 'PODCASTER'];

function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function getLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveOnboardingSeen(): void {
  getLocalStorage()?.setItem(ONBOARDING_SEEN_KEY, '1');
}

export function hasSeenOnboarding(): boolean {
  return getLocalStorage()?.getItem(ONBOARDING_SEEN_KEY) === '1';
}

export function saveAgeConsentAccepted(): void {
  getSessionStorage()?.setItem(AGE_CONSENT_KEY, '1');
}

export function hasAcceptedAgeConsent(): boolean {
  return getSessionStorage()?.getItem(AGE_CONSENT_KEY) === '1';
}

export function saveOtpLockoutUntil(deadlineMs: number): void {
  getSessionStorage()?.setItem(OTP_LOCKOUT_UNTIL_KEY, String(deadlineMs));
}

export function readOtpLockoutUntil(): number {
  const raw = getSessionStorage()?.getItem(OTP_LOCKOUT_UNTIL_KEY);
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function clearOtpLockout(): void {
  getSessionStorage()?.removeItem(OTP_LOCKOUT_UNTIL_KEY);
}

export interface BlockedAccountInfo {
  status: 'SUSPENDED' | 'DEACTIVATED';
  detail: string;
  recordedAt: string;
}

export function saveBlockedAccountInfo(info: BlockedAccountInfo): void {
  getSessionStorage()?.setItem(BLOCKED_ACCOUNT_KEY, JSON.stringify(info));
}

export function readBlockedAccountInfo(): BlockedAccountInfo | null {
  const raw = getSessionStorage()?.getItem(BLOCKED_ACCOUNT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as BlockedAccountInfo;
    if (parsed && (parsed.status === 'SUSPENDED' || parsed.status === 'DEACTIVATED')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearBlockedAccountInfo(): void {
  getSessionStorage()?.removeItem(BLOCKED_ACCOUNT_KEY);
}

export function savePreferredRole(role: SelfSelectableRole): void {
  const storage = getSessionStorage();
  if (!storage || !VALID_ROLES.includes(role)) return;
  storage.setItem(PREFERRED_ROLE_KEY, role);
}

export function readPreferredRole(): SelfSelectableRole | null {
  const storage = getSessionStorage();
  if (!storage) return null;
  const value = storage.getItem(PREFERRED_ROLE_KEY);
  return value && VALID_ROLES.includes(value as SelfSelectableRole)
    ? (value as SelfSelectableRole)
    : null;
}

export function clearPreferredRole(): void {
  getSessionStorage()?.removeItem(PREFERRED_ROLE_KEY);
}

export function savePendingPhone(phoneE164: string): void {
  getSessionStorage()?.setItem(PENDING_PHONE_KEY, phoneE164);
}

export function readPendingPhone(): string | null {
  return getSessionStorage()?.getItem(PENDING_PHONE_KEY) ?? null;
}

export function clearPendingPhone(): void {
  getSessionStorage()?.removeItem(PENDING_PHONE_KEY);
}

export function savePendingEmail(email: string): void {
  getSessionStorage()?.setItem(PENDING_EMAIL_KEY, email.trim().toLowerCase());
}

export function readPendingEmail(): string | null {
  return getSessionStorage()?.getItem(PENDING_EMAIL_KEY) ?? null;
}

export function clearPendingEmail(): void {
  getSessionStorage()?.removeItem(PENDING_EMAIL_KEY);
}

export function saveOAuthNextPath(nextPath: string): void {
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/admin')) {
    return;
  }
  getSessionStorage()?.setItem(OAUTH_NEXT_PATH_KEY, trimmed);
}

export function readOAuthNextPath(): string | null {
  return getSessionStorage()?.getItem(OAUTH_NEXT_PATH_KEY) ?? null;
}

export function clearOAuthNextPath(): void {
  getSessionStorage()?.removeItem(OAUTH_NEXT_PATH_KEY);
}

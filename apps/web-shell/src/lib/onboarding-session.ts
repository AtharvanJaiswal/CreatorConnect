import type { SelfSelectableRole } from '@creatorconnect/contracts';

const PREFERRED_ROLE_KEY = 'cc_onboarding_preferred_role';
const PENDING_PHONE_KEY = 'cc_onboarding_pending_phone';
const PENDING_EMAIL_KEY = 'cc_onboarding_pending_email';

const VALID_ROLES: SelfSelectableRole[] = ['CREATOR', 'PROFESSIONAL', 'BRAND', 'PODCASTER'];

function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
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

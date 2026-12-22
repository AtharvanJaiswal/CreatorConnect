import type { RoleType } from '@creatorconnect/contracts';

export const MAX_REVISIONS = 2;
export const REVIEW_WINDOW_DAYS = 7;
export const MIN_REVIEWS_FOR_AVERAGE = 3;
export const DAY_MS = 86_400_000;

export interface AgeCheckResult {
  validFormat: boolean;
  isAdult: boolean;
  age: number | null;
}

/**
 * Computes exact calendar age using:
 * age = year_now - year_dob - I((month_now, day_now) < (month_dob, day_dob))
 */
export function calculateCalendarAge(dobIso: string, nowDate: Date = new Date()): number | null {
  const trimmed = dobIso.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const yearDob = Number(match[1]);
  const monthDob = Number(match[2]);
  const dayDob = Number(match[3]);

  if (monthDob < 1 || monthDob > 12 || dayDob < 1 || dayDob > 31) {
    return null;
  }

  // Verify calendar validity cleanly (rejects e.g. 2005-02-30 or 2005-02-29 non-leap)
  const checkUtc = new Date(Date.UTC(yearDob, monthDob - 1, dayDob));
  if (
    checkUtc.getUTCFullYear() !== yearDob ||
    checkUtc.getUTCMonth() + 1 !== monthDob ||
    checkUtc.getUTCDate() !== dayDob
  ) {
    return null;
  }

  const yearNow = nowDate.getFullYear();
  const monthNow = nowDate.getMonth() + 1;
  const dayNow = nowDate.getDate();

  if (
    yearDob > yearNow ||
    (yearDob === yearNow && (monthDob > monthNow || (monthDob === monthNow && dayDob > dayNow)))
  ) {
    return null;
  }

  const beforeBirthday = monthNow < monthDob || (monthNow === monthDob && dayNow < dayDob) ? 1 : 0;
  return yearNow - yearDob - beforeBirthday;
}

export function isAdultAtLeast18(dobIso: string, nowDate: Date = new Date()): AgeCheckResult {
  const age = calculateCalendarAge(dobIso, nowDate);
  if (age === null) {
    return { validFormat: false, isAdult: false, age: null };
  }
  return { validFormat: true, isAdult: age >= 18, age };
}

/**
 * E09 Review Threshold Rule: Show average rating only once reviewCount >= 3.
 */
export function shouldShowAverageRating(reviewCount: number): boolean {
  return Number.isFinite(reviewCount) && reviewCount >= MIN_REVIEWS_FOR_AVERAGE;
}

export function formatReviewThresholdDisplay(
  avgRating: number | null | undefined,
  reviewCount: number,
): string {
  if (!shouldShowAverageRating(reviewCount) || avgRating === null || avgRating === undefined) {
    return 'New — fewer than 3 reviews';
  }
  return `${avgRating.toFixed(1)} ★`;
}

/**
 * G12 7-Day Review Window Countdown:
 * daysLeft = max(0, ceil((deliveredAt + 7d - now) / 86_400_000))
 */
export function computeDeliveryReviewWindowDaysLeft(
  deliveredAtIso: string | null | undefined,
  nowMs: number = Date.now(),
): number {
  if (!deliveredAtIso) return REVIEW_WINDOW_DAYS;
  const deliveredMs = new Date(deliveredAtIso).getTime();
  if (!Number.isFinite(deliveredMs)) return REVIEW_WINDOW_DAYS;
  const deadlineMs = deliveredMs + REVIEW_WINDOW_DAYS * DAY_MS;
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / DAY_MS));
}

export interface RevisionBudgetState {
  used: number;
  max: number;
  remaining: number;
  exhausted: boolean;
}

/**
 * G12 Revision Budget State (max 2 revisions per deliverable cycle).
 */
export function getRevisionBudgetState(
  revisionsUsed: number,
  maxRevisions: number = MAX_REVISIONS,
): RevisionBudgetState {
  const used = Math.max(0, Math.floor(Number.isFinite(revisionsUsed) ? revisionsUsed : 0));
  const max = Math.max(1, Math.floor(maxRevisions));
  const remaining = Math.max(0, max - used);
  return {
    used,
    max,
    remaining,
    exhausted: used >= max,
  };
}

/**
 * Declarative Role-Capability Checks (OCP) matching PDF Catalogue Table 1.1
 */
export function hasWorkerRole(roles: readonly (RoleType | string)[] | undefined | null): boolean {
  const r = Array.isArray(roles) ? roles : [];
  return r.includes('CREATOR') || r.includes('PROFESSIONAL') || r.includes('PODCASTER');
}

export function canAccessPersonalPortfolio(
  roles: readonly (RoleType | string)[] | undefined | null,
): boolean {
  return hasWorkerRole(roles);
}

export function canApplyToAssignment(
  roles: readonly (RoleType | string)[] | undefined | null,
): boolean {
  return hasWorkerRole(roles);
}

export function canPostAssignment(
  roles: readonly (RoleType | string)[] | undefined | null,
): boolean {
  const r = Array.isArray(roles) ? roles : [];
  return r.includes('BRAND') || r.includes('CREATOR') || r.includes('PODCASTER');
}

export type RoleHomeVariant = 'BRAND' | 'PROFESSIONAL' | 'PODCASTER' | 'CREATOR';

export function getRoleHomeSectionVariant(
  roles: readonly (RoleType | string)[] | undefined | null,
): RoleHomeVariant {
  const r = Array.isArray(roles) ? roles : [];
  if (r.includes('BRAND') && !hasWorkerRole(r)) return 'BRAND';
  if (r.includes('PROFESSIONAL') && !r.includes('CREATOR')) return 'PROFESSIONAL';
  if (r.includes('PODCASTER') && !r.includes('CREATOR')) return 'PODCASTER';
  return 'CREATOR';
}

export function detectBlockedAccountStatus(
  statusCode: number | undefined,
  detail: string | null | undefined,
): 'SUSPENDED' | 'DEACTIVATED' | null {
  const msg = (detail || '').toLowerCase();
  if (statusCode === 403 || msg.includes('suspend') || msg.includes('deactivat')) {
    if (msg.includes('deactivat')) return 'DEACTIVATED';
    if (msg.includes('suspend') || statusCode === 403) return 'SUSPENDED';
  }
  return null;
}

import type {
  CollabInterestStatus,
  CollabRequestStatus,
  CollabWorkMode,
} from '@creatorconnect/contracts';
import {
  AuthInsufficientRoleError,
  BadRequestError,
  CollabInvalidTransitionError,
  CollabRequestClosedError,
  CollabRequestExpiredError,
} from '../../errors/app-error.js';

export const ELIGIBLE_COLLAB_ROLES = ['CREATOR', 'PROFESSIONAL', 'PODCASTER'] as const;

export const ALLOWED_REQUEST_TRANSITIONS: Record<
  CollabRequestStatus,
  readonly CollabRequestStatus[]
> = {
  DRAFT: ['PUBLISHED', 'CANCELLED'],
  PUBLISHED: ['PAUSED', 'FILLED', 'CLOSED', 'CANCELLED', 'EXPIRED'],
  PAUSED: ['PUBLISHED', 'CLOSED', 'CANCELLED'],
  FILLED: ['CLOSED', 'CANCELLED'],
  CLOSED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export const TERMINAL_REQUEST_STATUSES: ReadonlySet<CollabRequestStatus> = new Set([
  'CLOSED',
  'CANCELLED',
  'EXPIRED',
]);

export const ALLOWED_INTEREST_TRANSITIONS: Record<
  CollabInterestStatus,
  readonly CollabInterestStatus[]
> = {
  SUBMITTED: ['UNDER_REVIEW', 'SHORTLISTED', 'SELECTED', 'DECLINED', 'WITHDRAWN'],
  UNDER_REVIEW: ['SHORTLISTED', 'SELECTED', 'DECLINED', 'WITHDRAWN'],
  SHORTLISTED: ['SELECTED', 'DECLINED', 'WITHDRAWN'],
  SELECTED: [],
  DECLINED: [],
  WITHDRAWN: [],
};

export function hasEligibleCollabRole(roles: readonly string[]): boolean {
  return ELIGIBLE_COLLAB_ROLES.some((eligible) => roles.includes(eligible));
}

export function assertEligibleCollabRole(
  roles: readonly string[],
  action = 'create or respond to creator collaboration requests',
): void {
  if (!hasEligibleCollabRole(roles)) {
    throw new AuthInsufficientRoleError(
      `Only CREATOR, PROFESSIONAL, or PODCASTER accounts may ${action}. Brand-only accounts are excluded.`,
    );
  }
}

export function assertRequestTransitionAllowed(
  current: CollabRequestStatus,
  next: CollabRequestStatus,
): void {
  const allowed = ALLOWED_REQUEST_TRANSITIONS[current] || [];
  if (!allowed.includes(next)) {
    throw new CollabInvalidTransitionError(
      `Cannot transition collaboration request from ${current} to ${next}.`,
    );
  }
}

export function assertInterestTransitionAllowed(
  current: CollabInterestStatus,
  next: CollabInterestStatus,
): void {
  const allowed = ALLOWED_INTEREST_TRANSITIONS[current] || [];
  if (!allowed.includes(next)) {
    throw new CollabInvalidTransitionError(
      `Cannot transition collaboration interest from ${current} to ${next}.`,
    );
  }
}

export function validateAndNormalizeWorkLocation(params: {
  workMode: CollabWorkMode;
  countryCode?: string | null | undefined;
  city?: string | null | undefined;
  timezone?: string | null | undefined;
}): {
  countryCode: string | null;
  city: string | null;
  timezone: string | null;
} {
  let normalizedCountry: string | null = null;
  if (
    params.countryCode !== undefined &&
    params.countryCode !== null &&
    params.countryCode.trim()
  ) {
    const code = params.countryCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      throw new BadRequestError('countryCode must be a 2-letter ISO-3166-1 alpha-2 code.');
    }
    normalizedCountry = code;
  }

  let normalizedCity: string | null = null;
  if (params.city !== undefined && params.city !== null && params.city.trim()) {
    const city = params.city.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (city.length < 2 || city.length > 100) {
      throw new BadRequestError('city must be between 2 and 100 characters.');
    }
    normalizedCity = city;
  }

  let normalizedTimezone: string | null = null;
  if (params.timezone !== undefined && params.timezone !== null && params.timezone.trim()) {
    const tz = params.timezone.trim();
    if (tz.length < 2 || tz.length > 64) {
      throw new BadRequestError('timezone must be between 2 and 64 characters.');
    }
    normalizedTimezone = tz;
  }

  if (params.workMode === 'IN_PERSON' && (!normalizedCountry || !normalizedCity)) {
    throw new BadRequestError(
      'IN_PERSON collaboration requests require both countryCode and city.',
    );
  }

  if (params.workMode === 'HYBRID' && !normalizedCity) {
    throw new BadRequestError('HYBRID collaboration requests require city.');
  }

  return {
    countryCode: normalizedCountry,
    city: normalizedCity,
    timezone: normalizedTimezone,
  };
}

export function normalizeVibeTags(rawTags?: readonly string[]): string[] {
  if (!rawTags || rawTags.length === 0) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const tag of rawTags) {
    const clean = tag.normalize('NFC').trim().toLowerCase().replace(/\s+/g, '-');
    if (clean.length < 2 || clean.length > 32) {
      throw new BadRequestError('Each vibe tag must be between 2 and 32 characters.');
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }
  if (normalized.length > 8) {
    throw new BadRequestError('A maximum of 8 vibe tags is permitted.');
  }
  return normalized;
}

export function parseAndValidateFutureDeadline(rawDeadline?: string | null): Date | null {
  if (rawDeadline === undefined || rawDeadline === null) return null;
  const parsed = new Date(rawDeadline);
  if (isNaN(parsed.getTime())) {
    throw new BadRequestError('responseDeadline must be a valid ISO-8601 UTC timestamp.');
  }
  if (parsed.getTime() <= Date.now()) {
    throw new BadRequestError('responseDeadline must be in the future.');
  }
  return parsed;
}

export function resolveEffectiveRequestStatus(
  status: CollabRequestStatus,
  responseDeadline: Date | null,
  now: Date = new Date(),
): CollabRequestStatus {
  if (status === 'PUBLISHED' && responseDeadline && responseDeadline.getTime() <= now.getTime()) {
    return 'EXPIRED';
  }
  return status;
}

export function assertRequestOpenForInterests(
  status: CollabRequestStatus,
  responseDeadline: Date | null,
  now: Date = new Date(),
): void {
  const effective = resolveEffectiveRequestStatus(status, responseDeadline, now);
  if (effective === 'EXPIRED') {
    throw new CollabRequestExpiredError();
  }
  if (effective !== 'PUBLISHED') {
    throw new CollabRequestClosedError(
      `Collaboration request is currently ${effective} and not accepting new interests.`,
    );
  }
}

const FORBIDDEN_FINANCIAL_KEYS = new Set([
  'budget',
  'budgetMin',
  'budgetMax',
  'budgetType',
  'amount',
  'amountMinor',
  'price',
  'rate',
  'proposedRate',
  'dayRate',
  'startingRate',
  'currency',
  'fee',
  'platformFee',
  'escrow',
  'payout',
  'billing',
]);

export function assertNoFinancialFields(body: unknown): void {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return;
  for (const key of Object.keys(body as Record<string, unknown>)) {
    if (FORBIDDEN_FINANCIAL_KEYS.has(key)) {
      throw new BadRequestError(
        `Financial or payment field "${key}" is not permitted in creator collaboration requests.`,
      );
    }
  }
}

import type { UserResponse } from '@creatorconnect/contracts';
import type { AggregatedProfilesResponse } from './profile-completion';
import type {
  ApplicationResponse,
  ApplicationTab,
  BudgetFitStatus,
  InviteExpiryState,
  InviteMode,
  PayoutBreakdown,
  QuotaState,
  TimelineStepNode,
} from '../types/applications-invites';

export const MIN_RATE_PAISE = 1;
export const MAX_RATE_PAISE = 1_000_000_000;
export const COVER_LETTER_MIN_CHARS = 50;
export const COVER_LETTER_MAX_CHARS = 1000;
export const MAX_PORTFOLIO_SAMPLES = 3;
export const INVITE_MESSAGE_MIN_CHARS = 1;
export const INVITE_MESSAGE_MAX_CHARS = 2000;
export const INVITE_EXPIRY_MIN_DAYS = 1;
export const INVITE_EXPIRY_MAX_DAYS = 30;
export const INVITE_EXPIRY_DEFAULT_DAYS = 7;
export const DEFAULT_MONTHLY_QUOTA_LIMIT = 5;
export const PLATFORM_FEE_BPS = 0;

const DAY_MS = 86_400_000;

/**
 * Converts INR rupees (e.g. 15000 or 15000.5) to integer paise with zero float drift.
 */
export function rupeesToPaise(inr: number | string): number {
  const num = typeof inr === 'number' ? inr : Number(String(inr).replace(/,/g, '').trim());
  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }
  return Math.round(num * 100);
}

/**
 * Converts integer paise back into whole INR rupees for legacy Module G integer-INR endpoints.
 */
export function paiseToRupees(paise: number): number {
  if (!Number.isFinite(paise) || paise <= 0) {
    return 0;
  }
  return Math.round(paise / 100);
}

/**
 * Formats integer paise in Indian rupee notation (e.g. 1500000 -> "₹15,000").
 */
export function formatPaiseToInr(paise: number): string {
  if (!Number.isFinite(paise) || paise <= 0) {
    return '₹0';
  }
  const safePaise = Math.round(paise);
  const wholeRupees = safePaise / 100;
  const hasFraction = safePaise % 100 !== 0;
  return `₹${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(wholeRupees)}`;
}

/**
 * Computes net creator payout in integer paise with 0% platform fee.
 */
export function computeNetPayoutPaise(proposedRatePaise: number): PayoutBreakdown {
  const safeRate =
    Number.isFinite(proposedRatePaise) && proposedRatePaise > 0 ? Math.round(proposedRatePaise) : 0;
  const platformFeePaise =
    PLATFORM_FEE_BPS === 0 ? 0 : Math.round((safeRate * PLATFORM_FEE_BPS) / 10000);
  const netPayoutPaise = Math.max(0, safeRate - platformFeePaise);
  return {
    proposedRatePaise: safeRate,
    platformFeePaise,
    netPayoutPaise,
  };
}

/**
 * Classifies a creator's quote in paise against the brief budget in paise.
 */
export function getBudgetFitStatus(
  proposedPaise: number,
  briefBudgetPaise: number,
): BudgetFitStatus {
  if (!Number.isFinite(briefBudgetPaise) || briefBudgetPaise <= 0) {
    return 'WITHIN_BUDGET';
  }
  if (proposedPaise <= briefBudgetPaise) {
    return 'WITHIN_BUDGET';
  }
  if (proposedPaise * 100 <= briefBudgetPaise * 115) {
    return 'SLIGHTLY_ABOVE';
  }
  return 'OVER_BUDGET';
}

export function getBudgetFitMeta(status: BudgetFitStatus): {
  label: string;
  pillClass: string;
} {
  switch (status) {
    case 'WITHIN_BUDGET':
      return {
        label: 'Within Budget',
        pillClass: 'bg-[#E7F6EE] text-[#2E9E6B]',
      };
    case 'SLIGHTLY_ABOVE':
      return {
        label: 'Slightly Above Budget',
        pillClass: 'bg-[#FFF5DD] text-[#C98A16]',
      };
    case 'OVER_BUDGET':
      return {
        label: 'Over Budget',
        pillClass: 'bg-[#FDECEB] text-[#D8483C]',
      };
  }
}

/**
 * Computes monthly free-tier proposal quota state and days until reset.
 */
export function computeQuotaState(
  used: number,
  limit: number = DEFAULT_MONTHLY_QUOTA_LIMIT,
  resetAt: Date | string = getNextMonthResetIso(),
  nowMs: number = Date.now(),
): QuotaState {
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeUsed = Math.max(0, Math.floor(Number.isFinite(used) ? used : 0));
  const remaining = Math.max(0, safeLimit - safeUsed);
  const resetDate = new Date(resetAt);
  const resetMs = Number.isFinite(resetDate.getTime()) ? resetDate.getTime() : nowMs;
  const daysUntilReset = Math.max(0, Math.ceil((resetMs - nowMs) / DAY_MS));

  return {
    used: safeUsed,
    limit: safeLimit,
    remaining,
    isExhausted: safeUsed >= safeLimit,
    daysUntilReset,
    resetAtIso: Number.isFinite(resetDate.getTime())
      ? resetDate.toISOString()
      : new Date(nowMs).toISOString(),
  };
}

export function getNextMonthResetIso(now: Date = new Date()): string {
  const nextMonthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0),
  );
  return nextMonthStart.toISOString();
}

/**
 * Counts applications submitted by the user in the active UTC calendar month
 * (excluding withdrawn applications does not restore quota, so all submissions in month count).
 */
export function countApplicationsInCurrentMonth(
  applications: ReadonlyArray<Pick<ApplicationResponse, 'createdAt'>>,
  now: Date = new Date(),
): number {
  const targetYear = now.getUTCFullYear();
  const targetMonth = now.getUTCMonth();
  return applications.filter((app) => {
    const dt = new Date(app.createdAt);
    return (
      Number.isFinite(dt.getTime()) &&
      dt.getUTCFullYear() === targetYear &&
      dt.getUTCMonth() === targetMonth
    );
  }).length;
}

/**
 * Derives 7-day auto-expiry countdown state and urgency level for an invitation.
 */
export function getInviteExpiryState(
  expiresAt: Date | string | null | undefined,
  now: Date = new Date(),
): InviteExpiryState {
  if (!expiresAt) {
    return {
      msLeft: 0,
      isExpired: false,
      daysLeft: INVITE_EXPIRY_DEFAULT_DAYS,
      urgency: 'normal',
      label: `${INVITE_EXPIRY_DEFAULT_DAYS} days left`,
    };
  }
  const expiryMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiryMs)) {
    return {
      msLeft: 0,
      isExpired: false,
      daysLeft: INVITE_EXPIRY_DEFAULT_DAYS,
      urgency: 'normal',
      label: `${INVITE_EXPIRY_DEFAULT_DAYS} days left`,
    };
  }

  const msLeft = expiryMs - now.getTime();
  const isExpired = msLeft <= 0;
  const daysLeft = Math.max(0, Math.ceil(msLeft / DAY_MS));
  const urgency = isExpired ? 'expired' : daysLeft <= 2 ? 'urgent' : 'normal';
  const label = isExpired ? 'Expired' : daysLeft === 1 ? '1 day left' : `${daysLeft} days left`;

  return {
    msLeft,
    isExpired,
    daysLeft,
    urgency,
    label,
  };
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateProposalInput(input: {
  coverLetter: string;
  proposedRatePaise: number;
  portfolioSampleIds?: ReadonlyArray<string> | undefined;
}): ValidationResult {
  const errors: string[] = [];
  const trimmedLength = input.coverLetter.trim().length;

  if (trimmedLength < COVER_LETTER_MIN_CHARS) {
    errors.push(`Pitch must be at least ${COVER_LETTER_MIN_CHARS} characters.`);
  } else if (trimmedLength > COVER_LETTER_MAX_CHARS) {
    errors.push(`Pitch cannot exceed ${COVER_LETTER_MAX_CHARS} characters.`);
  }

  if (
    !Number.isInteger(input.proposedRatePaise) ||
    input.proposedRatePaise < MIN_RATE_PAISE ||
    input.proposedRatePaise > MAX_RATE_PAISE
  ) {
    errors.push('Proposed fee must be between ₹1 and ₹1,00,00,000.');
  }

  if ((input.portfolioSampleIds?.length ?? 0) > MAX_PORTFOLIO_SAMPLES) {
    errors.push(`Select at most ${MAX_PORTFOLIO_SAMPLES} portfolio samples.`);
  }

  return { valid: errors.length === 0, errors };
}

export function validateInviteInput(input: {
  message: string;
  expiresInDays?: number | undefined;
}): ValidationResult {
  const errors: string[] = [];
  const trimmedLen = input.message.trim().length;

  if (trimmedLen < INVITE_MESSAGE_MIN_CHARS) {
    errors.push('Invitation brief message cannot be empty.');
  } else if (trimmedLen > INVITE_MESSAGE_MAX_CHARS) {
    errors.push(`Invitation brief cannot exceed ${INVITE_MESSAGE_MAX_CHARS} characters.`);
  }

  const expiry = input.expiresInDays ?? INVITE_EXPIRY_DEFAULT_DAYS;
  if (
    !Number.isInteger(expiry) ||
    expiry < INVITE_EXPIRY_MIN_DAYS ||
    expiry > INVITE_EXPIRY_MAX_DAYS
  ) {
    errors.push(
      `Expiry must be between ${INVITE_EXPIRY_MIN_DAYS} and ${INVITE_EXPIRY_MAX_DAYS} days.`,
    );
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Pure 4-step lifecycle derivation:
 * SUBMITTED -> UNDER_REVIEW -> SHORTLISTED -> ACCEPTED (Escrow & Contract).
 */
export function deriveTimelineSteps(
  application: Pick<
    ApplicationResponse,
    'status' | 'createdAt' | 'updatedAt' | 'proposedRate' | 'history'
  >,
): TimelineStepNode[] {
  const historyByTarget = new Map<string, string>();
  for (const item of application.history || []) {
    if (!historyByTarget.has(item.toStatus)) {
      historyByTarget.set(item.toStatus, item.createdAt);
    }
  }

  const submittedAt = historyByTarget.get('SUBMITTED') || application.createdAt;
  const reviewedAt = historyByTarget.get('UNDER_REVIEW') || null;
  const shortlistedAt = historyByTarget.get('SHORTLISTED') || null;
  const acceptedAt = historyByTarget.get('ACCEPTED') || null;

  const quoteDisplay =
    application.proposedRate >= 100 &&
    application.proposedRate % 100 === 0 &&
    application.proposedRate > 1_000_000
      ? formatPaiseToInr(application.proposedRate)
      : `₹${new Intl.NumberFormat('en-IN').format(Math.max(0, Math.round(application.proposedRate)))}`;

  const status = application.status;
  const isAccepted = status === 'ACCEPTED';
  const isShortlisted = status === 'SHORTLISTED';
  const isUnderReview = status === 'UNDER_REVIEW';
  const isRejectedOrWithdrawn = status === 'REJECTED' || status === 'WITHDRAWN';

  const submittedStatus: TimelineStepNode['status'] = 'done';

  const reviewStatus: TimelineStepNode['status'] =
    isAccepted || isShortlisted
      ? 'done'
      : isUnderReview
        ? 'active'
        : reviewedAt
          ? 'done'
          : status === 'SUBMITTED'
            ? 'active'
            : 'pending';

  const shortlistStatus: TimelineStepNode['status'] = isAccepted
    ? 'done'
    : isShortlisted
      ? 'active'
      : shortlistedAt && !isRejectedOrWithdrawn
        ? 'done'
        : 'pending';

  const acceptStatus: TimelineStepNode['status'] = isAccepted ? 'done' : 'pending';

  return [
    {
      key: 'SUBMITTED',
      stepNumber: 1,
      label: 'Proposal Submitted',
      description: `Quote submitted: ${quoteDisplay}`,
      timestamp: submittedAt,
      status: submittedStatus,
    },
    {
      key: 'UNDER_REVIEW',
      stepNumber: 2,
      label: 'Brand Reviewed Pitch',
      description:
        reviewStatus === 'done'
          ? 'Brand team reviewed your deliverables and rate.'
          : 'Awaiting initial review by the hiring team.',
      timestamp: reviewedAt,
      status: reviewStatus,
    },
    {
      key: 'SHORTLISTED',
      stepNumber: 3,
      label: 'Shortlisted for Hiring',
      description:
        isShortlisted || isAccepted
          ? 'Shortlisted for final selection · Direct chat unlocked.'
          : isRejectedOrWithdrawn
            ? status === 'WITHDRAWN'
              ? 'Proposal withdrawn before selection.'
              : 'Not selected for this campaign.'
            : 'Brand shortlists top pitches before contract offer.',
      timestamp: shortlistedAt,
      status: shortlistStatus,
    },
    {
      key: 'ACCEPTED',
      stepNumber: 4,
      label: 'Escrow Deposit & Contract',
      description: isAccepted
        ? 'Offer accepted and project workspace initialized.'
        : 'Pending final hiring confirmation.',
      timestamp: acceptedAt,
      status: acceptStatus,
    },
  ];
}

export function filterApplicationsByTab<T extends Pick<ApplicationResponse, 'status'>>(
  applications: ReadonlyArray<T>,
  tab: ApplicationTab,
): T[] {
  switch (tab) {
    case 'ACTIVE':
      return applications.filter((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW');
    case 'SHORTLISTED':
      return applications.filter((a) => a.status === 'SHORTLISTED');
    case 'ACCEPTED':
      return applications.filter((a) => a.status === 'ACCEPTED');
    case 'CLOSED':
      return applications.filter((a) => a.status === 'REJECTED' || a.status === 'WITHDRAWN');
  }
}

export function countApplicationsByTab(
  applications: ReadonlyArray<Pick<ApplicationResponse, 'status'>>,
): Record<ApplicationTab, number> {
  return {
    ACTIVE: filterApplicationsByTab(applications, 'ACTIVE').length,
    SHORTLISTED: filterApplicationsByTab(applications, 'SHORTLISTED').length,
    ACCEPTED: filterApplicationsByTab(applications, 'ACCEPTED').length,
    CLOSED: filterApplicationsByTab(applications, 'CLOSED').length,
  };
}

export function canApplyRole(roles: ReadonlyArray<string> | undefined | null): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.includes('CREATOR') || roles.includes('PROFESSIONAL') || roles.includes('PODCASTER');
}

export function canUseInviteMode(
  roles: ReadonlyArray<string> | undefined | null,
  mode: InviteMode,
): boolean {
  if (!roles || roles.length === 0) return false;
  if (mode === 'PAID_HIRE') {
    return roles.includes('CREATOR') || roles.includes('PODCASTER') || roles.includes('BRAND');
  }
  return roles.includes('CREATOR') || roles.includes('PROFESSIONAL') || roles.includes('PODCASTER');
}

/**
 * Checks whether Level 1 profile basics exist before submitting an application (DLG-20).
 */
export function isLevel1ProfileComplete(
  user: UserResponse | null | undefined,
  profiles: AggregatedProfilesResponse | null | undefined,
): boolean {
  if (!user) return false;
  const hasName = Boolean(user.firstName?.trim());
  const roles = Array.isArray(user.roles) ? user.roles : [];
  if (!hasName) return false;

  if (!profiles) return false;
  if (roles.includes('CREATOR')) {
    return Boolean(profiles.creator?.bio?.trim());
  }
  if (roles.includes('PROFESSIONAL')) {
    return Boolean(profiles.professional?.bio?.trim());
  }
  if (roles.includes('PODCASTER')) {
    return Boolean(profiles.podcaster?.podcastName?.trim());
  }
  if (roles.includes('BRAND')) {
    return Boolean(profiles.brand?.companyName?.trim());
  }
  return true;
}

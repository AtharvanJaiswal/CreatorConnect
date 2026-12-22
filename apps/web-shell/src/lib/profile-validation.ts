import type { SkillProficiency } from '@creatorconnect/contracts';

const EMAIL_LEAK_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_LEAK_REGEX = /(\+?\d[\d\s\-().]{7,}\d)/;
const URL_LEAK_REGEX = /(https?:\/\/|www\.)\S+/i;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const DAY_MS = 86_400_000;
export const CITY_COOLDOWN_DAYS = 30;

export const ALLOWED_VERIFICATION_DOC_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;
export const MAX_VERIFICATION_DOC_BYTES = 10 * 1024 * 1024;
export const MAX_VERIFICATION_DOC_COUNT = 5;

export interface BioLeakDetection {
  hasLeak: boolean;
  reason: 'email' | 'phone' | 'url' | null;
  message: string | null;
}

export function detectBioContactLeak(bio: string): BioLeakDetection {
  const value = bio.trim();
  if (!value) {
    return { hasLeak: false, reason: null, message: null };
  }
  if (EMAIL_LEAK_REGEX.test(value)) {
    return {
      hasLeak: true,
      reason: 'email',
      message: 'Phone numbers, email addresses, and external URLs are not permitted in your bio.',
    };
  }
  if (URL_LEAK_REGEX.test(value)) {
    return {
      hasLeak: true,
      reason: 'url',
      message: 'Phone numbers, email addresses, and external URLs are not permitted in your bio.',
    };
  }
  if (PHONE_LEAK_REGEX.test(value)) {
    return {
      hasLeak: true,
      reason: 'phone',
      message: 'Phone numbers, email addresses, and external URLs are not permitted in your bio.',
    };
  }
  return { hasLeak: false, reason: null, message: null };
}

export function validateBioText(bio: string, maxLength = 500): string | null {
  if (bio.trim().length > maxLength) {
    return `Bio cannot exceed ${maxLength} characters.`;
  }
  return detectBioContactLeak(bio).message;
}

export interface CityCooldownStatus {
  isLocked: boolean;
  daysLeft: number;
  nextEligibleAt: string | null;
}

/**
 * Computes remaining 30-day Creator Hub city cooldown:
 * daysLeft = max(0, ceil((cityUpdatedAt + 30d - now) / 86_400_000))
 */
export function computeCityCooldown(
  cityUpdatedAt: string | null | undefined,
  nowMs: number = Date.now(),
): CityCooldownStatus {
  if (!cityUpdatedAt) {
    return { isLocked: false, daysLeft: 0, nextEligibleAt: null };
  }
  const updatedMs = new Date(cityUpdatedAt).getTime();
  if (Number.isNaN(updatedMs)) {
    return { isLocked: false, daysLeft: 0, nextEligibleAt: null };
  }

  const eligibleMs = updatedMs + CITY_COOLDOWN_DAYS * DAY_MS;
  const remainingMs = eligibleMs - nowMs;
  if (remainingMs <= 0) {
    return { isLocked: false, daysLeft: 0, nextEligibleAt: null };
  }

  return {
    isLocked: true,
    daysLeft: Math.max(0, Math.ceil(remainingMs / DAY_MS)),
    nextEligibleAt: new Date(eligibleMs).toISOString(),
  };
}

export interface InrRateRangeValidation {
  valid: boolean;
  startingError: string | null;
  upperError: string | null;
}

export function validateInrRateRange(
  startingRateInr: number | null,
  upperRateInr: number | null,
): InrRateRangeValidation {
  if (startingRateInr === null || !Number.isInteger(startingRateInr) || startingRateInr < 0) {
    return {
      valid: false,
      startingError: 'Starting rate must be a non-negative whole INR amount.',
      upperError: null,
    };
  }
  if (upperRateInr !== null) {
    if (!Number.isInteger(upperRateInr) || upperRateInr < 0) {
      return {
        valid: false,
        startingError: null,
        upperError: 'Upper rate must be a non-negative whole INR amount.',
      };
    }
    if (upperRateInr < startingRateInr) {
      return {
        valid: false,
        startingError: null,
        upperError: 'Upper rate must be greater than or equal to the starting rate.',
      };
    }
  }
  return { valid: true, startingError: null, upperError: null };
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatInrCurrency(amount: number): string {
  return INR_FORMATTER.format(amount);
}

export function validateGstin(gstin: string): string | null {
  const normalized = gstin.trim().toUpperCase();
  if (!normalized) return null;
  if (!GSTIN_REGEX.test(normalized)) {
    return 'Enter a valid 15-character Indian GSTIN (e.g. 07AAACN1234F1Z5).';
  }
  return null;
}

const PROFICIENCY_CYCLE: readonly SkillProficiency[] = ['BEGINNER', 'INTERMEDIATE', 'EXPERT'];

export function cycleSkillProficiency(current: SkillProficiency): SkillProficiency {
  if (current === 'ADVANCED') return 'EXPERT';
  const idx = PROFICIENCY_CYCLE.indexOf(current);
  if (idx === -1) return 'BEGINNER';
  return PROFICIENCY_CYCLE[(idx + 1) % PROFICIENCY_CYCLE.length]!;
}

export function formatSkillProficiencyLabel(level: SkillProficiency): string {
  switch (level) {
    case 'BEGINNER':
      return 'Beginner';
    case 'INTERMEDIATE':
      return 'Intermediate';
    case 'ADVANCED':
      return 'Advanced';
    case 'EXPERT':
      return 'Expert';
  }
}

export function normalizeSnapshotValue(input: unknown): unknown {
  if (typeof input === 'string') {
    return input.trim();
  }
  if (Array.isArray(input)) {
    return input.map(normalizeSnapshotValue);
  }
  if (input && typeof input === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(input as Record<string, unknown>).sort()) {
      sorted[key] = normalizeSnapshotValue((input as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return input ?? null;
}

export function createNormalizedSnapshot(state: unknown): string {
  return JSON.stringify(normalizeSnapshotValue(state));
}

export function isSnapshotDirty(current: unknown, savedSnapshot: string | null): boolean {
  if (savedSnapshot === null) return false;
  return createNormalizedSnapshot(current) !== savedSnapshot;
}

export function validateVerificationDocumentFiles(
  incomingFiles: Array<{ name: string; type: string; size: number }>,
  existingCount = 0,
): { validFiles: Array<{ name: string; type: string; size: number }>; errors: string[] } {
  const errors: string[] = [];
  const validFiles: Array<{ name: string; type: string; size: number }> = [];

  for (const file of incomingFiles) {
    if (existingCount + validFiles.length >= MAX_VERIFICATION_DOC_COUNT) {
      errors.push(`Maximum ${MAX_VERIFICATION_DOC_COUNT} verification documents allowed.`);
      break;
    }

    const mime = file.type.toLowerCase();
    if (
      !ALLOWED_VERIFICATION_DOC_MIMES.includes(
        mime as (typeof ALLOWED_VERIFICATION_DOC_MIMES)[number],
      )
    ) {
      errors.push(`${file.name}: Only PDF, JPG, and PNG documents are supported.`);
      continue;
    }

    if (file.size <= 0 || file.size > MAX_VERIFICATION_DOC_BYTES) {
      errors.push(`${file.name}: File must be between 1 byte and 10 MB.`);
      continue;
    }

    validFiles.push(file);
  }

  return { validFiles, errors };
}

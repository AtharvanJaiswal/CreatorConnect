import type { ProjectDeliverableResponse, ProjectStatus } from '@creatorconnect/contracts';
import { formatAssignmentReferenceCode } from './admin-assignments-service';
import { createClientMessageId } from './messaging-utils';
import { ALLOWED_UPLOAD_MIME_TYPES, validateDirectUploadFile } from './external-media-links';

export const PROJECT_STATUS_BADGE_MAP: Record<
  ProjectStatus,
  { label: string; badgeClass: string }
> = {
  IN_PROGRESS: {
    label: 'In Progress',
    badgeClass: 'bg-[#F2F8FF] text-[#1D4ED8] border-[#C9DDFB]',
  },
  SUBMITTED: {
    label: 'Submitted',
    badgeClass: 'bg-[#FFF5DD] text-[#C98A16] border-[#EED096]',
  },
  REVISION_REQUESTED: {
    label: 'Revision Requested',
    badgeClass: 'bg-[#FFF5DD] text-[#C98A16] border-[#EED096]',
  },
  APPROVED: {
    label: 'Approved',
    badgeClass: 'bg-[#E7F6EE] text-[#2E9E6B] border-[#B6E09B]',
  },
  COMPLETED: {
    label: 'Completed',
    badgeClass: 'bg-[#E7F6EE] text-[#2E9E6B] border-[#B6E09B]',
  },
  CANCELLED: {
    label: 'Cancelled',
    badgeClass: 'bg-[#FAF6EF] text-[#6F675E] border-[#E7E0D5]',
  },
  DISPUTED: {
    label: 'Disputed',
    badgeClass: 'bg-[#FDECEB] text-[#D8483C] border-[#F2BCB8]',
  },
};

export function formatHashAssignmentCode(
  id: string | null | undefined,
  createdAt?: string | null,
  explicitCode?: string | null,
): string {
  const code = formatAssignmentReferenceCode(id, createdAt, explicitCode);
  return code.startsWith('#') ? code : `#${code}`;
}

export interface AssignmentUrlFilters {
  q?: string | undefined;
  category?: string | undefined;
  budgetMin?: number | undefined;
  budgetMax?: number | undefined;
  location?: string | undefined;
  isRemote?: boolean | undefined;
}

export interface BriefWizardDraft {
  role: 'CREATOR' | 'PROFESSIONAL' | 'PODCASTER';
  categoryId: string;
  categoryName: string;
  skills: string[];
  title: string;
  description: string;
  workMode: 'REMOTE' | 'ON_SITE';
  city: string;
  budgetMin: string;
  budgetMax: string;
  deadlineDate: string;
  deliverablesSummary: string[];
  attachments: Array<{ id: string; name: string; sizeBytes: number; mimeType: string }>;
}

export const INITIAL_WIZARD_DRAFT: BriefWizardDraft = {
  role: 'CREATOR',
  categoryId: '',
  categoryName: '',
  skills: [],
  title: '',
  description: '',
  workMode: 'REMOTE',
  city: '',
  budgetMin: '',
  budgetMax: '',
  deadlineDate: '',
  deliverablesSummary: [],
  attachments: [],
};

export interface FeeValidationResult {
  valid: boolean;
  error: string | null;
  warning: string | null;
}

const MAX_WIZARD_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_WIZARD_MIMES = new Set<string>(ALLOWED_UPLOAD_MIME_TYPES);

/**
 * Generates an Idempotency-Key UUID once per logical mutation.
 */
export function generateAssignmentIdempotencyKey(): string {
  return createClientMessageId();
}

/**
 * Computes deterministic milestone completion percentage strictly from server records.
 * Returns round((count(APPROVED) / N) * 100), or 0 when N = 0.
 */
export function computeMilestoneProgress(
  deliverables: ReadonlyArray<Pick<ProjectDeliverableResponse, 'status'>>,
): number {
  const n = deliverables.length;
  if (n === 0) return 0;
  const approvedCount = deliverables.filter((d) => d.status === 'APPROVED').length;
  return Math.round((approvedCount / n) * 100);
}

/**
 * Validates proposed creator fee in INR and produces a soft warning when outside [budgetMin, budgetMax].
 */
export function checkProposedFeeBounds(
  rawFee: string | number,
  budgetMin: number,
  budgetMax: number,
): FeeValidationResult {
  const parsed =
    typeof rawFee === 'number' ? rawFee : Number(String(rawFee).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
    return {
      valid: false,
      error: 'Enter a valid positive INR integer amount.',
      warning: null,
    };
  }

  if (budgetMin > 0 && parsed < budgetMin) {
    return {
      valid: true,
      error: null,
      warning: `Below stated brief minimum (₹${new Intl.NumberFormat('en-IN').format(budgetMin)}). You can still submit a custom quote.`,
    };
  }

  if (budgetMax > 0 && parsed > budgetMax) {
    return {
      valid: true,
      error: null,
      warning: `Above stated brief maximum (₹${new Intl.NumberFormat('en-IN').format(budgetMax)}). Explain added value in your cover pitch.`,
    };
  }

  return { valid: true, error: null, warning: null };
}

/**
 * Transparent rule-based Applicant Match Score (0..100):
 * 40 * I(category) + 25 * (matchedSkills / max(1, reqSkills)) + 20 * I(city/remote) + 15 * I(verified)
 */
export function computeApplicantMatchScore(input: {
  categoryMatch: boolean;
  matchedSkillsCount: number;
  requiredSkillsCount: number;
  sameCityOrRemote: boolean;
  isVerified: boolean;
}): number {
  const categoryScore = input.categoryMatch ? 40 : 0;
  const skillRatio = Math.min(
    1,
    Math.max(0, input.matchedSkillsCount / Math.max(1, input.requiredSkillsCount)),
  );
  const skillScore = 25 * skillRatio;
  const locationScore = input.sameCityOrRemote ? 20 : 0;
  const verificationScore = input.isVerified ? 15 : 0;
  return Math.round(categoryScore + skillScore + locationScore + verificationScore);
}

/**
 * Deduplicates cursor-paginated assignment items by stable ID.
 */
export function deduplicateAssignmentsById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of existing) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Serializes active /assignments filters into bookmarkable URLSearchParams.
 */
export function serializeAssignmentFilters(filters: AssignmentUrlFilters): string {
  const params = new URLSearchParams();
  if (filters.q && filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.category && filters.category !== 'ALL') params.set('category', filters.category);
  if (typeof filters.budgetMin === 'number' && filters.budgetMin > 0) {
    params.set('budgetMin', String(filters.budgetMin));
  }
  if (typeof filters.budgetMax === 'number' && filters.budgetMax > 0) {
    params.set('budgetMax', String(filters.budgetMax));
  }
  if (filters.location && filters.location.trim()) params.set('location', filters.location.trim());
  if (filters.isRemote) params.set('isRemote', 'true');
  return params.toString();
}

/**
 * Deserializes URL query params into AssignmentUrlFilters.
 */
export function deserializeAssignmentFilters(
  searchParams: Pick<URLSearchParams, 'get'>,
): AssignmentUrlFilters {
  const parsePosInt = (key: string): number | undefined => {
    const raw = searchParams.get(key);
    if (!raw) return undefined;
    const val = Number(raw);
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : undefined;
  };

  const out: AssignmentUrlFilters = {};
  const q = searchParams.get('q')?.trim();
  if (q) out.q = q;
  const cat = searchParams.get('category')?.trim();
  if (cat && cat !== 'ALL') out.category = cat;
  const loc = searchParams.get('location')?.trim();
  if (loc) out.location = loc;
  if (searchParams.get('isRemote') === 'true') out.isRemote = true;
  const bMin = parsePosInt('budgetMin');
  if (bMin !== undefined) out.budgetMin = bMin;
  const bMax = parsePosInt('budgetMax');
  if (bMax !== undefined) out.budgetMax = bMax;
  return out;
}

/**
 * Validates each step (1..5) of the 5-step Paid Brief Wizard.
 */
export function validateBriefWizardStep(
  step: 1 | 2 | 3 | 4 | 5,
  draft: BriefWizardDraft,
  nowMs: number = Date.now(),
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (step === 1 || step === 5) {
    if (!draft.role) errors.push('Select a collaborator role.');
    if (!draft.categoryId && !draft.categoryName.trim()) {
      errors.push('Choose a primary category.');
    }
    if (draft.skills.length < 1) {
      errors.push('Add at least 1 required skill.');
    }
  }

  if (step === 2 || step === 5) {
    const titleLen = draft.title.trim().length;
    if (titleLen < 5 || titleLen > 160) {
      errors.push('Brief title must be between 5 and 160 characters.');
    }
    if (draft.description.trim().length < 20) {
      errors.push('Scope description must be at least 20 characters.');
    }
    if (draft.workMode === 'ON_SITE' && !draft.city.trim()) {
      errors.push('On-site engagements require a target city.');
    }
  }

  if (step === 3 || step === 5) {
    const min = Number(draft.budgetMin);
    const max = Number(draft.budgetMax);
    if (!draft.budgetMin.trim() || !Number.isFinite(min) || min < 0) {
      errors.push('Enter a valid non-negative minimum budget.');
    }
    if (!draft.budgetMax.trim() || !Number.isFinite(max) || max < min) {
      errors.push('Maximum budget must be greater than or equal to minimum budget.');
    }
    if (!draft.deadlineDate) {
      errors.push('Select a submission deadline.');
    } else {
      const deadlineMs = new Date(draft.deadlineDate).getTime();
      if (!Number.isFinite(deadlineMs) || deadlineMs <= nowMs) {
        errors.push('Deadline must be in the future.');
      }
    }
  }

  if (step === 4 || step === 5) {
    for (const att of draft.attachments) {
      if (!ALLOWED_WIZARD_MIMES.has(att.mimeType.toLowerCase())) {
        errors.push(`Unsupported attachment format: ${att.name}`);
      }
      if (att.sizeBytes > MAX_WIZARD_ATTACHMENT_BYTES) {
        errors.push(`Attachment exceeds 10 MB limit: ${att.name}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function validateWizardAttachmentFile(file: Pick<File, 'name' | 'type' | 'size'>): {
  valid: boolean;
  error: string | null;
} {
  const checked = validateDirectUploadFile(file, { maxBytes: MAX_WIZARD_ATTACHMENT_BYTES });
  if (!checked.valid) {
    return { valid: false, error: checked.error };
  }
  return { valid: true, error: null };
}

export function getWizardDraftStorageKey(userId?: string | null): string {
  return `cc_brief_wizard_draft_${userId || 'anon'}`;
}

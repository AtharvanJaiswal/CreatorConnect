import type {
  ApplicationResponse,
  ApplicationStatus,
  ApplicationStatusHistoryResponse,
  CreateApplicationInput,
  CreateInvitationInput,
  InvitationListResponse,
  InvitationResponse,
  InvitationStatus,
} from '@creatorconnect/contracts';

export type {
  ApplicationResponse,
  ApplicationStatus,
  ApplicationStatusHistoryResponse,
  CreateApplicationInput,
  CreateInvitationInput,
  InvitationListResponse,
  InvitationResponse,
  InvitationStatus,
};

export type DeclineReason = 'FULLY_BOOKED' | 'BUDGET_LOW' | 'TIMELINE' | 'SCOPE_MISMATCH' | 'OTHER';

export const DECLINE_REASON_OPTIONS: ReadonlyArray<{ value: DeclineReason; label: string }> = [
  { value: 'FULLY_BOOKED', label: 'Fully booked' },
  { value: 'BUDGET_LOW', label: 'Budget low' },
  { value: 'TIMELINE', label: 'Timeline' },
  { value: 'SCOPE_MISMATCH', label: 'Scope mismatch' },
  { value: 'OTHER', label: 'Other' },
];

export type DialogId =
  | 'DLG-48'
  | 'DLG-49'
  | 'DLG-50'
  | 'DLG-51'
  | 'DLG-52'
  | 'DLG-53'
  | 'DLG-54'
  | 'DLG-55'
  | 'DLG-20'
  | 'DLG-21'
  | 'DLG-36';

export type BudgetFitStatus = 'WITHIN_BUDGET' | 'SLIGHTLY_ABOVE' | 'OVER_BUDGET';

export type ApplicationTab = 'ACTIVE' | 'SHORTLISTED' | 'ACCEPTED' | 'CLOSED';

export type InviteMode = 'PAID_HIRE' | 'PEER_COLLAB';

export type InviteExpiryUrgency = 'normal' | 'urgent' | 'expired';

export type TimelineStepKey = 'SUBMITTED' | 'UNDER_REVIEW' | 'SHORTLISTED' | 'ACCEPTED';

export type TimelineStepState = 'done' | 'active' | 'pending';

export interface TimelineStepNode {
  key: TimelineStepKey;
  stepNumber: number;
  label: string;
  description: string;
  timestamp: string | null;
  status: TimelineStepState;
}

export interface QuotaState {
  used: number;
  limit: number;
  remaining: number;
  isExhausted: boolean;
  daysUntilReset: number;
  resetAtIso: string;
}

export interface InviteExpiryState {
  msLeft: number;
  isExpired: boolean;
  daysLeft: number;
  urgency: InviteExpiryUrgency;
  label: string;
}

export interface PayoutBreakdown {
  proposedRatePaise: number;
  platformFeePaise: number;
  netPayoutPaise: number;
}

export interface ApplicationViewModel {
  raw: ApplicationResponse;
  id: string;
  assignmentId: string;
  applicantId: string;
  briefTitle: string;
  brandId: string | null;
  brandName: string;
  locationLabel: string;
  coverLetter: string;
  proposedRatePaise: number;
  proposedRateInr: number;
  status: ApplicationStatus;
  statusLabel: string;
  createdAt: string;
  updatedAt: string;
  timeline: TimelineStepNode[];
  projectId: string | null;
  canWithdraw: boolean;
  canOpenChat: boolean;
}

export interface InvitationViewModel {
  raw: InvitationResponse;
  id: string;
  projectId: string;
  projectTitle: string;
  totalAmountPaise: number;
  totalAmountInr: number;
  status: InvitationStatus;
  message: string;
  expiresAt: string | null;
  respondedAt: string | null;
  viewedAt: string | null;
  declineReason: DeclineReason | null;
  expiryState: InviteExpiryState;
  inviterId: string;
  inviterName: string;
  inviterAvatarUrl: string | null;
  inviteeId: string;
  inviteeName: string;
  inviteeAvatarUrl: string | null;
}

export interface SubmitProposalFormInput {
  coverLetter: string;
  proposedRateInr: number;
  portfolioSampleIds: string[];
  durationDays?: number | undefined;
}

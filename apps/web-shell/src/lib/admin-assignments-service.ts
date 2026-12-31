import type {
  AdminAuditLogItem,
  AdminAuditLogResponse,
  AdminPaymentListItem,
  AdminPaymentListResponse,
  AdminProjectListItem,
  AdminRefundListItem,
  AdminRefundListResponse,
  AdminUserDetailsResponse,
} from '@creatorconnect/contracts';
import { apiClient } from './api-client';

export interface AdminProjectListRow extends AdminProjectListItem {
  assignmentId?: string | null;
  assignmentCode?: string | null;
  applicationsCount?: number | null;
  category?: string | null;
}

export function formatAssignmentReferenceCode(
  id: string | null | undefined,
  createdAt?: string | null,
  explicitCode?: string | null,
): string {
  const provided = (explicitCode ?? '').trim();
  if (provided) return provided;
  const rawId = (id ?? '').trim();
  if (!rawId) return 'ASG-PENDING';
  const compact = rawId.replace(/-/g, '').toUpperCase();
  const shortPart = compact.slice(0, 5).padEnd(5, '0');
  const parsedDate = createdAt ? new Date(createdAt) : null;
  const year =
    parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.getUTCFullYear()
      : new Date().getUTCFullYear();
  return `ASG-${year}-${shortPart}`;
}

export interface AdminProjectApplicantItem {
  applicationId: string;
  applicantUserId: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  isVerified?: boolean;
  city?: string | null;
  status: string;
  isSelected: boolean;
  proposedAmountMinor?: string | null;
  durationDays?: number | null;
  coverNote?: string | null;
  appliedAt: string;
  updatedAt?: string;
}

export interface AdminProjectInviteItem {
  id: string;
  creatorUserId?: string | null;
  name: string;
  email?: string | null;
  status: string;
  sentAt: string;
}

export interface AdminProjectSubmissionItem {
  id: string;
  version?: number;
  submissionNotes?: string | null;
  reviewStatus?: string | null;
  reviewNotes?: string | null;
  submittedAssetId?: string | null;
  assetUrl?: string | null;
  submittedAt?: string | null;
  createdAt?: string | null;
  reviewedAt?: string | null;
}

export interface AdminProjectDeliverableItem {
  id: string;
  title: string;
  description?: string | null;
  amountMinor: string;
  dueDate?: string | null;
  status: string;
  submissionsCount: number;
  latestSubmission: AdminProjectSubmissionItem | null;
  submissions?: AdminProjectSubmissionItem[];
}

export interface AdminProjectDisputeItem {
  id: string;
  reason?: string;
  description?: string | null;
  status: string;
  openedById?: string;
  createdAt?: string;
  resolvedAt?: string | null;
  evidence?: Array<{
    id: string;
    notes?: string | null;
    description?: string | null;
    fileUrl?: string | null;
    assetId?: string | null;
    createdAt?: string;
  }>;
  history?: Array<{
    id: string;
    fromStatus?: string | null;
    toStatus?: string;
    action?: string;
    notes?: string | null;
    createdAt?: string;
  }>;
}

export interface AdminProjectCancellationItem {
  id: string;
  requestedById?: string;
  reason?: string;
  status: string;
  createdAt?: string;
  resolvedAt?: string | null;
}

export interface AdminProjectPaymentItem {
  id: string;
  amountMinor: string;
  platformFeeMinor?: string | null;
  status: string;
  provider: string;
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  refundsCount: number;
  createdAt?: string;
  refunds?: AdminRefundListItem[];
}

export interface AdminProjectParticipant {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  handle?: string | null;
  companyName?: string | null;
  industry?: string | null;
  city?: string | null;
  isVerified?: boolean;
  avatarUrl?: string | null;
}

export interface AdminProjectAssignmentMeta {
  id: string;
  assignmentCode?: string | null;
  title: string;
  description?: string | null;
  category?: string | null;
  city?: string | null;
  isRemote?: boolean;
  budgetMinMinor?: string | null;
  budgetMaxMinor?: string | null;
  deadline?: string | null;
  status?: string | null;
  createdAt?: string | null;
}

export interface AdminProjectApplicationSummary {
  totalApplicants: number;
  shortlistedCount: number;
  rejectedCount: number;
  selectedCount: number;
}

export interface AdminProjectFinancialSummary {
  contractValueMinor: string;
  escrowedMinor: string;
  releasedMinor: string;
  refundedMinor: string;
  platformFeeMinor: string | null;
}

export interface AdminProjectAuditEntry {
  id: string;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorName?: string | null;
  action: string;
  entity?: string;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminProjectDetailData {
  id: string;
  assignmentId?: string | null;
  assignmentCode?: string | null;
  title: string;
  description: string | null;
  status: string;
  source?: 'DIRECT_HIRE' | 'ASSIGNMENT';
  totalAmountMinor: string;
  currency: string;
  client: AdminProjectParticipant;
  talent: AdminProjectParticipant | null;
  assignment: AdminProjectAssignmentMeta | null;
  applications: AdminProjectApplicantItem[];
  applicationsAvailable: boolean;
  applicationSummary: AdminProjectApplicationSummary;
  invites: AdminProjectInviteItem[];
  deliverables: AdminProjectDeliverableItem[];
  disputes: AdminProjectDisputeItem[];
  cancellations: AdminProjectCancellationItem[];
  payments: AdminProjectPaymentItem[];
  refunds: AdminRefundListItem[];
  financialSummary: AdminProjectFinancialSummary;
  auditLogs: AdminProjectAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectStageStep {
  key: string;
  label: string;
  state: 'completed' | 'active' | 'pending' | 'warning';
}

export function formatInrMinor(minor: string | number | null | undefined): string {
  const numeric = typeof minor === 'number' ? minor : parseInt(String(minor ?? ''), 10);
  if (!Number.isFinite(numeric)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Math.abs(numeric) % 100 === 0 ? 0 : 2,
  }).format(numeric / 100);
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getParticipantDisplayName(p: AdminProjectParticipant | null | undefined): string {
  if (!p) return 'Unassigned';
  if (p.displayName?.trim()) return p.displayName.trim();
  const full = [p.firstName, p.lastName].filter(Boolean).join(' ').trim();
  if (full) return full;
  if (p.companyName?.trim()) return p.companyName.trim();
  return p.email;
}

export function computeProjectStageProgress(detail: AdminProjectDetailData): {
  steps: ProjectStageStep[];
  hasWarning: boolean;
  warningLabel: string | null;
} {
  const status = (detail.status || '').toUpperCase();
  const hasDispute =
    status === 'DISPUTED' ||
    detail.disputes.some(
      (d) => !['CLOSED', 'RESOLVED_FOR_CREATOR', 'RESOLVED_FOR_CLIENT'].includes(d.status),
    );
  const isSuspendedOrCancelled = status === 'SUSPENDED' || status === 'CANCELLED';

  const hasSelectedCreator = Boolean(detail.talent?.id);
  const hasSubmittedWork = detail.deliverables.some(
    (d) => d.status === 'SUBMITTED' || d.status === 'APPROVED' || d.submissionsCount > 0,
  );
  const isCompleted = status === 'COMPLETED';
  const isSubmittedStage = status === 'SUBMITTED' || (hasSubmittedWork && !isCompleted);

  let activeIdx = 2; // Creator Selected
  if (isCompleted) {
    activeIdx = 5;
  } else if (isSubmittedStage) {
    activeIdx = 4;
  } else if (status === 'IN_PROGRESS' || detail.payments.length > 0) {
    activeIdx = 3;
  } else if (hasSelectedCreator) {
    activeIdx = 2;
  } else if (detail.applications.length > 0) {
    activeIdx = 1;
  } else {
    activeIdx = 0;
  }

  const labels = [
    { key: 'published', label: 'Brief Published' },
    { key: 'applications', label: 'Applications Open' },
    { key: 'selected', label: 'Creator Selected' },
    { key: 'escrow', label: 'Escrow / In Progress' },
    { key: 'submitted', label: 'Submitted' },
    { key: 'completed', label: 'Completed & Released' },
  ];

  const steps: ProjectStageStep[] = labels.map((item, idx) => {
    if ((hasDispute || isSuspendedOrCancelled) && idx === activeIdx) {
      return { ...item, state: 'warning' };
    }
    if (idx < activeIdx || (isCompleted && idx === 5)) {
      return { ...item, state: 'completed' };
    }
    if (idx === activeIdx) {
      return { ...item, state: 'active' };
    }
    return { ...item, state: 'pending' };
  });

  const warningLabel = hasDispute
    ? 'Dispute Raised'
    : isSuspendedOrCancelled
      ? status === 'CANCELLED'
        ? 'Project Cancelled'
        : 'Project Suspended'
      : null;

  return {
    steps,
    hasWarning: Boolean(warningLabel),
    warningLabel,
  };
}

function sumMinor(values: Array<string | number | null | undefined>): string {
  let total = 0;
  for (const v of values) {
    const n = typeof v === 'number' ? v : parseInt(String(v ?? '0'), 10);
    if (Number.isFinite(n)) total += n;
  }
  return String(total);
}

export async function fetchProjectDetailWorkspace(
  projectId: string,
  permissions: {
    canReadPayments?: boolean;
    canReadUsers?: boolean;
    canReadAudit?: boolean;
  } = {},
): Promise<AdminProjectDetailData> {
  const raw = await apiClient.get<Record<string, any>>(`/api/v1/admin/projects/${projectId}`);

  const clientRaw: AdminProjectParticipant = raw.client ?? {
    id: raw.clientId || '',
    email: raw.clientEmail || '',
  };
  const talentRaw: AdminProjectParticipant | null = raw.talent ?? null;

  const hasInlineApps = Array.isArray(raw.applications);
  const inlineApps: AdminProjectApplicantItem[] = hasInlineApps ? raw.applications : [];
  const hasInlineAudit = Array.isArray(raw.auditLogs);

  const [paymentsRes, refundsRes, auditRes, clientUserRes, talentUserRes] =
    await Promise.allSettled([
      permissions.canReadPayments
        ? apiClient.get<AdminPaymentListResponse>('/api/v1/admin/payments', {
            params: { projectId, limit: 100 },
          })
        : Promise.resolve(null),
      permissions.canReadPayments
        ? apiClient.get<AdminRefundListResponse>('/api/v1/admin/refunds', {
            params: { projectId, limit: 100 },
          })
        : Promise.resolve(null),
      permissions.canReadAudit && !hasInlineAudit
        ? apiClient.get<AdminAuditLogResponse>('/api/v1/admin/audit-logs', {
            params: { entity: 'Project', search: projectId, limit: 30 },
          })
        : Promise.resolve(null),
      permissions.canReadUsers && clientRaw.id && !clientRaw.companyName
        ? apiClient.get<AdminUserDetailsResponse>(`/api/v1/admin/users/${clientRaw.id}`)
        : Promise.resolve(null),
      permissions.canReadUsers && talentRaw?.id && talentRaw.isVerified === undefined
        ? apiClient.get<AdminUserDetailsResponse>(`/api/v1/admin/users/${talentRaw.id}`)
        : Promise.resolve(null),
    ]);

  // Enrich participants with user directory details when permitted
  let client: AdminProjectParticipant = { ...clientRaw };
  if (clientUserRes.status === 'fulfilled' && clientUserRes.value?.user) {
    const u = clientUserRes.value.user;
    const prof = (clientUserRes.value.profile as Record<string, any> | null) ?? null;
    client = {
      ...client,
      displayName: client.displayName ?? u.displayName ?? null,
      companyName: client.companyName ?? (prof?.companyName as string | null) ?? null,
      industry: client.industry ?? (prof?.industry as string | null) ?? null,
      city: client.city ?? u.cityState ?? null,
      isVerified: client.isVerified ?? u.isVerified,
      avatarUrl: client.avatarUrl ?? u.avatarUrl ?? null,
    };
  }

  let talent: AdminProjectParticipant | null = talentRaw ? { ...talentRaw } : null;
  if (talent && talentUserRes.status === 'fulfilled' && talentUserRes.value?.user) {
    const u = talentUserRes.value.user;
    talent = {
      ...talent,
      displayName: talent.displayName ?? u.displayName ?? null,
      handle: talent.handle ?? u.handle ?? null,
      city: talent.city ?? u.cityState ?? null,
      isVerified: talent.isVerified ?? u.isVerified,
      avatarUrl: talent.avatarUrl ?? u.avatarUrl ?? null,
    };
  }

  // Merge inline payments with /admin/payments list (for platformFeeMinor + providerPaymentId)
  const rawPayments: AdminProjectPaymentItem[] = Array.isArray(raw.payments)
    ? raw.payments
    : Array.isArray(raw.paymentIntents)
      ? raw.paymentIntents.map((pi: Record<string, any>) => ({
          id: pi.id,
          amountMinor: String(pi.amountMinor ?? pi.amount ?? '0'),
          platformFeeMinor:
            pi.platformFeeMinor ?? (pi.platformFee != null ? String(pi.platformFee) : null),
          status: pi.status,
          provider: pi.provider,
          providerOrderId: pi.providerOrderId ?? null,
          providerPaymentId: pi.providerPaymentId ?? null,
          refundsCount: Array.isArray(pi.refunds) ? pi.refunds.length : (pi.refundsCount ?? 0),
          createdAt: pi.createdAt,
          refunds: Array.isArray(pi.refunds) ? pi.refunds : undefined,
        }))
      : [];

  const adminPaymentById = new Map<string, AdminPaymentListItem>();
  if (paymentsRes.status === 'fulfilled' && paymentsRes.value?.items) {
    for (const item of paymentsRes.value.items) {
      adminPaymentById.set(item.id, item);
    }
  }

  const refunds: AdminRefundListItem[] =
    refundsRes.status === 'fulfilled' && refundsRes.value?.items ? refundsRes.value.items : [];

  const mergedPayments: AdminProjectPaymentItem[] = rawPayments.map((p) => {
    const enriched = adminPaymentById.get(p.id);
    const resolvedCreatedAt = p.createdAt ?? enriched?.createdAt;
    return {
      ...p,
      platformFeeMinor: p.platformFeeMinor ?? enriched?.platformFeeMinor ?? null,
      providerPaymentId: p.providerPaymentId ?? enriched?.providerPaymentId ?? null,
      ...(resolvedCreatedAt ? { createdAt: resolvedCreatedAt } : {}),
      refunds: p.refunds ?? refunds.filter((r) => r.paymentIntentId === p.id),
    };
  });

  // Add any payments found via /admin/payments if rawPayments was empty
  if (mergedPayments.length === 0 && adminPaymentById.size > 0) {
    for (const item of adminPaymentById.values()) {
      mergedPayments.push({
        id: item.id,
        amountMinor: item.amountMinor,
        platformFeeMinor: item.platformFeeMinor,
        status: item.status,
        provider: item.provider,
        providerOrderId: item.providerOrderId,
        providerPaymentId: item.providerPaymentId,
        refundsCount: item.refundsCount,
        createdAt: item.createdAt,
        refunds: refunds.filter((r) => r.paymentIntentId === item.id),
      });
    }
  }

  const rawAuditLogs: AdminProjectAuditEntry[] = hasInlineAudit
    ? raw.auditLogs
    : auditRes.status === 'fulfilled' && auditRes.value?.items
      ? auditRes.value.items
          .filter((entry: AdminAuditLogItem) => !entry.entityId || entry.entityId === projectId)
          .map((entry: AdminAuditLogItem) => ({
            id: entry.id,
            actorUserId: entry.userId,
            actorEmail: entry.actorEmail ?? entry.userEmail ?? null,
            actorName: entry.actorName ?? null,
            action: entry.action,
            entity: entry.entity,
            reason: typeof entry.metadata?.reason === 'string' ? entry.metadata.reason : null,
            metadata: (entry.metadata as Record<string, unknown> | null) ?? null,
            createdAt: entry.createdAt,
          }))
      : [];

  const deliverables: AdminProjectDeliverableItem[] = Array.isArray(raw.deliverables)
    ? raw.deliverables
    : [];

  const applicationSummary: AdminProjectApplicationSummary = raw.applicationSummary ?? {
    totalApplicants: inlineApps.length,
    shortlistedCount: inlineApps.filter((a) => a.status === 'SHORTLISTED').length,
    rejectedCount: inlineApps.filter((a) => a.status === 'REJECTED').length,
    selectedCount: inlineApps.filter((a) => a.isSelected || a.status === 'ACCEPTED').length,
  };

  const escrowedPayments = mergedPayments.filter((p) =>
    ['SUCCEEDED', 'REQUIRES_CAPTURE', 'PROCESSING'].includes(p.status),
  );
  const completedDeliverables = deliverables.filter((d) => d.status === 'APPROVED');
  const computedReleased = sumMinor(completedDeliverables.map((d) => d.amountMinor));
  const computedRefunded = sumMinor(
    refunds.filter((r) => r.status === 'SUCCEEDED').map((r) => r.amountMinor),
  );
  const hasAnyFee = mergedPayments.some(
    (p) => p.platformFeeMinor !== null && p.platformFeeMinor !== undefined,
  );

  const financialSummary: AdminProjectFinancialSummary = raw.financialSummary ?? {
    contractValueMinor: String(raw.totalAmountMinor ?? '0'),
    escrowedMinor: sumMinor(escrowedPayments.map((p) => p.amountMinor)),
    releasedMinor: computedReleased,
    refundedMinor: computedRefunded,
    platformFeeMinor: hasAnyFee
      ? sumMinor(mergedPayments.map((p) => p.platformFeeMinor ?? '0'))
      : null,
  };

  return {
    id: raw.id,
    assignmentId: raw.assignmentId ?? raw.assignment?.id ?? null,
    assignmentCode: raw.assignmentCode ?? raw.assignment?.assignmentCode ?? null,
    title: raw.title,
    description: raw.description ?? null,
    status: raw.status,
    source: raw.source ?? (raw.assignment ? 'ASSIGNMENT' : undefined),
    totalAmountMinor: String(raw.totalAmountMinor ?? '0'),
    currency: raw.currency ?? 'INR',
    client,
    talent,
    assignment: raw.assignment ?? null,
    applications: inlineApps,
    applicationsAvailable: hasInlineApps,
    applicationSummary,
    invites: Array.isArray(raw.invites) ? raw.invites : [],
    deliverables,
    disputes: Array.isArray(raw.disputes) ? raw.disputes : [],
    cancellations: Array.isArray(raw.cancellations) ? raw.cancellations : [],
    payments: mergedPayments,
    refunds,
    financialSummary,
    auditLogs: rawAuditLogs,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

import type {
  ApplicationResponse,
  AssignmentResponse,
  CreateInvitationInput,
  DiscoverResponse,
  DirectConversationResponse,
  InvitationListResponse,
  InvitationResponse,
  PortfolioItemResponse,
  ProjectResponse,
  PublicBrandProfileResponse,
} from '@creatorconnect/contracts';
import { APPLICATION_STATUS_META } from './assignments-config';
import { apiClient } from './api-client';
import { deriveTimelineSteps, getInviteExpiryState } from './applications-invites-utils';
import { paiseToRupees, rupeesInputToPaise } from './monetization/money-math';
import { createClientMessageId } from './messaging-utils';
import { isUuidLike } from './discovery-utils';
import type {
  ApplicationViewModel,
  DeclineReason,
  InvitationViewModel,
  SubmitProposalFormInput,
} from '../types/applications-invites';

function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function mapApplicationToViewModel(
  raw: ApplicationResponse,
  options?: {
    assignment?: AssignmentResponse | null | undefined;
    brandName?: string | null | undefined;
    projectId?: string | null | undefined;
  },
): ApplicationViewModel {
  const assignment = options?.assignment;
  const meta = APPLICATION_STATUS_META[raw.status] || APPLICATION_STATUS_META.SUBMITTED;
  // Backend MinorUnitsSchema stores proposedRate in integer paise.
  const proposedRatePaise = Math.max(0, Math.trunc(raw.proposedRate));
  const canWithdraw =
    raw.status === 'SUBMITTED' || raw.status === 'UNDER_REVIEW' || raw.status === 'SHORTLISTED';
  const canOpenChat = raw.status === 'SHORTLISTED' || raw.status === 'ACCEPTED';

  return {
    raw,
    id: raw.id,
    assignmentId: raw.assignmentId,
    applicantId: raw.applicantId,
    briefTitle: assignment?.title || `Brief ${raw.assignmentId.slice(0, 8)}`,
    brandId: assignment?.brandId ?? null,
    brandName: options?.brandName || 'Brand Partner',
    locationLabel: assignment?.location || (assignment?.isRemote ? 'Remote' : 'India'),
    coverLetter: raw.coverLetter,
    proposedRatePaise,
    proposedRateInr: paiseToRupees(proposedRatePaise),
    status: raw.status,
    statusLabel: meta.label,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    timeline: deriveTimelineSteps(raw),
    projectId: options?.projectId ?? null,
    canWithdraw,
    canOpenChat,
  };
}

export function mapInvitationToViewModel(
  raw: InvitationResponse,
  now: Date = new Date(),
): InvitationViewModel {
  const totalAmountPaise = Math.max(0, Math.trunc(raw.project.totalAmount));
  return {
    raw,
    id: raw.id,
    projectId: raw.projectId,
    projectTitle: raw.project.title,
    totalAmountPaise,
    totalAmountInr: paiseToRupees(totalAmountPaise),
    status: raw.status,
    message: raw.message,
    expiresAt: raw.expiresAt,
    respondedAt: raw.respondedAt,
    viewedAt: null,
    declineReason: null,
    expiryState: getInviteExpiryState(raw.expiresAt, now),
    inviterId: raw.inviterId,
    inviterName: raw.inviter.displayName,
    inviterAvatarUrl: raw.inviter.avatarUrl,
    inviteeId: raw.inviteeId,
    inviteeName: raw.invitee.displayName,
    inviteeAvatarUrl: raw.invitee.avatarUrl,
  };
}

export const applicationsInvitesService = {
  /**
   * H01: Submit an assignment proposal. Sends integer INR matching live Module G backend endpoints,
   * while validating and computing UI payout breakdowns in integer paise.
   */
  async submitApplication(
    assignmentId: string,
    input: SubmitProposalFormInput,
    portfolioItems: ReadonlyArray<PortfolioItemResponse>,
    token?: string | null,
    idempotencyKey?: string,
  ): Promise<ApplicationResponse> {
    const selectedSamples = input.portfolioSampleIds
      .slice(0, 3)
      .map((id) => portfolioItems.find((item) => item.id === id))
      .filter((item): item is PortfolioItemResponse => Boolean(item));

    const sampleNote =
      selectedSamples.length > 0
        ? `\n\nAttached portfolio samples:\n${selectedSamples
            .map(
              (item) =>
                `- ${item.title}${item.externalUrl ? ` (${item.externalUrl})` : ` [ID: ${item.id}]`}`,
            )
            .join('\n')}`
        : '';

    const proposedRatePaise = rupeesInputToPaise(input.proposedRateInr);
    const body = {
      coverLetter: `${input.coverLetter.trim()}${sampleNote}`,
      proposedRate: Math.max(100, proposedRatePaise),
      currency: 'INR' as const,
      ...(input.durationDays ? { durationDays: input.durationDays } : {}),
    };

    return apiClient.post<ApplicationResponse>(
      `/api/v1/assignments/${encodeURIComponent(assignmentId)}/apply`,
      body,
      {
        token,
        headers: {
          'Idempotency-Key': idempotencyKey || createClientMessageId(),
        },
      },
    );
  },

  listMyApplications(token?: string | null): Promise<ApplicationResponse[]> {
    return apiClient.get<ApplicationResponse[]>('/api/v1/applications/mine', { token });
  },

  getApplicationById(id: string, token?: string | null): Promise<ApplicationResponse> {
    return apiClient.get<ApplicationResponse>(`/api/v1/applications/${encodeURIComponent(id)}`, {
      token,
    });
  },

  withdrawApplication(id: string, token?: string | null): Promise<ApplicationResponse> {
    return apiClient.post<ApplicationResponse>(
      `/api/v1/applications/${encodeURIComponent(id)}/withdraw`,
      {},
      { token },
    );
  },

  createInvitation(
    input: CreateInvitationInput,
    token?: string | null,
  ): Promise<InvitationResponse> {
    return apiClient.post<InvitationResponse>('/api/v1/invitations', input, { token });
  },

  listSentInvitations(
    query: { cursor?: string; limit?: number; status?: string } = {},
    token?: string | null,
  ): Promise<InvitationListResponse> {
    return apiClient.get<InvitationListResponse>('/api/v1/invitations/sent', {
      token,
      params: query,
    });
  },

  listReceivedInvitations(
    query: { cursor?: string; limit?: number; status?: string } = {},
    token?: string | null,
  ): Promise<InvitationListResponse> {
    return apiClient.get<InvitationListResponse>('/api/v1/invitations/received', {
      token,
      params: query,
    });
  },

  getInvitationById(id: string, token?: string | null): Promise<InvitationResponse> {
    return apiClient.get<InvitationResponse>(`/api/v1/invitations/${encodeURIComponent(id)}`, {
      token,
    });
  },

  acceptInvitation(id: string, token?: string | null): Promise<{ success: boolean }> {
    return apiClient.post<{ success: boolean }>(
      `/api/v1/invitations/${encodeURIComponent(id)}/accept`,
      {},
      { token },
    );
  },

  declineInvitation(
    id: string,
    reason: DeclineReason | null | undefined,
    token?: string | null,
  ): Promise<{ success: boolean }> {
    return apiClient.post<{ success: boolean }>(
      `/api/v1/invitations/${encodeURIComponent(id)}/decline`,
      reason ? { reason } : {},
      { token },
    );
  },

  cancelInvitation(id: string, token?: string | null): Promise<{ success: boolean }> {
    return apiClient.post<{ success: boolean }>(
      `/api/v1/invitations/${encodeURIComponent(id)}/withdraw`,
      {},
      { token },
    );
  },

  async resolveAssignmentByIdOrSlug(
    idOrSlug: string,
    token?: string | null,
  ): Promise<AssignmentResponse> {
    if (isUuidLike(idOrSlug)) {
      return apiClient.get<AssignmentResponse>(
        `/api/v1/assignments/${encodeURIComponent(idOrSlug)}`,
        {
          token,
        },
      );
    }

    const list = await apiClient.get<AssignmentResponse[]>('/api/v1/assignments', {
      token,
      params: { status: 'PUBLISHED' },
    });
    const normalized = idOrSlug.trim().toLowerCase();
    const matched = list.find(
      (item) => item.id.toLowerCase() === normalized || slugifyTitle(item.title) === normalized,
    );
    if (!matched) {
      return apiClient.get<AssignmentResponse>(
        `/api/v1/assignments/${encodeURIComponent(idOrSlug)}`,
        {
          token,
        },
      );
    }
    return matched;
  },

  getPublicBrandProfile(
    brandUserId: string,
    token?: string | null,
  ): Promise<PublicBrandProfileResponse> {
    return apiClient.get<PublicBrandProfileResponse>(
      `/api/v1/profiles/public/brand/${encodeURIComponent(brandUserId)}`,
      { token },
    );
  },

  listUserPortfolioItems(userId: string, token?: string | null): Promise<PortfolioItemResponse[]> {
    return apiClient.get<PortfolioItemResponse[]>(
      `/api/v1/portfolio/users/${encodeURIComponent(userId)}`,
      { token },
    );
  },

  listProjects(role?: 'client' | 'talent', token?: string | null): Promise<ProjectResponse[]> {
    return apiClient.get<ProjectResponse[]>('/api/v1/projects', {
      token,
      params: role ? { role } : undefined,
    });
  },

  startDirectChat(
    params: { recipientId: string; assignmentId?: string; applicationId?: string },
    token?: string | null,
  ): Promise<DirectConversationResponse> {
    return apiClient.post<DirectConversationResponse>('/api/v1/conversations', params, {
      token,
    });
  },

  listDiscoverCreators(token?: string | null): Promise<DiscoverResponse> {
    return apiClient.get<DiscoverResponse>('/api/v1/discover', {
      token,
      params: { role: 'CREATOR', limit: 25 },
    });
  },
};

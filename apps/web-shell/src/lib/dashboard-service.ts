import type {
  AssignmentResponse,
  HomeDashboardResponse,
  ListNotificationsResponse,
  MarkAllNotificationsReadResponse,
  NotificationItem,
  ProjectResponse,
  ReputationSummaryResponse,
  UserResponse,
} from '@creatorconnect/contracts';
import { apiClient } from './api-client';
import { profileService } from './profile-service';
import { computeProfileCompletion } from './profile-completion';

export interface CreatorDashboardBundle {
  dashboard: HomeDashboardResponse;
  projects: ProjectResponse[];
  reputation: ReputationSummaryResponse | null;
  computedCompletionPercentage: number;
  liveEarningsThisMonthInr: number;
  paidCampaignsThisMonth: number;
  activeDeliverableProject: ProjectResponse | null;
}

export interface BrandDashboardBundle {
  dashboard: HomeDashboardResponse;
  myAssignments: AssignmentResponse[];
  clientProjects: ProjectResponse[];
}

export const dashboardService = {
  async getCreatorHomeBundle(
    userId: string | undefined,
    token?: string | null,
    preloadedUser?: UserResponse | null,
  ): Promise<CreatorDashboardBundle> {
    const [dashboard, projects, reputation, meUser, meProfiles, socialVerifications] =
      await Promise.all([
        apiClient.get<HomeDashboardResponse>('/api/v1/home/dashboard', {
          token,
          params: { role: 'CREATOR' },
        }),
        apiClient
          .get<ProjectResponse[]>('/api/v1/projects', {
            token,
            params: { role: 'talent' },
          })
          .catch(() => [] as ProjectResponse[]),
        userId
          ? apiClient
              .get<ReputationSummaryResponse>(`/api/v1/users/${userId}/reputation`, { token })
              .catch(() => null)
          : Promise.resolve(null),
        preloadedUser
          ? Promise.resolve(preloadedUser)
          : profileService.getMeUser(token).catch(() => null),
        profileService.getMeProfiles(token).catch(() => null),
        profileService.listSocialVerifications(token).catch(() => null),
      ]);

    const now = new Date();
    const currentMonth = now.getUTCMonth();
    const currentYear = now.getUTCFullYear();

    const completedThisMonth = projects.filter((p: ProjectResponse) => {
      if (p.status !== 'COMPLETED' || !p.completedAt) return false;
      const dt = new Date(p.completedAt);
      return dt.getUTCMonth() === currentMonth && dt.getUTCFullYear() === currentYear;
    });

    const liveEarningsThisMonthInr = completedThisMonth.reduce(
      (sum: number, p: ProjectResponse) => sum + Math.round((p.totalAmount || 0) / 100),
      0,
    );

    const activeDeliverableProject =
      projects.find((p: ProjectResponse) =>
        ['IN_PROGRESS', 'REVISION_REQUESTED', 'SUBMITTED'].includes(p.status),
      ) || null;

    const computedCompletionPercentage =
      meUser || meProfiles || socialVerifications
        ? computeProfileCompletion({
            user: meUser,
            profiles: meProfiles,
            socialVerifications,
          }).percentage
        : dashboard.completionPercentage;

    return {
      dashboard,
      projects,
      reputation,
      computedCompletionPercentage,
      liveEarningsThisMonthInr,
      paidCampaignsThisMonth: completedThisMonth.length,
      activeDeliverableProject,
    };
  },

  async getBrandHomeBundle(token?: string | null): Promise<BrandDashboardBundle> {
    const [dashboard, myAssignments, clientProjects] = await Promise.all([
      apiClient.get<HomeDashboardResponse>('/api/v1/home/dashboard', {
        token,
        params: { role: 'BRAND' },
      }),
      apiClient
        .get<AssignmentResponse[]>('/api/v1/assignments/mine', { token })
        .catch(() => [] as AssignmentResponse[]),
      apiClient
        .get<ProjectResponse[]>('/api/v1/projects', {
          token,
          params: { role: 'client' },
        })
        .catch(() => [] as ProjectResponse[]),
    ]);

    return {
      dashboard,
      myAssignments,
      clientProjects,
    };
  },

  async listNotifications(
    params?: { cursor?: string | null | undefined; limit?: number; unreadOnly?: boolean },
    token?: string | null,
  ): Promise<ListNotificationsResponse> {
    return apiClient.get<ListNotificationsResponse>('/api/v1/notifications', {
      token,
      params: {
        cursor: params?.cursor ?? undefined,
        limit: params?.limit ?? 20,
        unreadOnly: params?.unreadOnly,
      },
    });
  },

  async markNotificationRead(id: string, token?: string | null): Promise<NotificationItem> {
    return apiClient.patch<NotificationItem>(`/api/v1/notifications/${id}/read`, {}, { token });
  },

  async markAllNotificationsRead(token?: string | null): Promise<MarkAllNotificationsReadResponse> {
    return apiClient.post<MarkAllNotificationsReadResponse>(
      '/api/v1/notifications/read-all',
      {},
      { token },
    );
  },
};

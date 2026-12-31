import 'dotenv/config';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

export interface CandidateUserRow {
  id: string;
  supabaseAuthId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  status: string;
  createdAt: Date;
  userRoles?: Array<{ role: { name: string } }> | undefined;
  adminUserRoles?: Array<{ role?: { name?: string } }> | undefined;
}

export interface TestUserMatchRule {
  id: string;
  description: string;
  matches: (ctx: { emailLower: string; handleLower: string; displayNameLower: string }) => boolean;
}

export const PROTECTED_ROLE_NAMES = new Set(['ADMIN', 'SUPER_ADMIN']);

export const PROTECTED_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'iilm.edu',
  'outlook.com',
  'yahoo.com',
  'icloud.com',
  'creatorpeep.com',
]);

/**
 * Declarative synthetic test-user matching registry (OCP).
 * Future synthetic seed patterns can be added here without touching orchestration or deletion logic.
 */
export const TEST_USER_MATCH_RULES: readonly TestUserMatchRule[] = [
  {
    id: 'creatorconnect-test-domain-test-user',
    description: "Email ends with '@creatorconnect.test' and displayName is 'Test User'",
    matches: ({ emailLower, displayNameLower }) =>
      emailLower.endsWith('@creatorconnect.test') && displayNameLower === 'test user',
  },
  {
    id: 'user-a-synthetic-test-user',
    description: "Handle starts with 'user_a_' and displayName is 'Test User' (non-real domain)",
    matches: ({ emailLower, handleLower, displayNameLower }) => {
      const domain = emailLower.split('@')[1] || '';
      const isSyntheticDomain = domain === 'creatorconnect.test' || domain.endsWith('.test');
      return (
        isSyntheticDomain && handleLower.startsWith('user_a_') && displayNameLower === 'test user'
      );
    },
  },
];

export interface MatchDecision {
  matched: boolean;
  ruleId: string | null;
  reason: string;
  displayName: string;
  handle: string;
  roles: string[];
}

export class TestUserMatcher {
  constructor(private readonly rules: readonly TestUserMatchRule[] = TEST_USER_MATCH_RULES) {}

  public evaluate(user: CandidateUserRow): MatchDecision {
    const emailLower = (user.email || '').trim().toLowerCase();
    const handle = emailLower.split('@')[0] || '';
    const domain = emailLower.split('@')[1] || '';
    const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    const displayNameLower = displayName.toLowerCase();

    const roles = Array.from(
      new Set([
        ...(user.userRoles || []).map((r) => String(r.role?.name || '').toUpperCase()),
        ...(user.adminUserRoles || []).map((r) => String(r.role?.name || '').toUpperCase()),
      ]),
    ).filter(Boolean);

    if (roles.some((r) => PROTECTED_ROLE_NAMES.has(r)) || (user.adminUserRoles?.length ?? 0) > 0) {
      return {
        matched: false,
        ruleId: null,
        reason: `Protected admin role (${roles.join(', ') || 'ADMIN_USER_ROLE'})`,
        displayName,
        handle,
        roles,
      };
    }

    if (PROTECTED_EMAIL_DOMAINS.has(domain)) {
      return {
        matched: false,
        ruleId: null,
        reason: `Protected real email domain (@${domain})`,
        displayName,
        handle,
        roles,
      };
    }

    for (const rule of this.rules) {
      if (
        rule.matches({
          emailLower,
          handleLower: handle,
          displayNameLower,
        })
      ) {
        return {
          matched: true,
          ruleId: rule.id,
          reason: rule.description,
          displayName,
          handle,
          roles,
        };
      }
    }

    return {
      matched: false,
      ruleId: null,
      reason: 'Does not match strict synthetic Test User predicate',
      displayName,
      handle,
      roles,
    };
  }
}

export interface DependentCountSummary {
  notifications: number;
  deviceTokens: number;
  notificationCampaigns: number;
  broadcastDeliveryLogs: number;
  auditLogs: number;
  messages: number;
  conversationsParticipated: number;
  applications: number;
  projects: number;
  mediaAssets: number;
  payoutAccounts: number;
  creatorProfiles: number;
  brandProfiles: number;
  userRoles: number;
}

export class DependentRecordCleaner {
  constructor(private readonly prisma: PrismaClient) {}

  public async countDependents(userIds: readonly string[]): Promise<DependentCountSummary> {
    if (userIds.length === 0) {
      return {
        notifications: 0,
        deviceTokens: 0,
        notificationCampaigns: 0,
        broadcastDeliveryLogs: 0,
        auditLogs: 0,
        messages: 0,
        conversationsParticipated: 0,
        applications: 0,
        projects: 0,
        mediaAssets: 0,
        payoutAccounts: 0,
        creatorProfiles: 0,
        brandProfiles: 0,
        userRoles: 0,
      };
    }

    const ids = [...userIds];
    const [
      notifications,
      deviceTokens,
      notificationCampaigns,
      broadcastDeliveryLogs,
      auditLogs,
      messages,
      conversationsParticipated,
      applications,
      projects,
      mediaAssets,
      payoutAccounts,
      creatorProfiles,
      brandProfiles,
      userRoles,
    ] = await Promise.all([
      this.prisma.notification.count({ where: { userId: { in: ids } } }),
      this.prisma.deviceToken.count({ where: { userId: { in: ids } } }),
      this.prisma.notificationCampaign.count({ where: { createdById: { in: ids } } }),
      this.prisma.broadcastDeliveryLog.count({
        where: { OR: [{ userId: { in: ids } }, { campaign: { createdById: { in: ids } } }] },
      }),
      this.prisma.auditLog.count({ where: { userId: { in: ids } } }),
      this.prisma.message.count({ where: { senderId: { in: ids } } }),
      this.prisma.conversationParticipant.count({ where: { userId: { in: ids } } }),
      this.prisma.application.count({ where: { applicantId: { in: ids } } }),
      this.prisma.project.count({
        where: { OR: [{ clientId: { in: ids } }, { talentId: { in: ids } }] },
      }),
      this.prisma.mediaAsset.count({ where: { userId: { in: ids } } }),
      this.prisma.payoutAccount.count({ where: { userId: { in: ids } } }),
      this.prisma.creatorProfile.count({ where: { userId: { in: ids } } }),
      this.prisma.brandProfile.count({ where: { userId: { in: ids } } }),
      this.prisma.userRole.count({ where: { userId: { in: ids } } }),
    ]);

    return {
      notifications,
      deviceTokens,
      notificationCampaigns,
      broadcastDeliveryLogs,
      auditLogs,
      messages,
      conversationsParticipated,
      applications,
      projects,
      mediaAssets,
      payoutAccounts,
      creatorProfiles,
      brandProfiles,
      userRoles,
    };
  }

  /**
   * Executes bottom-up FK-safe cascading deletion of a batch (<= 50 users) in a single transaction.
   */
  public async deleteBatch(batchUserIds: readonly string[]): Promise<number> {
    if (batchUserIds.length === 0) return 0;
    const ids = [...batchUserIds];

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Notifications, Campaigns, Push Tokens & Settings
        await tx.broadcastDeliveryLog.deleteMany({
          where: { OR: [{ userId: { in: ids } }, { campaign: { createdById: { in: ids } } }] },
        });
        await tx.notificationCampaign.deleteMany({ where: { createdById: { in: ids } } });
        await tx.notification.deleteMany({ where: { userId: { in: ids } } });
        await tx.notificationPreference.deleteMany({ where: { userId: { in: ids } } });
        await tx.notificationSettings.deleteMany({ where: { userId: { in: ids } } });
        await tx.deviceToken.deleteMany({ where: { userId: { in: ids } } });
        await tx.userFollow.deleteMany({
          where: { OR: [{ followerId: { in: ids } }, { followingId: { in: ids } }] },
        });

        // 2. Support, Moderation, Reports, Admin Audits
        await tx.supportTicketAudit.deleteMany({
          where: {
            OR: [
              { actorId: { in: ids } },
              { ticket: { OR: [{ requesterId: { in: ids } }, { assignedToId: { in: ids } }] } },
            ],
          },
        });
        await tx.supportTicketMessage.deleteMany({
          where: {
            OR: [
              { authorId: { in: ids } },
              { ticket: { OR: [{ requesterId: { in: ids } }, { assignedToId: { in: ids } }] } },
            ],
          },
        });
        await tx.supportTicket.deleteMany({
          where: { OR: [{ requesterId: { in: ids } }, { assignedToId: { in: ids } }] },
        });

        await tx.moderationAction.deleteMany({
          where: { OR: [{ moderatorId: { in: ids } }, { targetUserId: { in: ids } }] },
        });
        await tx.report.deleteMany({ where: { reporterId: { in: ids } } });
        await tx.adminActionApproval.deleteMany({
          where: { OR: [{ requestedById: { in: ids } }, { decidedById: { in: ids } }] },
        });
        await tx.platformSettingAudit.deleteMany({ where: { changedById: { in: ids } } });

        // 3. Reviews & Review Moderation
        const reviewWhere = { OR: [{ reviewerId: { in: ids } }, { revieweeId: { in: ids } }] };
        await tx.reviewModerationAudit.deleteMany({
          where: { OR: [{ moderatorId: { in: ids } }, { review: reviewWhere }] },
        });
        await tx.reviewReport.deleteMany({
          where: { OR: [{ reporterId: { in: ids } }, { review: reviewWhere }] },
        });
        await tx.review.deleteMany({ where: reviewWhere });

        // 4. Financial, Subscriptions, Coupons, Entitlements, Payouts & Escrow Projects
        await tx.monetizationAuditLog.deleteMany({ where: { actorUserId: { in: ids } } });
        await tx.couponRedemption.deleteMany({ where: { userId: { in: ids } } });
        await tx.subscriptionPayment.deleteMany({ where: { userId: { in: ids } } });
        await tx.userSubscription.deleteMany({ where: { userId: { in: ids } } });
        await tx.userEntitlementOverride.deleteMany({
          where: { OR: [{ userId: { in: ids } }, { grantedBy: { in: ids } }] },
        });
        await tx.featureUsageCounter.deleteMany({ where: { userId: { in: ids } } });

        await tx.payoutRequest.deleteMany({
          where: {
            OR: [
              { userId: { in: ids } },
              { approver1AdminId: { in: ids } },
              { approver2AdminId: { in: ids } },
              { rejectedByAdminId: { in: ids } },
            ],
          },
        });
        await tx.payoutAccount.deleteMany({
          where: { OR: [{ userId: { in: ids } }, { verifiedByAdminId: { in: ids } }] },
        });

        const projectWhere = {
          OR: [
            { clientId: { in: ids } },
            { talentId: { in: ids } },
            { assignment: { brand: { userId: { in: ids } } } },
            { application: { applicantId: { in: ids } } },
          ],
        };
        await tx.refund.deleteMany({
          where: { OR: [{ refundedById: { in: ids } }, { project: projectWhere }] },
        });
        await tx.projectCancellation.deleteMany({
          where: {
            OR: [
              { requestedById: { in: ids } },
              { decidedById: { in: ids } },
              { project: projectWhere },
            ],
          },
        });
        await tx.disputeStatusHistory.deleteMany({
          where: { OR: [{ actorId: { in: ids } }, { dispute: { project: projectWhere } }] },
        });
        await tx.disputeEvidence.deleteMany({
          where: { OR: [{ uploadedById: { in: ids } }, { dispute: { project: projectWhere } }] },
        });
        await tx.dispute.deleteMany({
          where: {
            OR: [
              { openedById: { in: ids } },
              { resolvedById: { in: ids } },
              { project: projectWhere },
            ],
          },
        });
        await tx.projectDeliverableSubmission.deleteMany({
          where: {
            OR: [
              { submittedById: { in: ids } },
              { reviewedById: { in: ids } },
              { deliverable: { project: projectWhere } },
            ],
          },
        });
        await tx.projectDeliverable.deleteMany({ where: { project: projectWhere } });
        await tx.ledgerEntry.deleteMany({ where: { account: { userId: { in: ids } } } });
        await tx.ledgerAccount.deleteMany({ where: { userId: { in: ids } } });
        await tx.paymentIntent.deleteMany({
          where: { OR: [{ clientId: { in: ids } }, { project: projectWhere }] },
        });
        await tx.projectInvitation.deleteMany({
          where: {
            OR: [{ inviterId: { in: ids } }, { inviteeId: { in: ids } }, { project: projectWhere }],
          },
        });
        await tx.project.deleteMany({ where: projectWhere });

        // 5. Assignments, Applications, Collaborations & Shortlists
        const appWhere = {
          OR: [{ applicantId: { in: ids } }, { assignment: { brand: { userId: { in: ids } } } }],
        };
        await tx.applicationStatusHistory.deleteMany({
          where: { OR: [{ actorId: { in: ids } }, { application: appWhere }] },
        });
        await tx.application.deleteMany({ where: appWhere });
        await tx.assignment.deleteMany({ where: { brand: { userId: { in: ids } } } });

        await tx.creatorCollaborationInterest.deleteMany({
          where: {
            OR: [{ responderUserId: { in: ids } }, { request: { authorUserId: { in: ids } } }],
          },
        });
        await tx.creatorCollaborationRequest.deleteMany({ where: { authorUserId: { in: ids } } });
        await tx.shortlistMember.deleteMany({
          where: { OR: [{ creatorId: { in: ids } }, { shortlist: { ownerId: { in: ids } } }] },
        });
        await tx.shortlist.deleteMany({ where: { ownerId: { in: ids } } });
        await tx.savedCreator.deleteMany({
          where: { OR: [{ clientId: { in: ids } }, { creatorId: { in: ids } }] },
        });

        // 6. Messaging, Reactions, Attachments, Blocks & Message Requests
        await tx.messageReaction.deleteMany({
          where: { OR: [{ userId: { in: ids } }, { message: { senderId: { in: ids } } }] },
        });
        await tx.messageAttachment.deleteMany({
          where: {
            OR: [{ message: { senderId: { in: ids } } }, { mediaAsset: { userId: { in: ids } } }],
          },
        });
        await tx.message.deleteMany({ where: { senderId: { in: ids } } });
        await tx.conversationParticipant.deleteMany({ where: { userId: { in: ids } } });
        await tx.messageRequest.deleteMany({
          where: { OR: [{ senderId: { in: ids } }, { recipientId: { in: ids } }] },
        });
        await tx.userBlock.deleteMany({
          where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] },
        });

        // 7. Community & Social Verifications
        await tx.communityCommentReaction.deleteMany({ where: { userId: { in: ids } } });
        await tx.communityPostApplaud.deleteMany({ where: { userId: { in: ids } } });
        await tx.communityComment.deleteMany({
          where: { OR: [{ authorId: { in: ids } }, { post: { authorId: { in: ids } } }] },
        });
        await tx.communityEventRsvp.deleteMany({
          where: { OR: [{ userId: { in: ids } }, { event: { organizerId: { in: ids } } }] },
        });
        await tx.communityEvent.deleteMany({ where: { organizerId: { in: ids } } });
        await tx.communityPost.deleteMany({ where: { authorId: { in: ids } } });
        await tx.communityMembership.deleteMany({
          where: { OR: [{ userId: { in: ids } }, { decidedById: { in: ids } }] },
        });
        await tx.communityHubFollow.deleteMany({ where: { userId: { in: ids } } });
        await tx.community.deleteMany({ where: { createdById: { in: ids } } });

        await tx.socialVerification.deleteMany({
          where: { OR: [{ userId: { in: ids } }, { reviewedById: { in: ids } }] },
        });
        await tx.socialAccount.deleteMany({ where: { userId: { in: ids } } });

        // 8. Portfolio, Media & Profiles (nullify avatar/banner refs before deleting MediaAsset)
        await tx.user.updateMany({
          where: { id: { in: ids } },
          data: { avatarMediaId: null, bannerMediaAssetId: null },
        });
        await tx.portfolioMedia.deleteMany({
          where: {
            OR: [
              { portfolioItem: { userId: { in: ids } } },
              { mediaAsset: { userId: { in: ids } } },
            ],
          },
        });
        await tx.portfolioItem.deleteMany({ where: { userId: { in: ids } } });
        await tx.mediaAsset.deleteMany({ where: { userId: { in: ids } } });

        await tx.userSkill.deleteMany({ where: { userId: { in: ids } } });
        await tx.creatorProfile.deleteMany({ where: { userId: { in: ids } } });
        await tx.professionalProfile.deleteMany({ where: { userId: { in: ids } } });
        await tx.brandProfile.deleteMany({ where: { userId: { in: ids } } });
        await tx.podcasterProfile.deleteMany({ where: { userId: { in: ids } } });

        // 9. Audit & RBAC Join Rows -> Finally Users
        await tx.auditLog.deleteMany({ where: { userId: { in: ids } } });
        await tx.adminUserRole.deleteMany({ where: { userId: { in: ids } } });
        await tx.userRole.deleteMany({ where: { userId: { in: ids } } });

        const deleted = await tx.user.deleteMany({ where: { id: { in: ids } } });
        return deleted.count;
      },
      { timeout: 60_000 },
    );
  }
}

export class SupabaseAuthCleaner {
  private readonly baseUrl: string;
  private readonly serviceRoleKey: string;

  constructor(options?: { supabaseUrl?: string | undefined; serviceRoleKey?: string | undefined }) {
    this.baseUrl = (options?.supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    this.serviceRoleKey = (
      options?.serviceRoleKey ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      ''
    ).trim();
  }

  public isConfigured(): boolean {
    return Boolean(this.baseUrl && this.serviceRoleKey);
  }

  public async deleteAuthUsers(
    supabaseAuthIds: readonly string[],
  ): Promise<{ deleted: number; alreadyAbsent: number; failed: number }> {
    if (!this.isConfigured() || supabaseAuthIds.length === 0) {
      return { deleted: 0, alreadyAbsent: 0, failed: 0 };
    }

    let deleted = 0;
    let alreadyAbsent = 0;
    let failed = 0;

    for (const authId of supabaseAuthIds) {
      if (!authId || authId.startsWith('test_') || authId.startsWith('sub_')) {
        alreadyAbsent += 1;
        continue;
      }
      try {
        const res = await fetch(
          `${this.baseUrl}/auth/v1/admin/users/${encodeURIComponent(authId)}`,
          {
            method: 'DELETE',
            headers: {
              apikey: this.serviceRoleKey,
              Authorization: `Bearer ${this.serviceRoleKey}`,
            },
          },
        );
        if (res.status === 404) {
          alreadyAbsent += 1;
        } else if (res.ok) {
          deleted += 1;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
    }

    return { deleted, alreadyAbsent, failed };
  }
}

export class CacheInvalidator {
  constructor(private readonly redisUrl?: string | undefined) {}

  public async invalidateAfterCleanup(deletedUserIds: readonly string[]): Promise<boolean> {
    const targetUrl = (this.redisUrl || process.env.REDIS_URL || '').trim();
    if (!targetUrl || deletedUserIds.length === 0) return false;

    try {
      let RedisCtor: any = null;
      try {
        const mod = await import('ioredis');
        RedisCtor = mod.default || mod;
      } catch {
        const scriptDir = path.dirname(fileURLToPath(import.meta.url));
        const workspaceCandidates = [
          path.resolve(scriptDir, '../../../../apps/api/package.json'),
          path.resolve(scriptDir, '../../../../apps/worker/package.json'),
        ];
        for (const pkgPath of workspaceCandidates) {
          try {
            const req = createRequire(pathToFileURL(pkgPath).href);
            const mod = req('ioredis');
            RedisCtor = mod.default || mod;
            if (RedisCtor) break;
          } catch {
            // Try next workspace candidate
          }
        }
      }
      if (!RedisCtor) return false;
      const client = new RedisCtor(targetUrl, {
        connectTimeout: 5000,
        commandTimeout: 5000,
        maxRetriesPerRequest: 1,
        ...(targetUrl.startsWith('rediss://') ? { tls: { rejectUnauthorized: true } } : {}),
      });
      await client.incr('discover:cache_version');
      const unreadKeys = deletedUserIds.map((uid) => `unread_notifications:${uid}`);
      if (unreadKeys.length > 0) {
        await client.del(...unreadKeys);
      }
      await client.quit().catch(() => client.disconnect());
      return true;
    } catch {
      return false;
    }
  }
}

export interface CleanupOptions {
  execute: boolean;
  limit?: number | undefined;
  batchSize?: number | undefined;
}

export interface CleanupReport {
  mode: 'dry-run' | 'execute';
  scannedCandidates: number;
  matchedUsers: Array<{
    id: string;
    email: string;
    handle: string;
    displayName: string;
    status: string;
    roles: string[];
    ruleId: string;
    supabaseAuthId: string;
  }>;
  skippedCandidates: Array<{
    id: string;
    email: string;
    displayName: string;
    reason: string;
  }>;
  dependents: DependentCountSummary;
  deletedDbUsers: number;
  supabaseAuthResult: { deleted: number; alreadyAbsent: number; failed: number };
  redisCacheInvalidated: boolean;
}

export class CleanupOrchestrator {
  private readonly matcher: TestUserMatcher;
  private readonly cleaner: DependentRecordCleaner;
  private readonly authCleaner: SupabaseAuthCleaner;
  private readonly cacheInvalidator: CacheInvalidator;

  constructor(
    private readonly prisma: PrismaClient,
    deps?: {
      matcher?: TestUserMatcher;
      cleaner?: DependentRecordCleaner;
      authCleaner?: SupabaseAuthCleaner;
      cacheInvalidator?: CacheInvalidator;
    },
  ) {
    this.matcher = deps?.matcher || new TestUserMatcher();
    this.cleaner = deps?.cleaner || new DependentRecordCleaner(this.prisma);
    this.authCleaner = deps?.authCleaner || new SupabaseAuthCleaner();
    this.cacheInvalidator = deps?.cacheInvalidator || new CacheInvalidator();
  }

  public async run(options: CleanupOptions): Promise<CleanupReport> {
    const candidates = await this.prisma.user.findMany({
      where: {
        OR: [
          { email: { endsWith: '@creatorconnect.test', mode: 'insensitive' } },
          { email: { startsWith: 'user_a_', mode: 'insensitive' } },
          {
            AND: [
              { firstName: { equals: 'Test', mode: 'insensitive' } },
              { lastName: { equals: 'User', mode: 'insensitive' } },
            ],
          },
        ],
      },
      orderBy: { createdAt: 'asc' },
      ...(options.limit && options.limit > 0 ? { take: options.limit } : {}),
      include: {
        userRoles: { include: { role: { select: { name: true } } } },
        adminUserRoles: { include: { role: { select: { name: true } } } },
      },
    });

    const matchedUsers: CleanupReport['matchedUsers'] = [];
    const skippedCandidates: CleanupReport['skippedCandidates'] = [];

    for (const row of candidates) {
      const decision = this.matcher.evaluate(row);
      if (decision.matched && decision.ruleId) {
        matchedUsers.push({
          id: row.id,
          email: row.email,
          handle: decision.handle,
          displayName: decision.displayName,
          status: row.status,
          roles: decision.roles,
          ruleId: decision.ruleId,
          supabaseAuthId: row.supabaseAuthId,
        });
      } else {
        skippedCandidates.push({
          id: row.id,
          email: row.email,
          displayName: decision.displayName,
          reason: decision.reason,
        });
      }
    }

    const matchedIds = matchedUsers.map((u) => u.id);
    const dependents = await this.cleaner.countDependents(matchedIds);

    if (!options.execute) {
      return {
        mode: 'dry-run',
        scannedCandidates: candidates.length,
        matchedUsers,
        skippedCandidates,
        dependents,
        deletedDbUsers: 0,
        supabaseAuthResult: { deleted: 0, alreadyAbsent: 0, failed: 0 },
        redisCacheInvalidated: false,
      };
    }

    const batchSize = Math.max(1, Math.min(50, options.batchSize ?? 50));
    let deletedDbUsers = 0;

    for (let i = 0; i < matchedIds.length; i += batchSize) {
      const batch = matchedIds.slice(i, i + batchSize);
      deletedDbUsers += await this.cleaner.deleteBatch(batch);
    }

    const supabaseAuthResult = await this.authCleaner.deleteAuthUsers(
      matchedUsers.map((u) => u.supabaseAuthId),
    );
    const redisCacheInvalidated = await this.cacheInvalidator.invalidateAfterCleanup(matchedIds);

    return {
      mode: 'execute',
      scannedCandidates: candidates.length,
      matchedUsers,
      skippedCandidates,
      dependents,
      deletedDbUsers,
      supabaseAuthResult,
      redisCacheInvalidated,
    };
  }
}

export function parseCliArgs(argv: readonly string[]): CleanupOptions {
  const execute = argv.includes('--execute');
  const limitArg = argv.find((a) => a.startsWith('--limit='));
  const parsedLimit = limitArg ? Number(limitArg.slice('--limit='.length)) : undefined;
  return {
    execute,
    limit:
      parsedLimit && Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.floor(parsedLimit)
        : undefined,
  };
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  const prisma = new PrismaClient({
    datasources: process.env.DIRECT_URL ? { db: { url: process.env.DIRECT_URL } } : undefined,
  });

  try {
    const orchestrator = new CleanupOrchestrator(prisma);
    const report = await orchestrator.run(options);

    console.log(
      JSON.stringify(
        {
          mode: report.mode,
          scannedCandidates: report.scannedCandidates,
          matchedCount: report.matchedUsers.length,
          skippedCount: report.skippedCandidates.length,
          dependents: report.dependents,
          deletedDbUsers: report.deletedDbUsers,
          supabaseAuthResult: report.supabaseAuthResult,
          redisCacheInvalidated: report.redisCacheInvalidated,
          matchedUsers: report.matchedUsers.map((u) => ({
            id: u.id,
            email: u.email,
            handle: `@${u.handle}`,
            displayName: u.displayName,
            status: u.status,
            roles: u.roles,
            ruleId: u.ruleId,
          })),
          skippedCandidates: report.skippedCandidates,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]!).href;

if (isEntrypoint) {
  main().catch((err) => {
    console.error('Cleanup failed:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}

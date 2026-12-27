import {
  getPrismaClient,
  type FeatureValueType,
  type Prisma,
  type PrismaClient,
  type TargetRole,
  type UsagePeriod,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type {
  EntitlementSource,
  FeatureDefinitionDto,
  MyEntitlementsResponse,
  PlanEntitlementDto,
  ResolvedFeatureEntitlement,
  UpdateFreeDefaultEntitlementsInput,
  UpsertUserEntitlementOverrideInput,
  UserEntitlementOverrideDto,
} from '@creatorconnect/contracts';
import { BadRequestError, EntitlementBlockedError, NotFoundError } from '../../errors/app-error.js';
import { redisCache, RedisCacheService } from '../../services/redis-cache.js';
import {
  monetizationSettingsService,
  MonetizationSettingsService,
} from '../monetization/monetization-settings.service.js';

const ENTITLEMENT_CACHE_VERSION_KEY = 'entitlements:version';
const ENTITLEMENT_CACHE_TTL_SECONDS = 60;

export type EntitlementCheckMode = 'BOOLEAN' | 'DAILY_QUOTA' | 'ACTIVE_COUNT' | 'BOOLEAN_ONLY';

export function getPeriodWindowStart(period: UsagePeriod, now: Date = new Date()): Date {
  if (period === 'DAILY') {
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
    );
  }
  if (period === 'MONTHLY') {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  }
  return new Date(0);
}

export function parseTypedFeatureValue(
  valueType: FeatureValueType,
  rawValue: string,
): boolean | number | string {
  if (valueType === 'BOOLEAN') {
    return rawValue.trim().toLowerCase() === 'true';
  }
  if (valueType === 'INTEGER_LIMIT') {
    const parsed = parseInt(rawValue, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return rawValue;
}

export class EntitlementService {
  constructor(
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly cache: RedisCacheService = redisCache,
    private readonly settingsSvc: MonetizationSettingsService = monetizationSettingsService,
  ) {}

  private async getCacheVersion(): Promise<string> {
    const client = this.cache.getClient();
    if (!client || !this.cache.isRedisConnected()) return '0';
    try {
      const v = await client.get(ENTITLEMENT_CACHE_VERSION_KEY);
      return v || '1';
    } catch {
      return '0';
    }
  }

  public async bumpCacheVersion(): Promise<void> {
    const client = this.cache.getClient();
    if (!client || !this.cache.isRedisConnected()) return;
    try {
      await client.incr(ENTITLEMENT_CACHE_VERSION_KEY);
    } catch {
      // Ephemeral cache invalidation best-effort
    }
  }

  public async invalidateUserCache(userId: string): Promise<void> {
    const client = this.cache.getClient();
    if (!client || !this.cache.isRedisConnected()) return;
    try {
      const version = await this.getCacheVersion();
      await client.del(`entitlements:user:${userId}:v${version}`);
    } catch {
      // Ephemeral cache invalidation best-effort
    }
  }

  /**
   * Resolves all active entitlements for a user with strict precedence:
   * UserEntitlementOverride (unexpired) > Active/Trial/Grace PlanEntitlement > FREE_DEFAULT > FeatureDefinition.defaultValue
   */
  public async resolveUserEntitlements(
    userId: string,
    options?: { skipCache?: boolean; tx?: Prisma.TransactionClient },
  ): Promise<MyEntitlementsResponse> {
    const canUseCache = !options?.skipCache && !options?.tx;
    const client = this.cache.getClient();
    let cacheKey: string | null = null;

    if (canUseCache && client && this.cache.isRedisConnected()) {
      try {
        const version = await this.getCacheVersion();
        cacheKey = `entitlements:user:${userId}:v${version}`;
        const cached = await client.get(cacheKey);
        if (cached) {
          return JSON.parse(cached) as MyEntitlementsResponse;
        }
      } catch {
        // Fallback to DB cleanly
      }
    }

    const db = options?.tx || this.prisma;
    const now = new Date();

    const [definitions, freeDefaults, overrides, activeSub] = await Promise.all([
      db.featureDefinition.findMany({
        where: { isActive: true },
        orderBy: [{ module: 'asc' }, { key: 'asc' }],
      }),
      db.planEntitlement.findMany({
        where: { scope: 'FREE_DEFAULT', planVersionId: null },
      }),
      db.userEntitlementOverride.findMany({
        where: {
          userId,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      }),
      db.userSubscription.findFirst({
        where: {
          userId,
          status: { in: ['ACTIVE', 'TRIALING', 'GRACE_PERIOD'] },
          OR: [
            { currentPeriodEnd: { gt: now } },
            { status: 'GRACE_PERIOD', graceEndsAt: { gt: now } },
            { status: 'TRIALING', trialEndsAt: { gt: now } },
          ],
        },
        orderBy: [{ createdAt: 'desc' }],
        include: {
          planVersion: {
            include: {
              plan: true,
              entitlements: {
                where: { scope: 'PLAN_OVERRIDE' },
              },
            },
          },
        },
      }),
    ]);

    const todayStart = getPeriodWindowStart('DAILY', now);
    const counters = await db.featureUsageCounter.findMany({
      where: {
        userId,
        period: 'DAILY',
        periodStart: todayStart,
      },
    });
    const counterByKey = new Map(counters.map((c) => [c.featureKey, c.usedCount]));

    const overrideMap = new Map(overrides.map((o) => [o.featureKey, o]));
    const planEntMap = new Map(
      (activeSub?.planVersion?.entitlements || []).map((e) => [e.featureKey, e]),
    );
    const freeMap = new Map(freeDefaults.map((f) => [f.featureKey, f]));

    const features: Record<string, ResolvedFeatureEntitlement> = {};

    for (const def of definitions) {
      let rawValue = def.defaultValue;
      let source: EntitlementSource = 'FEATURE_DEFINITION_DEFAULT';
      let expiresAt: string | null = null;

      const override = overrideMap.get(def.key);
      const planEnt = planEntMap.get(def.key);
      const freeEnt = freeMap.get(def.key);

      if (override) {
        rawValue = override.value;
        source = 'USER_OVERRIDE';
        expiresAt = override.expiresAt ? override.expiresAt.toISOString() : null;
      } else if (planEnt) {
        rawValue = planEnt.value;
        source = 'ACTIVE_PLAN';
      } else if (freeEnt) {
        rawValue = freeEnt.value;
        source = 'FREE_DEFAULT';
      }

      const typedValue = parseTypedFeatureValue(def.valueType, rawValue);
      const usedCount = counterByKey.get(def.key) ?? 0;
      const isIntegerLimit = def.valueType === 'INTEGER_LIMIT' && typeof typedValue === 'number';
      const remainingCount: number | null = isIntegerLimit
        ? (typedValue as number) < 0
          ? null
          : Math.max(0, (typedValue as number) - usedCount)
        : null;

      features[def.key] = {
        featureKey: def.key,
        name: def.name,
        module: def.module,
        valueType: def.valueType,
        rawValue,
        typedValue,
        source,
        ...(isIntegerLimit ? { usedCount, remainingCount } : {}),
        ...(expiresAt !== null ? { expiresAt } : {}),
      };
    }

    const result: MyEntitlementsResponse = {
      userId,
      subscription: activeSub
        ? {
            id: activeSub.id,
            planCode: activeSub.planVersion.plan.code,
            planName: activeSub.planVersion.plan.name,
            status: activeSub.status,
            currentPeriodEnd: activeSub.currentPeriodEnd.toISOString(),
            graceEndsAt: activeSub.graceEndsAt ? activeSub.graceEndsAt.toISOString() : null,
          }
        : null,
      features,
      resolvedAt: now.toISOString(),
    };

    if (canUseCache && cacheKey && client && this.cache.isRedisConnected()) {
      try {
        await client.setex(cacheKey, ENTITLEMENT_CACHE_TTL_SECONDS, JSON.stringify(result));
      } catch {
        // Ignore Redis write error
      }
    }

    return result;
  }

  public async getFeatureEntitlement(
    userId: string,
    featureKey: string,
    options?: { skipCache?: boolean; tx?: Prisma.TransactionClient },
  ): Promise<ResolvedFeatureEntitlement | null> {
    const resolved = await this.resolveUserEntitlements(userId, options);
    return resolved.features[featureKey] ?? null;
  }

  /**
   * Enforces a boolean feature gate or integer quota inside a transaction.
   * For DAILY quotas with increment=true, atomically increments `feature_usage_counters`
   * inside the transaction and rolls back cleanly if usage exceeds limit.
   */
  public async assertAndTrackFeature(params: {
    userId: string;
    featureKey: string;
    period?: UsagePeriod;
    increment?: number;
    currentActiveCount?: number;
    upgradePrompt?: string;
    tx?: Prisma.TransactionClient;
  }): Promise<ResolvedFeatureEntitlement | null> {
    const incrementBy = params.increment ?? 0;
    const period: UsagePeriod = params.period ?? 'DAILY';

    const executeCheck = async (tx: Prisma.TransactionClient) => {
      const feature = await this.getFeatureEntitlement(params.userId, params.featureKey, {
        skipCache: true,
        tx,
      });

      // Graceful no-op only if feature definition hasn't been registered/seeded at all
      if (!feature) {
        return null;
      }

      if (feature.valueType === 'BOOLEAN') {
        if (feature.typedValue !== true) {
          throw new EntitlementBlockedError({
            featureKey: params.featureKey,
            limit: false,
            ...(params.upgradePrompt ? { upgradePrompt: params.upgradePrompt } : {}),
          });
        }
        return feature;
      }

      if (feature.valueType === 'INTEGER_LIMIT') {
        const limit = typeof feature.typedValue === 'number' ? feature.typedValue : 0;

        if (params.currentActiveCount !== undefined) {
          if (limit >= 0 && params.currentActiveCount >= limit) {
            throw new EntitlementBlockedError({
              featureKey: params.featureKey,
              currentUsage: params.currentActiveCount,
              limit,
              ...(params.upgradePrompt ? { upgradePrompt: params.upgradePrompt } : {}),
            });
          }
          return feature;
        }

        if (incrementBy > 0) {
          const periodStart = getPeriodWindowStart(period);
          const id = generateUuidV7();
          const rows = await tx.$queryRaw<Array<{ used_count: number }>>`
            INSERT INTO feature_usage_counters (id, user_id, feature_key, period, period_start, used_count, updated_at)
            VALUES (${id}::uuid, ${params.userId}::uuid, ${params.featureKey}, ${period}::"UsagePeriod", ${periodStart}, ${incrementBy}, NOW())
            ON CONFLICT (user_id, feature_key, period, period_start)
            DO UPDATE SET used_count = feature_usage_counters.used_count + ${incrementBy}, updated_at = NOW()
            RETURNING used_count
          `;
          const updatedUsed = rows[0]?.used_count ?? incrementBy;
          if (limit >= 0 && updatedUsed > limit) {
            throw new EntitlementBlockedError({
              featureKey: params.featureKey,
              currentUsage: updatedUsed - incrementBy,
              limit,
              ...(params.upgradePrompt ? { upgradePrompt: params.upgradePrompt } : {}),
            });
          }
          return {
            ...feature,
            usedCount: updatedUsed,
            remainingCount: limit < 0 ? null : Math.max(0, limit - updatedUsed),
          };
        }

        if (limit >= 0 && (feature.usedCount ?? 0) >= limit) {
          throw new EntitlementBlockedError({
            featureKey: params.featureKey,
            currentUsage: feature.usedCount ?? 0,
            limit,
            ...(params.upgradePrompt ? { upgradePrompt: params.upgradePrompt } : {}),
          });
        }
      }

      return feature;
    };

    const res = params.tx
      ? await executeCheck(params.tx)
      : await this.prisma.$transaction(executeCheck);
    if (incrementBy > 0) {
      void this.invalidateUserCache(params.userId);
    }
    return res;
  }

  // ============================================================================
  // Admin Controls (Features, FREE_DEFAULT Matrix, User Overrides)
  // ============================================================================

  public async listFeatureDefinitions(): Promise<FeatureDefinitionDto[]> {
    const rows = await this.prisma.featureDefinition.findMany({
      orderBy: [{ module: 'asc' }, { key: 'asc' }],
    });
    return rows.map((r) => ({
      key: r.key,
      name: r.name,
      description: r.description ?? null,
      module: r.module,
      valueType: r.valueType,
      defaultValue: r.defaultValue,
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  public async getFreeDefaultEntitlements(): Promise<PlanEntitlementDto[]> {
    const rows = await this.prisma.planEntitlement.findMany({
      where: { scope: 'FREE_DEFAULT', planVersionId: null },
      orderBy: [{ featureKey: 'asc' }],
    });
    return rows.map(this.mapPlanEntitlement);
  }

  public async updateFreeDefaultEntitlements(
    adminUserId: string,
    input: UpdateFreeDefaultEntitlementsInput,
  ): Promise<PlanEntitlementDto[]> {
    const before = await this.getFreeDefaultEntitlements();

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const item of input.items) {
        const def = await tx.featureDefinition.findUnique({ where: { key: item.featureKey } });
        if (!def) {
          throw new BadRequestError(`Unknown featureKey '${item.featureKey}'.`);
        }

        const existing = await tx.planEntitlement.findFirst({
          where: { scope: 'FREE_DEFAULT', planVersionId: null, featureKey: item.featureKey },
        });

        if (existing) {
          await tx.planEntitlement.update({
            where: { id: existing.id },
            data: {
              value: item.value,
              ...(item.targetRole ? { targetRole: item.targetRole as TargetRole } : {}),
            },
          });
        } else {
          await tx.planEntitlement.create({
            data: {
              id: generateUuidV7(),
              scope: 'FREE_DEFAULT',
              planVersionId: null,
              featureKey: item.featureKey,
              targetRole: (item.targetRole as TargetRole | undefined) || 'BOTH',
              value: item.value,
            },
          });
        }
      }

      const afterRows = await tx.planEntitlement.findMany({
        where: { scope: 'FREE_DEFAULT', planVersionId: null },
        orderBy: [{ featureKey: 'asc' }],
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'FREE_DEFAULT_ENTITLEMENTS_UPDATED',
          entityType: 'PlanEntitlement',
          entityId: 'FREE_DEFAULT',
          beforeJson: before,
          afterJson: afterRows,
          reason: input.reason ?? 'Admin updated FREE_DEFAULT entitlement matrix',
        },
        tx,
      );

      return afterRows.map(this.mapPlanEntitlement);
    });

    await this.bumpCacheVersion();
    return updated;
  }

  public async listUserOverrides(userId: string): Promise<UserEntitlementOverrideDto[]> {
    const rows = await this.prisma.userEntitlementOverride.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }],
    });
    return rows.map(this.mapUserOverride);
  }

  public async upsertUserOverride(
    adminUserId: string,
    targetUserId: string,
    input: UpsertUserEntitlementOverrideInput,
  ): Promise<UserEntitlementOverrideDto> {
    const [targetUser, def] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } }),
      this.prisma.featureDefinition.findUnique({ where: { key: input.featureKey } }),
    ]);

    if (!targetUser) {
      throw new NotFoundError('Target user not found.');
    }
    if (!def) {
      throw new BadRequestError(`Unknown featureKey '${input.featureKey}'.`);
    }

    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;

    const record = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.userEntitlementOverride.findUnique({
        where: { userId_featureKey: { userId: targetUserId, featureKey: input.featureKey } },
      });

      const saved = existing
        ? await tx.userEntitlementOverride.update({
            where: { id: existing.id },
            data: {
              value: input.value,
              reason: input.reason,
              grantedBy: adminUserId,
              expiresAt,
            },
          })
        : await tx.userEntitlementOverride.create({
            data: {
              id: generateUuidV7(),
              userId: targetUserId,
              featureKey: input.featureKey,
              value: input.value,
              reason: input.reason,
              grantedBy: adminUserId,
              expiresAt,
            },
          });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: existing
            ? 'USER_ENTITLEMENT_OVERRIDE_UPDATED'
            : 'USER_ENTITLEMENT_OVERRIDE_CREATED',
          entityType: 'UserEntitlementOverride',
          entityId: saved.id,
          beforeJson: existing,
          afterJson: saved,
          reason: input.reason,
        },
        tx,
      );

      return saved;
    });

    await this.invalidateUserCache(targetUserId);
    return this.mapUserOverride(record);
  }

  public async deleteUserOverride(
    adminUserId: string,
    targetUserId: string,
    featureKey: string,
    reason?: string,
  ): Promise<void> {
    const existing = await this.prisma.userEntitlementOverride.findUnique({
      where: { userId_featureKey: { userId: targetUserId, featureKey } },
    });
    if (!existing) {
      throw new NotFoundError('User entitlement override not found.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.userEntitlementOverride.delete({ where: { id: existing.id } });
      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'USER_ENTITLEMENT_OVERRIDE_REVOKED',
          entityType: 'UserEntitlementOverride',
          entityId: existing.id,
          beforeJson: existing,
          reason: reason ?? 'Admin revoked user entitlement override',
        },
        tx,
      );
    });

    await this.invalidateUserCache(targetUserId);
  }

  private mapPlanEntitlement(r: any): PlanEntitlementDto {
    return {
      id: r.id,
      scope: r.scope,
      planVersionId: r.planVersionId ?? null,
      featureKey: r.featureKey,
      targetRole: r.targetRole,
      value: r.value,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private mapUserOverride(r: any): UserEntitlementOverrideDto {
    return {
      id: r.id,
      userId: r.userId,
      featureKey: r.featureKey,
      value: r.value,
      reason: r.reason,
      grantedBy: r.grantedBy,
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}

export const entitlementService = new EntitlementService();

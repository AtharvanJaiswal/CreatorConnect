import {
  getPrismaClient,
  Prisma,
  type PrismaClient,
  type CollabInterestStatus,
  type CollabRequestStatus,
  type CollabWorkMode,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import {
  BadRequestError,
  CollabCapacityFilledError,
  CollabInterestAlreadyExistsError,
  CollabInterestNotFoundError,
  CollabRequestNotFoundError,
  CollabSelfResponseForbiddenError,
  CollabVersionConflictError,
  ForbiddenError,
} from '../../errors/app-error.js';
import {
  assertInterestTransitionAllowed,
  assertRequestOpenForInterests,
  assertRequestTransitionAllowed,
} from './collaboration-request.policy.js';
import type {
  InterestRelationSource,
  RequestRelationSource,
} from './collaboration-request.mapper.js';

export const REQUEST_RELATIONS_INCLUDE = {
  author: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
      userRoles: { select: { role: { select: { name: true } } } },
      creatorProfile: {
        select: {
          isVerified: true,
          locationCity: true,
          locationCountry: true,
          deletedAt: true,
        },
      },
      professionalProfile: {
        select: {
          locationCity: true,
          locationCountry: true,
          deletedAt: true,
        },
      },
    },
  },
  category: { select: { id: true, slug: true, name: true } },
  skills: { include: { skill: { select: { id: true, slug: true, name: true } } } },
  roles: { orderBy: { displayOrder: 'asc' as const } },
  media: {
    orderBy: { displayOrder: 'asc' as const },
    include: {
      mediaAsset: {
        select: {
          id: true,
          mediaType: true,
          mimeType: true,
          originalName: true,
          status: true,
          storageKey: true,
          thumbnailKey: true,
          previewKey: true,
        },
      },
    },
  },
  _count: { select: { interests: true } },
} satisfies Prisma.CreatorCollaborationRequestInclude;

export const INTEREST_RELATIONS_INCLUDE = {
  roleRequirement: { select: { id: true, roleTitle: true } },
  responder: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
      userRoles: { select: { role: { select: { name: true } } } },
      creatorProfile: {
        select: {
          isVerified: true,
          locationCity: true,
          locationCountry: true,
          deletedAt: true,
        },
      },
      professionalProfile: {
        select: {
          locationCity: true,
          locationCountry: true,
          deletedAt: true,
        },
      },
    },
  },
  request: {
    select: {
      id: true,
      title: true,
      status: true,
      responseDeadline: true,
      workMode: true,
      authorUserId: true,
    },
  },
} satisfies Prisma.CreatorCollaborationInterestInclude;

export interface CreateRequestPersistInput {
  id: string;
  authorUserId: string;
  categoryId: string | null;
  title: string;
  summary: string;
  collaborationGoal: string;
  deliverableSummary: string | null;
  workMode: CollabWorkMode;
  countryCode: string | null;
  city: string | null;
  timezone: string | null;
  vibeTags: string[];
  status: CollabRequestStatus;
  responseDeadline: Date | null;
  publishedAt: Date | null;
  roles: Array<{
    id: string;
    roleTitle: string;
    description: string | null;
    requiredCount: number;
    displayOrder: number;
  }>;
  skillIds: string[];
  mediaAssetIds: string[];
}

export interface UpdateRequestPersistPatch {
  title?: string;
  summary?: string;
  collaborationGoal?: string;
  deliverableSummary?: string | null;
  categoryId?: string | null;
  workMode?: CollabWorkMode;
  countryCode?: string | null;
  city?: string | null;
  timezone?: string | null;
  vibeTags?: string[];
  responseDeadline?: Date | null;
  skillIds?: string[];
  mediaAssetIds?: string[];
  roles?: Array<{
    id?: string | undefined;
    roleTitle: string;
    description?: string | null | undefined;
    requiredCount: number;
  }>;
}

export interface DiscoveryCursorPayload {
  sort: 'latest' | 'deadline' | 'relevance';
  sortDate: string;
  score?: number;
  id: string;
}

export interface DiscoveryQueryParams {
  viewerUserId: string;
  q?: string | undefined;
  categoryId?: string | undefined;
  skillIds?: string[] | undefined;
  vibe?: string | undefined;
  workMode?: CollabWorkMode | undefined;
  countryCode?: string | undefined;
  city?: string | undefined;
  includeRemote: boolean;
  sort: 'latest' | 'deadline' | 'relevance';
  cursor?: DiscoveryCursorPayload | null | undefined;
  limit: number;
}

export interface DiscoveryResult {
  records: RequestRelationSource[];
  scoresById: Map<string, number>;
  nextCursor: string | null;
  hasMore: boolean;
}

export interface AtomicSelectResult {
  request: RequestRelationSource;
  interest: InterestRelationSource;
  conversationId: string;
  wasFilled: boolean;
}

export interface ICollaborationRequestRepository {
  create(input: CreateRequestPersistInput): Promise<RequestRelationSource>;
  findById(id: string): Promise<
    | (RequestRelationSource & {
        isHiddenByMod: boolean;
        deletedAt: Date | null;
        authorStatus?: string;
      })
    | null
  >;
  getViewerInterestSummary(
    requestId: string,
    viewerUserId: string,
  ): Promise<{ id: string; status: CollabInterestStatus } | null>;
  findAcceptedCollabConversationId(
    requestId: string,
    userA: string,
    userB: string,
  ): Promise<string | null>;
  listDiscovery(params: DiscoveryQueryParams): Promise<DiscoveryResult>;
  listByAuthor(params: {
    authorUserId: string;
    status?: CollabRequestStatus | undefined;
    cursor?: { createdAt: Date; id: string } | null | undefined;
    limit: number;
  }): Promise<{ records: RequestRelationSource[]; hasMore: boolean }>;
  updateWithVersionCas(params: {
    id: string;
    authorUserId: string;
    expectedVersion: number;
    patch: UpdateRequestPersistPatch;
  }): Promise<RequestRelationSource>;
  transitionStatusWithCas(params: {
    id: string;
    authorUserId: string;
    expectedVersion: number;
    nextStatus: CollabRequestStatus;
    reason?: string | null | undefined;
  }): Promise<RequestRelationSource>;
  createInterest(params: {
    id: string;
    requestId: string;
    roleRequirementId: string;
    responderUserId: string;
    pitch: string;
    portfolioLinks: string[];
    attachmentIds: string[];
  }): Promise<InterestRelationSource>;
  listInterestsForRequest(params: {
    requestId: string;
    status?: CollabInterestStatus | undefined;
    roleRequirementId?: string | undefined;
    cursor?: { createdAt: Date; id: string } | null | undefined;
    limit: number;
  }): Promise<{ records: InterestRelationSource[]; hasMore: boolean }>;
  listInterestsByResponder(params: {
    responderUserId: string;
    status?: CollabInterestStatus | undefined;
    cursor?: { createdAt: Date; id: string } | null | undefined;
    limit: number;
  }): Promise<{ records: InterestRelationSource[]; hasMore: boolean }>;
  decideInterest(params: {
    requestId?: string | undefined;
    interestId: string;
    actorUserId: string;
    actorRole: 'AUTHOR' | 'RESPONDER';
    nextStatus: CollabInterestStatus;
    note?: string | null | undefined;
  }): Promise<InterestRelationSource>;
  selectInterestAtomic(params: {
    requestId: string;
    interestId: string;
    authorUserId: string;
    note?: string | null | undefined;
  }): Promise<AtomicSelectResult>;
}

const MAX_SENTINEL_DEADLINE = '9999-12-31T23:59:59.999Z';

export function encodeDiscoveryCursor(payload: DiscoveryCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
}

export function decodeDiscoveryCursor(raw?: string | null): DiscoveryCursorPayload | null {
  if (!raw || typeof raw !== 'string' || raw.length > 512) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf-8')) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    if (
      (obj.sort !== 'latest' && obj.sort !== 'deadline' && obj.sort !== 'relevance') ||
      typeof obj.sortDate !== 'string' ||
      typeof obj.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(obj.id)
    ) {
      return null;
    }
    const d = new Date(obj.sortDate);
    if (isNaN(d.getTime())) return null;
    if (obj.score !== undefined && (typeof obj.score !== 'number' || !Number.isFinite(obj.score))) {
      return null;
    }
    return {
      sort: obj.sort,
      sortDate: d.toISOString(),
      ...(typeof obj.score === 'number' ? { score: obj.score } : {}),
      id: obj.id,
    };
  } catch {
    return null;
  }
}

export class PrismaCollaborationRequestRepository implements ICollaborationRequestRepository {
  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {}

  async create(input: CreateRequestPersistInput): Promise<RequestRelationSource> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.creatorCollaborationRequest.create({
        data: {
          id: input.id,
          authorUserId: input.authorUserId,
          categoryId: input.categoryId,
          title: input.title,
          summary: input.summary,
          collaborationGoal: input.collaborationGoal,
          deliverableSummary: input.deliverableSummary,
          workMode: input.workMode,
          countryCode: input.countryCode,
          city: input.city,
          timezone: input.timezone,
          vibeTags: input.vibeTags,
          status: input.status,
          responseDeadline: input.responseDeadline,
          publishedAt: input.publishedAt,
          roles: {
            create: input.roles.map((r) => ({
              id: r.id,
              roleTitle: r.roleTitle,
              description: r.description,
              requiredCount: r.requiredCount,
              displayOrder: r.displayOrder,
            })),
          },
          ...(input.skillIds.length > 0
            ? {
                skills: {
                  createMany: {
                    data: input.skillIds.map((skillId) => ({ skillId })),
                    skipDuplicates: true,
                  },
                },
              }
            : {}),
          ...(input.mediaAssetIds.length > 0
            ? {
                media: {
                  create: input.mediaAssetIds.map((mediaAssetId, idx) => ({
                    id: generateUuidV7(),
                    mediaAssetId,
                    displayOrder: idx,
                  })),
                },
              }
            : {}),
        },
        include: REQUEST_RELATIONS_INCLUDE,
      });

      if (input.status === 'PUBLISHED') {
        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'creator_collaboration.request.published.v1',
            aggregateType: 'CreatorCollaborationRequest',
            aggregateId: created.id,
            payload: {
              requestId: created.id,
              authorUserId: created.authorUserId,
              title: created.title,
              workMode: created.workMode,
              publishedAt: (created.publishedAt || new Date()).toISOString(),
            },
          },
        });
      }

      return created as unknown as RequestRelationSource;
    });
  }

  async findById(id: string) {
    const row = await this.prisma.creatorCollaborationRequest.findUnique({
      where: { id },
      include: {
        ...REQUEST_RELATIONS_INCLUDE,
        author: {
          select: {
            ...REQUEST_RELATIONS_INCLUDE.author.select,
            status: true,
          },
        },
      },
    });
    if (!row) return null;
    const { author, ...rest } = row;
    return {
      ...(rest as unknown as RequestRelationSource),
      isHiddenByMod: row.isHiddenByMod,
      deletedAt: row.deletedAt,
      author,
      authorStatus: author.status,
    };
  }

  async getViewerInterestSummary(requestId: string, viewerUserId: string) {
    return this.prisma.creatorCollaborationInterest.findUnique({
      where: {
        requestId_responderUserId: {
          requestId,
          responderUserId: viewerUserId,
        },
      },
      select: { id: true, status: true },
    });
  }

  async findAcceptedCollabConversationId(
    requestId: string,
    userA: string,
    userB: string,
  ): Promise<string | null> {
    const conv = await this.prisma.conversation.findFirst({
      where: {
        type: 'DIRECT',
        deletedAt: null,
        requestStatus: 'ACCEPTED',
        OR: [
          { collaborationRequestId: requestId },
          {
            AND: [
              { participants: { some: { userId: userA, leftAt: null } } },
              { participants: { some: { userId: userB, leftAt: null } } },
            ],
          },
        ],
        AND: [
          { participants: { some: { userId: userA, leftAt: null } } },
          { participants: { some: { userId: userB, leftAt: null } } },
        ],
      },
      select: { id: true },
    });
    return conv?.id ?? null;
  }

  async listDiscovery(params: DiscoveryQueryParams): Promise<DiscoveryResult> {
    const conditions: Prisma.Sql[] = [
      Prisma.sql`r.status = 'PUBLISHED'::"CollabRequestStatus"`,
      Prisma.sql`r.is_hidden_by_mod = FALSE`,
      Prisma.sql`r.deleted_at IS NULL`,
      Prisma.sql`(r.response_deadline IS NULL OR r.response_deadline > NOW())`,
      Prisma.sql`u.status = 'ACTIVE'::"UserStatus"`,
      Prisma.sql`NOT EXISTS (
        SELECT 1 FROM user_blocks ub
        WHERE (ub.blocker_id = ${params.viewerUserId}::uuid AND ub.blocked_id = r.author_user_id)
           OR (ub.blocker_id = r.author_user_id AND ub.blocked_id = ${params.viewerUserId}::uuid)
      )`,
    ];

    if (params.categoryId) {
      conditions.push(Prisma.sql`r.category_id = ${params.categoryId}::uuid`);
    }

    if (params.skillIds && params.skillIds.length > 0) {
      conditions.push(Prisma.sql`EXISTS (
        SELECT 1 FROM creator_collaboration_skills ccs
        WHERE ccs.request_id = r.id
          AND ccs.skill_id = ANY(${params.skillIds}::uuid[])
      )`);
    }

    if (params.vibe) {
      const normalizedVibe = params.vibe.normalize('NFC').trim().toLowerCase().replace(/\s+/g, '-');
      conditions.push(Prisma.sql`r.vibe_tags @> ARRAY[${normalizedVibe}]::text[]`);
    }

    if (params.workMode) {
      conditions.push(Prisma.sql`r.work_mode = ${params.workMode}::"CollabWorkMode"`);
    }

    if (params.countryCode) {
      const code = params.countryCode.trim().toUpperCase();
      conditions.push(
        params.includeRemote
          ? Prisma.sql`(r.country_code = ${code} OR r.work_mode = 'REMOTE'::"CollabWorkMode")`
          : Prisma.sql`r.country_code = ${code}`,
      );
    }

    if (params.city && params.city.trim()) {
      const cityPattern = `%${params.city.trim()}%`;
      conditions.push(
        params.includeRemote
          ? Prisma.sql`(r.city ILIKE ${cityPattern} OR r.work_mode = 'REMOTE'::"CollabWorkMode")`
          : Prisma.sql`r.city ILIKE ${cityPattern}`,
      );
    }

    const q = params.q?.trim() || '';
    if (q.length > 0 && params.sort !== 'relevance') {
      const likePattern = `%${q}%`;
      conditions.push(Prisma.sql`(
        to_tsvector('english', coalesce(r.title,'') || ' ' || coalesce(r.summary,'') || ' ' || coalesce(r.collaboration_goal,''))
          @@ plainto_tsquery('english', ${q})
        OR r.title ILIKE ${likePattern}
        OR r.summary ILIKE ${likePattern}
        OR r.collaboration_goal ILIKE ${likePattern}
      )`);
    }

    const whereSql = Prisma.join(conditions, ' AND ');
    const takeLimit = params.limit + 1;

    let rankedRows: Array<{ id: string; score: number; sort_date: Date }> = [];

    if (params.sort === 'deadline') {
      const cursorFilter =
        params.cursor && params.cursor.sort === 'deadline'
          ? Prisma.sql`AND (
              (COALESCE(r.response_deadline, ${MAX_SENTINEL_DEADLINE}::timestamptz) > ${params.cursor.sortDate}::timestamptz)
              OR (
                COALESCE(r.response_deadline, ${MAX_SENTINEL_DEADLINE}::timestamptz) = ${params.cursor.sortDate}::timestamptz
                AND r.id > ${params.cursor.id}::uuid
              )
            )`
          : Prisma.empty;

      rankedRows = await this.prisma.$queryRaw<
        Array<{ id: string; score: number; sort_date: Date }>
      >`
        SELECT
          r.id,
          0::float8 AS score,
          COALESCE(r.response_deadline, ${MAX_SENTINEL_DEADLINE}::timestamptz) AS sort_date
        FROM creator_collaboration_requests r
        JOIN users u ON u.id = r.author_user_id
        WHERE ${whereSql}
        ${cursorFilter}
        ORDER BY COALESCE(r.response_deadline, ${MAX_SENTINEL_DEADLINE}::timestamptz) ASC, r.id ASC
        LIMIT ${takeLimit}
      `;
    } else if (params.sort === 'relevance') {
      const qVal = q;
      const vibeVal = params.vibe
        ? params.vibe.normalize('NFC').trim().toLowerCase().replace(/\s+/g, '-')
        : '';
      const catIdVal = params.categoryId ?? null;
      const skillArrVal = params.skillIds && params.skillIds.length > 0 ? params.skillIds : [];

      const textSearchClause =
        qVal.length > 0
          ? Prisma.sql`AND (
              to_tsvector('english', coalesce(r.title,'') || ' ' || coalesce(r.summary,'') || ' ' || coalesce(r.collaboration_goal,''))
                @@ plainto_tsquery('english', ${qVal})
              OR r.title ILIKE ${`%${qVal}%`}
              OR r.summary ILIKE ${`%${qVal}%`}
              OR r.collaboration_goal ILIKE ${`%${qVal}%`}
            )`
          : Prisma.empty;

      const scoreExpr = Prisma.sql`ROUND(
        (
          (CASE WHEN ${catIdVal}::uuid IS NOT NULL AND r.category_id = ${catIdVal}::uuid THEN 3.0 ELSE 0.0 END)
          + (SELECT COUNT(*)::float8 * 1.5 FROM creator_collaboration_skills s2 WHERE s2.request_id = r.id AND s2.skill_id = ANY(${skillArrVal}::uuid[]))
          + (CASE WHEN ${vibeVal} <> '' AND r.vibe_tags @> ARRAY[${vibeVal}]::text[] THEN 1.0 ELSE 0.0 END)
          + (CASE WHEN ${qVal} <> '' THEN COALESCE(ts_rank(to_tsvector('english', coalesce(r.title,'') || ' ' || coalesce(r.summary,'') || ' ' || coalesce(r.collaboration_goal,'')), plainto_tsquery('english', ${qVal})), 0.0) * 2.0 ELSE 0.0 END)
        )::numeric,
        4
      )::float8`;

      const cursorFilter =
        params.cursor &&
        params.cursor.sort === 'relevance' &&
        typeof params.cursor.score === 'number'
          ? Prisma.sql`AND (
              t.score < ${params.cursor.score}::float8
              OR (t.score = ${params.cursor.score}::float8 AND t.sort_date < ${params.cursor.sortDate}::timestamptz)
              OR (t.score = ${params.cursor.score}::float8 AND t.sort_date = ${params.cursor.sortDate}::timestamptz AND t.id < ${params.cursor.id}::uuid)
            )`
          : Prisma.empty;

      rankedRows = await this.prisma.$queryRaw<
        Array<{ id: string; score: number; sort_date: Date }>
      >`
        SELECT t.id, t.score, t.sort_date FROM (
          SELECT
            r.id,
            ${scoreExpr} AS score,
            COALESCE(r.published_at, r.created_at) AS sort_date
          FROM creator_collaboration_requests r
          JOIN users u ON u.id = r.author_user_id
          WHERE ${whereSql}
          ${textSearchClause}
        ) t
        WHERE 1=1
        ${cursorFilter}
        ORDER BY t.score DESC, t.sort_date DESC, t.id DESC
        LIMIT ${takeLimit}
      `;
    } else {
      const cursorFilter =
        params.cursor && params.cursor.sort === 'latest'
          ? Prisma.sql`AND (
              COALESCE(r.published_at, r.created_at) < ${params.cursor.sortDate}::timestamptz
              OR (
                COALESCE(r.published_at, r.created_at) = ${params.cursor.sortDate}::timestamptz
                AND r.id < ${params.cursor.id}::uuid
              )
            )`
          : Prisma.empty;

      rankedRows = await this.prisma.$queryRaw<
        Array<{ id: string; score: number; sort_date: Date }>
      >`
        SELECT
          r.id,
          0::float8 AS score,
          COALESCE(r.published_at, r.created_at) AS sort_date
        FROM creator_collaboration_requests r
        JOIN users u ON u.id = r.author_user_id
        WHERE ${whereSql}
        ${cursorFilter}
        ORDER BY COALESCE(r.published_at, r.created_at) DESC, r.id DESC
        LIMIT ${takeLimit}
      `;
    }

    const hasMore = rankedRows.length > params.limit;
    const sliced = rankedRows.slice(0, params.limit);
    const ids = sliced.map((r) => r.id);

    const scoresById = new Map<string, number>();
    for (const r of sliced) {
      scoresById.set(r.id, Number(r.score ?? 0));
    }

    if (ids.length === 0) {
      return { records: [], scoresById, nextCursor: null, hasMore: false };
    }

    const fullRecords = await this.prisma.creatorCollaborationRequest.findMany({
      where: { id: { in: ids } },
      include: REQUEST_RELATIONS_INCLUDE,
    });
    const byId = new Map(
      fullRecords.map((rec) => [rec.id, rec as unknown as RequestRelationSource]),
    );
    const orderedRecords = ids
      .map((id) => byId.get(id))
      .filter((r): r is RequestRelationSource => Boolean(r));

    let nextCursor: string | null = null;
    if (hasMore && sliced.length > 0) {
      const last = sliced[sliced.length - 1]!;
      nextCursor = encodeDiscoveryCursor({
        sort: params.sort,
        sortDate: new Date(last.sort_date).toISOString(),
        ...(params.sort === 'relevance' ? { score: Number(last.score ?? 0) } : {}),
        id: last.id,
      });
    }

    return { records: orderedRecords, scoresById, nextCursor, hasMore };
  }

  async listByAuthor(params: {
    authorUserId: string;
    status?: CollabRequestStatus | undefined;
    cursor?: { createdAt: Date; id: string } | null | undefined;
    limit: number;
  }) {
    const where: Prisma.CreatorCollaborationRequestWhereInput = {
      authorUserId: params.authorUserId,
      deletedAt: null,
      ...(params.status ? { status: params.status } : {}),
      ...(params.cursor
        ? {
            OR: [
              { createdAt: { lt: params.cursor.createdAt } },
              {
                AND: [{ createdAt: params.cursor.createdAt }, { id: { lt: params.cursor.id } }],
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.creatorCollaborationRequest.findMany({
      where,
      include: REQUEST_RELATIONS_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: params.limit + 1,
    });

    const hasMore = rows.length > params.limit;
    return {
      records: rows.slice(0, params.limit) as unknown as RequestRelationSource[],
      hasMore,
    };
  }

  async updateWithVersionCas(params: {
    id: string;
    authorUserId: string;
    expectedVersion: number;
    patch: UpdateRequestPersistPatch;
  }): Promise<RequestRelationSource> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.creatorCollaborationRequest.findUnique({
        where: { id: params.id },
        include: { roles: true },
      });

      if (!existing || existing.deletedAt) {
        throw new CollabRequestNotFoundError();
      }
      if (existing.authorUserId !== params.authorUserId) {
        throw new ForbiddenError('Only the collaboration author can update this request.');
      }
      if (
        existing.status === 'CLOSED' ||
        existing.status === 'CANCELLED' ||
        existing.status === 'EXPIRED' ||
        existing.status === 'FILLED'
      ) {
        throw new BadRequestError(
          `Cannot edit a collaboration request in status ${existing.status}.`,
        );
      }

      const updateData: Prisma.CreatorCollaborationRequestUncheckedUpdateManyInput = {
        version: { increment: 1 },
        updatedAt: new Date(),
      };
      if (params.patch.title !== undefined) updateData.title = params.patch.title;
      if (params.patch.summary !== undefined) updateData.summary = params.patch.summary;
      if (params.patch.collaborationGoal !== undefined) {
        updateData.collaborationGoal = params.patch.collaborationGoal;
      }
      if (params.patch.deliverableSummary !== undefined) {
        updateData.deliverableSummary = params.patch.deliverableSummary;
      }
      if (params.patch.categoryId !== undefined) updateData.categoryId = params.patch.categoryId;
      if (params.patch.workMode !== undefined) updateData.workMode = params.patch.workMode;
      if (params.patch.countryCode !== undefined) updateData.countryCode = params.patch.countryCode;
      if (params.patch.city !== undefined) updateData.city = params.patch.city;
      if (params.patch.timezone !== undefined) updateData.timezone = params.patch.timezone;
      if (params.patch.vibeTags !== undefined) updateData.vibeTags = params.patch.vibeTags;
      if (params.patch.responseDeadline !== undefined) {
        updateData.responseDeadline = params.patch.responseDeadline;
      }

      const casResult = await tx.creatorCollaborationRequest.updateMany({
        where: {
          id: params.id,
          authorUserId: params.authorUserId,
          version: params.expectedVersion,
          deletedAt: null,
        },
        data: updateData,
      });

      if (casResult.count === 0) {
        throw new CollabVersionConflictError();
      }

      if (params.patch.skillIds !== undefined) {
        await tx.creatorCollaborationSkill.deleteMany({ where: { requestId: params.id } });
        if (params.patch.skillIds.length > 0) {
          await tx.creatorCollaborationSkill.createMany({
            data: params.patch.skillIds.map((skillId) => ({ requestId: params.id, skillId })),
            skipDuplicates: true,
          });
        }
      }

      if (params.patch.mediaAssetIds !== undefined) {
        await tx.creatorCollaborationMedia.deleteMany({ where: { requestId: params.id } });
        if (params.patch.mediaAssetIds.length > 0) {
          await tx.creatorCollaborationMedia.createMany({
            data: params.patch.mediaAssetIds.map((mediaAssetId, idx) => ({
              id: generateUuidV7(),
              requestId: params.id,
              mediaAssetId,
              displayOrder: idx,
            })),
          });
        }
      }

      if (params.patch.roles !== undefined) {
        const existingRolesById = new Map(existing.roles.map((r) => [r.id, r]));
        const incomingIds = new Set(
          params.patch.roles.map((r) => r.id).filter((id): id is string => Boolean(id)),
        );

        for (const existingRole of existing.roles) {
          if (!incomingIds.has(existingRole.id) && existingRole.selectedCount > 0) {
            throw new BadRequestError(
              `Cannot remove role "${existingRole.roleTitle}" because ${existingRole.selectedCount} collaborator(s) have already been selected.`,
            );
          }
        }

        const removableIds = existing.roles.filter((r) => !incomingIds.has(r.id)).map((r) => r.id);
        if (removableIds.length > 0) {
          await tx.creatorCollaborationRoleRequirement.deleteMany({
            where: { id: { in: removableIds } },
          });
        }

        for (let i = 0; i < params.patch.roles.length; i++) {
          const roleInput = params.patch.roles[i]!;
          if (roleInput.id && existingRolesById.has(roleInput.id)) {
            const currentRole = existingRolesById.get(roleInput.id)!;
            if (roleInput.requiredCount < currentRole.selectedCount) {
              throw new BadRequestError(
                `Role "${currentRole.roleTitle}" already has ${currentRole.selectedCount} selected collaborators; requiredCount cannot be lowered below selectedCount.`,
              );
            }
            await tx.creatorCollaborationRoleRequirement.update({
              where: { id: roleInput.id },
              data: {
                roleTitle: roleInput.roleTitle,
                description: roleInput.description ?? null,
                requiredCount: roleInput.requiredCount,
                displayOrder: i,
              },
            });
          } else {
            await tx.creatorCollaborationRoleRequirement.create({
              data: {
                id: generateUuidV7(),
                requestId: params.id,
                roleTitle: roleInput.roleTitle,
                description: roleInput.description ?? null,
                requiredCount: roleInput.requiredCount,
                displayOrder: i,
              },
            });
          }
        }
      }

      const refreshed = await tx.creatorCollaborationRequest.findUniqueOrThrow({
        where: { id: params.id },
        include: REQUEST_RELATIONS_INCLUDE,
      });
      return refreshed as unknown as RequestRelationSource;
    });
  }

  async transitionStatusWithCas(params: {
    id: string;
    authorUserId: string;
    expectedVersion: number;
    nextStatus: CollabRequestStatus;
    reason?: string | null | undefined;
  }): Promise<RequestRelationSource> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.creatorCollaborationRequest.findUnique({
        where: { id: params.id },
        select: {
          id: true,
          authorUserId: true,
          status: true,
          responseDeadline: true,
          publishedAt: true,
          title: true,
          workMode: true,
          deletedAt: true,
        },
      });

      if (!existing || existing.deletedAt) {
        throw new CollabRequestNotFoundError();
      }
      if (existing.authorUserId !== params.authorUserId) {
        throw new ForbiddenError(
          'Only the collaboration author can perform this lifecycle action.',
        );
      }

      assertRequestTransitionAllowed(existing.status as CollabRequestStatus, params.nextStatus);

      const now = new Date();
      if (
        params.nextStatus === 'PUBLISHED' &&
        existing.responseDeadline &&
        existing.responseDeadline <= now
      ) {
        throw new BadRequestError(
          'Cannot publish a request whose responseDeadline is already in the past.',
        );
      }

      const data: Prisma.CreatorCollaborationRequestUpdateManyMutationInput = {
        status: params.nextStatus,
        version: { increment: 1 },
        updatedAt: now,
      };
      if (params.nextStatus === 'PUBLISHED' && !existing.publishedAt) {
        data.publishedAt = now;
      }
      if (params.nextStatus === 'CLOSED') {
        data.closedAt = now;
      }
      if (params.nextStatus === 'CANCELLED') {
        data.cancelledAt = now;
        data.cancellationReason = params.reason ?? null;
      }

      const updated = await tx.creatorCollaborationRequest.updateMany({
        where: {
          id: params.id,
          authorUserId: params.authorUserId,
          version: params.expectedVersion,
          deletedAt: null,
        },
        data,
      });

      if (updated.count === 0) {
        throw new CollabVersionConflictError();
      }

      if (params.nextStatus === 'PUBLISHED') {
        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'creator_collaboration.request.published.v1',
            aggregateType: 'CreatorCollaborationRequest',
            aggregateId: existing.id,
            payload: {
              requestId: existing.id,
              authorUserId: existing.authorUserId,
              title: existing.title,
              workMode: existing.workMode,
              publishedAt: now.toISOString(),
            },
          },
        });
      } else if (params.nextStatus === 'CLOSED' || params.nextStatus === 'CANCELLED') {
        const pendingInterests = await tx.creatorCollaborationInterest.findMany({
          where: {
            requestId: existing.id,
            status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED'] },
          },
          select: { id: true, responderUserId: true },
        });

        if (params.nextStatus === 'CANCELLED' && pendingInterests.length > 0) {
          await tx.creatorCollaborationInterest.updateMany({
            where: {
              id: { in: pendingInterests.map((i) => i.id) },
            },
            data: {
              status: 'DECLINED',
              declinedAt: now,
              authorDecisionNote: params.reason ?? 'Collaboration request was cancelled by author.',
              version: { increment: 1 },
            },
          });
        }

        const evtType =
          params.nextStatus === 'CANCELLED'
            ? 'creator_collaboration.request.cancelled.v1'
            : 'creator_collaboration.request.closed.v1';

        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: evtType,
            aggregateType: 'CreatorCollaborationRequest',
            aggregateId: existing.id,
            payload: {
              requestId: existing.id,
              authorUserId: existing.authorUserId,
              title: existing.title,
              recipientUserIds: pendingInterests.map((i) => i.responderUserId),
            },
          },
        });
      }

      const refreshed = await tx.creatorCollaborationRequest.findUniqueOrThrow({
        where: { id: params.id },
        include: REQUEST_RELATIONS_INCLUDE,
      });
      return refreshed as unknown as RequestRelationSource;
    });
  }

  async createInterest(params: {
    id: string;
    requestId: string;
    roleRequirementId: string;
    responderUserId: string;
    pitch: string;
    portfolioLinks: string[];
    attachmentIds: string[];
  }): Promise<InterestRelationSource> {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.creatorCollaborationRequest.findUnique({
        where: { id: params.requestId },
        select: {
          id: true,
          authorUserId: true,
          title: true,
          status: true,
          responseDeadline: true,
          isHiddenByMod: true,
          deletedAt: true,
          roles: {
            where: { id: params.roleRequirementId },
            select: { id: true, roleTitle: true, requiredCount: true, selectedCount: true },
          },
        },
      });

      if (!request || request.deletedAt || request.isHiddenByMod) {
        throw new CollabRequestNotFoundError();
      }
      if (request.authorUserId === params.responderUserId) {
        throw new CollabSelfResponseForbiddenError();
      }
      assertRequestOpenForInterests(
        request.status as CollabRequestStatus,
        request.responseDeadline,
      );

      const targetRole = request.roles[0];
      if (!targetRole) {
        throw new BadRequestError('Specified roleRequirementId does not belong to this request.');
      }
      if (targetRole.selectedCount >= targetRole.requiredCount) {
        throw new CollabCapacityFilledError();
      }

      const existing = await tx.creatorCollaborationInterest.findUnique({
        where: {
          requestId_responderUserId: {
            requestId: params.requestId,
            responderUserId: params.responderUserId,
          },
        },
        select: { id: true },
      });
      if (existing) {
        throw new CollabInterestAlreadyExistsError();
      }

      const created = await tx.creatorCollaborationInterest.create({
        data: {
          id: params.id,
          requestId: params.requestId,
          roleRequirementId: params.roleRequirementId,
          responderUserId: params.responderUserId,
          pitch: params.pitch,
          portfolioLinks: params.portfolioLinks,
          attachmentIds: params.attachmentIds,
          status: 'SUBMITTED',
        },
        include: INTEREST_RELATIONS_INCLUDE,
      });

      await tx.outboxEvent.create({
        data: {
          id: generateUuidV7(),
          eventType: 'creator_collaboration.interest.submitted.v1',
          aggregateType: 'CreatorCollaborationInterest',
          aggregateId: created.id,
          payload: {
            requestId: request.id,
            interestId: created.id,
            roleRequirementId: targetRole.id,
            roleTitle: targetRole.roleTitle,
            authorUserId: request.authorUserId,
            responderUserId: params.responderUserId,
            requestTitle: request.title,
          },
        },
      });

      return created as unknown as InterestRelationSource;
    });
  }

  async listInterestsForRequest(params: {
    requestId: string;
    status?: CollabInterestStatus | undefined;
    roleRequirementId?: string | undefined;
    cursor?: { createdAt: Date; id: string } | null | undefined;
    limit: number;
  }) {
    const where: Prisma.CreatorCollaborationInterestWhereInput = {
      requestId: params.requestId,
      ...(params.status ? { status: params.status } : {}),
      ...(params.roleRequirementId ? { roleRequirementId: params.roleRequirementId } : {}),
      ...(params.cursor
        ? {
            OR: [
              { createdAt: { lt: params.cursor.createdAt } },
              {
                AND: [{ createdAt: params.cursor.createdAt }, { id: { lt: params.cursor.id } }],
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.creatorCollaborationInterest.findMany({
      where,
      include: INTEREST_RELATIONS_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: params.limit + 1,
    });

    const hasMore = rows.length > params.limit;
    return {
      records: rows.slice(0, params.limit) as unknown as InterestRelationSource[],
      hasMore,
    };
  }

  async listInterestsByResponder(params: {
    responderUserId: string;
    status?: CollabInterestStatus | undefined;
    cursor?: { createdAt: Date; id: string } | null | undefined;
    limit: number;
  }) {
    const where: Prisma.CreatorCollaborationInterestWhereInput = {
      responderUserId: params.responderUserId,
      ...(params.status ? { status: params.status } : {}),
      ...(params.cursor
        ? {
            OR: [
              { createdAt: { lt: params.cursor.createdAt } },
              {
                AND: [{ createdAt: params.cursor.createdAt }, { id: { lt: params.cursor.id } }],
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.creatorCollaborationInterest.findMany({
      where,
      include: INTEREST_RELATIONS_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: params.limit + 1,
    });

    const hasMore = rows.length > params.limit;
    return {
      records: rows.slice(0, params.limit) as unknown as InterestRelationSource[],
      hasMore,
    };
  }

  async decideInterest(params: {
    requestId?: string | undefined;
    interestId: string;
    actorUserId: string;
    actorRole: 'AUTHOR' | 'RESPONDER';
    nextStatus: CollabInterestStatus;
    note?: string | null | undefined;
  }): Promise<InterestRelationSource> {
    return this.prisma.$transaction(async (tx) => {
      const interest = await tx.creatorCollaborationInterest.findUnique({
        where: { id: params.interestId },
        include: {
          request: {
            select: { id: true, authorUserId: true, title: true, deletedAt: true },
          },
          roleRequirement: { select: { id: true, roleTitle: true } },
        },
      });

      if (!interest || interest.request.deletedAt) {
        throw new CollabInterestNotFoundError();
      }
      if (params.requestId && interest.requestId !== params.requestId) {
        throw new CollabInterestNotFoundError();
      }

      if (params.actorRole === 'AUTHOR') {
        if (interest.request.authorUserId !== params.actorUserId) {
          throw new ForbiddenError(
            'Only the collaboration author can update this interest status.',
          );
        }
      } else {
        if (interest.responderUserId !== params.actorUserId) {
          throw new ForbiddenError('Only the responder can withdraw their own interest.');
        }
      }

      assertInterestTransitionAllowed(interest.status as CollabInterestStatus, params.nextStatus);

      const now = new Date();
      const updated = await tx.creatorCollaborationInterest.update({
        where: { id: interest.id },
        data: {
          status: params.nextStatus,
          ...(params.note !== undefined ? { authorDecisionNote: params.note } : {}),
          ...(params.nextStatus === 'DECLINED' ? { declinedAt: now } : {}),
          ...(params.nextStatus === 'WITHDRAWN' ? { withdrawnAt: now } : {}),
          version: { increment: 1 },
        },
        include: INTEREST_RELATIONS_INCLUDE,
      });

      if (params.nextStatus === 'SHORTLISTED' || params.nextStatus === 'DECLINED') {
        const evtType =
          params.nextStatus === 'SHORTLISTED'
            ? 'creator_collaboration.interest.shortlisted.v1'
            : 'creator_collaboration.interest.declined.v1';

        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: evtType,
            aggregateType: 'CreatorCollaborationInterest',
            aggregateId: interest.id,
            payload: {
              requestId: interest.requestId,
              interestId: interest.id,
              roleTitle: interest.roleRequirement.roleTitle,
              authorUserId: interest.request.authorUserId,
              responderUserId: interest.responderUserId,
              requestTitle: interest.request.title,
            },
          },
        });
      }

      return updated as unknown as InterestRelationSource;
    });
  }

  async selectInterestAtomic(params: {
    requestId: string;
    interestId: string;
    authorUserId: string;
    note?: string | null | undefined;
  }): Promise<AtomicSelectResult> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Row-lock parent request first (consistent lock order prevents deadlocks)
      const lockedRequests = await tx.$queryRaw<
        Array<{
          id: string;
          author_user_id: string;
          title: string;
          status: CollabRequestStatus;
          response_deadline: Date | null;
          deleted_at: Date | null;
        }>
      >`
        SELECT id, author_user_id, title, status, response_deadline, deleted_at
        FROM creator_collaboration_requests
        WHERE id = ${params.requestId}::uuid
        FOR UPDATE
      `;
      const reqRow = lockedRequests[0];
      if (!reqRow || reqRow.deleted_at) {
        throw new CollabRequestNotFoundError();
      }
      if (reqRow.author_user_id !== params.authorUserId) {
        throw new ForbiddenError('Only the collaboration author can select collaborators.');
      }
      assertRequestOpenForInterests(reqRow.status, reqRow.response_deadline);

      // 2. Row-lock target interest
      const lockedInterests = await tx.$queryRaw<
        Array<{
          id: string;
          request_id: string;
          role_requirement_id: string;
          responder_user_id: string;
          status: CollabInterestStatus;
        }>
      >`
        SELECT id, request_id, role_requirement_id, responder_user_id, status
        FROM creator_collaboration_interests
        WHERE id = ${params.interestId}::uuid
          AND request_id = ${params.requestId}::uuid
        FOR UPDATE
      `;
      const intRow = lockedInterests[0];
      if (!intRow) {
        throw new CollabInterestNotFoundError();
      }

      assertInterestTransitionAllowed(intRow.status, 'SELECTED');

      // 3. Verify responder still ACTIVE and unblocked
      const [responder, blockRow] = await Promise.all([
        tx.user.findUnique({
          where: { id: intRow.responder_user_id },
          select: { id: true, status: true },
        }),
        tx.userBlock.findFirst({
          where: {
            OR: [
              { blockerId: params.authorUserId, blockedId: intRow.responder_user_id },
              { blockerId: intRow.responder_user_id, blockedId: params.authorUserId },
            ],
          },
          select: { id: true },
        }),
      ]);

      if (!responder || responder.status !== 'ACTIVE') {
        throw new ForbiddenError('Responder account is no longer active.');
      }
      if (blockRow) {
        throw new ForbiddenError('Cannot select a user with an active block relationship.');
      }

      // 4. Row-lock target role requirement and verify slot capacity invariant
      const lockedRoles = await tx.$queryRaw<
        Array<{ id: string; role_title: string; required_count: number; selected_count: number }>
      >`
        SELECT id, role_title, required_count, selected_count
        FROM creator_collaboration_role_requirements
        WHERE id = ${intRow.role_requirement_id}::uuid
          AND request_id = ${params.requestId}::uuid
        FOR UPDATE
      `;
      const roleRow = lockedRoles[0];
      if (!roleRow) {
        throw new BadRequestError('Target role requirement does not exist on this request.');
      }
      if (roleRow.selected_count >= roleRow.required_count) {
        throw new CollabCapacityFilledError();
      }

      const now = new Date();

      // 5. Transition interest -> SELECTED & increment role selectedCount atomically
      const updatedInterest = await tx.creatorCollaborationInterest.update({
        where: { id: intRow.id },
        data: {
          status: 'SELECTED',
          selectedAt: now,
          ...(params.note !== undefined ? { authorDecisionNote: params.note } : {}),
          version: { increment: 1 },
        },
        include: INTEREST_RELATIONS_INCLUDE,
      });

      await tx.creatorCollaborationRoleRequirement.update({
        where: { id: roleRow.id },
        data: { selectedCount: { increment: 1 } },
      });

      // 6. Check whether all role slots across the request are now filled
      const unfilledRoles = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM creator_collaboration_role_requirements
        WHERE request_id = ${params.requestId}::uuid
          AND selected_count < required_count
        LIMIT 1
      `;
      const wasFilled = unfilledRoles.length === 0;
      if (wasFilled) {
        await tx.creatorCollaborationRequest.update({
          where: { id: params.requestId },
          data: {
            status: 'FILLED',
            version: { increment: 1 },
          },
        });
      }

      // 7. Auto-create or promote ACCEPTED DIRECT conversation linking collaborationRequestId
      const existingConv = await tx.conversation.findFirst({
        where: {
          type: 'DIRECT',
          deletedAt: null,
          AND: [
            { participants: { some: { userId: params.authorUserId, leftAt: null } } },
            { participants: { some: { userId: intRow.responder_user_id, leftAt: null } } },
          ],
        },
        select: { id: true, respondedAt: true, collaborationRequestId: true },
      });

      let conversationId: string;
      if (existingConv) {
        conversationId = existingConv.id;
        await tx.conversation.update({
          where: { id: existingConv.id },
          data: {
            requestStatus: 'ACCEPTED',
            respondedAt: existingConv.respondedAt ?? now,
            ...(existingConv.collaborationRequestId ? {} : { collaborationRequestId: reqRow.id }),
          },
        });
      } else {
        conversationId = generateUuidV7();
        await tx.conversation.create({
          data: {
            id: conversationId,
            type: 'DIRECT',
            collaborationRequestId: reqRow.id,
            currentSequence: 0n,
            requestStatus: 'ACCEPTED',
            initiatedById: params.authorUserId,
            respondedAt: now,
            requestMessageCount: 0,
            participants: {
              create: [
                {
                  id: generateUuidV7(),
                  userId: params.authorUserId,
                  role: 'MEMBER',
                  lastReadSequence: 0n,
                },
                {
                  id: generateUuidV7(),
                  userId: intRow.responder_user_id,
                  role: 'MEMBER',
                  lastReadSequence: 0n,
                },
              ],
            },
          },
        });
      }

      // 8. Transactional Outbox Events
      await tx.outboxEvent.create({
        data: {
          id: generateUuidV7(),
          eventType: 'creator_collaboration.interest.selected.v1',
          aggregateType: 'CreatorCollaborationInterest',
          aggregateId: intRow.id,
          payload: {
            requestId: reqRow.id,
            interestId: intRow.id,
            roleRequirementId: roleRow.id,
            roleTitle: roleRow.role_title,
            authorUserId: params.authorUserId,
            responderUserId: intRow.responder_user_id,
            conversationId,
            requestTitle: reqRow.title,
          },
        },
      });

      if (wasFilled) {
        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'creator_collaboration.request.filled.v1',
            aggregateType: 'CreatorCollaborationRequest',
            aggregateId: reqRow.id,
            payload: {
              requestId: reqRow.id,
              authorUserId: params.authorUserId,
              requestTitle: reqRow.title,
            },
          },
        });
      }

      const refreshedRequest = await tx.creatorCollaborationRequest.findUniqueOrThrow({
        where: { id: params.requestId },
        include: REQUEST_RELATIONS_INCLUDE,
      });

      return {
        request: refreshedRequest as unknown as RequestRelationSource,
        interest: updatedInterest as unknown as InterestRelationSource,
        conversationId,
        wasFilled,
      };
    });
  }
}

export const collaborationRequestRepository = new PrismaCollaborationRequestRepository();

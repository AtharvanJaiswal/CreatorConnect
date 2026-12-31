import { getPrismaClient } from '@creatorconnect/database';
import {
  computePairRelationshipState,
  type FollowEdgeStatus,
  type RelationshipState,
} from '@creatorconnect/utils';

type FollowEdgeRow = {
  followerId: string;
  followingId: string;
  status?: FollowEdgeStatus | null | undefined;
};

type BlockRow = {
  blockerId: string;
  blockedId: string;
};

/**
 * Resolves viewer-to-targets relationship states in a single batched O(1) query (Zero N+1).
 */
export class RelationshipStateResolver {
  constructor(private readonly prisma = getPrismaClient()) {}

  public async resolveRelationshipMap(
    viewerId: string | undefined,
    targetUserIds: readonly string[],
  ): Promise<Map<string, RelationshipState>> {
    const result = new Map<string, RelationshipState>();
    const uniqueTargets = Array.from(new Set(targetUserIds.filter(Boolean)));
    if (uniqueTargets.length === 0) {
      return result;
    }

    for (const targetId of uniqueTargets) {
      result.set(targetId, viewerId && targetId === viewerId ? 'SELF' : 'NONE');
    }

    if (!viewerId) {
      return result;
    }

    const otherIds = uniqueTargets.filter((id) => id !== viewerId);
    if (otherIds.length === 0) {
      return result;
    }

    const userFollow = (this.prisma as any)?.userFollow;
    if (!userFollow?.findMany) {
      if (otherIds.length === 1 && userFollow?.findUnique) {
        const edge = await Promise.resolve(
          userFollow.findUnique({
            where: {
              followerId_followingId: {
                followerId: viewerId,
                followingId: otherIds[0]!,
              },
            },
            select: { id: true, status: true },
          }),
        ).catch(() => null);
        if (edge) {
          const status: FollowEdgeStatus = edge.status === 'PENDING' ? 'PENDING' : 'ACCEPTED';
          result.set(
            otherIds[0]!,
            computePairRelationshipState({
              viewerId,
              targetId: otherIds[0]!,
              outgoingStatus: status,
              incomingStatus: null,
            }),
          );
        }
      }
      return result;
    }

    const edges = (await Promise.resolve(
      userFollow.findMany({
        where: {
          OR: [
            { followerId: viewerId, followingId: { in: otherIds } },
            { followerId: { in: otherIds }, followingId: viewerId },
          ],
        },
        select: {
          followerId: true,
          followingId: true,
          status: true,
        },
      }),
    ).catch(() => [])) as FollowEdgeRow[];

    const outgoingByTarget = new Map<string, FollowEdgeStatus>();
    const incomingByTarget = new Map<string, FollowEdgeStatus>();

    for (const edge of edges) {
      const normalizedStatus: FollowEdgeStatus = edge.status === 'PENDING' ? 'PENDING' : 'ACCEPTED';
      if (edge.followerId === viewerId) {
        outgoingByTarget.set(edge.followingId, normalizedStatus);
      } else if (edge.followingId === viewerId) {
        incomingByTarget.set(edge.followerId, normalizedStatus);
      }
    }

    for (const targetId of otherIds) {
      result.set(
        targetId,
        computePairRelationshipState({
          viewerId,
          targetId,
          outgoingStatus: outgoingByTarget.get(targetId) ?? null,
          incomingStatus: incomingByTarget.get(targetId) ?? null,
        }),
      );
    }

    return result;
  }

  /**
   * Returns the set of user IDs that have a bidirectional block with viewerId.
   */
  public async getBlockedUserIds(viewerId: string | undefined): Promise<Set<string>> {
    const blocked = new Set<string>();
    const userBlock = (this.prisma as any)?.userBlock;
    if (!viewerId || !userBlock?.findMany) {
      return blocked;
    }

    const rows = (await Promise.resolve(
      userBlock.findMany({
        where: {
          OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
        },
        select: {
          blockerId: true,
          blockedId: true,
        },
      }),
    ).catch(() => [])) as BlockRow[];

    for (const row of rows) {
      if (row.blockerId === viewerId && row.blockedId) {
        blocked.add(row.blockedId);
      } else if (row.blockedId === viewerId && row.blockerId) {
        blocked.add(row.blockerId);
      }
    }

    return blocked;
  }
}

export const relationshipStateResolver = new RelationshipStateResolver();

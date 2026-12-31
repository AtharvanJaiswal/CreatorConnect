'use client';

import { useCallback, useState } from 'react';
import type { ModuleDProfileCard, RelationshipState } from '@creatorconnect/contracts';
import { FollowStateMachine } from '@creatorconnect/utils';
import { discoveryService } from '../../lib/discovery-service';
import {
  formatCompactFollowersCount,
  resolveCardRelationshipState,
} from '../../lib/discovery-utils';

export function useFollowRelationship<T extends ModuleDProfileCard>(
  _items: T[],
  setItems: React.Dispatch<React.SetStateAction<T[]>>,
  token?: string | null,
) {
  const [busyUserIds, setBusyUserIds] = useState<Set<string>>(() => new Set());
  const [followError, setFollowError] = useState<string | null>(null);

  const toggleFollow = useCallback(
    async (card: ModuleDProfileCard) => {
      const targetUserId = card.userId || card.id;
      if (!targetUserId || busyUserIds.has(targetUserId)) return;

      const currentState = resolveCardRelationshipState(card);
      if (currentState === 'SELF') return;

      const descriptor = FollowStateMachine.describeAction(currentState);
      if (!descriptor.nextAction) return;

      const isUnfollowOrCancel =
        descriptor.nextAction === 'UNFOLLOW' || descriptor.nextAction === 'CANCEL_REQUEST';
      const optimisticState: RelationshipState = isUnfollowOrCancel
        ? 'NONE'
        : FollowStateMachine.transition(currentState, descriptor.nextAction);

      const followerDelta =
        currentState === 'FOLLOWING' && optimisticState !== 'FOLLOWING'
          ? -1
          : currentState !== 'FOLLOWING' && optimisticState === 'FOLLOWING'
            ? 1
            : 0;

      const prevCard = card;

      setFollowError(null);
      setBusyUserIds((prev) => {
        const next = new Set(prev);
        next.add(targetUserId);
        return next;
      });

      setItems((prev) =>
        prev.map((item) => {
          if ((item.userId || item.id) !== targetUserId) return item;
          const nextFollowers = Math.max(0, (item.followersCount || 0) + followerDelta);
          return {
            ...item,
            relationshipState: optimisticState,
            isFollowing: optimisticState === 'FOLLOWING',
            followersCount: nextFollowers,
            followersFormatted: formatCompactFollowersCount(nextFollowers),
          };
        }),
      );

      try {
        const res = isUnfollowOrCancel
          ? await discoveryService.unfollowTarget(targetUserId, token)
          : await discoveryService.followTarget(targetUserId, token);

        const confirmedState: RelationshipState =
          res.relationshipState ?? (res.following ? 'FOLLOWING' : 'NONE');

        setItems((prev) =>
          prev.map((item) => {
            if ((item.userId || item.id) !== targetUserId) return item;
            return {
              ...item,
              relationshipState: confirmedState,
              isFollowing: confirmedState === 'FOLLOWING',
              followersCount: res.followersCount,
              followersFormatted: formatCompactFollowersCount(res.followersCount),
            };
          }),
        );
      } catch (err: unknown) {
        // Rollback to exact prior card snapshot on error
        setItems((prev) =>
          prev.map((item) => {
            if ((item.userId || item.id) !== targetUserId) return item;
            return {
              ...item,
              relationshipState: prevCard.relationshipState,
              isFollowing: prevCard.isFollowing,
              followersCount: prevCard.followersCount,
              followersFormatted: prevCard.followersFormatted,
            };
          }),
        );
        setFollowError(
          err instanceof Error ? err.message : 'Unable to update follow relationship.',
        );
      } finally {
        setBusyUserIds((prev) => {
          const next = new Set(prev);
          next.delete(targetUserId);
          return next;
        });
      }
    },
    [busyUserIds, setItems, token],
  );

  return {
    busyUserIds,
    followError,
    clearFollowError: () => setFollowError(null),
    toggleFollow,
  };
}

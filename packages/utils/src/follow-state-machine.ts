export type RelationshipState = 'SELF' | 'NONE' | 'REQUESTED' | 'FOLLOWING' | 'FOLLOWS_YOU';

export type FollowEdgeStatus = 'PENDING' | 'ACCEPTED';

export type FollowTransitionAction =
  'FOLLOW' | 'REQUEST' | 'CANCEL_REQUEST' | 'ACCEPT' | 'REJECT' | 'UNFOLLOW';

export interface FollowActionDescriptor {
  readonly label: string | null;
  readonly hoverLabel: string | null;
  readonly variant: 'primary' | 'outline' | 'muted' | 'none';
  readonly nextAction: FollowTransitionAction | null;
  readonly hidden: boolean;
}

/**
 * Declarative state transition matrix for Instagram-style follow relationships.
 * Keeping transitions data-driven preserves Open/Closed design across API & Web.
 */
export const RELATIONSHIP_TRANSITIONS: Record<
  RelationshipState,
  Partial<Record<FollowTransitionAction, RelationshipState>>
> = {
  SELF: {},
  NONE: {
    FOLLOW: 'FOLLOWING',
    REQUEST: 'REQUESTED',
  },
  FOLLOWS_YOU: {
    FOLLOW: 'FOLLOWING',
    REQUEST: 'REQUESTED',
  },
  REQUESTED: {
    CANCEL_REQUEST: 'NONE',
    REJECT: 'NONE',
    ACCEPT: 'FOLLOWING',
  },
  FOLLOWING: {
    UNFOLLOW: 'NONE',
  },
};

/**
 * Declarative mapping from API RelationshipState to card / profile CTA presentation.
 */
export const FOLLOW_ACTION_MAP: Record<RelationshipState, FollowActionDescriptor> = {
  NONE: {
    label: 'Follow',
    hoverLabel: 'Follow',
    variant: 'primary',
    nextAction: 'FOLLOW',
    hidden: false,
  },
  FOLLOWS_YOU: {
    label: 'Follow Back',
    hoverLabel: 'Follow Back',
    variant: 'primary',
    nextAction: 'FOLLOW',
    hidden: false,
  },
  REQUESTED: {
    label: 'Requested',
    hoverLabel: 'Cancel Request',
    variant: 'muted',
    nextAction: 'CANCEL_REQUEST',
    hidden: false,
  },
  FOLLOWING: {
    label: 'Following',
    hoverLabel: 'Unfollow',
    variant: 'outline',
    nextAction: 'UNFOLLOW',
    hidden: false,
  },
  SELF: {
    label: null,
    hoverLabel: null,
    variant: 'none',
    nextAction: null,
    hidden: true,
  },
};

export class InvalidFollowTransitionError extends Error {
  constructor(
    public readonly fromState: RelationshipState,
    public readonly action: FollowTransitionAction,
  ) {
    super(`Invalid follow transition from ${fromState} via ${action}`);
    this.name = 'InvalidFollowTransitionError';
  }
}

export class FollowStateMachine {
  public static canTransition(from: RelationshipState, action: FollowTransitionAction): boolean {
    return Boolean(RELATIONSHIP_TRANSITIONS[from]?.[action]);
  }

  public static transition(
    from: RelationshipState,
    action: FollowTransitionAction,
  ): RelationshipState {
    const next = RELATIONSHIP_TRANSITIONS[from]?.[action];
    if (!next) {
      throw new InvalidFollowTransitionError(from, action);
    }
    return next;
  }

  public static describeAction(state?: RelationshipState | null): FollowActionDescriptor {
    return FOLLOW_ACTION_MAP[state ?? 'NONE'] ?? FOLLOW_ACTION_MAP.NONE;
  }
}

/**
 * Resolves the exact RelationshipState from a viewer's perspective given outgoing and incoming
 * edge statuses in a single deterministic function.
 */
export function computePairRelationshipState(params: {
  viewerId: string;
  targetId: string;
  outgoingStatus?: FollowEdgeStatus | null | undefined;
  incomingStatus?: FollowEdgeStatus | null | undefined;
}): RelationshipState {
  if (params.viewerId === params.targetId) {
    return 'SELF';
  }
  if (params.outgoingStatus === 'ACCEPTED') {
    return 'FOLLOWING';
  }
  if (params.outgoingStatus === 'PENDING') {
    return 'REQUESTED';
  }
  if (params.incomingStatus === 'ACCEPTED') {
    return 'FOLLOWS_YOU';
  }
  return 'NONE';
}

import type {
  CommunityAuthorSummary,
  CommunityCommentItem,
  CommunityEventItem,
  CommunityItem,
  CommunityPostItem,
  CommunityPostType,
  ModuleDProfileCard,
} from '@creatorconnect/contracts';

export type UiCommunityPostType = 'DISCUSSION' | 'QUESTION' | 'OPPORTUNITY' | 'EVENT' | 'INTRO';

export type EventRsvpGuestChoice = 'just_me' | '+1' | '+2';

export interface EventRsvpState {
  eventId: string;
  isGoing: boolean;
  guestChoice: EventRsvpGuestChoice;
  guestCount: number;
  dietaryNote: string;
  reminderEnabled: boolean;
}

export interface CityHub {
  id?: string | undefined;
  city: string;
  slug: string;
  name: string;
  membersCount: number;
  isPrimary: boolean;
  isFollowing: boolean;
  isVerifiedOfficial?: boolean | undefined;
  description?: string | undefined;
}

export type ModerationAction = 'HIDE' | 'WARN' | 'DISMISS' | 'RESTORE';

export type CommunityDialogId =
  | 'DLG-67'
  | 'DLG-68'
  | 'DLG-69'
  | 'DLG-70'
  | 'DLG-71'
  | 'DLG-72'
  | 'DLG-73'
  | 'DLG-74'
  | 'DLG-75'
  | 'DLG-A7';

export interface RadarNode {
  id: string;
  userId: string;
  name: string;
  initials: string;
  role: string;
  city: string;
  avatarUrl?: string | undefined;
  isOnline: boolean;
  isVerified: boolean;
  x: number;
  y: number;
  ring: 'inner' | 'outer';
  pastelBg: string;
  distanceKm?: number | undefined;
  isCityApproximate: boolean;
}

export type CommunityScope = 'NATIONAL' | 'LOCAL';

export type CommunityAuthorBadge = 'OWNER' | 'ADMIN' | 'MODERATOR';

export interface CommunityLeaderSummary {
  id: string;
  name: string;
  avatarUrl?: string | null | undefined;
  badgeLabel?: string | undefined;
  role?: string | undefined;
}

export type CommunityPost = CommunityPostItem & {
  uiType: UiCommunityPostType;
  ruleBroken?: string | undefined;
  authorBadge?: CommunityAuthorBadge | null | undefined;
};

export type CommunityReply = CommunityCommentItem & {
  authorBadge?: CommunityAuthorBadge | null | undefined;
};

export type CommunityEvent = CommunityEventItem;

export type ManagedCommunity = CommunityItem & {
  scope?: CommunityScope | undefined;
  owner?: CommunityLeaderSummary | null | undefined;
  admins?: CommunityLeaderSummary[] | undefined;
  eligibleToJoin?: boolean | undefined;
  ineligibilityReason?: string | null | undefined;
};

export type CollabProfileCard = ModuleDProfileCard & {
  distanceKm?: number | undefined;
};

export type CommunityAuthor = CommunityAuthorSummary;

export type ApiCommunityPostType = CommunityPostType;

export interface CommunityModeratorEntry {
  id: string;
  name: string;
  handle: string;
  roleLabel: 'HUB_CURATOR' | 'CITY_MODERATOR' | 'SUPER_ADMIN';
  city: string;
}

export interface HubQuotaSummary {
  used: number;
  max: number;
  remaining: number;
  isFull: boolean;
  percent: number;
}

export interface BrandPromoQuotaSummary {
  used: number;
  limit: number;
  remaining: number;
  isExhausted: boolean;
}

import { type PrismaClient, getPrismaClient } from '@creatorconnect/database';
import { CommunityCoreRepository } from './community.core.repository.js';
import {
  CommunityFeedRepository,
  type ListCommentsOptions,
  type ListPostsOptions,
} from './community.feed.repository.js';
import {
  CommunityEventsRepository,
  type ListEventsOptions,
} from './community.events.repository.js';

export type { ListPostsOptions, ListEventsOptions, ListCommentsOptions };

/**
 * Unified repository facade composing focused core, feed, and events repositories.
 */
export class CommunityRepository {
  public readonly core: CommunityCoreRepository;
  public readonly feed: CommunityFeedRepository;
  public readonly events: CommunityEventsRepository;

  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {
    this.core = new CommunityCoreRepository(this.prisma);
    this.feed = new CommunityFeedRepository(this.prisma);
    this.events = new CommunityEventsRepository(this.prisma);
  }

  public getPrisma(): PrismaClient {
    return this.prisma;
  }

  // Legacy facade delegations
  public listPosts = (options: ListPostsOptions) => this.feed.listPosts(options);
  public getPostById = (id: string, currentUserId?: string, includeHidden = false) =>
    this.feed.getPostById(id, currentUserId, includeHidden);
  public createPost = (data: Parameters<CommunityFeedRepository['createPost']>[0]) =>
    this.feed.createPost(data);
  public applaudPost = (postId: string, userId: string) => this.feed.applaudPost(postId, userId);
  public createComment = (
    postId: string,
    authorId: string,
    content: string,
    parentCommentId?: string,
  ) => this.feed.createComment(postId, authorId, content, parentCommentId);
  public listComments = (postId: string, options: ListCommentsOptions) =>
    this.feed.listComments(postId, options);
  public listEvents = (options: ListEventsOptions) => this.events.listEvents(options);
  public getEventById = (id: string, currentUserId?: string) =>
    this.events.getEventById(id, currentUserId);
  public createEvent = (data: Parameters<CommunityEventsRepository['createEvent']>[0]) =>
    this.events.createEvent(data);
  public rsvpEvent = (
    eventId: string,
    userId: string,
    targetStatus?: Parameters<CommunityEventsRepository['rsvpEvent']>[2],
    options?: { isPlatformAdmin?: boolean },
  ) => this.events.rsvpEvent(eventId, userId, targetStatus, options);
  public followHub = (userId: string, city: string) => this.core.followHub(userId, city);
  public unfollowHub = (userId: string, city: string) => this.core.unfollowHub(userId, city);
  public getUserFollowedHubs = (userId: string) => this.core.getUserFollowedHubs(userId);
  public moderatePost = (
    postId: string,
    moderatorId: string,
    action: 'HIDE' | 'UNHIDE' | 'DELETE',
    reason: string,
  ) => this.feed.moderatePost(postId, moderatorId, action, reason);
}

export const communityRepository = new CommunityRepository();

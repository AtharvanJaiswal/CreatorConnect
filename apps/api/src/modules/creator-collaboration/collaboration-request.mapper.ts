import type {
  CollabAuthorSummary,
  CollabInterestAttachmentSummary,
  CollabInterestResponse,
  CollabInterestStatus,
  CollabMediaSummary,
  CollabRequestResponse,
  CollabRequestStatus,
  CollabViewerState,
  CollabWorkMode,
} from '@creatorconnect/contracts';
import { resolveEffectiveRequestStatus } from './collaboration-request.policy.js';

export interface SignedUrlMapEntry {
  downloadUrl: string | null;
  thumbnailUrl: string | null;
  previewUrl: string | null;
  expiresInSeconds: number | null;
}

export type SignedUrlMap = ReadonlyMap<string, SignedUrlMapEntry>;

export interface UserSummarySource {
  id: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  userRoles?: Array<{ role: { name: string } }> | undefined;
  creatorProfile?:
    | {
        isVerified: boolean;
        locationCity: string | null;
        locationCountry: string | null;
        deletedAt: Date | null;
      }
    | null
    | undefined;
  professionalProfile?:
    | {
        locationCity: string | null;
        locationCountry: string | null;
        deletedAt: Date | null;
      }
    | null
    | undefined;
}

export interface RequestRelationSource {
  id: string;
  authorUserId: string;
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
  closedAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  author: UserSummarySource;
  category: { id: string; slug: string; name: string } | null;
  skills: Array<{ skill: { id: string; slug: string; name: string } }>;
  roles: Array<{
    id: string;
    roleTitle: string;
    description: string | null;
    requiredCount: number;
    selectedCount: number;
    displayOrder: number;
  }>;
  media: Array<{
    id: string;
    mediaAssetId: string;
    displayOrder: number;
    mediaAsset: {
      id: string;
      mediaType: string;
      mimeType: string;
      originalName: string;
      status: string;
    };
  }>;
  _count?: { interests?: number } | undefined;
}

export interface InterestRelationSource {
  id: string;
  requestId: string;
  roleRequirementId: string;
  responderUserId: string;
  pitch: string;
  portfolioLinks: string[];
  attachmentIds: string[];
  status: CollabInterestStatus;
  authorDecisionNote: string | null;
  selectedAt: Date | null;
  declinedAt: Date | null;
  withdrawnAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  roleRequirement: { id: string; roleTitle: string };
  responder: UserSummarySource;
  request?: {
    id: string;
    title: string;
    status: CollabRequestStatus;
    responseDeadline: Date | null;
    workMode: CollabWorkMode;
    authorUserId: string;
  };
}

export function mapCollabAuthorSummary(user: UserSummarySource): CollabAuthorSummary {
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'CreatorConnect User';
  const roles = (user.userRoles || []).map((r) => r.role.name);
  const cp = user.creatorProfile && !user.creatorProfile.deletedAt ? user.creatorProfile : null;
  const pp =
    user.professionalProfile && !user.professionalProfile.deletedAt
      ? user.professionalProfile
      : null;

  return {
    userId: user.id,
    displayName,
    avatarUrl: user.avatarUrl ?? null,
    roles,
    isVerified: Boolean(cp?.isVerified),
    city: cp?.locationCity ?? pp?.locationCity ?? null,
    countryCode: cp?.locationCountry ?? pp?.locationCountry ?? null,
  };
}

export function mapCollabRequestResponse(
  record: RequestRelationSource,
  options?: {
    signedUrls?: SignedUrlMap | undefined;
    viewerState?: CollabViewerState | undefined;
  },
): CollabRequestResponse {
  const signedUrls = options?.signedUrls;
  const effectiveStatus = resolveEffectiveRequestStatus(record.status, record.responseDeadline);

  const media: CollabMediaSummary[] = record.media
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .filter((m) => m.mediaAsset.status === 'ACTIVE')
    .map((m) => {
      const signed = signedUrls?.get(m.mediaAssetId);
      return {
        id: m.id,
        mediaAssetId: m.mediaAssetId,
        mediaType: m.mediaAsset.mediaType,
        mimeType: m.mediaAsset.mimeType,
        originalName: m.mediaAsset.originalName,
        downloadUrl: signed?.downloadUrl ?? null,
        thumbnailUrl: signed?.thumbnailUrl ?? null,
        previewUrl: signed?.previewUrl ?? null,
        expiresInSeconds: signed?.expiresInSeconds ?? null,
        displayOrder: m.displayOrder,
      };
    });

  return {
    id: record.id,
    authorUserId: record.authorUserId,
    author: mapCollabAuthorSummary(record.author),
    category: record.category
      ? {
          id: record.category.id,
          slug: record.category.slug,
          name: record.category.name,
        }
      : null,
    title: record.title,
    summary: record.summary,
    collaborationGoal: record.collaborationGoal,
    deliverableSummary: record.deliverableSummary ?? null,
    workMode: record.workMode,
    countryCode: record.countryCode ?? null,
    city: record.city ?? null,
    timezone: record.timezone ?? null,
    vibeTags: record.vibeTags ?? [],
    skills: record.skills.map((s) => ({
      id: s.skill.id,
      slug: s.skill.slug,
      name: s.skill.name,
    })),
    roles: record.roles
      .slice()
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((r) => ({
        id: r.id,
        roleTitle: r.roleTitle,
        description: r.description ?? null,
        requiredCount: r.requiredCount,
        selectedCount: r.selectedCount,
        openSlots: Math.max(0, r.requiredCount - r.selectedCount),
        displayOrder: r.displayOrder,
      })),
    media,
    status: effectiveStatus,
    responseDeadline: record.responseDeadline ? record.responseDeadline.toISOString() : null,
    publishedAt: record.publishedAt ? record.publishedAt.toISOString() : null,
    closedAt: record.closedAt ? record.closedAt.toISOString() : null,
    cancelledAt: record.cancelledAt ? record.cancelledAt.toISOString() : null,
    cancellationReason: record.cancellationReason ?? null,
    interestCount: record._count?.interests ?? 0,
    version: record.version,
    ...(options?.viewerState ? { viewerState: options.viewerState } : {}),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function mapCollabInterestResponse(
  record: InterestRelationSource,
  options?: {
    attachments?: CollabInterestAttachmentSummary[] | undefined;
    conversationId?: string | null | undefined;
  },
): CollabInterestResponse {
  return {
    id: record.id,
    requestId: record.requestId,
    roleRequirementId: record.roleRequirementId,
    roleTitle: record.roleRequirement.roleTitle,
    responderUserId: record.responderUserId,
    responder: mapCollabAuthorSummary(record.responder),
    pitch: record.pitch,
    portfolioLinks: record.portfolioLinks ?? [],
    attachments: options?.attachments ?? [],
    status: record.status,
    authorDecisionNote: record.authorDecisionNote ?? null,
    ...(options?.conversationId !== undefined ? { conversationId: options.conversationId } : {}),
    selectedAt: record.selectedAt ? record.selectedAt.toISOString() : null,
    declinedAt: record.declinedAt ? record.declinedAt.toISOString() : null,
    withdrawnAt: record.withdrawnAt ? record.withdrawnAt.toISOString() : null,
    version: record.version,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    ...(record.request
      ? {
          requestSummary: {
            id: record.request.id,
            title: record.request.title,
            status: resolveEffectiveRequestStatus(
              record.request.status,
              record.request.responseDeadline,
            ),
            workMode: record.request.workMode,
            authorUserId: record.request.authorUserId,
          },
        }
      : {}),
  };
}

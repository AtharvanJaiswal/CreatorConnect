import type { MediaType, ProfileVisibility } from '@creatorconnect/contracts';

export type PortfolioFilterId = 'ALL' | 'DRIVE' | 'VIDEO' | 'IMAGE';

export interface PortfolioTypeFilterConfig {
  id: PortfolioFilterId;
  label: string;
  icon: string;
}

export const PORTFOLIO_TYPE_FILTERS: readonly PortfolioTypeFilterConfig[] = [
  { id: 'ALL', label: 'All', icon: '' },
  { id: 'DRIVE', label: 'Drive', icon: '📁' },
  { id: 'VIDEO', label: 'Reels', icon: '🎞' },
  { id: 'IMAGE', label: 'Images', icon: '📸' },
] as const;

export type CloudProviderId = 'GOOGLE_DRIVE' | 'DROPBOX' | 'ONEDRIVE';

export interface CloudProviderConfig {
  id: CloudProviderId;
  name: string;
  shortLabel: string;
  hostnames: readonly string[];
  badgeColorClass: string;
  placeholderUrl: string;
}

export const CLOUD_PROVIDERS: readonly CloudProviderConfig[] = [
  {
    id: 'GOOGLE_DRIVE',
    name: 'Google Drive',
    shortLabel: 'Google Drive',
    hostnames: ['drive.google.com', 'docs.google.com'],
    badgeColorClass: 'bg-[#4285F4] text-white',
    placeholderUrl: 'https://drive.google.com/drive/folders/1abc...',
  },
  {
    id: 'DROPBOX',
    name: 'Dropbox',
    shortLabel: 'Dropbox',
    hostnames: ['www.dropbox.com', 'dropbox.com'],
    badgeColorClass: 'bg-[#0061FF] text-white',
    placeholderUrl: 'https://www.dropbox.com/sh/...',
  },
  {
    id: 'ONEDRIVE',
    name: 'OneDrive',
    shortLabel: 'OneDrive',
    hostnames: ['1drv.ms', 'onedrive.live.com'],
    badgeColorClass: 'bg-[#0364B8] text-white',
    placeholderUrl: 'https://1drv.ms/f/...',
  },
] as const;

export interface VisibilityOptionConfig {
  value: ProfileVisibility;
  label: string;
  description: string;
  badgeClass: string;
}

export const VISIBILITY_OPTIONS: readonly VisibilityOptionConfig[] = [
  {
    value: 'PUBLIC',
    label: 'Public',
    description: 'Visible on your public showcase & brand discovery.',
    badgeClass: 'bg-[#E7F6EE] text-[#2E9E6B]',
  },
  {
    value: 'UNLISTED',
    label: 'Unlisted',
    description: 'Accessible only when you share the direct viewer link.',
    badgeClass: 'bg-[#F2ECE1] text-[#6F675E]',
  },
  {
    value: 'PRIVATE',
    label: 'Private',
    description: 'Visible only to you inside your portfolio workspace.',
    badgeClass: 'bg-[#FDECEB] text-[#D8483C]',
  },
] as const;

export interface MediaCategoryConfig {
  id: MediaType;
  label: string;
  shortBadge: string;
  acceptAttr: string;
  maxBytes: number;
  limitLabel: string;
}

/**
 * Limits aligned with @creatorconnect/utils MEDIA_TYPE_MAX_BYTES and
 * MEDIA_PURPOSE_POLICY_REGISTRY.PORTFOLIO_IMAGE.
 */
export const MEDIA_CATEGORIES: readonly MediaCategoryConfig[] = [
  {
    id: 'VIDEO',
    label: '🎞 Reel / Video',
    shortBadge: '🎞 Reel',
    acceptAttr: 'video/mp4,video/quicktime',
    maxBytes: 500 * 1024 * 1024,
    limitLabel: 'MP4/MOV up to 500 MB',
  },
  {
    id: 'IMAGE',
    label: '📸 Photo Series',
    shortBadge: '📸 Photo',
    acceptAttr: 'image/jpeg,image/png,image/webp',
    maxBytes: 25 * 1024 * 1024,
    limitLabel: 'JPG/PNG/WebP up to 25 MB',
  },
  {
    id: 'AUDIO',
    label: '🎙 Audio / Podcast',
    shortBadge: '🎙 Audio',
    acceptAttr: 'audio/mpeg,audio/wav,audio/aac,audio/ogg,audio/mp4',
    maxBytes: 50 * 1024 * 1024,
    limitLabel: 'MP3/WAV/AAC/M4A up to 50 MB',
  },
  {
    id: 'DOCUMENT',
    label: '📄 PDF Deck',
    shortBadge: '📄 PDF',
    acceptAttr: 'application/pdf',
    maxBytes: 25 * 1024 * 1024,
    limitLabel: 'PDF up to 25 MB',
  },
] as const;

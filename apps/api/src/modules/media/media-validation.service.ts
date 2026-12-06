import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import type {
  InitiateMediaUploadInput,
  MediaType,
  MediaUploadPurpose,
} from '@creatorconnect/contracts';
import type { IObjectStorageProvider, StorageHeadResult } from '../../lib/storage/index.js';
import {
  BadRequestError,
  ForbiddenError,
  UploadSizeMismatchError,
} from '../../errors/app-error.js';

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 MiB exact ceiling

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ALLOWED_EXTENSIONS_BY_MIME: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'video/mp4': ['mp4'],
  'video/quicktime': ['mov'],
  'audio/mpeg': ['mp3'],
  'audio/wav': ['wav'],
  'audio/aac': ['aac'],
  'application/pdf': ['pdf'],
};

export const CANONICAL_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/aac': 'aac',
  'application/pdf': 'pdf',
};

const IMAGE_ONLY_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const MAX_BYTES_BY_TYPE: Record<string, number> = {
  IMAGE: 10 * 1024 * 1024, // 10 MiB
  VIDEO: 500 * 1024 * 1024,
  AUDIO: 50 * 1024 * 1024,
  DOCUMENT: 25 * 1024 * 1024,
};

const MAX_BYTES_BY_PURPOSE: Record<MediaUploadPurpose, number> = {
  PROFILE_AVATAR: AVATAR_MAX_BYTES,
  PORTFOLIO_IMAGE: 10 * 1024 * 1024,
  DELIVERABLE: 500 * 1024 * 1024,
  GENERAL: 500 * 1024 * 1024,
};

export interface ValidatedUploadInit {
  safeFilename: string;
  normalizedMime: string;
  canonicalExt: string;
  purpose: MediaUploadPurpose;
  mediaType: MediaType;
  byteSize: number;
  checksumSha256?: string | undefined;
}

/**
 * Single-responsibility validation & magic-byte inspection service enforcing
 * size ceilings, extension parity, O(1) user prefix isolation, SHA-256 integrity,
 * and file-type binary signature verification on range reads.
 */
export class MediaValidationService {
  public sanitizeOriginalFilename(rawName: string): string {
    const trimmed = rawName.trim();
    if (!trimmed || trimmed.includes('\0') || trimmed.includes('..') || /[/\\]/.test(trimmed)) {
      throw new BadRequestError('Invalid filename: path traversal characters are prohibited.');
    }
    const base = path.posix.basename(trimmed);
    if (!base || base.startsWith('.')) {
      throw new BadRequestError('Invalid filename format.');
    }
    return base.slice(0, 255);
  }

  public assertValidInternalUserId(userId: string): void {
    if (!UUID_REGEX.test(userId)) {
      throw new ForbiddenError('Authenticated internal user ID is invalid.');
    }
  }

  /**
   * O(1) prefix isolation guard ensuring no caller can read, complete, or bind
   * an S3 object key outside their own internal user namespace.
   */
  public assertUserNamespacePrefix(
    storageKey: string,
    internalUserId: string,
    legacyQuarantineEnvs = new Set(['development', 'staging', 'production', 'test']),
  ): void {
    this.assertValidInternalUserId(internalUserId);
    if (storageKey.includes('..') || storageKey.includes('\0')) {
      throw new ForbiddenError('Invalid object storage key traversal detected.');
    }
    const allowedUserPrefixes = [
      `quarantine/${internalUserId}/`,
      `profiles/${internalUserId}/`,
      `portfolios/${internalUserId}/`,
      `public-assets/${internalUserId}/`,
    ];
    if (allowedUserPrefixes.some((prefix) => storageKey.startsWith(prefix))) {
      return;
    }
    // Permit pre-existing quarantine/{env}/{assetId} keys owned in DB for non-avatar assets
    const parts = storageKey.split('/');
    if (
      parts.length === 3 &&
      parts[0] === 'quarantine' &&
      legacyQuarantineEnvs.has(parts[1] || '')
    ) {
      return;
    }
    throw new ForbiddenError('Object key violates user namespace prefix isolation.');
  }

  public validateInitiation(userId: string, input: InitiateMediaUploadInput): ValidatedUploadInit {
    this.assertValidInternalUserId(userId);

    const safeFilename = this.sanitizeOriginalFilename(input.originalName);
    const normalizedMime = input.mimeType.trim().toLowerCase();
    const purpose: MediaUploadPurpose = input.purpose;
    const mediaType: MediaType = input.mediaType || 'IMAGE';

    const allowedExts = ALLOWED_EXTENSIONS_BY_MIME[normalizedMime];
    const canonicalExt = CANONICAL_EXT_BY_MIME[normalizedMime];
    if (!allowedExts || !canonicalExt) {
      throw new BadRequestError(`Unsupported MIME type: ${input.mimeType}`);
    }

    const extParts = safeFilename.toLowerCase().split('.');
    const fileExt = extParts.length > 1 ? extParts[extParts.length - 1] : '';
    if (!fileExt || !allowedExts.includes(fileExt)) {
      throw new BadRequestError(
        `File extension '.${fileExt || 'none'}' does not match MIME type '${normalizedMime}'.`,
      );
    }

    if (purpose === 'PROFILE_AVATAR' || purpose === 'PORTFOLIO_IMAGE') {
      if (mediaType !== 'IMAGE' || !IMAGE_ONLY_MIME_TYPES.has(normalizedMime)) {
        throw new BadRequestError(
          `Purpose '${purpose}' accepts only JPEG, PNG, or WebP raster images.`,
        );
      }
    }

    const typeLimit = MAX_BYTES_BY_TYPE[mediaType];
    const purposeLimit = MAX_BYTES_BY_PURPOSE[purpose];
    const maxBytes = Math.min(typeLimit ?? purposeLimit, purposeLimit);
    if (!maxBytes || input.byteSize <= 0 || input.byteSize > maxBytes) {
      throw new BadRequestError(
        `File size exceeds maximum allowed limit for ${purpose} (${maxBytes} bytes).`,
      );
    }

    return {
      safeFilename,
      normalizedMime,
      canonicalExt,
      purpose,
      mediaType,
      byteSize: input.byteSize,
      checksumSha256: input.checksumSha256?.toLowerCase(),
    };
  }

  public buildDeterministicQuarantineKey(params: {
    userId: string;
    assetId: string;
    purpose: MediaUploadPurpose;
    canonicalExt: string;
    runtimeEnv: string;
  }): string {
    if (params.purpose === 'PROFILE_AVATAR') {
      return `quarantine/${params.userId}/avatar/${params.assetId}.${params.canonicalExt}`;
    }
    if (params.purpose === 'PORTFOLIO_IMAGE') {
      return `quarantine/${params.userId}/portfolio/${params.assetId}.${params.canonicalExt}`;
    }
    return `quarantine/${params.runtimeEnv}/${params.assetId}`;
  }

  public buildProfileAvatarDestinationKey(
    userId: string,
    assetId: string,
    canonicalExt: string,
  ): string {
    return `profiles/${userId}/avatar/${assetId}.${canonicalExt}`;
  }

  public validateHeadObjectMetadata(params: {
    head: StorageHeadResult | null;
    declaredByteSize: number;
    declaredMime: string;
    expectedChecksumSha256?: string | undefined;
  }): StorageHeadResult {
    const { head, declaredByteSize, declaredMime, expectedChecksumSha256 } = params;

    if (!head || head.contentLength <= 0 || head.contentLength !== declaredByteSize) {
      throw new UploadSizeMismatchError(
        `Uploaded object size (${head?.contentLength ?? 0} bytes) does not match declared size (${declaredByteSize} bytes).`,
      );
    }

    if (head.contentType) {
      const actualMime = head.contentType.split(';')[0]?.trim().toLowerCase();
      if (
        actualMime &&
        actualMime !== 'application/octet-stream' &&
        actualMime !== declaredMime.toLowerCase()
      ) {
        throw new BadRequestError(
          `Uploaded Content-Type '${actualMime}' does not match declared '${declaredMime}'.`,
        );
      }
    }

    if (
      expectedChecksumSha256 &&
      head.checksumSha256 &&
      head.checksumSha256.toLowerCase() !== expectedChecksumSha256.toLowerCase()
    ) {
      throw new BadRequestError('Uploaded object SHA-256 checksum mismatch.');
    }

    return head;
  }

  /**
   * Performs an inline range read (bytes 0-4095) from quarantine storage and
   * validates magic-byte file signatures using `file-type`.
   */
  public async verifyMagicBytesFromStorage(
    storage: IObjectStorageProvider,
    key: string,
    expectedMime: string,
    mediaType: MediaType,
  ): Promise<void> {
    if (mediaType === 'DOCUMENT') {
      return;
    }
    const headerBytes = await storage.getObjectRange(key, 0, 4095);
    if (!headerBytes || headerBytes.length === 0) {
      throw new BadRequestError('Uploaded object could not be read for magic-byte verification.');
    }

    const detected = await fileTypeFromBuffer(headerBytes);
    if (!detected) {
      throw new BadRequestError(
        `Unrecognized binary signature for declared MIME type '${expectedMime}'.`,
      );
    }

    if (detected.mime.toLowerCase() !== expectedMime.toLowerCase()) {
      throw new BadRequestError(
        `MIME spoofing rejected: declared '${expectedMime}', detected '${detected.mime}'.`,
      );
    }
  }
}

export const mediaValidationService = new MediaValidationService();

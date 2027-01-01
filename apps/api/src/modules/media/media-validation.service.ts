import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import type {
  InitiateMediaUploadInput,
  MediaType,
  MediaUploadPurpose,
} from '@creatorconnect/contracts';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  buildQuarantineObjectKey,
  DIRECT_UPLOAD_UNSUPPORTED_MESSAGE,
  isValidPlainTextBuffer,
  MEDIA_TYPE_MAX_BYTES,
  MIME_POLICY_REGISTRY,
  RAW_IMAGE_MAX_BYTES,
  resolveMediaPurposePolicy,
  resolveMimePolicy,
} from '@creatorconnect/utils';
import type { IObjectStorageProvider, StorageHeadResult } from '../../lib/storage/index.js';
import {
  BadRequestError,
  ForbiddenError,
  UploadSizeMismatchError,
} from '../../errors/app-error.js';

export const AVATAR_MAX_BYTES = RAW_IMAGE_MAX_BYTES; // 25 MiB raw upload ceiling prior to worker compression

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ALLOWED_EXTENSIONS_BY_MIME: Record<string, readonly string[]> = Object.fromEntries(
  Object.entries(MIME_POLICY_REGISTRY).map(([mime, policy]) => [mime, policy.extensions]),
);

export const CANONICAL_EXT_BY_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_POLICY_REGISTRY).map(([mime, policy]) => [mime, policy.canonicalExt]),
);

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
      `chat/${internalUserId}/`,
      `collab/${internalUserId}/`,
      `community/${internalUserId}/`,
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
    const declaredMediaType = input.mediaType as string | undefined;
    const isAllowedMime = ALLOWED_UPLOAD_MIME_TYPES.includes(
      normalizedMime as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number],
    );
    if (
      normalizedMime.startsWith('video/') ||
      normalizedMime.startsWith('audio/') ||
      declaredMediaType === 'VIDEO' ||
      declaredMediaType === 'AUDIO' ||
      !isAllowedMime
    ) {
      throw new BadRequestError(DIRECT_UPLOAD_UNSUPPORTED_MESSAGE);
    }

    const mimePolicy = resolveMimePolicy(normalizedMime);
    if (!mimePolicy) {
      throw new BadRequestError(DIRECT_UPLOAD_UNSUPPORTED_MESSAGE);
    }

    const mediaType: MediaType = input.mediaType || mimePolicy.mediaType;
    if (mediaType !== mimePolicy.mediaType) {
      throw new BadRequestError(
        `Declared mediaType '${mediaType}' does not match MIME type '${normalizedMime}'.`,
      );
    }

    const extParts = safeFilename.toLowerCase().split('.');
    const fileExt = extParts.length > 1 ? extParts[extParts.length - 1] : '';
    if (!fileExt || !mimePolicy.extensions.includes(fileExt)) {
      throw new BadRequestError(
        `File extension '.${fileExt || 'none'}' does not match MIME type '${normalizedMime}'.`,
      );
    }

    const purposePolicy = resolveMediaPurposePolicy(purpose);
    if (!purposePolicy.allowedMediaTypes.includes(mediaType)) {
      throw new BadRequestError(
        `Purpose '${purpose}' does not accept '${mediaType}' assets (allowed: ${purposePolicy.allowedMediaTypes.join(', ')}).`,
      );
    }
    if (
      purposePolicy.allowedMimeTypes &&
      !purposePolicy.allowedMimeTypes.includes(normalizedMime)
    ) {
      throw new BadRequestError(
        `Purpose '${purpose}' only supports MIME types: ${purposePolicy.allowedMimeTypes.join(', ')}.`,
      );
    }

    const typeLimit = MEDIA_TYPE_MAX_BYTES[mediaType];
    const maxBytes =
      purposePolicy.maxBytesOverride !== undefined
        ? Math.min(typeLimit, purposePolicy.maxBytesOverride)
        : typeLimit;
    if (!maxBytes || input.byteSize <= 0 || input.byteSize > maxBytes) {
      throw new BadRequestError(
        `File size exceeds maximum allowed limit for ${purpose} (${maxBytes} bytes).`,
      );
    }

    return {
      safeFilename,
      normalizedMime,
      canonicalExt: mimePolicy.canonicalExt,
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
    return buildQuarantineObjectKey(params);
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
    const headerBytes = await storage.getObjectRange(key, 0, 4095);
    if (!headerBytes || headerBytes.length === 0) {
      throw new BadRequestError('Uploaded object could not be read for magic-byte verification.');
    }

    const normalizedExpected = expectedMime.trim().toLowerCase();
    const mimePolicy = resolveMimePolicy(normalizedExpected);
    const detected = await fileTypeFromBuffer(headerBytes);

    if (mediaType === 'DOCUMENT' && normalizedExpected === 'application/pdf') {
      const hasPdfHeader = headerBytes.subarray(0, 1024).toString('latin1').includes('%PDF-');
      if (detected?.mime?.toLowerCase() === 'application/pdf' || (!detected && hasPdfHeader)) {
        return;
      }
      throw new BadRequestError(
        `MIME spoofing rejected: declared '${expectedMime}', detected '${detected?.mime || 'invalid PDF header'}'.`,
      );
    }

    if (mediaType === 'DOCUMENT' && normalizedExpected === 'text/plain') {
      if (!detected && isValidPlainTextBuffer(headerBytes)) {
        return;
      }
      throw new BadRequestError(
        `MIME spoofing rejected: declared '${expectedMime}', detected '${detected?.mime || 'binary or invalid plain text content'}'.`,
      );
    }

    if (!detected) {
      throw new BadRequestError(
        `Unrecognized binary signature for declared MIME type '${expectedMime}'.`,
      );
    }

    const allowedMagicMimes = mimePolicy?.magicByteMimes || [normalizedExpected];
    if (!allowedMagicMimes.includes(detected.mime.toLowerCase())) {
      throw new BadRequestError(
        `MIME spoofing rejected: declared '${expectedMime}', detected '${detected.mime}'.`,
      );
    }
  }
}

export const mediaValidationService = new MediaValidationService();

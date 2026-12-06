import type {
  IObjectStorageProvider,
  SignedDownloadTarget,
  SignedUploadTarget,
} from './object-storage.interface.js';

export const PRESIGNED_PUT_TTL_SECONDS = 300;
export const PRESIGNED_READ_TTL_SECONDS = 900;
export const CLIENT_READ_CACHE_SECONDS = PRESIGNED_READ_TTL_SECONDS - 60; // 840s cache buffer

/**
 * Single-responsibility presigned URL generator managing PUT upload expiry (300s),
 * signed header derivation, and GET read expiry (T_read = 900s, T_cache = 840s).
 */
export class PresignedUrlService {
  constructor(private readonly getStorage: () => IObjectStorageProvider) {}

  async createPresignedPut(params: {
    key: string;
    mimeType: string;
    byteSize: number;
    checksumSha256?: string | undefined;
    expiresInSeconds?: number;
  }): Promise<SignedUploadTarget> {
    const ttl = params.expiresInSeconds ?? PRESIGNED_PUT_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + ttl * 1000);
    const storage = this.getStorage();

    const uploadUrl = await storage.generateUploadUrl(
      params.key,
      params.mimeType,
      params.byteSize,
      ttl,
      params.checksumSha256,
    );

    const requiredHeaders: Record<string, string> = {
      'Content-Type': params.mimeType,
    };

    if (params.checksumSha256) {
      try {
        const parsedUrl = new URL(uploadUrl);
        const signedHeaders = (parsedUrl.searchParams.get('X-Amz-SignedHeaders') || '')
          .split(';')
          .map((h) => h.trim().toLowerCase());
        if (signedHeaders.includes('x-amz-checksum-sha256')) {
          requiredHeaders['x-amz-checksum-sha256'] = Buffer.from(
            params.checksumSha256,
            'hex',
          ).toString('base64');
        }
      } catch {
        // Non-URL mock target
      }
    }

    return {
      uploadUrl,
      requiredHeaders,
      expiresAt,
      expiresInSeconds: ttl,
    };
  }

  async createPresignedRead(
    key: string,
    isPrivate = true,
    expiresInSeconds = PRESIGNED_READ_TTL_SECONDS,
  ): Promise<SignedDownloadTarget> {
    const storage = this.getStorage();
    const url = await storage.getDownloadUrl(key, expiresInSeconds, isPrivate);
    return {
      url,
      expiresInSeconds,
      cacheTtlSeconds: Math.max(0, expiresInSeconds - 60),
    };
  }
}

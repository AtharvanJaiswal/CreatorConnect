import {
  buildAwsS3ClientConfig,
  CLIENT_READ_CACHE_SECONDS,
  PRESIGNED_PUT_TTL_SECONDS,
  PRESIGNED_READ_TTL_SECONDS,
  PresignedUrlService,
  S3StorageAdapter,
  withFullJitterBackoff,
  type BackoffOptions,
  type IObjectStorageProvider,
  type SignedDownloadTarget,
  type SignedUploadTarget,
  type S3StorageProviderOptions,
  type StorageHeadResult,
  type StorageProviderName,
} from '../../lib/storage/index.js';

export type {
  BackoffOptions,
  IObjectStorageProvider,
  S3StorageProviderOptions,
  SignedDownloadTarget,
  SignedUploadTarget,
  StorageHeadResult,
  StorageProviderName,
};

export {
  buildAwsS3ClientConfig,
  CLIENT_READ_CACHE_SECONDS,
  PRESIGNED_PUT_TTL_SECONDS,
  PRESIGNED_READ_TTL_SECONDS,
  PresignedUrlService,
  S3StorageAdapter,
  withFullJitterBackoff,
};

/**
 * Backward-compatible interface aliases preserved for existing services and tests.
 */
export type ObjectStorageProvider = IObjectStorageProvider;
export type IStorageService = IObjectStorageProvider;

/**
 * Primary AWS S3 Storage Provider extending S3StorageAdapter for SOLID SRP transport.
 */
export class S3StorageProvider extends S3StorageAdapter {}

/**
 * Backward-compatible alias keeping `new S3StorageService(...)` callers compiling cleanly.
 */
export class S3StorageService extends S3StorageAdapter {}

/**
 * Legacy Cloudflare R2 S3-compatible provider adapter preserved so pre-existing
 * R2 deployments and existing objects remain functional with zero automatic
 * migration or deletion.
 */
export class R2StorageProvider implements IObjectStorageProvider {
  public readonly providerType: StorageProviderName = 'R2';
  public readonly bucketName: string;
  private readonly delegate: S3StorageAdapter;

  constructor(
    options: {
      endpoint?: string | undefined;
      accessKeyId?: string | undefined;
      secretAccessKey?: string | undefined;
      bucket?: string | undefined;
    } = {},
  ) {
    const endpoint = options.endpoint || process.env.R2_ENDPOINT;
    const accessKeyId = options.accessKeyId || process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = options.secretAccessKey || process.env.R2_SECRET_ACCESS_KEY;
    const bucket = options.bucket || process.env.R2_BUCKET_NAME;

    if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
      throw new Error(
        'R2 storage configuration error: R2_ENDPOINT, R2_BUCKET_NAME, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY are required.',
      );
    }

    this.bucketName = bucket;
    this.delegate = new S3StorageAdapter({
      endpoint,
      region: 'auto',
      accessKeyId,
      secretAccessKey,
      bucket,
      forcePathStyle: true,
    });
  }

  generateUploadUrl(
    key: string,
    contentType: string,
    byteSize: number,
    expiresInSeconds = PRESIGNED_PUT_TTL_SECONDS,
    checksumSha256?: string,
  ): Promise<string> {
    return this.delegate.generateUploadUrl(
      key,
      contentType,
      byteSize,
      expiresInSeconds,
      checksumSha256,
    );
  }

  getHeadObject(key: string): Promise<StorageHeadResult | null> {
    return this.delegate.getHeadObject(key);
  }

  getObjectRange(key: string, startByte: number, endByte: number): Promise<Buffer | null> {
    return this.delegate.getObjectRange(key, startByte, endByte);
  }

  getDownloadUrl(
    key: string,
    expiresInSeconds = PRESIGNED_READ_TTL_SECONDS,
    isPrivate = true,
  ): Promise<string> {
    return this.delegate.getDownloadUrl(key, expiresInSeconds, isPrivate);
  }

  deleteObject(key: string): Promise<void> {
    return this.delegate.deleteObject(key);
  }

  copyObject(sourceKey: string, destinationKey: string): Promise<void> {
    return this.delegate.copyObject(sourceKey, destinationKey);
  }
}

/**
 * In-memory Mock Storage Service strictly for isolated unit and integration testing.
 */
export class MockStorageService implements IObjectStorageProvider {
  public readonly providerType: StorageProviderName = 'MOCK';
  public readonly bucketName = 'mock-storage-bucket';
  public objects = new Map<
    string,
    { buffer: Buffer; contentType: string; checksumSha256?: string }
  >();

  async generateUploadUrl(key: string): Promise<string> {
    return `https://mock-storage.local/upload/${key}`;
  }

  async getHeadObject(key: string): Promise<StorageHeadResult | null> {
    const obj = this.objects.get(key);
    if (!obj) return null;
    return {
      contentLength: obj.buffer.length,
      contentType: obj.contentType,
      checksumSha256: obj.checksumSha256,
    };
  }

  async getObjectRange(key: string, startByte: number, endByte: number): Promise<Buffer | null> {
    const obj = this.objects.get(key);
    if (!obj) return null;
    return obj.buffer.subarray(startByte, endByte + 1);
  }

  async getDownloadUrl(
    key: string,
    expiresInSeconds = PRESIGNED_READ_TTL_SECONDS,
    isPrivate = true,
  ): Promise<string> {
    return `https://mock-storage.local/download/${key}?expires=${expiresInSeconds}&private=${isPrivate}`;
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }

  async copyObject(sourceKey: string, destinationKey: string): Promise<void> {
    const source = this.objects.get(sourceKey);
    if (source) {
      this.objects.set(destinationKey, { ...source });
    }
  }
}

/**
 * Factory resolving the configured storage provider.
 */
export function createStorageProvider(overrideMode?: 'S3' | 'R2' | 'MOCK'): IObjectStorageProvider {
  const mode = (
    overrideMode ||
    process.env.STORAGE_PROVIDER ||
    (process.env.NODE_ENV === 'test' || process.env.VITEST ? 'MOCK' : '')
  )
    .trim()
    .toUpperCase();

  if (mode === 'MOCK') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('MockStorageService is strictly prohibited in production mode.');
    }
    return new MockStorageService();
  }

  if (
    mode === 'R2' ||
    (!mode && process.env.R2_ENDPOINT && !process.env.S3_BUCKET && !process.env.S3_MEDIA_BUCKET)
  ) {
    return new R2StorageProvider();
  }

  return new S3StorageAdapter();
}

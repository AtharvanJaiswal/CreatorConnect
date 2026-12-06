export type StorageProviderName = 'S3' | 'R2' | 'MOCK';

export interface StorageHeadResult {
  contentLength: number;
  contentType?: string | undefined;
  eTag?: string | undefined;
  checksumSha256?: string | undefined;
}

export interface SignedUploadTarget {
  uploadUrl: string;
  requiredHeaders: Record<string, string>;
  expiresAt: Date;
  expiresInSeconds: number;
}

export interface SignedDownloadTarget {
  url: string;
  expiresInSeconds: number;
  cacheTtlSeconds: number;
}

/**
 * Abstract object storage contract (DIP/OCP).
 * Services depend strictly on this interface so S3, R2, or mock adapters can be swapped without touching domain logic.
 */
export interface IObjectStorageProvider {
  readonly providerType: StorageProviderName;
  readonly bucketName: string;

  generateUploadUrl(
    key: string,
    contentType: string,
    byteSize: number,
    expiresInSeconds?: number,
    checksumSha256?: string,
  ): Promise<string>;

  getHeadObject(key: string): Promise<StorageHeadResult | null>;

  /**
   * Reads a byte range [startByte, endByte] inclusive for inline magic-byte inspection.
   */
  getObjectRange(key: string, startByte: number, endByte: number): Promise<Buffer | null>;

  getDownloadUrl(key: string, expiresInSeconds?: number, isPrivate?: boolean): Promise<string>;

  deleteObject(key: string): Promise<void>;

  copyObject(sourceKey: string, destinationKey: string): Promise<void>;
}

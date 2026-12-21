import http from 'node:http';
import https from 'node:https';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  CopyObjectCommand,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import type {
  IObjectStorageProvider,
  StorageHeadResult,
  StorageProviderName,
} from './object-storage.interface.js';

export interface S3StorageProviderOptions {
  endpoint?: string | undefined;
  publicEndpoint?: string | undefined;
  region?: string | undefined;
  accessKeyId?: string | undefined;
  secretAccessKey?: string | undefined;
  bucket?: string | undefined;
  forcePathStyle?: boolean | undefined;
  s3Client?: S3Client | undefined;
}

export interface BackoffOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  capDelayMs?: number;
  randomFn?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
}

const TRANSIENT_ERROR_NAMES = new Set([
  'SlowDown',
  'Throttling',
  'ThrottlingException',
  'RequestTimeout',
  'InternalError',
  'ServiceUnavailable',
]);

const TRANSIENT_NETWORK_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ECONNREFUSED',
]);

function isTransientS3Error(err: any): boolean {
  const status: number | undefined = err?.$metadata?.httpStatusCode;
  if (typeof status === 'number') {
    if (status === 404 || status === 403 || status === 400) return false;
    if (status === 429 || status >= 500) return true;
  }
  const name: string | undefined = err?.name || err?.Code;
  if (name && TRANSIENT_ERROR_NAMES.has(name)) return true;
  const code: string | undefined = err?.code;
  if (code && TRANSIENT_NETWORK_CODES.has(code)) return true;
  return false;
}

/**
 * Full-jitter exponential backoff for transient S3 5xx / throttling failures:
 * delay = random(0, min(cap, base * 2^attempt))
 */
export async function withFullJitterBackoff<T>(
  operation: () => Promise<T>,
  options: BackoffOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 4;
  const baseDelayMs = options.baseDelayMs ?? 100;
  const capDelayMs = options.capDelayMs ?? 2000;
  const randomFn = options.randomFn ?? Math.random;
  const sleepFn =
    options.sleepFn ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (err) {
      attempt += 1;
      if (attempt >= maxAttempts || !isTransientS3Error(err)) {
        throw err;
      }
      const ceiling = Math.min(capDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      const delayMs = Math.floor(randomFn() * ceiling);
      if (delayMs > 0) {
        await sleepFn(delayMs);
      }
    }
  }
}

const keepAliveHttpAgent = new http.Agent({ keepAlive: true, maxSockets: 64 });
const keepAliveHttpsAgent = new https.Agent({ keepAlive: true, maxSockets: 64 });
const singletonClients = new Map<string, S3Client>();

/**
 * Validates and builds S3Client configuration using the AWS SDK v3 default
 * credential provider chain (ECS IAM Task Roles / AWS profile / STS) unless
 * explicit credentials are injected (e.g., local MinIO emulator or explicit tests).
 */
export function buildAwsS3ClientConfig(options: S3StorageProviderOptions = {}): {
  bucket: string;
  config: S3ClientConfig;
} {
  const bucket = (
    options.bucket ||
    process.env.S3_BUCKET ||
    process.env.S3_MEDIA_BUCKET ||
    process.env.AWS_S3_BUCKET ||
    process.env.R2_BUCKET_NAME ||
    ''
  ).trim();

  const endpoint = (options.endpoint || process.env.S3_ENDPOINT || '').trim() || undefined;
  const region = (
    options.region ||
    process.env.AWS_REGION ||
    process.env.S3_REGION ||
    (endpoint ? 'us-east-1' : '')
  ).trim();

  if (!bucket) {
    throw new Error(
      'S3 storage configuration error: S3_BUCKET (or AWS_S3_BUCKET) must be configured.',
    );
  }
  if (!region) {
    throw new Error(
      'S3 storage configuration error: AWS_REGION (or S3_REGION) must be configured.',
    );
  }

  const accessKeyId =
    options.accessKeyId ||
    process.env.AWS_ACCESS_KEY_ID ||
    (endpoint ? process.env.MINIO_ROOT_USER : undefined);
  const secretAccessKey =
    options.secretAccessKey ||
    process.env.AWS_SECRET_ACCESS_KEY ||
    (endpoint ? process.env.MINIO_ROOT_PASSWORD : undefined);

  const clientConfig: S3ClientConfig = {
    region,
    forcePathStyle: options.forcePathStyle ?? Boolean(endpoint),
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    requestHandler: new NodeHttpHandler({
      httpAgent: keepAliveHttpAgent,
      httpsAgent: keepAliveHttpsAgent,
    }),
  };

  if (endpoint) {
    clientConfig.endpoint = endpoint;
  }

  if (accessKeyId && secretAccessKey) {
    clientConfig.credentials = { accessKeyId, secretAccessKey };
  }

  return { bucket, config: clientConfig };
}

function getOrCreateSingletonS3Client(config: S3ClientConfig): S3Client {
  const credKey =
    config.credentials &&
    typeof config.credentials === 'object' &&
    'accessKeyId' in config.credentials
      ? String(config.credentials.accessKeyId)
      : 'default-chain';
  const cacheKey = `${String(config.region)}|${String(config.endpoint || '')}|${Boolean(config.forcePathStyle)}|${credKey}`;
  const cached = singletonClients.get(cacheKey);
  if (cached) return cached;
  const created = new S3Client(config);
  singletonClients.set(cacheKey, created);
  return created;
}

async function streamToBuffer(body: any): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (typeof body.transformToByteArray === 'function') {
    const bytes = await body.transformToByteArray();
    return Buffer.from(bytes);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | Buffer | string>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/**
 * Single-responsibility S3 transport adapter backed by a singleton HTTP keep-alive
 * S3Client and full-jitter exponential backoff for transient AWS errors.
 */
export class S3StorageAdapter implements IObjectStorageProvider {
  public readonly providerType: StorageProviderName = 'S3';
  public readonly bucketName: string;
  private readonly client: S3Client;
  private readonly presignClient: S3Client;

  constructor(options: S3StorageProviderOptions = {}) {
    if (options.s3Client) {
      this.bucketName = (
        options.bucket ||
        process.env.S3_BUCKET ||
        process.env.S3_MEDIA_BUCKET ||
        process.env.AWS_S3_BUCKET ||
        ''
      ).trim();
      if (!this.bucketName) {
        throw new Error('S3 storage configuration error: bucket is required.');
      }
      this.client = options.s3Client;
      this.presignClient = options.s3Client;
      return;
    }

    const { bucket, config } = buildAwsS3ClientConfig(options);
    this.bucketName = bucket;
    this.client = getOrCreateSingletonS3Client(config);

    const publicEndpoint = (options.publicEndpoint || process.env.S3_PUBLIC_ENDPOINT || '').trim();
    if (publicEndpoint && publicEndpoint !== config.endpoint) {
      const { config: presignConfig } = buildAwsS3ClientConfig({
        ...options,
        endpoint: publicEndpoint,
      });
      this.presignClient = getOrCreateSingletonS3Client(presignConfig);
    } else {
      this.presignClient = this.client;
    }
  }

  public getClient(): S3Client {
    return this.client;
  }

  async generateUploadUrl(
    key: string,
    contentType: string,
    byteSize: number,
    expiresInSeconds = 300,
    checksumSha256?: string,
  ): Promise<string> {
    const commandInput: ConstructorParameters<typeof PutObjectCommand>[0] = {
      Bucket: this.bucketName,
      Key: key,
      ContentType: contentType,
      ContentLength: byteSize,
    };

    if (checksumSha256) {
      commandInput.ChecksumSHA256 = Buffer.from(checksumSha256, 'hex').toString('base64');
    }

    const command = new PutObjectCommand(commandInput);
    return getSignedUrl(this.presignClient, command, { expiresIn: expiresInSeconds });
  }

  async getHeadObject(key: string): Promise<StorageHeadResult | null> {
    try {
      const response = await withFullJitterBackoff(() =>
        this.client.send(
          new HeadObjectCommand({
            Bucket: this.bucketName,
            Key: key,
          }),
        ),
      );
      let checksumSha256: string | undefined;
      if (response.ChecksumSHA256) {
        checksumSha256 = Buffer.from(response.ChecksumSHA256, 'base64').toString('hex');
      }
      return {
        contentLength: response.ContentLength ?? 0,
        contentType: response.ContentType,
        eTag: response.ETag,
        checksumSha256,
      };
    } catch (err: any) {
      if (
        err?.name === 'NotFound' ||
        err?.name === 'NoSuchKey' ||
        err?.$metadata?.httpStatusCode === 404
      ) {
        return null;
      }
      throw err;
    }
  }

  async getObjectRange(key: string, startByte = 0, endByte = 4095): Promise<Buffer | null> {
    try {
      const response = await withFullJitterBackoff(() =>
        this.client.send(
          new GetObjectCommand({
            Bucket: this.bucketName,
            Key: key,
            Range: `bytes=${startByte}-${endByte}`,
          }),
        ),
      );
      return await streamToBuffer(response.Body);
    } catch (err: any) {
      if (
        err?.name === 'NotFound' ||
        err?.name === 'NoSuchKey' ||
        err?.$metadata?.httpStatusCode === 404 ||
        err?.$metadata?.httpStatusCode === 416
      ) {
        return null;
      }
      throw err;
    }
  }

  async getDownloadUrl(key: string, expiresInSeconds = 900, isPrivate = true): Promise<string> {
    const cdnEnabled = process.env.MEDIA_CDN_PUBLIC_READ === 'true';
    const publicDomain = process.env.MEDIA_CDN_URL;
    if (!isPrivate && cdnEnabled && publicDomain && !key.startsWith('quarantine/')) {
      return `${publicDomain.replace(/\/$/, '')}/${key.replace(/^\//, '')}`;
    }

    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      ResponseCacheControl: 'private, no-store, max-age=0',
    });
    return getSignedUrl(this.presignClient, command, { expiresIn: expiresInSeconds });
  }

  async deleteObject(key: string): Promise<void> {
    await withFullJitterBackoff(() =>
      this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucketName,
          Key: key,
        }),
      ),
    );
  }

  async copyObject(sourceKey: string, destinationKey: string): Promise<void> {
    const encodedCopySource = `${this.bucketName}/${sourceKey
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/')}`;

    await withFullJitterBackoff(() =>
      this.client.send(
        new CopyObjectCommand({
          Bucket: this.bucketName,
          CopySource: encodedCopySource,
          Key: destinationKey,
        }),
      ),
    );
  }
}

import { S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';

export interface WorkerConfig {
  redisUrl: string;
  concurrency: number;
  queueName: string;
  logLevel: string;
  outboxBatchSize: number;
  outboxPollIntervalMs: number;
  outboxLeaseDurationSeconds: number;
  outboxMaxAttempts: number;
  outboxBaseDelayMs: number;
  outboxMaxDelayMs: number;
  outboxJitterMs: number;
}

export function loadWorkerConfig(): WorkerConfig {
  return {
    redisUrl: process.env.REDIS_URL || 'redis://:redis_local_password@localhost:6379/0',
    concurrency: parseInt(process.env.WORKER_CONCURRENCY || '5', 10),
    queueName: process.env.DEFAULT_QUEUE_NAME || 'system-tasks',
    logLevel: process.env.LOG_LEVEL || 'info',
    outboxBatchSize: Math.min(
      Math.max(parseInt(process.env.OUTBOX_BATCH_SIZE || '50', 10), 1),
      500,
    ),
    outboxPollIntervalMs: Math.max(parseInt(process.env.OUTBOX_POLL_INTERVAL_MS || '2000', 10), 10),
    outboxLeaseDurationSeconds: Math.min(
      Math.max(parseInt(process.env.OUTBOX_LEASE_DURATION_SECONDS || '30', 10), 5),
      300,
    ),
    outboxMaxAttempts: Math.max(parseInt(process.env.OUTBOX_MAX_ATTEMPTS || '5', 10), 1),
    outboxBaseDelayMs: Math.max(parseInt(process.env.OUTBOX_BASE_DELAY_MS || '100', 10), 10),
    outboxMaxDelayMs: Math.max(parseInt(process.env.OUTBOX_MAX_DELAY_MS || '30000', 10), 100),
    outboxJitterMs: Math.max(parseInt(process.env.OUTBOX_JITTER_MS || '50', 10), 0),
  };
}

/**
 * Shared fail-closed S3Client factory for Worker processors and cleanup schedulers.
 * Uses the AWS SDK v3 default credential provider chain (ECS IAM Task Roles) unless
 * explicit credentials are injected, and avoids placeholder/mock credential fallbacks.
 */
export function createWorkerS3Client(): { client: S3Client; bucket: string } {
  const endpoint = (process.env.S3_ENDPOINT || process.env.R2_ENDPOINT || '').trim() || undefined;
  const region = (process.env.AWS_REGION || process.env.S3_REGION || '').trim();
  const bucket = (
    process.env.S3_BUCKET ||
    process.env.AWS_S3_BUCKET ||
    process.env.R2_BUCKET_NAME ||
    ''
  ).trim();

  const accessKeyId =
    process.env.AWS_ACCESS_KEY_ID ||
    process.env.R2_ACCESS_KEY_ID ||
    (endpoint ? process.env.MINIO_ROOT_USER : undefined);
  const secretAccessKey =
    process.env.AWS_SECRET_ACCESS_KEY ||
    process.env.R2_SECRET_ACCESS_KEY ||
    (endpoint ? process.env.MINIO_ROOT_PASSWORD : undefined);

  const isTestRuntime = process.env.NODE_ENV === 'test' || !!process.env.VITEST;
  if (!isTestRuntime && (!bucket || (!region && !endpoint))) {
    throw new Error(
      'Worker S3 configuration error: S3_BUCKET and AWS_REGION (or S3_ENDPOINT) must be configured.',
    );
  }

  const clientConfig: S3ClientConfig = {
    region: region || 'ap-south-1',
    forcePathStyle: Boolean(endpoint),
  };

  if (endpoint) {
    clientConfig.endpoint = endpoint;
  }
  if (accessKeyId && secretAccessKey) {
    clientConfig.credentials = { accessKeyId, secretAccessKey };
  }

  return {
    client: new S3Client(clientConfig),
    bucket: bucket || 'creatorconnect-media-test',
  };
}

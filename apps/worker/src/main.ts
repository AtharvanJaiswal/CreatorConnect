import 'dotenv/config';
import type { Logger } from 'pino';
import { loadWorkerConfig, type WorkerConfig } from './config.js';
import { WorkerSupervisor } from './supervisor.js';
import { MediaProcessor } from './processors/media-processor.js';
import { CleanupScheduler } from './schedulers/cleanup-scheduler.js';
import { SubscriptionExpiryWorker } from './schedulers/subscription-expiry.worker.js';
import { PayoutReconciliationWorker } from './schedulers/payout-reconciliation.worker.js';
import { EscrowAutoReleaseWorker } from './schedulers/escrow-auto-release.worker.js';
import { WebhookRetryWorker } from './schedulers/webhook-retry.worker.js';
import { OutboxProcessor } from './outbox/outbox-processor.js';
import { NotificationEventHandler } from './notifications/notification-event-handler.js';
import { FcmPushProvider } from './notifications/push-provider.js';
import { PushDispatcher } from './notifications/push-dispatcher.js';
import { NotificationPreferenceService } from './notifications/notification-preference.service.js';
import { NotificationAggregationService } from './notifications/notification-aggregation.service.js';
import { NotificationProcessor } from './notifications/notification-processor.js';
import { BroadcastDispatcherService } from './notifications/broadcast-dispatcher.service.js';
import type { NotificationIntentPayload } from '@creatorconnect/contracts';
import { computeNotificationRetryDelayMs } from '@creatorconnect/utils';
import {
  BlockEvictionDispatcher,
  CompositeEventDispatcher,
  SocketIoEventDispatcher,
  RealtimeBridge,
  type IRealtimeBridge,
} from './outbox/event-dispatcher.js';
import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';

export interface WorkerRuntimeOptions {
  config?: WorkerConfig | undefined;
  logger?: Logger | undefined;
  bridge?: IRealtimeBridge | undefined;
  prisma?: PrismaClient | undefined;
}

export interface WorkerRuntime {
  supervisor: WorkerSupervisor;
  bridge: IRealtimeBridge;
  outboxProcessor: OutboxProcessor;
  compositeDispatcher: CompositeEventDispatcher;
  blockEvictionDispatcher: BlockEvictionDispatcher;
  socketIoDispatcher: SocketIoEventDispatcher;
  notificationHandler: NotificationEventHandler;
  logger: Logger;
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

/**
 * Factory creating the production Worker runtime composition.
 * Connects the Transactional Outbox processor to the shared Redis cluster via RealtimeBridge,
 * wiring both active-socket block eviction and real-time message broadcasting across processes.
 */
export async function createWorkerRuntime(
  options: WorkerRuntimeOptions = {},
): Promise<WorkerRuntime> {
  const config = options.config || loadWorkerConfig();
  const supervisor = new WorkerSupervisor(config, options.logger);
  const mediaQueueName = process.env.MEDIA_QUEUE_NAME || 'media-processing';
  const mediaSupervisor =
    config.queueName === mediaQueueName
      ? null
      : new WorkerSupervisor({ ...config, queueName: mediaQueueName }, options.logger);

  const notificationsQueueName = process.env.NOTIFICATIONS_QUEUE_NAME || 'notifications';
  const notificationsSupervisor =
    config.queueName === notificationsQueueName || mediaQueueName === notificationsQueueName
      ? null
      : new WorkerSupervisor({ ...config, queueName: notificationsQueueName }, options.logger);
  const logger = supervisor.logger;
  const prisma = options.prisma || getPrismaClient();

  const bridge =
    options.bridge ||
    new RealtimeBridge({
      redisUrl: config.redisUrl,
      logger,
      prisma,
    });

  const mediaProcessor = new MediaProcessor(logger);
  const cleanupScheduler = new CleanupScheduler(logger, prisma);
  const subscriptionExpiryWorker = new SubscriptionExpiryWorker({
    prisma,
    logger,
    redisUrl: config.redisUrl,
  });
  const payoutReconciliationWorker = new PayoutReconciliationWorker({
    prisma,
    logger,
  });
  const escrowAutoReleaseWorker = new EscrowAutoReleaseWorker({
    prisma,
    logger,
  });
  const webhookRetryWorker = new WebhookRetryWorker({
    prisma,
    logger,
  });

  const pushProvider = new FcmPushProvider({ logger });
  const pushDispatcher = new PushDispatcher({ provider: pushProvider, logger });
  const getBridgeRedis = () =>
    typeof bridge.getRedisClient === 'function' ? bridge.getRedisClient() : null;
  const notificationPreferenceService = new NotificationPreferenceService({
    prisma,
    getRedisClient: getBridgeRedis,
  });
  const notificationAggregationService = new NotificationAggregationService({ prisma });
  const notificationProcessor = new NotificationProcessor({
    preferenceService: notificationPreferenceService,
    aggregationService: notificationAggregationService,
    pushDispatcher,
    getRedisClient: getBridgeRedis,
    getRealtimeEmitter: () => bridge.emitter,
    logger,
  });

  const broadcastDispatcher = new BroadcastDispatcherService({
    prisma,
    pushProvider,
    getRedisClient: getBridgeRedis,
    getRealtimeEmitter: () => bridge.emitter,
    logger,
  });

  const notificationHandler = new NotificationEventHandler({
    prisma,
    logger,
    preferenceService: notificationPreferenceService,
    pushDispatcher,
    getRedisClient: getBridgeRedis,
    getRealtimeEmitter: () => bridge.emitter,
  });

  const blockEvictionDispatcher = new BlockEvictionDispatcher({
    evictionService: bridge.evictionService,
    logger,
  });

  const socketIoDispatcher = new SocketIoEventDispatcher({
    emitter: bridge.emitter,
    prisma,
    logger,
  });

  const compositeDispatcher = new CompositeEventDispatcher([
    blockEvictionDispatcher,
    notificationHandler,
    socketIoDispatcher,
  ]);

  const outboxProcessor = new OutboxProcessor({
    config: {
      batchSize: config.outboxBatchSize,
      pollIntervalMs: config.outboxPollIntervalMs,
      leaseDurationSeconds: config.outboxLeaseDurationSeconds,
      maxAttempts: config.outboxMaxAttempts,
      baseDelayMs: config.outboxBaseDelayMs,
      maxDelayMs: config.outboxMaxDelayMs,
      jitterMs: config.outboxJitterMs,
    },
    dispatcher: compositeDispatcher,
    logger,
  });

  let cleanupInterval: NodeJS.Timeout | null = null;
  let subscriptionExpiryInterval: NodeJS.Timeout | null = null;

  async function start(): Promise<void> {
    logger.info('Initializing Realtime Bridge and Outbox Processor');

    // 1. Establish Redis connection for cross-node realtime bridge
    await bridge.connect();

    // 2. Start Transactional Outbox polling loop
    await outboxProcessor.start();

    // 3. Start BullMQ background processors
    const jobHandler = async (job: any) => {
      if (job.name === 'media-scan-and-process') {
        return mediaProcessor.process(job);
      }
      if (job.name === 'subscription-expiry-scanner') {
        return subscriptionExpiryWorker.runScan();
      }
      if (job.name === 'payout-reconciliation-scanner') {
        return payoutReconciliationWorker.runScan();
      }
      if (job.name === 'escrow-auto-release-scanner') {
        return escrowAutoReleaseWorker.runScan();
      }
      if (job.name === 'razorpay-webhook-retry') {
        return webhookRetryWorker.runScan();
      }
      if (job.name === 'dispatch-notification') {
        const raw = job.data as Partial<NotificationIntentPayload> | null | undefined;
        if (
          !raw ||
          typeof raw !== 'object' ||
          typeof raw.recipientId !== 'string' ||
          typeof raw.type !== 'string'
        ) {
          logger.warn({ jobId: job.id }, 'Invalid dispatch-notification job payload; skipping');
          return { success: false, invalidPayload: true };
        }
        return notificationProcessor.processIntent(raw as NotificationIntentPayload);
      }
      if (job.name === 'dispatch-broadcast-campaign') {
        const raw = job.data as { campaignId?: unknown } | null | undefined;
        if (!raw || typeof raw.campaignId !== 'string' || raw.campaignId.trim().length === 0) {
          logger.warn(
            { jobId: job.id },
            'Invalid dispatch-broadcast-campaign job payload; skipping',
          );
          return { success: false, invalidPayload: true };
        }
        return broadcastDispatcher.dispatchCampaign(raw.campaignId);
      }
      return { success: true };
    };
    const notificationBackoff = (attemptsMade: number) =>
      computeNotificationRetryDelayMs(attemptsMade - 1);
    await supervisor.start(jobHandler, { backoffStrategy: notificationBackoff });
    if (mediaSupervisor) {
      await mediaSupervisor.start(jobHandler);
    }
    if (notificationsSupervisor) {
      await notificationsSupervisor.start(jobHandler, { backoffStrategy: notificationBackoff });
    }

    // 4. Initial hygiene & financial reconciliation passes + periodic scanners
    await cleanupScheduler.cleanupExpiredQuarantine().catch(() => {});
    await cleanupScheduler.closeExpiredAssignments().catch(() => {});
    await cleanupScheduler.sweepExpiredMessageRequests().catch(() => {});
    await subscriptionExpiryWorker.runScan().catch(() => {});
    await payoutReconciliationWorker.runScan().catch(() => {});
    await payoutReconciliationWorker.checkLowBalance().catch(() => {});
    await escrowAutoReleaseWorker.runScan().catch(() => {});
    await webhookRetryWorker.runScan().catch(() => {});

    cleanupInterval = setInterval(
      async () => {
        await cleanupScheduler.cleanupExpiredQuarantine().catch(() => {});
        await cleanupScheduler.closeExpiredAssignments().catch(() => {});
        await cleanupScheduler.sweepExpiredMessageRequests().catch(() => {});
        await payoutReconciliationWorker.runScan().catch(() => {});
        await payoutReconciliationWorker.checkLowBalance().catch(() => {});
        await escrowAutoReleaseWorker.runScan().catch(() => {});
        await webhookRetryWorker.runScan().catch(() => {});
      },
      10 * 60 * 1000,
    );

    subscriptionExpiryInterval = setInterval(
      async () => {
        await subscriptionExpiryWorker.runScan().catch(() => {});
      },
      15 * 60 * 1000,
    );

    logger.info('CreatorConnect Worker runtime started successfully');
  }

  async function stop(): Promise<void> {
    logger.info('Stopping CreatorConnect Worker runtime cleanly...');
    if (cleanupInterval) {
      clearInterval(cleanupInterval);
      cleanupInterval = null;
    }
    if (subscriptionExpiryInterval) {
      clearInterval(subscriptionExpiryInterval);
      subscriptionExpiryInterval = null;
    }

    try {
      await outboxProcessor.stop();
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Warning stopping OutboxProcessor');
    }

    try {
      await bridge.close();
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Warning closing RealtimeBridge');
    }

    try {
      await supervisor.shutdown();
      if (mediaSupervisor) {
        await mediaSupervisor.shutdown();
      }
      if (notificationsSupervisor) {
        await notificationsSupervisor.shutdown();
      }
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Warning shutting down WorkerSupervisor');
    }

    logger.info('CreatorConnect Worker runtime stopped cleanly');
  }

  return {
    supervisor,
    bridge,
    outboxProcessor,
    compositeDispatcher,
    blockEvictionDispatcher,
    socketIoDispatcher,
    notificationHandler,
    logger,
    start,
    stop,
  };
}

async function main() {
  const runtime = await createWorkerRuntime();

  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];
  for (const signal of signals) {
    process.on(signal, async () => {
      runtime.logger.info({ signal }, 'Received termination signal, shutting down worker');
      try {
        await runtime.stop();
        process.exit(0);
      } catch (err) {
        runtime.logger.error({ err }, 'Error occurred during worker shutdown');
        process.exit(1);
      }
    });
  }

  await runtime.start();
}

// Only execute main when run directly
if (process.env.NODE_ENV !== 'test') {
  main().catch((err) => {
    console.error('Fatal error in worker startup:', err);
    process.exit(1);
  });
}

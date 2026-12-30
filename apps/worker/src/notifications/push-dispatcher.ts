import type { Logger } from 'pino';
import { notificationRepository, type INotificationRepository } from '@creatorconnect/database';
import { chunkTokensForFcm } from '@creatorconnect/utils';
import type { PushProvider } from './push-provider.js';

export interface DispatchPushParams {
  recipientId: string;
  title: string;
  body: string;
  data?: Record<string, string | number | boolean | null | undefined>;
  collapseKey?: string | null | undefined;
  tag?: string | null | undefined;
  deepLink?: string | null | undefined;
  priority?: 'NORMAL' | 'HIGH' | 'CRITICAL' | undefined;
}

export interface DispatchPushResult {
  targetedTokens: number;
  successCount: number;
  prunedCount: number;
  transientFailureCount: number;
}

export interface PushDispatcherOptions {
  provider: PushProvider;
  notificationRepo?: INotificationRepository | undefined;
  logger?: Logger | undefined;
}

function stringifyDataPayload(
  raw: Record<string, string | number | boolean | null | undefined> | undefined,
  deepLink?: string | null,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (raw) {
    for (const [key, value] of Object.entries(raw)) {
      if (value === undefined || value === null) continue;
      result[key] = typeof value === 'string' ? value : String(value);
    }
  }
  if (deepLink && !result.deepLink) {
    result.deepLink = deepLink;
  }
  return result;
}

export class PushDispatcher {
  private readonly provider: PushProvider;
  private readonly notificationRepo: INotificationRepository;
  private readonly logger: Logger | undefined;

  constructor(options: PushDispatcherOptions) {
    this.provider = options.provider;
    this.notificationRepo = options.notificationRepo || notificationRepository;
    this.logger = options.logger;
  }

  public async dispatchToUser(params: DispatchPushParams): Promise<DispatchPushResult> {
    if (!this.provider.isConfigured()) {
      return {
        targetedTokens: 0,
        successCount: 0,
        prunedCount: 0,
        transientFailureCount: 0,
      };
    }

    if (typeof this.notificationRepo.getActiveDeviceTokens !== 'function') {
      return {
        targetedTokens: 0,
        successCount: 0,
        prunedCount: 0,
        transientFailureCount: 0,
      };
    }

    const activeDevices = await this.notificationRepo.getActiveDeviceTokens(params.recipientId);
    if (activeDevices.length === 0) {
      return {
        targetedTokens: 0,
        successCount: 0,
        prunedCount: 0,
        transientFailureCount: 0,
      };
    }

    const uniqueTokens = Array.from(new Set(activeDevices.map((d) => d.token)));
    const chunks = chunkTokensForFcm(uniqueTokens, 500);
    const data = stringifyDataPayload(params.data, params.deepLink);

    let successCount = 0;
    const allInvalidTokens: string[] = [];
    const allTransientTokens: string[] = [];

    for (const chunk of chunks) {
      const res = await this.provider.sendBatch({
        tokens: chunk,
        title: params.title,
        body: params.body,
        data,
        collapseKey: params.collapseKey ?? undefined,
        tag: params.tag ?? undefined,
        deepLink: params.deepLink ?? undefined,
        priority: params.priority ?? 'HIGH',
      });
      successCount += res.successCount;
      allInvalidTokens.push(...res.invalidTokens);
      allTransientTokens.push(...res.transientFailedTokens);
    }

    let prunedCount = 0;
    if (
      allInvalidTokens.length > 0 &&
      typeof this.notificationRepo.deactivateTokensByTokenList === 'function'
    ) {
      prunedCount = await this.notificationRepo.deactivateTokensByTokenList(allInvalidTokens);
      this.logger?.info(
        { recipientId: params.recipientId, prunedCount },
        'Pruned invalid FCM device tokens',
      );
    }

    if (allTransientTokens.length > 0) {
      const error = new Error(
        `FCM_TRANSIENT_DELIVERY_FAILURE: ${allTransientTokens.length} token(s) failed with transient error`,
      );
      (error as Error & { transientTokens?: string[] }).transientTokens = allTransientTokens;
      throw error;
    }

    return {
      targetedTokens: uniqueTokens.length,
      successCount,
      prunedCount,
      transientFailureCount: 0,
    };
  }
}

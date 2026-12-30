import type { Logger } from 'pino';
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging, type Messaging, type MulticastMessage } from 'firebase-admin/messaging';

export interface PushMessageEnvelope {
  tokens: string[];
  title: string;
  body: string;
  data: Record<string, string>;
  collapseKey?: string | undefined;
  tag?: string | undefined;
  deepLink?: string | undefined;
  priority?: 'NORMAL' | 'HIGH' | 'CRITICAL' | undefined;
}

export interface PushSendFailure {
  token: string;
  code: string;
  message: string;
}

export interface PushSendResult {
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
  transientFailedTokens: string[];
  errors: PushSendFailure[];
}

export interface PushProvider {
  readonly name: string;
  isConfigured(): boolean;
  sendBatch(envelope: PushMessageEnvelope): Promise<PushSendResult>;
}

const PERMANENT_INVALID_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/mismatched-credential',
]);

const TRANSIENT_ERROR_CODES = new Set([
  'messaging/server-unavailable',
  'messaging/internal-error',
  'messaging/quota-exceeded',
  'messaging/unavailable',
]);

export interface FcmPushProviderOptions {
  serviceAccountJson?: string | undefined;
  logger?: Logger | undefined;
}

export class FcmPushProvider implements PushProvider {
  public readonly name = 'fcm';
  private readonly serviceAccountJson: string | undefined;
  private readonly logger: Logger | undefined;
  private app: App | null = null;
  private messaging: Messaging | null = null;
  private initAttempted = false;
  private missingWarned = false;

  constructor(options: FcmPushProviderOptions = {}) {
    this.serviceAccountJson =
      options.serviceAccountJson ?? process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    this.logger = options.logger;
  }

  public isConfigured(): boolean {
    return Boolean(this.serviceAccountJson && this.serviceAccountJson.trim().length > 0);
  }

  private getMessagingInstance(): Messaging | null {
    if (this.messaging) return this.messaging;
    if (this.initAttempted) return null;
    this.initAttempted = true;

    const rawJson = (
      this.serviceAccountJson ??
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON ??
      ''
    ).trim();
    if (!rawJson) {
      if (!this.missingWarned) {
        this.missingWarned = true;
        this.logger?.info('FIREBASE_SERVICE_ACCOUNT_JSON is unset; FCM push delivery disabled');
      }
      return null;
    }

    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
        this.logger?.warn(
          'FIREBASE_SERVICE_ACCOUNT_JSON is missing required service account fields',
        );
        return null;
      }
      this.app =
        getApps().length > 0
          ? getApp()
          : initializeApp({
              credential: cert({
                projectId: parsed.project_id,
                clientEmail: parsed.client_email,
                privateKey: parsed.private_key.replace(/\\n/g, '\n'),
              }),
            });
      this.messaging = getMessaging(this.app);
      return this.messaging;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger?.error({ err: message }, 'Failed to initialize Firebase Admin SDK');
      return null;
    }
  }

  public async sendBatch(envelope: PushMessageEnvelope): Promise<PushSendResult> {
    if (envelope.tokens.length === 0) {
      return {
        successCount: 0,
        failureCount: 0,
        invalidTokens: [],
        transientFailedTokens: [],
        errors: [],
      };
    }

    const messaging = this.getMessagingInstance();
    if (!messaging) {
      return {
        successCount: 0,
        failureCount: 0,
        invalidTokens: [],
        transientFailedTokens: [],
        errors: [],
      };
    }

    const androidPriority = envelope.priority === 'NORMAL' ? 'normal' : 'high';
    const message: MulticastMessage = {
      tokens: envelope.tokens,
      notification: {
        title: envelope.title,
        body: envelope.body,
      },
      data: envelope.data,
      android: {
        priority: androidPriority,
        ...(envelope.collapseKey ? { collapseKey: envelope.collapseKey } : {}),
        notification: {
          ...(envelope.tag ? { tag: envelope.tag } : {}),
          ...(envelope.deepLink ? { clickAction: envelope.deepLink } : {}),
        },
      },
      ...(envelope.collapseKey
        ? {
            apns: {
              headers: {
                'apns-collapse-id': envelope.collapseKey.slice(0, 64),
              },
            },
          }
        : {}),
      webpush: {
        headers: {
          Urgency: envelope.priority === 'NORMAL' ? 'normal' : 'high',
        },
        notification: {
          title: envelope.title,
          body: envelope.body,
          icon: '/icon.png',
          ...(envelope.tag ? { tag: envelope.tag } : {}),
        },
        ...(envelope.deepLink
          ? {
              fcmOptions: {
                link: envelope.deepLink,
              },
            }
          : {}),
      },
    };

    const batchResponse = await messaging.sendEachForMulticast(message);
    const invalidTokens: string[] = [];
    const transientFailedTokens: string[] = [];
    const errors: PushSendFailure[] = [];

    batchResponse.responses.forEach((resp, idx) => {
      if (resp.success) return;
      const token = envelope.tokens[idx]!;
      const code = resp.error?.code || 'unknown';
      const msg = resp.error?.message || 'Unknown FCM delivery error';
      errors.push({ token, code, message: msg });
      if (PERMANENT_INVALID_CODES.has(code)) {
        invalidTokens.push(token);
      } else if (TRANSIENT_ERROR_CODES.has(code)) {
        transientFailedTokens.push(token);
      }
    });

    return {
      successCount: batchResponse.successCount,
      failureCount: batchResponse.failureCount,
      invalidTokens,
      transientFailedTokens,
      errors,
    };
  }
}

export class MockPushProvider implements PushProvider {
  public readonly name = 'mock';
  public readonly sentBatches: PushMessageEnvelope[] = [];
  private readonly forcedErrors = new Map<string, string>();
  public configured = true;

  public isConfigured(): boolean {
    return this.configured;
  }

  public setTokenError(token: string, code: string): void {
    this.forcedErrors.set(token, code);
  }

  public clear(): void {
    this.sentBatches.length = 0;
    this.forcedErrors.clear();
  }

  public async sendBatch(envelope: PushMessageEnvelope): Promise<PushSendResult> {
    this.sentBatches.push(envelope);
    const invalidTokens: string[] = [];
    const transientFailedTokens: string[] = [];
    const errors: PushSendFailure[] = [];
    let successCount = 0;

    for (const token of envelope.tokens) {
      const code = this.forcedErrors.get(token);
      if (!code) {
        successCount += 1;
        continue;
      }
      errors.push({ token, code, message: `Mock failure (${code})` });
      if (PERMANENT_INVALID_CODES.has(code)) {
        invalidTokens.push(token);
      } else if (TRANSIENT_ERROR_CODES.has(code)) {
        transientFailedTokens.push(token);
      }
    }

    return {
      successCount,
      failureCount: errors.length,
      invalidTokens,
      transientFailedTokens,
      errors,
    };
  }
}

import fastify, { type FastifyInstance } from 'fastify';
import { Server as SocketIOServer } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import pino from 'pino';
import type { JwtVerifier } from '@creatorconnect/auth';
import type { PrismaClient, ConversationAuthorizationService } from '@creatorconnect/database';
import { normalizeRedisTarget } from '@creatorconnect/utils';
import { createSocketAuthMiddleware } from './auth/socket-auth.middleware.js';
import { registerConversationHandlers } from './handlers/conversation.handler.js';
import { BlockEvictionService } from './services/block-eviction.service.js';
import { RealtimePresenceService } from './services/realtime-presence.service.js';
import type { IPresenceRedisClient } from '@creatorconnect/utils';

export interface RealtimeServerOptions {
  port?: number | undefined;
  host?: string | undefined;
  redisUrl?: string | undefined;
  corsOrigin?: string | undefined;
  jwtVerifier?: JwtVerifier | undefined;
  prisma?: PrismaClient | undefined;
  authService?: ConversationAuthorizationService | undefined;
  skipAuth?: boolean | undefined;
}

/**
 * Resolves Socket.IO CORS origins with fail-closed enforcement in staging/production.
 */
export function resolveRealtimeCorsOrigin(rawCorsOrigin?: string): string[] | boolean {
  const appEnv = (process.env.APP_ENV || '').trim().toLowerCase();
  const isStrictEnv =
    process.env.NODE_ENV === 'production' || appEnv === 'staging' || appEnv === 'production';
  const raw = rawCorsOrigin ?? process.env.CORS_ORIGIN;

  if (isStrictEnv) {
    if (!raw || !raw.trim()) {
      throw new Error(
        'Realtime boot guard failure: CORS_ORIGIN environment variable is required and cannot be empty in staging/production mode.',
      );
    }
    const origins = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (origins.length === 0) {
      throw new Error(
        'Realtime boot guard failure: CORS_ORIGIN must contain at least one valid origin in staging/production mode.',
      );
    }
    if (origins.includes('*')) {
      throw new Error(
        'Realtime boot guard failure: Wildcard CORS_ORIGIN ("*") is prohibited in staging/production mode.',
      );
    }
    return origins;
  }

  if (raw && raw.trim()) {
    const origins = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (origins.length > 0 && !origins.includes('*')) {
      return origins;
    }
  }
  return true;
}

export async function createRealtimeServer(options: RealtimeServerOptions = {}) {
  const logger = pino({
    level: process.env.LOG_LEVEL || 'info',
  });

  const corsOrigin = resolveRealtimeCorsOrigin(options.corsOrigin);

  const app: FastifyInstance = fastify({ logger: false });

  const io = new SocketIOServer(app.server, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  const blockEvictionService = new BlockEvictionService({
    io,
    prisma: options.prisma,
    logger,
  });

  let pubClient: Redis | null = null;
  let subClient: Redis | null = null;

  const presenceService = new RealtimePresenceService({
    io,
    getRedisClient: () =>
      pubClient && (pubClient.status === 'ready' || pubClient.status === 'connect')
        ? (pubClient as unknown as IPresenceRedisClient)
        : null,
    prisma: options.prisma,
    logger,
  });
  let hasConnectedOnce = false;
  let lastReconciledAt: string | null = null;
  let isReconciling = false;
  let reconciliationFailed = false;

  if (options.redisUrl) {
    try {
      const portSuffix = options.port ? `-${options.port}` : '';
      const target = normalizeRedisTarget(options.redisUrl);
      pubClient = new Redis(target.url, {
        lazyConnect: true,
        connectionName: `realtime${portSuffix}-pub`,
        ...(target.tls ? { tls: target.tls } : {}),
      });
      subClient = new Redis(target.url, {
        lazyConnect: true,
        connectionName: `realtime${portSuffix}-sub`,
        ...(target.tls ? { tls: target.tls } : {}),
      });

      pubClient.on('error', (err) => {
        logger.warn({ err: err?.message }, 'Redis pub client warning');
      });
      subClient.on('error', (err) => {
        logger.warn({ err: err?.message }, 'Redis sub client warning');
      });

      const triggerReconciliation = async () => {
        if (!hasConnectedOnce) {
          hasConnectedOnce = true;
          return;
        }

        if (isReconciling) {
          return;
        }

        // Both pub and sub must be in ready status for cluster operations
        if (pubClient?.status !== 'ready' || subClient?.status !== 'ready') {
          return;
        }

        logger.info('Redis connection restored; triggering local socket reconciliation');
        isReconciling = true;
        reconciliationFailed = false;
        try {
          await blockEvictionService.reconcileLocalSockets();
          lastReconciledAt = new Date().toISOString();
        } catch (err: any) {
          reconciliationFailed = true;
          logger.warn(
            { err: err?.message },
            'Failed during post-reconnection socket reconciliation',
          );
        } finally {
          isReconciling = false;
        }
      };

      pubClient.on('ready', () => {
        void triggerReconciliation();
      });
      subClient.on('ready', () => {
        void triggerReconciliation();
      });

      await Promise.all([pubClient.connect(), subClient.connect()]);
      io.adapter(createAdapter(pubClient, subClient));
      logger.info('Connected Socket.IO Redis adapter');
    } catch (err) {
      logger.warn({ err }, 'Redis connection failed; falling back to in-memory adapter');
    }
  }

  // 1. Handshake Authentication Middleware
  if (!options.skipAuth) {
    io.use(
      createSocketAuthMiddleware({
        jwtVerifier: options.jwtVerifier,
        prisma: options.prisma,
        logger,
      }),
    );
  }

  // Health endpoint for orchestrator / probes
  app.get('/health', async () => {
    const isRedisConfigured = Boolean(options.redisUrl);
    const isPubReady = pubClient ? pubClient.status === 'ready' : false;
    const isSubReady = subClient ? subClient.status === 'ready' : false;
    const isRedisReady = isPubReady && isSubReady;
    const isDegraded =
      isRedisConfigured && (!isRedisReady || isReconciling || reconciliationFailed);

    return {
      status: isDegraded ? 'degraded' : 'ok',
      timestamp: new Date().toISOString(),
      connections: io.engine.clientsCount,
      uptime: process.uptime(),
      realtime: {
        status: 'ready',
      },
      redisAdapter: {
        status: pubClient ? (isRedisReady ? 'ready' : pubClient.status) : 'disconnected',
        mode: isRedisReady ? 'redis-adapter' : 'in-memory-fallback',
        clusterOperationsAvailable: isRedisReady && !isReconciling && !reconciliationFailed,
        ...(lastReconciledAt ? { lastReconciledAt } : {}),
      },
    };
  });

  // 2. Connection and Room Management Lifecycle
  io.on('connection', async (socket) => {
    const userId = socket.data?.user?.id;

    // Register room & messaging handlers synchronously before async room/presence work
    // so early client events emitted immediately on 'connect' are never missed.
    registerConversationHandlers(socket, io, {
      authService: options.authService,
      prisma: options.prisma,
      presenceService,
      logger,
    });

    socket.on('disconnect', (reason) => {
      if (userId) {
        void presenceService.handleDisconnect(userId, socket.id);
      }
      logger.debug({ socketId: socket.id, userId, reason }, 'Socket client disconnected');
    });

    if (userId) {
      // Automatically join personal user room for targeted notifications and cluster-wide eviction
      await socket.join(`user:${userId}`);
      void presenceService.handleConnect(userId, socket.id);
    }
    logger.debug({ socketId: socket.id, userId }, 'Socket client authenticated and connected');
  });

  async function close() {
    logger.info('Closing Realtime service...');
    await presenceService.shutdown();
    blockEvictionService.shutdown();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    if (pubClient) await pubClient.quit();
    if (subClient) await subClient.quit();
    await app.close();
    logger.info('Realtime service closed cleanly');
  }

  return { app, io, close, logger, pubClient, subClient, blockEvictionService, presenceService };
}

export * from '@prisma/client';
export {
  InvitationStatus,
  MessageRequestStatus,
  CommunityPostType,
  CommunityPostStatus,
  CommunityEventStatus,
  EventRsvpStatus,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportMessageAuthorRole,
  CollabRequestStatus,
  CollabWorkMode,
  CollabInterestStatus,
} from '@prisma/client';
import { PrismaClient } from '@prisma/client';

var globalPrisma: PrismaClient | undefined;

/**
 * Ensures explicit PgBouncer/Prisma connection pool bounds (`connection_limit`, `pool_timeout`)
 * are applied in production when `DATABASE_URL` omits them.
 */
function buildProductionDatabaseUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || process.env.NODE_ENV !== 'production') {
    return undefined;
  }
  try {
    const parsed = new URL(rawUrl);
    let modified = false;
    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', '10');
      modified = true;
    }
    if (!parsed.searchParams.has('pool_timeout')) {
      parsed.searchParams.set('pool_timeout', '15');
      modified = true;
    }
    return modified ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function getPrismaClient(): PrismaClient {
  if (!globalPrisma) {
    const pooledUrl = buildProductionDatabaseUrl(process.env.DATABASE_URL);
    globalPrisma = new PrismaClient({
      ...(pooledUrl ? { datasources: { db: { url: pooledUrl } } } : {}),
      log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    });
  }
  return globalPrisma;
}

export { globalPrisma as prisma };
export * from './errors.js';
export * from './conversation-policy.js';
export * from './messaging.repository.js';
export * from './conversation-authorization.service.js';
export * from './outbox.repository.js';
export * from './notification.repository.js';

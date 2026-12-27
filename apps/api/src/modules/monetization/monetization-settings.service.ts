import { getPrismaClient, type Prisma, type PrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';

export interface MonetizationAuditEntry {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeJson?: unknown;
  afterJson?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class MonetizationSettingsService {
  constructor(private prisma: PrismaClient = getPrismaClient()) {}

  async getMany(keys: string[], tx?: Prisma.TransactionClient): Promise<Map<string, unknown>> {
    const client = tx || this.prisma;
    const rows = await client.platformSetting.findMany({
      where: { key: { in: keys } },
      select: { key: true, value: true },
    });
    const map = new Map<string, unknown>();
    for (const row of rows) {
      map.set(row.key, row.value);
    }
    return map;
  }

  async getNumber(key: string, fallback: number, tx?: Prisma.TransactionClient): Promise<number> {
    const client = tx || this.prisma;
    const row = await client.platformSetting.findUnique({
      where: { key },
      select: { value: true },
    });
    if (!row) return fallback;
    const n = Number(row.value);
    return Number.isFinite(n) ? n : fallback;
  }

  async getString(key: string, fallback: string, tx?: Prisma.TransactionClient): Promise<string> {
    const client = tx || this.prisma;
    const row = await client.platformSetting.findUnique({
      where: { key },
      select: { value: true },
    });
    if (!row || row.value === null || row.value === undefined) return fallback;
    return String(row.value);
  }

  async getBoolean(
    key: string,
    fallback: boolean,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const client = tx || this.prisma;
    const row = await client.platformSetting.findUnique({
      where: { key },
      select: { value: true },
    });
    if (!row || row.value === null || row.value === undefined) return fallback;
    if (typeof row.value === 'boolean') return row.value;
    if (typeof row.value === 'string') return row.value.toLowerCase() === 'true';
    return Boolean(row.value);
  }

  async recordAudit(entry: MonetizationAuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx || this.prisma;
    await client.monetizationAuditLog.create({
      data: {
        id: generateUuidV7(),
        actorUserId: entry.actorUserId ?? null,
        actorRole: entry.actorRole ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        beforeJson: entry.beforeJson !== undefined ? (entry.beforeJson as any) : undefined,
        afterJson: entry.afterJson !== undefined ? (entry.afterJson as any) : undefined,
        reason: entry.reason ?? null,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ?? null,
      },
    });
  }
}

export const monetizationSettingsService = new MonetizationSettingsService();

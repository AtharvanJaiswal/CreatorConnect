import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { PrismaClient } from '@creatorconnect/database';
import {
  AdminProvisionerService,
  SupabaseAdminHttpClient,
  type AdminProvisionerCache,
} from '../../../../apps/api/src/modules/auth/admin-provisioner.service.js';
import { RedisCacheService } from '../../../../apps/api/src/services/redis-cache.js';

interface CliOptions {
  email?: string;
  password?: string;
  adminRole?: string;
  firstName?: string;
  lastName?: string;
  envFile?: string;
}

function parseCliArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg?.startsWith('--')) continue;
    const eqIdx = arg.indexOf('=');
    const key = eqIdx >= 0 ? arg.slice(2, eqIdx) : arg.slice(2);
    const value = eqIdx >= 0 ? arg.slice(eqIdx + 1) : argv[++i];
    if (value === undefined) continue;

    switch (key) {
      case 'email':
        opts.email = value;
        break;
      case 'password':
        opts.password = value;
        break;
      case 'admin-role':
      case 'role':
        opts.adminRole = value;
        break;
      case 'first-name':
        opts.firstName = value;
        break;
      case 'last-name':
        opts.lastName = value;
        break;
      case 'env-file':
        opts.envFile = value;
        break;
      default:
        break;
    }
  }
  return opts;
}

function loadEnvIfNeeded(envFile?: string): void {
  const candidates = envFile
    ? [path.resolve(process.cwd(), envFile)]
    : [path.resolve(process.cwd(), '.env')];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      dotenv.config({ path: candidate, override: Boolean(envFile) });
      break;
    }
  }
}

async function createOptionalCache(redisUrl?: string): Promise<{
  cache?: AdminProvisionerCache;
  close: () => Promise<void>;
}> {
  if (!redisUrl) {
    return { close: async () => {} };
  }

  const redisCache = new RedisCacheService(redisUrl);
  await redisCache.connect();
  return {
    cache: redisCache,
    close: async () => {
      await redisCache.disconnect();
    },
  };
}

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2));
  loadEnvIfNeeded(args.envFile);

  const email = args.email || process.env.ADMIN_EMAIL;
  const password = args.password || process.env.ADMIN_PASSWORD;
  const adminRoleName = args.adminRole || process.env.ADMIN_RBAC_ROLE || 'SUPER_ADMIN';
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!email) {
    throw new Error('Target admin email is required (--email or ADMIN_EMAIL).');
  }
  if (!password) {
    throw new Error('Target admin password is required (--password or ADMIN_PASSWORD).');
  }

  const supabaseAdmin = new SupabaseAdminHttpClient({
    supabaseUrl,
    serviceRoleKey,
  });

  const prisma = new PrismaClient();
  const redisHandle = await createOptionalCache(process.env.REDIS_URL);

  try {
    const service = new AdminProvisionerService({
      supabaseAdmin,
      prisma,
      cache: redisHandle.cache,
    });

    const result = await service.provisionAdmin({
      email,
      password,
      adminRoleName,
      ...(args.firstName ? { firstName: args.firstName } : {}),
      ...(args.lastName ? { lastName: args.lastName } : {}),
      actorUserAgent: 'creatorconnect-provision-admin-cli',
    });

    console.info(JSON.stringify({ ok: true, result }));
  } finally {
    await redisHandle.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify({
      ok: false,
      error: err instanceof Error ? err.message : 'Provisioning failed',
    }),
  );
  process.exitCode = 1;
});

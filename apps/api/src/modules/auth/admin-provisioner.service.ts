import { PrismaClient, RoleType, UserStatus } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { AppError, IdentityEmailConflictError } from '../../errors/app-error.js';

export class AdminProvisioningValidationError extends AppError {
  constructor(detail: string) {
    super(400, 'ADMIN_PROVISIONING_VALIDATION_ERROR', 'Validation Error', detail);
  }
}

export interface SupabaseAdminUser {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

export interface SupabaseAdminCreateUserInput {
  email: string;
  password: string;
  emailConfirm: boolean;
  appMetadata: Record<string, unknown>;
  userMetadata?: Record<string, unknown>;
}

export interface SupabaseAdminUpdateUserInput {
  password: string;
  emailConfirm: boolean;
  appMetadata: Record<string, unknown>;
  userMetadata?: Record<string, unknown>;
}

export interface SupabaseAdminAuthClient {
  getUserByEmail(email: string): Promise<SupabaseAdminUser | null>;
  createUser(input: SupabaseAdminCreateUserInput): Promise<SupabaseAdminUser>;
  updateUserById(userId: string, input: SupabaseAdminUpdateUserInput): Promise<SupabaseAdminUser>;
}

export interface AdminProvisionerCache {
  invalidateUser(userId: string, supabaseAuthId: string): Promise<boolean>;
}

export interface AdminProvisionerLogger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
}

export interface AdminProvisionerPrisma {
  $transaction<T>(fn: (tx: PrismaClient) => Promise<T>): Promise<T>;
}

export interface ProvisionAdminInput {
  email: string;
  password: string;
  adminRoleName?: string;
  firstName?: string | null;
  lastName?: string | null;
  actorIpAddress?: string | null;
  actorUserAgent?: string | null;
}

export interface ProvisionAdminResult {
  authUserId: string;
  publicUserId: string;
  email: string;
  authAction: 'created' | 'updated';
  platformRoles: RoleType[];
  adminRole: string;
  status: UserStatus;
}

export const DEFAULT_ADMIN_PASSWORD_POLICY = {
  minLength: 8,
  maxLength: 128,
} as const;

const SENSITIVE_KEY_PATTERN = /(password|secret|token|key|authorization|credential|cookie)/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates that an admin password satisfies baseline complexity requirements
 * without ever echoing the candidate password back in error messages.
 */
export function validateAdminPassword(password: string): void {
  if (typeof password !== 'string' || password.length === 0) {
    throw new AdminProvisioningValidationError('Admin password is required.');
  }
  if (password.length < DEFAULT_ADMIN_PASSWORD_POLICY.minLength) {
    throw new AdminProvisioningValidationError(
      `Admin password must be at least ${DEFAULT_ADMIN_PASSWORD_POLICY.minLength} characters long.`,
    );
  }
  if (password.length > DEFAULT_ADMIN_PASSWORD_POLICY.maxLength) {
    throw new AdminProvisioningValidationError(
      `Admin password must not exceed ${DEFAULT_ADMIN_PASSWORD_POLICY.maxLength} characters.`,
    );
  }
  if (!/[A-Z]/.test(password)) {
    throw new AdminProvisioningValidationError(
      'Admin password must contain at least one uppercase letter.',
    );
  }
  if (!/[a-z]/.test(password)) {
    throw new AdminProvisioningValidationError(
      'Admin password must contain at least one lowercase letter.',
    );
  }
  if (!/[0-9]/.test(password)) {
    throw new AdminProvisioningValidationError(
      'Admin password must contain at least one numeric digit.',
    );
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    throw new AdminProvisioningValidationError(
      'Admin password must contain at least one special character.',
    );
  }
}

/**
 * Recursively clones structured metadata and redacts sensitive fields prior to logging.
 */
export function sanitizeLogMetadata(meta: Record<string, unknown>): Record<string, unknown> {
  const redactValue = (key: string, value: unknown): unknown => {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      return '[REDACTED]';
    }
    if (Array.isArray(value)) {
      return value.map((item) =>
        item && typeof item === 'object'
          ? sanitizeLogMetadata(item as Record<string, unknown>)
          : item,
      );
    }
    if (value && typeof value === 'object') {
      return sanitizeLogMetadata(value as Record<string, unknown>);
    }
    return value;
  };

  const sanitized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    sanitized[k] = redactValue(k, v);
  }
  return sanitized;
}

const DEFAULT_LOGGER: AdminProvisionerLogger = {
  info(message, meta) {
    const safeMeta = meta ? sanitizeLogMetadata(meta) : undefined;
    console.info(
      JSON.stringify({ level: 'info', message, ...(safeMeta ? { meta: safeMeta } : {}) }),
    );
  },
  warn(message, meta) {
    const safeMeta = meta ? sanitizeLogMetadata(meta) : undefined;
    console.warn(
      JSON.stringify({ level: 'warn', message, ...(safeMeta ? { meta: safeMeta } : {}) }),
    );
  },
};

export interface SupabaseAdminHttpClientOptions {
  supabaseUrl: string;
  serviceRoleKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxPages?: number;
}

/**
 * Lightweight GoTrue Admin REST adapter using Node's native fetch API.
 * Never embeds credentials in thrown error messages.
 */
export class SupabaseAdminHttpClient implements SupabaseAdminAuthClient {
  private readonly baseUrl: string;
  private readonly serviceRoleKey: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly maxPages: number;

  constructor(options: SupabaseAdminHttpClientOptions) {
    const cleanedUrl = options.supabaseUrl?.trim().replace(/\/+$/, '');
    if (!cleanedUrl || !/^https?:\/\//i.test(cleanedUrl)) {
      throw new AdminProvisioningValidationError('Valid SUPABASE_URL is required.');
    }
    if (!options.serviceRoleKey || options.serviceRoleKey.trim().length === 0) {
      throw new AdminProvisioningValidationError('SUPABASE_SERVICE_ROLE_KEY is required.');
    }
    this.baseUrl = cleanedUrl;
    this.serviceRoleKey = options.serviceRoleKey.trim();
    this.fetchFn = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxPages = options.maxPages ?? 20;
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: {
        'Content-Type': 'application/json',
        apikey: this.serviceRoleKey,
        Authorization: `Bearer ${this.serviceRoleKey}`,
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const body = (await response.json()) as { msg?: string; message?: string; error?: string };
        detail = body.msg || body.message || body.error || detail;
      } catch {
        // Ignore unparseable response bodies
      }
      throw new Error(`Supabase Auth Admin API error (${response.status}): ${detail}`);
    }

    return (await response.json()) as T;
  }

  public async getUserByEmail(email: string): Promise<SupabaseAdminUser | null> {
    const normalized = email.trim().toLowerCase();
    const perPage = 100;

    for (let page = 1; page <= this.maxPages; page++) {
      const payload = await this.request<{ users?: SupabaseAdminUser[] }>(
        `/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
        { method: 'GET' },
      );

      const users = Array.isArray(payload.users) ? payload.users : [];
      const match = users.find((u) => (u.email ?? '').trim().toLowerCase() === normalized);
      if (match) {
        return match;
      }
      if (users.length < perPage) {
        return null;
      }
    }

    return null;
  }

  public async createUser(input: SupabaseAdminCreateUserInput): Promise<SupabaseAdminUser> {
    return await this.request<SupabaseAdminUser>('/auth/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        email_confirm: input.emailConfirm,
        app_metadata: input.appMetadata,
        ...(input.userMetadata ? { user_metadata: input.userMetadata } : {}),
      }),
    });
  }

  public async updateUserById(
    userId: string,
    input: SupabaseAdminUpdateUserInput,
  ): Promise<SupabaseAdminUser> {
    return await this.request<SupabaseAdminUser>(
      `/auth/v1/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          password: input.password,
          email_confirm: input.emailConfirm,
          app_metadata: input.appMetadata,
          ...(input.userMetadata ? { user_metadata: input.userMetadata } : {}),
        }),
      },
    );
  }
}

export interface AdminProvisionerDependencies {
  supabaseAdmin: SupabaseAdminAuthClient;
  prisma: AdminProvisionerPrisma;
  cache?: AdminProvisionerCache | undefined;
  logger?: AdminProvisionerLogger | undefined;
}

/**
 * Idempotent admin provisioning and credential-reset service synchronizing
 * Supabase Auth (`auth.users`) with PostgreSQL RBAC (`users`, `user_roles`, `admin_user_roles`).
 */
export class AdminProvisionerService {
  private readonly supabaseAdmin: SupabaseAdminAuthClient;
  private readonly prisma: AdminProvisionerPrisma;
  private readonly cache: AdminProvisionerCache | undefined;
  private readonly logger: AdminProvisionerLogger;

  constructor(deps: AdminProvisionerDependencies) {
    this.supabaseAdmin = deps.supabaseAdmin;
    this.prisma = deps.prisma;
    this.cache = deps.cache;
    this.logger = deps.logger ?? DEFAULT_LOGGER;
  }

  public async provisionAdmin(input: ProvisionAdminInput): Promise<ProvisionAdminResult> {
    const normalizedEmail = (input.email ?? '').trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      throw new AdminProvisioningValidationError('A valid admin email address is required.');
    }

    validateAdminPassword(input.password);

    const adminRoleName = (input.adminRoleName ?? 'SUPER_ADMIN').trim().toUpperCase();
    if (!adminRoleName) {
      throw new AdminProvisioningValidationError('Admin RBAC role name cannot be empty.');
    }

    // Step 1: O(1)/bounded lookup and idempotent password/claim sync in Supabase Auth
    const existingAuthUser = await this.supabaseAdmin.getUserByEmail(normalizedEmail);
    const existingAppMeta =
      existingAuthUser?.app_metadata && typeof existingAuthUser.app_metadata === 'object'
        ? existingAuthUser.app_metadata
        : {};
    const existingUserMeta =
      existingAuthUser?.user_metadata && typeof existingAuthUser.user_metadata === 'object'
        ? existingAuthUser.user_metadata
        : {};

    const priorRoles = Array.isArray(existingAppMeta.roles)
      ? existingAppMeta.roles.filter((r): r is string => typeof r === 'string')
      : [];
    const mergedAppRoles = Array.from(new Set([...priorRoles, adminRoleName, 'ADMIN']));

    const mergedAppMetadata: Record<string, unknown> = {
      ...existingAppMeta,
      role: adminRoleName,
      roles: mergedAppRoles,
      is_admin: true,
    };

    const mergedUserMetadata: Record<string, unknown> = {
      ...existingUserMeta,
      email_verified: true,
    };

    let authUser: SupabaseAdminUser;
    let authAction: 'created' | 'updated';

    if (existingAuthUser) {
      authUser = await this.supabaseAdmin.updateUserById(existingAuthUser.id, {
        password: input.password,
        emailConfirm: true,
        appMetadata: mergedAppMetadata,
        userMetadata: mergedUserMetadata,
      });
      authAction = 'updated';
    } else {
      authUser = await this.supabaseAdmin.createUser({
        email: normalizedEmail,
        password: input.password,
        emailConfirm: true,
        appMetadata: mergedAppMetadata,
        userMetadata: mergedUserMetadata,
      });
      authAction = 'created';
    }

    // Step 2: Atomic PostgreSQL RBAC synchronization
    const dbOutcome = await this.prisma.$transaction(async (tx) => {
      const adminPlatformRole = await tx.role.upsert({
        where: { name: RoleType.ADMIN },
        update: {},
        create: {
          id: generateUuidV7(),
          name: RoleType.ADMIN,
          description: 'Platform Administrator',
        },
      });

      const targetAdminRole = await tx.adminRole.upsert({
        where: { name: adminRoleName },
        update: {},
        create: {
          id: generateUuidV7(),
          name: adminRoleName,
          description:
            adminRoleName === 'SUPER_ADMIN'
              ? 'Unrestricted Super Administrator'
              : `Administrative Role: ${adminRoleName}`,
          isSystem: adminRoleName === 'SUPER_ADMIN',
        },
      });

      if (adminRoleName === 'SUPER_ADMIN') {
        const wildcardPermission = await tx.adminPermission.upsert({
          where: { name: '*' },
          update: {},
          create: {
            id: generateUuidV7(),
            name: '*',
            description: 'Universal administrative super-permission',
            module: 'system',
          },
        });

        await tx.adminRolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: targetAdminRole.id,
              permissionId: wildcardPermission.id,
            },
          },
          update: {},
          create: {
            id: generateUuidV7(),
            roleId: targetAdminRole.id,
            permissionId: wildcardPermission.id,
          },
        });
      }

      const [bySub, byEmail] = await Promise.all([
        tx.user.findUnique({ where: { supabaseAuthId: authUser.id } }),
        tx.user.findUnique({ where: { email: normalizedEmail } }),
      ]);

      if (bySub && byEmail && bySub.id !== byEmail.id) {
        throw new IdentityEmailConflictError(
          `Email '${normalizedEmail}' conflicts with another existing CreatorConnect account.`,
        );
      }

      const matchedUser = bySub ?? byEmail;
      const profileUpdates = {
        supabaseAuthId: authUser.id,
        email: normalizedEmail,
        status: UserStatus.ACTIVE,
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
      };

      const dbUser = matchedUser
        ? await tx.user.update({
            where: { id: matchedUser.id },
            data: profileUpdates,
          })
        : await tx.user.create({
            data: {
              id: generateUuidV7(),
              ...profileUpdates,
            },
          });

      await tx.userRole.upsert({
        where: {
          userId_roleId: {
            userId: dbUser.id,
            roleId: adminPlatformRole.id,
          },
        },
        update: {},
        create: {
          id: generateUuidV7(),
          userId: dbUser.id,
          roleId: adminPlatformRole.id,
        },
      });

      await tx.adminUserRole.upsert({
        where: {
          userId_roleId: {
            userId: dbUser.id,
            roleId: targetAdminRole.id,
          },
        },
        update: {},
        create: {
          id: generateUuidV7(),
          userId: dbUser.id,
          roleId: targetAdminRole.id,
        },
      });

      const currentUserRoles = await tx.userRole.findMany({
        where: { userId: dbUser.id },
        include: { role: true },
      });
      const platformRoles = currentUserRoles.map((ur) => ur.role.name);

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: dbUser.id,
          action: authAction === 'created' ? 'ADMIN_PROVISIONED' : 'ADMIN_CREDENTIALS_RESET',
          entity: 'User',
          entityId: dbUser.id,
          ipAddress: input.actorIpAddress ?? null,
          userAgent: input.actorUserAgent ?? null,
          metadata: sanitizeLogMetadata({
            supabaseAuthId: authUser.id,
            email: normalizedEmail,
            adminRole: adminRoleName,
            platformRoles,
            authAction,
          }) as object,
        },
      });

      return {
        publicUserId: dbUser.id,
        status: dbUser.status,
        platformRoles,
      };
    });

    if (this.cache) {
      await this.cache.invalidateUser(dbOutcome.publicUserId, authUser.id);
    }

    this.logger.info('Admin account provisioned/synchronized cleanly', {
      authUserId: authUser.id,
      publicUserId: dbOutcome.publicUserId,
      email: normalizedEmail,
      authAction,
      adminRole: adminRoleName,
      platformRoles: dbOutcome.platformRoles,
    });

    return {
      authUserId: authUser.id,
      publicUserId: dbOutcome.publicUserId,
      email: normalizedEmail,
      authAction,
      platformRoles: dbOutcome.platformRoles,
      adminRole: adminRoleName,
      status: dbOutcome.status,
    };
  }
}

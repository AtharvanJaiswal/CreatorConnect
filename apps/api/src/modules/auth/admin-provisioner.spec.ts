import { describe, expect, it, vi } from 'vitest';
import { RoleType, UserStatus } from '@creatorconnect/database';
import {
  AdminProvisionerService,
  AdminProvisioningValidationError,
  SupabaseAdminHttpClient,
  sanitizeLogMetadata,
  validateAdminPassword,
  type AdminProvisionerCache,
  type AdminProvisionerLogger,
  type AdminProvisionerPrisma,
  type SupabaseAdminAuthClient,
  type SupabaseAdminUser,
} from './admin-provisioner.service.js';
import { IdentityEmailConflictError } from '../../errors/app-error.js';

interface MockDbState {
  roles: Array<{ id: string; name: RoleType; description?: string | null }>;
  adminRoles: Array<{ id: string; name: string; description?: string | null; isSystem: boolean }>;
  adminPermissions: Array<{ id: string; name: string; module: string }>;
  adminRolePermissions: Array<{ id: string; roleId: string; permissionId: string }>;
  users: Array<{
    id: string;
    supabaseAuthId: string;
    email: string;
    status: UserStatus;
    firstName?: string | null;
    lastName?: string | null;
  }>;
  userRoles: Array<{ id: string; userId: string; roleId: string }>;
  adminUserRoles: Array<{ id: string; userId: string; roleId: string }>;
  auditLogs: Array<{
    id: string;
    userId: string;
    action: string;
    metadata: Record<string, unknown>;
  }>;
}

function createInMemoryPrisma(initial?: Partial<MockDbState>): {
  prisma: AdminProvisionerPrisma;
  state: MockDbState;
} {
  const state: MockDbState = {
    roles: initial?.roles ?? [],
    adminRoles: initial?.adminRoles ?? [],
    adminPermissions: initial?.adminPermissions ?? [],
    adminRolePermissions: initial?.adminRolePermissions ?? [],
    users: initial?.users ?? [],
    userRoles: initial?.userRoles ?? [],
    adminUserRoles: initial?.adminUserRoles ?? [],
    auditLogs: initial?.auditLogs ?? [],
  };

  const tx = {
    role: {
      upsert: async ({ where, create }: any) => {
        let row = state.roles.find((r) => r.name === where.name);
        if (!row) {
          row = { id: create.id, name: create.name, description: create.description };
          state.roles.push(row);
        }
        return row;
      },
    },
    adminRole: {
      upsert: async ({ where, create }: any) => {
        let row = state.adminRoles.find((r) => r.name === where.name);
        if (!row) {
          row = {
            id: create.id,
            name: create.name,
            description: create.description,
            isSystem: create.isSystem,
          };
          state.adminRoles.push(row);
        }
        return row;
      },
    },
    adminPermission: {
      upsert: async ({ where, create }: any) => {
        let row = state.adminPermissions.find((p) => p.name === where.name);
        if (!row) {
          row = { id: create.id, name: create.name, module: create.module };
          state.adminPermissions.push(row);
        }
        return row;
      },
    },
    adminRolePermission: {
      upsert: async ({ where, create }: any) => {
        let row = state.adminRolePermissions.find(
          (rp) =>
            rp.roleId === where.roleId_permissionId.roleId &&
            rp.permissionId === where.roleId_permissionId.permissionId,
        );
        if (!row) {
          row = {
            id: create.id,
            roleId: create.roleId,
            permissionId: create.permissionId,
          };
          state.adminRolePermissions.push(row);
        }
        return row;
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.supabaseAuthId) {
          return state.users.find((u) => u.supabaseAuthId === where.supabaseAuthId) ?? null;
        }
        if (where.email) {
          return state.users.find((u) => u.email === where.email) ?? null;
        }
        return null;
      },
      create: async ({ data }: any) => {
        const created = { ...data };
        state.users.push(created);
        return created;
      },
      update: async ({ where, data }: any) => {
        const idx = state.users.findIndex((u) => u.id === where.id);
        state.users[idx] = { ...state.users[idx], ...data };
        return state.users[idx];
      },
    },
    userRole: {
      upsert: async ({ where, create }: any) => {
        let row = state.userRoles.find(
          (ur) =>
            ur.userId === where.userId_roleId.userId && ur.roleId === where.userId_roleId.roleId,
        );
        if (!row) {
          row = { id: create.id, userId: create.userId, roleId: create.roleId };
          state.userRoles.push(row);
        }
        return row;
      },
      findMany: async ({ where }: any) =>
        state.userRoles
          .filter((ur) => ur.userId === where.userId)
          .map((ur) => ({
            ...ur,
            role: state.roles.find((r) => r.id === ur.roleId)!,
          })),
    },
    adminUserRole: {
      upsert: async ({ where, create }: any) => {
        let row = state.adminUserRoles.find(
          (aur) =>
            aur.userId === where.userId_roleId.userId && aur.roleId === where.userId_roleId.roleId,
        );
        if (!row) {
          row = { id: create.id, userId: create.userId, roleId: create.roleId };
          state.adminUserRoles.push(row);
        }
        return row;
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        state.auditLogs.push(data);
        return data;
      },
    },
  };

  return {
    state,
    prisma: {
      $transaction: async (fn) => await fn(tx as any),
    },
  };
}

describe('AdminProvisionerService', () => {
  it('enforces password complexity without leaking the password in errors', () => {
    const weakPasswords = [
      '',
      'Short1!',
      'alllowercase1!',
      'ALLUPPERCASE1!',
      'NoDigitsHere!',
      'NoSpecialChars1',
    ];

    for (const candidate of weakPasswords) {
      try {
        validateAdminPassword(candidate);
        expect.fail(
          `Expected weak password check to throw for candidate length=${candidate.length}`,
        );
      } catch (err) {
        expect(err).toBeInstanceOf(AdminProvisioningValidationError);
        if (candidate.length > 0) {
          expect((err as Error).message).not.toContain(candidate);
        }
      }
    }

    expect(() => validateAdminPassword('StrongPass@123')).not.toThrow();
  });

  it('redacts sensitive secrets recursively from structured metadata', () => {
    const cleaned = sanitizeLogMetadata({
      email: 'admin@example.com',
      password: 'TopSecretPassword!1',
      serviceRoleKey: 'eyJhbGciOi...',
      nested: {
        accessToken: 'abc.def.ghi',
        role: 'SUPER_ADMIN',
      },
    });

    expect(cleaned).toEqual({
      email: 'admin@example.com',
      password: '[REDACTED]',
      serviceRoleKey: '[REDACTED]',
      nested: {
        accessToken: '[REDACTED]',
        role: 'SUPER_ADMIN',
      },
    });
  });

  it('creates a brand-new confirmed SUPER_ADMIN account and PostgreSQL RBAC grants when absent', async () => {
    const { prisma, state } = createInMemoryPrisma();
    const authUsers: SupabaseAdminUser[] = [];

    const supabaseAdmin: SupabaseAdminAuthClient = {
      getUserByEmail: vi.fn(async (email) => authUsers.find((u) => u.email === email) ?? null),
      createUser: vi.fn(async (input) => {
        const created: SupabaseAdminUser = {
          id: 'supabase-auth-new-1',
          email: input.email,
          email_confirmed_at: new Date().toISOString(),
          app_metadata: input.appMetadata,
          user_metadata: input.userMetadata,
        };
        authUsers.push(created);
        return created;
      }),
      updateUserById: vi.fn(),
    };

    const loggedMeta: Record<string, unknown>[] = [];
    const logger: AdminProvisionerLogger = {
      info: vi.fn((_msg, meta) => {
        if (meta) loggedMeta.push(meta);
      }),
      warn: vi.fn(),
    };

    const cache: AdminProvisionerCache = {
      invalidateUser: vi.fn(async () => true),
    };

    const service = new AdminProvisionerService({ supabaseAdmin, prisma, cache, logger });
    const result = await service.provisionAdmin({
      email: 'NewAdmin@Example.com ',
      password: 'ValidAdmin#2026',
    });

    expect(result).toMatchObject({
      authUserId: 'supabase-auth-new-1',
      email: 'newadmin@example.com',
      authAction: 'created',
      platformRoles: ['ADMIN'],
      adminRole: 'SUPER_ADMIN',
      status: 'ACTIVE',
    });
    expect(supabaseAdmin.createUser).toHaveBeenCalledOnce();
    expect(authUsers[0]?.app_metadata).toEqual({
      role: 'SUPER_ADMIN',
      roles: ['SUPER_ADMIN', 'ADMIN'],
      is_admin: true,
    });
    expect(state.adminPermissions.map((p) => p.name)).toContain('*');
    expect(state.adminUserRoles).toHaveLength(1);
    expect(state.userRoles).toHaveLength(1);
    expect(cache.invalidateUser).toHaveBeenCalledWith(result.publicUserId, 'supabase-auth-new-1');
    expect(JSON.stringify(loggedMeta)).not.toContain('ValidAdmin#2026');
  });

  it('updates an existing user password, preserves app_metadata provider keys, activates suspended account, and promotes idempotently', async () => {
    const authId = 'b22d8a7e-1406-4b96-bd03-ab3b8da97f22';
    const { prisma, state } = createInMemoryPrisma({
      roles: [{ id: 'role-creator', name: RoleType.CREATOR }],
      users: [
        {
          id: 'public-user-1',
          supabaseAuthId: authId,
          email: 'staff@example.com',
          status: UserStatus.SUSPENDED,
        },
      ],
      userRoles: [{ id: 'ur-1', userId: 'public-user-1', roleId: 'role-creator' }],
    });

    let storedUser: SupabaseAdminUser = {
      id: authId,
      email: 'staff@example.com',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { email_verified: true },
    };

    const supabaseAdmin: SupabaseAdminAuthClient = {
      getUserByEmail: vi.fn(async () => storedUser),
      createUser: vi.fn(),
      updateUserById: vi.fn(async (_id, input) => {
        storedUser = {
          ...storedUser,
          email_confirmed_at: '2026-12-08T00:00:00Z',
          app_metadata: input.appMetadata,
          user_metadata: input.userMetadata,
        };
        return storedUser;
      }),
    };

    const service = new AdminProvisionerService({ supabaseAdmin, prisma });
    const firstRun = await service.provisionAdmin({
      email: 'staff@example.com',
      password: 'ResetAdmin#2026',
    });
    const secondRun = await service.provisionAdmin({
      email: 'staff@example.com',
      password: 'ResetAdmin#2026',
    });

    expect(firstRun.authAction).toBe('updated');
    expect(secondRun.authAction).toBe('updated');
    expect(firstRun.publicUserId).toBe('public-user-1');
    expect(firstRun.status).toBe('ACTIVE');
    expect(firstRun.platformRoles).toEqual(expect.arrayContaining(['CREATOR', 'ADMIN']));
    expect(storedUser.app_metadata).toEqual({
      provider: 'email',
      providers: ['email'],
      role: 'SUPER_ADMIN',
      roles: ['SUPER_ADMIN', 'ADMIN'],
      is_admin: true,
    });
    // Repeat execution converges cleanly without duplicate junction rows
    expect(state.userRoles).toHaveLength(2);
    expect(state.adminUserRoles).toHaveLength(1);
    expect(state.auditLogs).toHaveLength(2);
  });

  it('throws IdentityEmailConflictError when supabaseAuthId and email belong to distinct database rows', async () => {
    const { prisma } = createInMemoryPrisma({
      users: [
        {
          id: 'user-a',
          supabaseAuthId: 'auth-a',
          email: 'other@example.com',
          status: UserStatus.ACTIVE,
        },
        {
          id: 'user-b',
          supabaseAuthId: 'auth-b',
          email: 'target@example.com',
          status: UserStatus.ACTIVE,
        },
      ],
    });

    const supabaseAdmin: SupabaseAdminAuthClient = {
      getUserByEmail: vi.fn(async () => ({ id: 'auth-a', email: 'target@example.com' })),
      createUser: vi.fn(),
      updateUserById: vi.fn(async (id) => ({ id, email: 'target@example.com' })),
    };

    const service = new AdminProvisionerService({ supabaseAdmin, prisma });
    await expect(
      service.provisionAdmin({ email: 'target@example.com', password: 'ValidAdmin#2026' }),
    ).rejects.toBeInstanceOf(IdentityEmailConflictError);
  });

  it('SupabaseAdminHttpClient paginates exact email lookup and omits service keys from error messages', async () => {
    const pageOneUsers = Array.from({ length: 100 }, (_, i) => ({
      id: `u-${i}`,
      email: `user${i}@example.com`,
    }));

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ users: pageOneUsers }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          users: [{ id: 'target-auth-id', email: 'admin@example.com' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ msg: 'internal failure' }),
      });

    const client = new SupabaseAdminHttpClient({
      supabaseUrl: 'https://example.supabase.co/',
      serviceRoleKey: 'super-secret-service-key',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const found = await client.getUserByEmail('ADMIN@example.com');
    expect(found?.id).toBe('target-auth-id');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await expect(
      client.updateUserById('target-auth-id', {
        password: 'ValidAdmin#2026',
        emailConfirm: true,
        appMetadata: {},
      }),
    ).rejects.toThrow('Supabase Auth Admin API error (500): internal failure');

    try {
      await client.updateUserById('target-auth-id', {
        password: 'ValidAdmin#2026',
        emailConfirm: true,
        appMetadata: {},
      });
    } catch (err) {
      expect((err as Error).message).not.toContain('super-secret-service-key');
    }
  });
});

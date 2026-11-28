import type { SelfSelectableRole, SyncUserResponse } from '@creatorconnect/contracts';
import { RoleType } from '@creatorconnect/database';
import { IUserRepository, userRepository } from '../../repositories/user.repository.js';
import { IdentityEmailConflictError, RoleEscalationAttemptError } from '../../errors/app-error.js';
import { toUserResponse } from '../users/user-response.mapper.js';

const ALLOWED_SELF_ROLES: SelfSelectableRole[] = ['CREATOR', 'PROFESSIONAL', 'BRAND', 'PODCASTER'];

export class AuthService {
  private userRepo: IUserRepository;

  constructor(repo?: IUserRepository) {
    this.userRepo = repo || userRepository;
  }

  /**
   * Synchronizes external Supabase identity to internal CreatorConnect User model.
   * Enforces:
   * 1. Sub is canonical external identity
   * 2. Email collision safety (no automatic merge)
   * 3. Role escalation rejection (ADMIN cannot be self-selected)
   * 4. Atomic PostgreSQL transaction
   */
  public async syncUser(
    sub: string,
    email: string,
    preferredRole?: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<SyncUserResponse> {
    const normalizedEmail = email.trim().toLowerCase();

    // 1. Check if user already exists by supabaseAuthId
    const existingBySub = await this.userRepo.findBySub(sub);
    if (existingBySub) {
      let currentRoles = existingBySub.roles;
      if (
        currentRoles.length === 0 &&
        preferredRole &&
        ALLOWED_SELF_ROLES.includes(preferredRole as SelfSelectableRole)
      ) {
        await this.userRepo.assignRole(existingBySub.id, preferredRole as RoleType);
        currentRoles = [preferredRole as RoleType];
        existingBySub.roles = currentRoles;
      }

      return {
        user: toUserResponse(existingBySub),
        isNewUser: false,
      };
    }

    // 2. Email collision check: If email belongs to another user with a different sub, NEVER merge
    const existingByEmail = await this.userRepo.findByEmail(normalizedEmail);
    if (existingByEmail) {
      if (existingByEmail.supabaseAuthId === sub) {
        return {
          user: toUserResponse(existingByEmail),
          isNewUser: false,
        };
      }
      throw new IdentityEmailConflictError(
        `Email '${normalizedEmail}' is already registered to another CreatorConnect identity. Account merge is prohibited.`,
      );
    }

    // 3. Role assignment validation: reject ADMIN and unauthorized roles
    let assignedRole: RoleType = RoleType.CREATOR;

    if (preferredRole !== undefined) {
      if (
        preferredRole === 'ADMIN' ||
        !ALLOWED_SELF_ROLES.includes(preferredRole as SelfSelectableRole)
      ) {
        throw new RoleEscalationAttemptError(
          `Cannot self-assign role '${preferredRole}'. Allowed onboarding roles: ${ALLOWED_SELF_ROLES.join(', ')}`,
        );
      }
      assignedRole = preferredRole as RoleType;
    }

    // 4. Create user with role and audit log atomically in PostgreSQL
    try {
      const createdUser = await this.userRepo.createUserWithRole(
        {
          supabaseAuthId: sub,
          email: normalizedEmail,
          roleName: assignedRole,
        },
        ipAddress,
        userAgent,
      );

      return {
        user: toUserResponse(createdUser),
        isNewUser: true,
      };
    } catch (err: any) {
      // Concurrency race hardening (F-04): If losing concurrent sync request hits unique constraint (P2002),
      // safely reload ONLY using the verified Supabase subject claim.
      if (err.code === 'P2002' || err?.message?.includes('Unique constraint')) {
        const reloadedUser = await this.userRepo.findBySub(sub);
        if (reloadedUser) {
          return {
            user: toUserResponse(reloadedUser),
            isNewUser: false,
          };
        }

        // If not found by sub, the unique constraint conflict was on email (different identity).
        // Enforce anti-email-merging invariant: Never merge accounts!
        const existingByEmail = await this.userRepo.findByEmail(normalizedEmail);
        if (existingByEmail && existingByEmail.supabaseAuthId !== sub) {
          throw new IdentityEmailConflictError(
            `Email '${normalizedEmail}' is already registered to another CreatorConnect identity. Account merge is prohibited.`,
          );
        }
      }
      throw err;
    }
  }
}

export const authService = new AuthService();

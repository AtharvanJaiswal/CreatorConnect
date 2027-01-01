import { describe, expect, it, vi } from 'vitest';
import {
  CleanupOrchestrator,
  DependentRecordCleaner,
  parseCliArgs,
  TestUserMatcher,
  type CandidateUserRow,
} from './cleanup-test-users.js';

function makeCandidate(overrides: Partial<CandidateUserRow> = {}): CandidateUserRow {
  return {
    id: '018f0000-0000-7000-8000-000000000001',
    supabaseAuthId: 'sub_test_1',
    email: 'user_a_17761001@creatorconnect.test',
    firstName: 'Test',
    lastName: 'User',
    status: 'ACTIVE',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    userRoles: [{ role: { name: 'CREATOR' } }],
    adminUserRoles: [],
    ...overrides,
  };
}

describe('cleanup-test-users SOLID matcher, dry-run, and safety guards', () => {
  it('defaults to --dry-run unless --execute is explicitly provided', () => {
    expect(parseCliArgs([])).toEqual({ execute: false, limit: undefined });
    expect(parseCliArgs(['--dry-run', '--limit=25'])).toEqual({ execute: false, limit: 25 });
    expect(parseCliArgs(['--execute', '--limit=10'])).toEqual({ execute: true, limit: 10 });
  });

  it('matches only synthetic Test User accounts and strictly excludes real users and admins', () => {
    const matcher = new TestUserMatcher();

    expect(matcher.evaluate(makeCandidate()).matched).toBe(true);
    expect(
      matcher.evaluate(
        makeCandidate({
          email: 'brand_99@creatorconnect.test',
          firstName: 'Test',
          lastName: 'User',
        }),
      ).matched,
    ).toBe(true);

    // Must reject admin roles even on @creatorconnect.test
    const adminCandidate = matcher.evaluate(
      makeCandidate({
        userRoles: [{ role: { name: 'SUPER_ADMIN' } }],
      }),
    );
    expect(adminCandidate.matched).toBe(false);
    expect(adminCandidate.reason).toContain('Protected admin role');

    // Must reject real personal/edu domains even if displayName were "Test User"
    expect(matcher.evaluate(makeCandidate({ email: 'creator@gmail.com' })).matched).toBe(false);
    expect(matcher.evaluate(makeCandidate({ email: '24f3000587@iilm.edu' })).matched).toBe(false);

    // Must reject non-"Test User" names on @creatorconnect.test
    expect(
      matcher.evaluate(
        makeCandidate({
          email: 'realperson@creatorconnect.test',
          firstName: 'Atharvan',
          lastName: 'Jaiswal',
        }),
      ).matched,
    ).toBe(false);
  });

  it('runs dry-run without invoking transaction deletes and batches <= 50 on --execute', async () => {
    const rows = Array.from({ length: 55 }, (_, i) =>
      makeCandidate({
        id: `018f0000-0000-7000-8000-${String(i + 1).padStart(12, '0')}`,
        email: `user_a_${i}@creatorconnect.test`,
        supabaseAuthId: `auth_${i}`,
      }),
    );
    // Add 1 protected user that should be skipped
    rows.push(
      makeCandidate({
        id: '018f0000-0000-7000-8000-000000009999',
        email: 'admin@creatorconnect.test',
        userRoles: [{ role: { name: 'ADMIN' } }],
      }),
    );

    const mockPrisma = {
      user: { findMany: vi.fn().mockResolvedValue(rows) },
    } as any;

    const cleaner = new DependentRecordCleaner(mockPrisma);
    vi.spyOn(cleaner, 'countDependents').mockResolvedValue({
      notifications: 10,
      deviceTokens: 0,
      notificationCampaigns: 0,
      broadcastDeliveryLogs: 0,
      auditLogs: 5,
      messages: 0,
      conversationsParticipated: 0,
      applications: 0,
      projects: 0,
      mediaAssets: 0,
      payoutAccounts: 0,
      creatorProfiles: 55,
      brandProfiles: 0,
      userRoles: 55,
    });
    const deleteBatchSpy = vi
      .spyOn(cleaner, 'deleteBatch')
      .mockImplementation(async (batch) => batch.length);

    const deleteAuthUsersSpy = vi
      .fn()
      .mockResolvedValue({ deleted: 55, alreadyAbsent: 0, failed: 0 });
    const invalidateSpy = vi.fn().mockResolvedValue(true);

    const orchestrator = new CleanupOrchestrator(mockPrisma, {
      cleaner,
      authCleaner: { deleteAuthUsers: deleteAuthUsersSpy } as any,
      cacheInvalidator: { invalidateAfterCleanup: invalidateSpy } as any,
    });

    const dryReport = await orchestrator.run({ execute: false });
    expect(dryReport.matchedUsers).toHaveLength(55);
    expect(dryReport.skippedCandidates).toHaveLength(1);
    expect(deleteBatchSpy).not.toHaveBeenCalled();
    expect(deleteAuthUsersSpy).not.toHaveBeenCalled();

    const execReport = await orchestrator.run({ execute: true, batchSize: 50 });
    expect(deleteBatchSpy).toHaveBeenCalledTimes(2); // 50 + 5
    expect(execReport.deletedDbUsers).toBe(55);
    expect(deleteAuthUsersSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
  });
});

import { test, expect, type Page } from '@playwright/test';
import { getPrismaClient, type PrismaClient, RoleType } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { createTestJwt } from '../fixtures/auth-test-helper.js';

const API_BASE = process.env.E2E_API_URL || 'http://127.0.0.1:3000';

async function injectBrowserToken(page: Page, token: string): Promise<void> {
  await page.addInitScript((tok) => {
    window.localStorage.setItem('creatorconnect_test_access_token', tok);
    (window as { __TEST_ACCESS_TOKEN__?: string }).__TEST_ACCESS_TOKEN__ = tok;
  }, token);
}

test.describe('Admin Dynamic Community Management — End-to-End Flow', () => {
  test.describe.configure({ mode: 'serial' });

  let prisma: PrismaClient;
  const runSuffix = Date.now().toString(36);
  const superAdminId = generateUuidV7();
  const creatorId = generateUuidV7();
  const superAdminSub = `e2e-comm-admin-${runSuffix}`;
  const creatorSub = `e2e-comm-creator-${runSuffix}`;

  let superAdminToken = '';
  let creatorToken = '';
  let createdCommunityId = '';
  const communitySlug = `e2e-noida-hub-${runSuffix}`;
  const communityName = `E2E Noida Filmmakers ${runSuffix}`;

  test.beforeAll(async () => {
    prisma = getPrismaClient();

    const [adminRole, creatorRole, superAdminRbacRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { name: RoleType.ADMIN } }),
      prisma.role.findUniqueOrThrow({ where: { name: RoleType.CREATOR } }),
      prisma.adminRole.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } }),
    ]);

    await prisma.user.create({
      data: {
        id: superAdminId,
        supabaseAuthId: superAdminSub,
        email: `e2e-comm-super-${runSuffix}@creatorconnect.test`,
        firstName: 'E2E',
        lastName: 'CommunityAdmin',
        userRoles: { create: { id: generateUuidV7(), roleId: adminRole.id } },
        adminUserRoles: { create: { id: generateUuidV7(), roleId: superAdminRbacRole.id } },
      },
    });

    await prisma.user.create({
      data: {
        id: creatorId,
        supabaseAuthId: creatorSub,
        email: `e2e-comm-creator-${runSuffix}@creatorconnect.test`,
        firstName: 'Aarav',
        lastName: 'Creator',
        userRoles: { create: { id: generateUuidV7(), roleId: creatorRole.id } },
      },
    });

    superAdminToken = await createTestJwt({
      sub: superAdminSub,
      email: `e2e-comm-super-${runSuffix}@creatorconnect.test`,
    });
    creatorToken = await createTestJwt({
      sub: creatorSub,
      email: `e2e-comm-creator-${runSuffix}@creatorconnect.test`,
    });
  });

  test.afterAll(async () => {
    if (createdCommunityId) {
      await prisma.community.deleteMany({ where: { id: createdCommunityId } }).catch(() => {});
    }
    await prisma.auditLog
      .deleteMany({ where: { userId: { in: [superAdminId, creatorId] } } })
      .catch(() => {});
    await prisma.user
      .deleteMany({ where: { id: { in: [superAdminId, creatorId] } } })
      .catch(() => {});
  });

  test('admin creates, publishes, configures join policy, moderates members/posts, and archives community', async ({
    page,
    request,
  }) => {
    await injectBrowserToken(page, superAdminToken);
    await page.goto('/admin/community');

    await expect(page.locator('h1').first()).toContainText('Dynamic Communities');
    await page.getByRole('button', { name: 'Create Community' }).click();

    await page.locator('#comm-name').fill(communityName);
    await page.locator('#comm-slug').fill(communitySlug);
    await page.locator('#comm-city').fill('Noida');
    await page.locator('#comm-join-policy').selectOption('APPROVAL_REQUIRED');
    await page.locator('#comm-status').selectOption('DRAFT');
    await page
      .locator('#comm-description')
      .fill('Dynamic test community managed entirely via Admin Operations.');

    await page.locator('button[form="community-form"]').click();
    await expect(page.getByText(communityName).first()).toBeVisible();

    // Verify DRAFT community is NOT returned in public /api/v1/communities yet
    const hiddenCheck = await request.get(`${API_BASE}/api/v1/communities?search=${communitySlug}`);
    expect(hiddenCheck.status()).toBe(200);
    const hiddenJson = await hiddenCheck.json();
    expect(hiddenJson.items.some((c: { slug: string }) => c.slug === communitySlug)).toBe(false);

    // Publish community from admin row
    await page.getByRole('link', { name: communityName }).first().click();
    await expect(page.locator('h1').first()).toContainText(communityName);

    const urlParts = page.url().split('/');
    createdCommunityId = urlParts[urlParts.length - 1] || '';
    expect(createdCommunityId).toBeTruthy();

    await page.locator('#detail-status').selectOption('ACTIVE');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await expect(page.getByText('Community settings saved.')).toBeVisible();

    // Now community appears live in /api/v1/communities
    const liveCheck = await request.get(`${API_BASE}/api/v1/communities?search=${communitySlug}`);
    expect(liveCheck.status()).toBe(200);
    const liveJson = await liveCheck.json();
    expect(liveJson.items.some((c: { slug: string }) => c.slug === communitySlug)).toBe(true);

    // Toggle joinPolicy to OPEN and verify update persists
    await page.locator('#detail-join-policy').selectOption('OPEN');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await expect(page.getByText('Anyone Can Join')).toBeVisible();

    // Regular creator joins via live API
    const joinRes = await request.post(`${API_BASE}/api/v1/communities/${communitySlug}/join`, {
      headers: { Authorization: `Bearer ${creatorToken}` },
      data: { note: 'Joining for Noida shoots' },
    });
    expect(joinRes.status()).toBe(200);

    // Admin views member roster and assigns MODERATOR role
    await page.getByRole('tab', { name: 'Members & Approvals' }).click();
    await expect(page.getByText('Aarav Creator')).toBeVisible();
    await page.getByRole('button', { name: 'Change Role' }).first().click();
    await page.locator('#member-role-select').selectOption('MODERATOR');
    await page.getByRole('button', { name: 'Save Role' }).click();
    await expect(page.getByText('MODERATOR').first()).toBeVisible();

    // Admin publishes & pins an official announcement
    await page.getByRole('tab', { name: 'Posts & Announcements' }).click();
    await page
      .getByPlaceholder('Announcement headline (e.g., Welcome to our Official Hub Rules)')
      .fill('Official Hub Kickoff');
    await page
      .getByPlaceholder(
        'Share official community guidelines, seasonal updates, or pinned announcements...',
      )
      .fill('Welcome creators! Please review our production guidelines before posting gigs.');
    await page.getByRole('button', { name: 'Publish Announcement' }).click();
    await expect(page.getByText('Official announcement published.')).toBeVisible();
    await expect(page.getByText('Official Hub Kickoff')).toBeVisible();

    // Admin archives the community with confirmation
    await page.getByRole('tab', { name: 'Settings & Controls' }).click();
    await page.locator('#detail-status').selectOption('ARCHIVED');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await page.getByRole('button', { name: 'Archive Community' }).click();
    await expect(page.getByText('Community settings saved.')).toBeVisible();
  });
});

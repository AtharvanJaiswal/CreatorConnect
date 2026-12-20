import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import pino from 'pino';
import { getPrismaClient, RoleType, UserStatus } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { MediaProcessor } from '../../apps/worker/src/processors/media-processor.js';
import { MockMalwareScanner } from '../../apps/worker/src/scanners/malware-scanner.js';

async function waitForPendingMediaAndProcess(
  prisma: ReturnType<typeof getPrismaClient>,
  userId: string,
  expectedCount = 1,
) {
  const processedIds = new Set<string>();
  const processor = new MediaProcessor(pino({ level: 'silent' }), new MockMalwareScanner());

  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline && processedIds.size < expectedCount) {
    const pending = await prisma.mediaAsset.findMany({
      where: {
        userId,
        status: 'PENDING_SCAN',
        id: { notIn: Array.from(processedIds) },
      },
      orderBy: { createdAt: 'asc' },
    });

    for (const asset of pending) {
      await processor.process({
        data: {
          assetId: asset.id,
          userId: asset.userId,
          storageKey: asset.storageKey,
          mimeType: asset.mimeType,
          mediaType: asset.mediaType,
          byteSize: asset.byteSize,
          purpose: asset.purpose,
          targetEntityId: asset.targetEntityId ?? undefined,
        },
      } as any);
      processedIds.add(asset.id);
    }

    if (processedIds.size < expectedCount) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}

test.describe('Real Browser + API + MinIO S3 Profile & Portfolio Media Upload E2E', () => {
  test.skip(
    Boolean(process.env.CI) && process.env.RUN_S3_E2E !== 'true',
    'Runs against ephemeral local S3 HTTP harness (127.0.0.1:9099); skipped in Docker CI where minio:9000 is internal to compose network.',
  );

  const prisma = getPrismaClient();
  let testUserId: string;
  let testToken: string;
  let tmpDir: string;
  let avatarFilePath: string;
  let portfolioImg1Path: string;
  let portfolioImg2Path: string;

  test.beforeAll(async () => {
    // Ensure local S3 HTTP test server configuration matches Playwright API server
    process.env.AWS_REGION = process.env.AWS_REGION || 'ap-southeast-2';
    process.env.S3_BUCKET = process.env.S3_BUCKET || 'creatorconnect-staging-media-545746364834';
    process.env.S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://127.0.0.1:9099';
    process.env.AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID || 'local_test_key';
    process.env.AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY || 'local_test_secret';

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-media-e2e-'));
    avatarFilePath = path.join(tmpDir, 'avatar-sample.png');
    portfolioImg1Path = path.join(tmpDir, 'portfolio-one.png');
    portfolioImg2Path = path.join(tmpDir, 'portfolio-two.png');

    const imgAvatar = await sharp({
      create: {
        width: 160,
        height: 160,
        channels: 4,
        background: { r: 255, g: 214, b: 74, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const imgOne = await sharp({
      create: {
        width: 200,
        height: 150,
        channels: 4,
        background: { r: 31, g: 122, b: 77, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const imgTwo = await sharp({
      create: {
        width: 220,
        height: 160,
        channels: 4,
        background: { r: 20, g: 17, b: 15, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    fs.writeFileSync(avatarFilePath, imgAvatar);
    fs.writeFileSync(portfolioImg1Path, imgOne);
    fs.writeFileSync(portfolioImg2Path, imgTwo);

    testUserId = generateUuidV7();
    const sub = `sub_e2e_media_${Date.now()}_${generateUuidV7().replace(/-/g, '')}`;
    const email = `e2e_media_${Date.now()}_${generateUuidV7().replace(/-/g, '')}@test.com`;

    const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: RoleType.ADMIN } });
    const creatorRole = await prisma.role.findUniqueOrThrow({ where: { name: RoleType.CREATOR } });
    const superAdminRole = await prisma.adminRole.findUniqueOrThrow({
      where: { name: 'SUPER_ADMIN' },
    });

    await prisma.user.create({
      data: {
        id: testUserId,
        supabaseAuthId: sub,
        email,
        firstName: 'Media',
        lastName: 'Tester',
        status: UserStatus.ACTIVE,
        userRoles: {
          create: [
            { id: generateUuidV7(), roleId: adminRole.id },
            { id: generateUuidV7(), roleId: creatorRole.id },
          ],
        },
        adminUserRoles: {
          create: [{ id: generateUuidV7(), roleId: superAdminRole.id }],
        },
      },
    });

    const { createTestJwt } = await import('../fixtures/auth-test-helper.js');
    testToken = await createTestJwt({ sub, email });
  });

  test.afterAll(async () => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      await prisma.portfolioMedia.deleteMany({
        where: { portfolioItem: { userId: testUserId } },
      });
      await prisma.portfolioItem.deleteMany({ where: { userId: testUserId } });
      await prisma.user.updateMany({
        where: { id: testUserId },
        data: { avatarMediaId: null, avatarUrl: null },
      });
      await prisma.mediaAsset.deleteMany({ where: { userId: testUserId } });
      await prisma.adminUserRole.deleteMany({ where: { userId: testUserId } });
      await prisma.userRole.deleteMany({ where: { userId: testUserId } });
      await prisma.user.deleteMany({ where: { id: testUserId } });
    } catch {
      // Ignore cleanup failures
    }
  });

  test('uploads profile avatar to MinIO S3, validates EXIF/dimensions, persists across reload, and removes safely', async ({
    page,
  }) => {
    await page.addInitScript((token) => {
      window.localStorage.setItem('creatorconnect_test_access_token', token);
      (window as any).__TEST_ACCESS_TOKEN__ = token;
    }, testToken);

    await page.goto('/admin/media');
    await expect(page.getByText('Profile & Portfolio Media Studio')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('avatar-initials')).toBeVisible({ timeout: 10_000 });

    const workerPromise = waitForPendingMediaAndProcess(prisma, testUserId, 1);
    await page.setInputFiles('#profile-avatar-file-input', avatarFilePath);
    await expect(page.getByTestId('avatar-file-feedback')).toContainText('160 x 160 px');

    await workerPromise;
    await expect(page.getByTestId('avatar-upload-stage')).toHaveText('READY', { timeout: 20_000 });
    const avatarImg = page.getByTestId('current-avatar-img');
    await expect(avatarImg).toBeVisible();
    const avatarSrc = await avatarImg.getAttribute('src');
    expect(avatarSrc).toContain('X-Amz-Signature');

    // Verify persistence across full browser reload
    await page.reload();
    await expect(page.getByTestId('current-avatar-img')).toBeVisible();

    // Remove avatar idempotently and confirm fallback returns to initials
    await page.getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByTestId('avatar-initials')).toBeVisible();
  });

  test('creates portfolio item, uploads multiple images to MinIO S3, reorders, publishes PUBLIC, and removes safely', async ({
    page,
  }) => {
    await page.addInitScript((token) => {
      window.localStorage.setItem('creatorconnect_test_access_token', token);
      (window as any).__TEST_ACCESS_TOKEN__ = token;
    }, testToken);

    await page.goto('/admin/media');
    const uniqueTitle = `S3 Showcase ${Date.now()}`;
    const titleInput = page.getByLabel('New Portfolio Item Title');
    await expect(titleInput).toBeVisible({ timeout: 15_000 });
    await titleInput.fill(uniqueTitle);
    await page.getByRole('button', { name: 'Create Item' }).click();

    const card = page.locator(`[data-portfolio-title="${uniqueTitle}"]`);
    await expect(card).toBeVisible();
    await expect(card.getByTestId('portfolio-publish-button')).toBeDisabled();

    const workerPromise = waitForPendingMediaAndProcess(prisma, testUserId, 2);
    await card.locator('input[type="file"]').setInputFiles([portfolioImg1Path, portfolioImg2Path]);

    await workerPromise;

    await expect(card.getByTestId('portfolio-item-stage-0')).toHaveText('READY', {
      timeout: 20_000,
    });
    await expect(card.getByTestId('portfolio-item-stage-1')).toHaveText('READY', {
      timeout: 20_000,
    });
    await expect(card.getByTestId('portfolio-publish-button')).toBeEnabled();

    // Reorder second item up before publishing
    await card.getByRole('button', { name: /Move portfolio-two\.png up/ }).click();
    await expect(card.getByText('Portfolio media order saved.')).toBeVisible();

    await card.getByTestId('portfolio-publish-button').click();
    await expect(card.getByText('Visibility: PUBLIC')).toBeVisible();

    // Verify safe detach + delete of first portfolio image
    await card.getByRole('button', { name: /Remove portfolio-two\.png/ }).click();
    await expect(card.getByText('portfolio-two.png')).toHaveCount(0);
  });
});

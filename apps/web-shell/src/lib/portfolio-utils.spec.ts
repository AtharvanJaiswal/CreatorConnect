import { describe, expect, it } from 'vitest';
import {
  classifyCloudProviderUrl,
  computePortfolioQuota,
  createNormalizedSnapshot,
  estimateEtaSeconds,
  extractBrandTags,
  isSafeHttpsLaunchUrl,
  isSnapshotDirty,
  setBrandTagInTags,
  transitionUploadQueueItem,
  type UploadQueueItem,
} from './portfolio-utils';

describe('portfolio-utils', () => {
  describe('classifyCloudProviderUrl & XSS protocol rejection', () => {
    it('classifies valid Google Drive, Dropbox, and OneDrive URLs accurately', () => {
      const gdrive = classifyCloudProviderUrl('https://drive.google.com/drive/folders/1xyzABC');
      expect(gdrive.valid).toBe(true);
      expect(gdrive.provider).toBe('GOOGLE_DRIVE');
      expect(gdrive.isSupportedCloudHost).toBe(true);

      const docs = classifyCloudProviderUrl('https://docs.google.com/presentation/d/1xyz');
      expect(docs.valid).toBe(true);
      expect(docs.provider).toBe('GOOGLE_DRIVE');

      const dropbox = classifyCloudProviderUrl('https://www.dropbox.com/sh/abc123/xyz');
      expect(dropbox.valid).toBe(true);
      expect(dropbox.provider).toBe('DROPBOX');

      const onedrive = classifyCloudProviderUrl('https://1drv.ms/f/s!Ajh8');
      expect(onedrive.valid).toBe(true);
      expect(onedrive.provider).toBe('ONEDRIVE');
    });

    it('rejects javascript:, data:, http://, and credentialed URLs safely', () => {
      for (const bad of [
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'http://drive.google.com/drive/folders/123',
        'https://user:pass@drive.google.com/drive/folders/123',
        'not a valid url',
      ]) {
        const res = classifyCloudProviderUrl(bad);
        expect(res.valid).toBe(false);
        expect(res.normalizedUrl).toBeNull();
        expect(isSafeHttpsLaunchUrl(bad)).toBe(false);
      }
    });
  });

  describe('computePortfolioQuota', () => {
    it('handles null or zero limits without dividing by zero', () => {
      expect(computePortfolioQuota(7, null)).toEqual({
        used: 7,
        limit: null,
        percentage: 0,
        isAtLimit: false,
        statusTone: 'ok',
      });

      expect(computePortfolioQuota(1, 0)).toEqual({
        used: 1,
        limit: 0,
        percentage: 0,
        isAtLimit: true,
        statusTone: 'err',
      });
    });

    it('maps ratio thresholds (<70% ok, 70-99% warn, >=100% err) accurately', () => {
      expect(computePortfolioQuota(6, 10)).toMatchObject({
        percentage: 60,
        statusTone: 'ok',
        isAtLimit: false,
      });
      expect(computePortfolioQuota(7, 10)).toMatchObject({
        percentage: 70,
        statusTone: 'warn',
        isAtLimit: false,
      });
      expect(computePortfolioQuota(10, 10)).toMatchObject({
        percentage: 100,
        statusTone: 'err',
        isAtLimit: true,
      });
      expect(computePortfolioQuota(14, 10)).toMatchObject({
        percentage: 100,
        statusTone: 'err',
        isAtLimit: true,
      });
    });
  });

  describe('estimateEtaSeconds', () => {
    it('estimates remaining upload seconds deterministically from loaded bytes and elapsed time', () => {
      // 100 MB loaded in 10s => 10 MB/s. Remaining 50 MB => 5s.
      const total = 150 * 1024 * 1024;
      const loaded = 100 * 1024 * 1024;
      expect(estimateEtaSeconds(loaded, total, 10)).toBe(5);
      expect(estimateEtaSeconds(total, total, 15)).toBe(0);
    });
  });

  describe('transitionUploadQueueItem', () => {
    const baseItem: UploadQueueItem = {
      id: 'q1',
      fileName: 'photo.webp',
      byteSize: 1000,
      mimeType: 'image/webp',
      mediaType: 'IMAGE',
      title: 'Studio Lookbook',
      visibility: 'PUBLIC',
      stage: 'QUEUED',
      percent: 0,
      loadedBytes: 0,
      etaSeconds: null,
    };

    it('transitions QUEUED -> UPLOADING -> PROCESSING -> READY cleanly', () => {
      const uploading = transitionUploadQueueItem(baseItem, { type: 'START' });
      expect(uploading.stage).toBe('UPLOADING');

      const prog = transitionUploadQueueItem(uploading, {
        type: 'PROGRESS',
        loadedBytes: 680,
        percent: 68,
        etaSeconds: 40,
      });
      expect(prog.percent).toBe(68);
      expect(prog.etaSeconds).toBe(40);

      const proc = transitionUploadQueueItem(prog, { type: 'PROCESSING', assetId: 'asset-1' });
      expect(proc.stage).toBe('PROCESSING');
      expect(proc.percent).toBe(100);

      const done = transitionUploadQueueItem(proc, {
        type: 'COMPLETE',
        assetId: 'asset-1',
        portfolioItemId: 'port-1',
      });
      expect(done.stage).toBe('READY');
      expect(done.portfolioItemId).toBe('port-1');
    });

    it('transitions UPLOADING -> EXPIRED -> RETRY from byte 0', () => {
      const uploading = transitionUploadQueueItem(baseItem, { type: 'START' });
      const expired = transitionUploadQueueItem(uploading, { type: 'EXPIRE' });
      expect(expired.stage).toBe('EXPIRED');
      expect(expired.error).toContain('expired');

      const retried = transitionUploadQueueItem(expired, { type: 'RETRY' });
      expect(retried.stage).toBe('UPLOADING');
      expect(retried.loadedBytes).toBe(0);
      expect(retried.error).toBeUndefined();
    });
  });

  describe('brand tags & dirty snapshot reuse', () => {
    it('sets and extracts verified brand tags cleanly', () => {
      const updated = setBrandTagInTags(['OTT', '4K'], 'Netflix India');
      expect(extractBrandTags(updated)).toEqual(['Netflix India']);
      expect(setBrandTagInTags(updated, null)).toEqual(['OTT', '4K']);
    });

    it('reuses normalized dirty snapshot comparison', () => {
      const snap = createNormalizedSnapshot({ title: 'Archive', tags: ['OTT'] });
      expect(isSnapshotDirty({ title: 'Archive', tags: ['OTT'] }, snap)).toBe(false);
      expect(isSnapshotDirty({ title: 'Updated', tags: ['OTT'] }, snap)).toBe(true);
    });
  });
});

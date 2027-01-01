import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './api-client';
import {
  collaborationsService,
  formatCollabWorkMode,
  hasEligibleCollabRole,
  normalizeCollabRequestListParams,
} from './collaborations-service';

describe('collaborationsService & policy helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces eligible non-brand collab roles accurately', () => {
    expect(hasEligibleCollabRole(['CREATOR'])).toBe(true);
    expect(hasEligibleCollabRole(['PROFESSIONAL'])).toBe(true);
    expect(hasEligibleCollabRole(['PODCASTER'])).toBe(true);
    expect(hasEligibleCollabRole(['BRAND'])).toBe(false);
    expect(hasEligibleCollabRole([])).toBe(false);
    expect(hasEligibleCollabRole(undefined)).toBe(false);
  });

  it('formats work modes and normalizes query parameters without empty fields', () => {
    expect(formatCollabWorkMode('REMOTE')).toBe('Remote');
    expect(formatCollabWorkMode('HYBRID')).toBe('Hybrid');
    expect(formatCollabWorkMode('IN_PERSON')).toBe('In-Person');

    expect(
      normalizeCollabRequestListParams({
        q: '  podcast  ',
        city: '   ',
        workMode: 'HYBRID',
        sort: 'latest',
      }),
    ).toEqual({
      q: 'podcast',
      workMode: 'HYBRID',
      sort: 'latest',
    });
  });

  it('creates peer collab requests with Idempotency-Key and zero financial fields', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      id: 'col-1',
      status: 'PUBLISHED',
    });

    await collaborationsService.createRequest(
      {
        title: 'Street Doc Series',
        collaborationGoal: 'Cross-posted 3-part doc',
        summary: 'Shooting across Indiranagar cafes with dual cameras.',
        workMode: 'IN_PERSON',
        city: 'Bengaluru',
        roles: [{ roleTitle: 'Colorist', requiredCount: 1 }],
        publishNow: true,
      },
      'tok-creator',
    );

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [url, payload, opts] = postSpy.mock.calls[0]!;
    expect(url).toBe('/api/v1/creator-collaboration-requests');
    expect(payload).not.toHaveProperty('budget');
    expect(payload).not.toHaveProperty('amount');
    expect((opts as { headers?: Record<string, string> }).headers?.['Idempotency-Key']).toMatch(
      /^collab_req_/,
    );
  });

  it('selects responder interest and returns opened conversationId', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      request: { id: 'col-1', status: 'FILLED' },
      interest: { id: 'int-1', status: 'SELECTED', conversationId: 'conv-9' },
      conversationId: 'conv-9',
    });

    const result = await collaborationsService.selectInterest('col-1', 'int-1', undefined, 'tok-1');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/creator-collaboration-requests/col-1/interests/int-1/select',
      {},
      { token: 'tok-1' },
    );
    expect(result.conversationId).toBe('conv-9');
  });

  it('withdraws submitted interest via POST /withdraw', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      id: 'int-1',
      status: 'WITHDRAWN',
    });

    const withdrawn = await collaborationsService.withdrawInterest('int-1', 'tok-1');
    expect(withdrawn.status).toBe('WITHDRAWN');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/creator-collaboration-interests/int-1/withdraw',
      {},
      { token: 'tok-1' },
    );
  });
});

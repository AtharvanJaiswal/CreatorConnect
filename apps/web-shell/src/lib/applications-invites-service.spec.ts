import { describe, expect, it, vi } from 'vitest';
import type { ApplicationResponse, InvitationResponse } from '@creatorconnect/contracts';
import { apiClient } from './api-client';
import {
  applicationsInvitesService,
  mapApplicationToViewModel,
  mapInvitationToViewModel,
} from './applications-invites-service';

describe('applications-invites-service paise boundary mapping', () => {
  it('preserves backend paise without 100x multiplication in mapInvitationToViewModel and mapApplicationToViewModel', () => {
    const rawInvite: InvitationResponse = {
      id: 'inv-1',
      projectId: 'proj-1',
      inviterId: 'brand-1',
      inviteeId: 'creator-1',
      shortlistId: null,
      status: 'PENDING',
      message: 'Shoot 2 reels',
      expiresAt: '2099-01-01T00:00:00.000Z',
      respondedAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      project: {
        id: 'proj-1',
        title: 'Winter Lookbook',
        totalAmount: 3_500_000, // ₹35,000 in paise
        currency: 'INR',
        status: 'IN_PROGRESS',
      },
      inviter: { id: 'brand-1', displayName: 'Acme', avatarUrl: null },
      invitee: { id: 'creator-1', displayName: 'Aarav', avatarUrl: null },
    };

    const inviteVm = mapInvitationToViewModel(rawInvite);
    expect(inviteVm.totalAmountPaise).toBe(3_500_000);
    expect(inviteVm.totalAmountInr).toBe(35_000);

    const rawApp: ApplicationResponse = {
      id: 'app-1',
      assignmentId: 'assign-1',
      applicantId: 'creator-1',
      coverLetter: 'Excited to collaborate on this brief.',
      proposedRate: 1_500_000, // ₹15,000 in paise
      currency: 'INR',
      durationDays: 5,
      status: 'SUBMITTED',
      version: 1,
      history: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const appVm = mapApplicationToViewModel(rawApp);
    expect(appVm.proposedRatePaise).toBe(1_500_000);
    expect(appVm.proposedRateInr).toBe(15_000);
  });

  it('submits proposedRate in integer paise when sending an application', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ id: 'app-new' } as any);

    await applicationsInvitesService.submitApplication(
      'assign-1',
      {
        coverLetter: 'Detailed proposal with timeline and studio lighting.',
        proposedRateInr: 12000,
        portfolioSampleIds: [],
      },
      [],
      'token-123',
      'idem-123',
    );

    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/assignments/assign-1/apply',
      expect.objectContaining({
        proposedRate: 1_200_000,
        currency: 'INR',
      }),
      expect.objectContaining({ token: 'token-123' }),
    );
    postSpy.mockRestore();
  });
});

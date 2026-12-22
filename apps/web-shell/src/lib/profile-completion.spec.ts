import { describe, expect, it } from 'vitest';
import { computeProfileCompletion } from './profile-completion';

describe('profile-completion', () => {
  it('computes 0% when all sections are incomplete', () => {
    const result = computeProfileCompletion({
      user: {
        id: 'u1',
        supabaseAuthId: 'sub1',
        email: 'user@example.com',
        firstName: null,
        lastName: null,
        avatarUrl: null,
        status: 'ACTIVE',
        roles: ['CREATOR'],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      profiles: null,
      socialVerifications: null,
    });

    expect(result.percentage).toBe(0);
    expect(result.completedCount).toBe(0);
  });

  it('computes weighted 20-point completion across basic, taxonomy, role, social, and verified', () => {
    const baseInput = {
      user: {
        id: 'u1',
        supabaseAuthId: 'sub1',
        email: 'nikhil@example.com',
        firstName: 'Nikhil',
        lastName: 'Kumar',
        avatarUrl: null,
        status: 'ACTIVE' as const,
        roles: ['CREATOR' as const],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      profiles: {
        creator: {
          id: 'cp1',
          userId: 'u1',
          tagline: 'Smartphone & tech creator',
          bio: 'Practical gadget reviews',
          locationCountry: 'IN',
          locationCity: 'Gurugram',
          isRemote: true,
          startingRate: 8000,
          currency: 'INR',
          visibility: 'PUBLIC' as const,
          isVerified: false,
          socialLinks: null,
          completionScore: 60,
          categories: [{ id: 'cat-1', slug: 'tech', name: 'Tech' }],
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        },
        professional: null,
        brand: null,
        podcaster: null,
        skills: [],
      },
      socialVerifications: {
        accounts: [],
        verifications: [],
        isCreatorVerified: false,
      },
      languagesCount: 2,
    };

    expect(computeProfileCompletion(baseInput).percentage).toBe(60);

    const verifiedInput = {
      ...baseInput,
      socialVerifications: {
        accounts: [
          {
            id: 'sa1',
            platform: 'INSTAGRAM' as const,
            platformUserId: null,
            handle: '@nikhil',
            normalizedHandle: 'nikhil',
            displayName: null,
            profileUrl: null,
            avatarUrl: null,
            accountType: null,
            followersCount: 12400,
            mediaCount: 84,
            viewCount: null,
            verificationMethod: 'CODE_IN_BIO' as const,
            verificationStatus: 'VERIFIED' as const,
            hasOAuthToken: false,
            tokenExpiresAt: null,
            verifiedAt: '2026-01-01T00:00:00Z',
            lastSyncedAt: null,
            cooldownUntil: null,
            rejectionReason: null,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
          },
        ],
        verifications: [],
        isCreatorVerified: true,
      },
    };

    expect(computeProfileCompletion(verifiedInput)).toMatchObject({
      percentage: 100,
      completedCount: 5,
    });
  });
});

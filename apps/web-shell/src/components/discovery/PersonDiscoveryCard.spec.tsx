import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import { PersonDiscoveryCard } from './PersonDiscoveryCard';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement('a', { href, ...rest }, children),
}));

const sampleProfile: ModuleDProfileCard = {
  id: 'prof-1',
  userId: 'user-1',
  name: 'MK Vines Extremely Long Brand Name That Should Wrap Cleanly',
  handle: '@mkvines',
  role: 'BRAND',
  category: 'Brand & Retail',
  city: 'Mumbai',
  followersCount: 12000,
  followersFormatted: '12K',
  rating: 4.9,
  reviewCount: 6,
  startingRate: 15000,
  rateRange: '₹15K+',
  isVerified: true,
  isOnline: true,
  deliverableTags: ['Reels', 'Brand Story'],
  bioSnippet: 'Partnering with Indian video creators.',
  portfolioThumbnails: [],
};

describe('PersonDiscoveryCard responsive layout', () => {
  it('stacks on narrow mobile viewports and keeps min-w-0 + full-width action layout without crushing titles', () => {
    const html = renderToStaticMarkup(
      React.createElement(PersonDiscoveryCard, {
        profile: sampleProfile,
        highlighted: true,
        actionLabel: 'Connect',
        onAction: () => {},
      }),
    );

    expect(html).toContain('flex-col sm:flex-row');
    expect(html).toContain('min-w-0');
    expect(html).toContain('break-words');
    expect(html).toContain('View Profile');
    expect(html).toContain('Connect');
  });

  it('drops stale blob/localhost avatarUrl values and renders initials fallback cleanly', () => {
    const html = renderToStaticMarkup(
      React.createElement(PersonDiscoveryCard, {
        profile: {
          ...sampleProfile,
          name: 'Test Creator',
          avatarUrl: 'blob:http://localhost:64735/15eadfb7-54d5-4427-a2ec-bcc66e5d72f1',
        },
        actionLabel: 'Connect',
        onAction: () => {},
      }),
    );

    expect(html).not.toContain('<img');
    expect(html).not.toContain('blob:http://localhost');
    expect(html).toContain('TC');
  });

  it('renders Instagram-style relationship labels and hides CTA on self cards', () => {
    const cases: Array<{
      state: 'NONE' | 'REQUESTED' | 'FOLLOWING' | 'FOLLOWS_YOU';
      expected: string;
    }> = [
      { state: 'NONE', expected: 'Follow' },
      { state: 'REQUESTED', expected: 'Requested' },
      { state: 'FOLLOWING', expected: 'Following' },
      { state: 'FOLLOWS_YOU', expected: 'Follow Back' },
    ];

    for (const c of cases) {
      const html = renderToStaticMarkup(
        React.createElement(PersonDiscoveryCard, {
          profile: { ...sampleProfile, relationshipState: c.state },
          currentUserId: 'viewer-99',
          onFollowToggle: () => {},
        }),
      );
      expect(html).toContain(c.expected);
      expect(html).toContain(`data-relationship-state="${c.state}"`);
    }

    const selfHtml = renderToStaticMarkup(
      React.createElement(PersonDiscoveryCard, {
        profile: { ...sampleProfile, relationshipState: 'FOLLOWING' },
        currentUserId: sampleProfile.userId,
        onFollowToggle: () => {},
      }),
    );
    expect(selfHtml).not.toContain('data-relationship-state');
    expect(selfHtml).not.toContain('Following');
    expect(selfHtml).toContain('View Profile');
  });
});

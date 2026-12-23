import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CommunityPostCard } from './CommunityPostCard';
import { HubQuotaCard } from './HubQuotaCard';
import { CityRadarPanel } from './CityRadarPanel';
import { CommunityActionModal } from './CommunityActionModal';
import { buildCityHubs } from '../../lib/community-utils';
import type { CollabProfileCard, CommunityDialogId, CommunityPost } from '../../types/community';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const samplePost: CommunityPost = {
  id: 'post-1',
  communityId: null,
  communitySlug: 'noida',
  authorId: 'user-1',
  author: {
    id: 'user-1',
    name: 'Ananya Sharma',
    firstName: 'Ananya',
    lastName: 'Sharma',
    avatarUrl: null,
    role: 'CREATOR',
    isVerified: true,
    initials: 'AS',
  },
  type: 'OPPORTUNITY',
  uiType: 'OPPORTUNITY',
  title: 'Reels Creator — Diwali Food Campaign',
  body: 'Short-form creator needed for 5 festive food reels in Noida.',
  city: 'Noida',
  tags: ['noida-reels', 'food'],
  isPinned: false,
  status: 'ACTIVE',
  shareUrl: '/community/posts/post-1',
  linkedAssignmentId: 'asg-1',
  linkedAssignment: {
    id: 'asg-1',
    title: 'Reels Creator',
    budgetMin: 2200000,
    budgetMax: 2200000,
    currency: 'INR',
  },
  linkedEventId: null,
  linkedEvent: null,
  applaudsCount: 14,
  hasApplauded: false,
  commentsCount: 5,
  editedAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const sampleProfiles: CollabProfileCard[] = [
  {
    id: 'p-1',
    userId: 'u-1',
    name: 'Ananya Sharma',
    handle: '@ananya',
    role: 'CREATOR',
    category: 'Photography',
    city: 'Noida',
    rating: 4.9,
    reviewCount: 12,
    startingRate: 15000,
    rateRange: '₹15,000',
    deliverableTags: ['Photo', 'Studio'],
    followersCount: 12000,
    followersFormatted: '12K',
    isVerified: true,
    isOnline: true,
  },
];

describe('Module J React Components', () => {
  it('renders CommunityPostCard with verified brief badge, budget and links', () => {
    const html = renderToStaticMarkup(
      <CommunityPostCard post={samplePost} currentUserId="viewer-2" />,
    );
    expect(html).toContain('Reels Creator — Diwali Food Campaign');
    expect(html).toContain('₹22,000 Fixed');
    expect(html).toContain('Apply Now');
    expect(html).toContain('/assignments/asg-1/apply');
    expect(html).toContain('Verified Brief');
  });

  it('renders HubQuotaCard with 5-city quota meter and locked PRIMARY badge', () => {
    const hubs = buildCityHubs(['Noida', 'Mumbai'], 'Noida');
    const html = renderToStaticMarkup(
      <HubQuotaCard hubs={hubs} followedCities={['Noida', 'Mumbai']} />,
    );
    expect(html).toContain('2 / 5');
    expect(html).toContain('PRIMARY');
    expect(html).toContain('Noida Hub');
    expect(html).toContain('Mumbai Hub');
  });

  it('renders CityRadarPanel in truthful City Mode when distanceKm is absent', () => {
    const html = renderToStaticMarkup(<CityRadarPanel profiles={sampleProfiles} city="Noida" />);
    expect(html).toContain('Nearby Radar');
    expect(html).toContain('Noida · City Mode');
    expect(html).toContain('distanceKm');
    expect(html).toContain('Ananya Sharma');
    expect(html).toContain('Say Hi →');
  });

  it.each<CommunityDialogId>([
    'DLG-67',
    'DLG-68',
    'DLG-69',
    'DLG-70',
    'DLG-71',
    'DLG-72',
    'DLG-73',
    'DLG-74',
    'DLG-75',
    'DLG-A7',
  ])('renders CommunityActionModal cleanly with data-dialog-id="%s"', (dialogId) => {
    const html = renderToStaticMarkup(
      <CommunityActionModal
        isOpen={true}
        dialogId={dialogId}
        followedCitiesCount={5}
        availableHubs={buildCityHubs(['Noida'], 'Noida')}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain(`data-dialog-id="${dialogId}"`);
  });
});

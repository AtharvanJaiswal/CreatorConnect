import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CommunityPostCard } from './CommunityPostCard';
import { HubQuotaCard } from './HubQuotaCard';
import { CityRadarPanel } from './CityRadarPanel';
import { CommunityActionModal } from './CommunityActionModal';
import { PanIndiaJoinDialog } from './PanIndiaJoinDialog';
import {
  buildCityHubs,
  findPanIndiaCommunity,
  shouldPromptPanIndiaJoin,
} from '../../lib/community-utils';
import type {
  CollabProfileCard,
  CommunityDialogId,
  CommunityPost,
  ManagedCommunity,
} from '../../types/community';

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

const sampleManagedHubs: ManagedCommunity[] = [
  {
    id: 'comm-noida',
    slug: 'noida',
    name: 'Noida Hub',
    description: 'Noida creators collective',
    rules: null,
    communityType: 'CITY',
    category: null,
    city: 'Noida',
    state: null,
    country: 'IN',
    visibility: 'PUBLIC',
    joinPolicy: 'OPEN',
    status: 'ACTIVE',
    isDiscoverable: true,
    isOfficial: true,
    coverMediaId: null,
    coverUrl: null,
    membersCount: 12,
    postsCount: 3,
    viewerMembershipStatus: 'ACTIVE',
    viewerRole: 'MEMBER',
    publishedAt: new Date().toISOString(),
    archivedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'comm-mumbai',
    slug: 'mumbai',
    name: 'Mumbai Hub',
    description: 'Mumbai creators collective',
    rules: null,
    communityType: 'CITY',
    category: null,
    city: 'Mumbai',
    state: null,
    country: 'IN',
    visibility: 'PUBLIC',
    joinPolicy: 'OPEN',
    status: 'ACTIVE',
    isDiscoverable: true,
    isOfficial: true,
    coverMediaId: null,
    coverUrl: null,
    membersCount: 8,
    postsCount: 1,
    viewerMembershipStatus: 'NONE',
    viewerRole: null,
    publishedAt: new Date().toISOString(),
    archivedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

describe('Module J React Components', () => {
  it('renders CommunityPostCard with verified brief badge, authorBadge, budget and links', () => {
    const html = renderToStaticMarkup(
      <CommunityPostCard post={{ ...samplePost, authorBadge: 'OWNER' }} currentUserId="viewer-2" />,
    );
    expect(html).toContain('Reels Creator — Diwali Food Campaign');
    expect(html).toContain('₹22,000 Fixed');
    expect(html).toContain('Apply Now');
    expect(html).toContain('/assignments/asg-1/apply');
    expect(html).toContain('Verified Brief');
    expect(html).toContain('Owner');
  });

  it('renders HubQuotaCard empty state without fake static hubs or header counter', () => {
    const html = renderToStaticMarkup(<HubQuotaCard hubs={[]} followedCities={[]} />);
    expect(html).toContain('My City Hubs');
    expect(html).not.toContain('0 / 5');
    expect(html).not.toContain('hub-quota-counter');
    expect(html).toContain('No active communities yet');
    expect(html).not.toContain('2,140');
    expect(html).not.toContain('4,890');
  });

  it('renders HubQuotaCard with progress meter and locked PRIMARY badge without header counter', () => {
    const hubs = buildCityHubs(['Noida', 'Mumbai'], 'Noida', sampleManagedHubs);
    const html = renderToStaticMarkup(
      <HubQuotaCard hubs={hubs} followedCities={['Noida', 'Mumbai']} />,
    );
    expect(html).toContain('My City Hubs');
    expect(html).not.toContain('2 / 5');
    expect(html).toContain('aria-valuenow="2"');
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
        availableHubs={buildCityHubs(['Noida'], 'Noida', sampleManagedHubs)}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain(`data-dialog-id="${dialogId}"`);
  });

  it('renders centered PAN India Join Dialog only when status is NONE/LEFT/REJECTED and hides when ACTIVE/PENDING/BANNED', () => {
    const panIndia: ManagedCommunity = {
      ...sampleManagedHubs[0]!,
      id: 'comm-pan-india',
      slug: 'pan-india',
      name: 'PAN India',
      description: 'Official PAN India community for creators and brands nationwide.',
      scope: 'NATIONAL',
      city: 'All India',
      membersCount: 42,
      viewerMembershipStatus: 'NONE',
      owner: { id: 'admin-1', name: 'Anjana Ops', badgeLabel: 'OWNER' },
    };

    expect(findPanIndiaCommunity([sampleManagedHubs[0]!, panIndia])?.slug).toBe('pan-india');
    expect(shouldPromptPanIndiaJoin(panIndia, false)).toBe(true);
    expect(shouldPromptPanIndiaJoin({ ...panIndia, viewerMembershipStatus: 'ACTIVE' }, false)).toBe(
      false,
    );
    expect(
      shouldPromptPanIndiaJoin({ ...panIndia, viewerMembershipStatus: 'PENDING' }, false),
    ).toBe(false);
    expect(shouldPromptPanIndiaJoin({ ...panIndia, viewerMembershipStatus: 'BANNED' }, false)).toBe(
      false,
    );

    const html = renderToStaticMarkup(
      <PanIndiaJoinDialog
        isOpen={true}
        community={panIndia}
        onJoin={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(html).toContain('data-testid="pan-india-join-dialog"');
    expect(html).toContain('Join PAN India Community');
    expect(html).toContain('Anjana Ops');
    expect(html).toContain('42 members');
    expect(html).toContain('Join PAN India');
    expect(html).toContain('Maybe later');

    const hiddenAfterActive = renderToStaticMarkup(
      <PanIndiaJoinDialog
        isOpen={shouldPromptPanIndiaJoin({ viewerMembershipStatus: 'ACTIVE' }, false)}
        community={panIndia}
        onJoin={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(hiddenAfterActive).toBe('');
  });
});

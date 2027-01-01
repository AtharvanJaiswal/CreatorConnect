import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewResponse } from '@creatorconnect/contracts';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement('a', { href, ...rest }, children),
}));

vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'usr-reviewer-1',
      email: 'creator@creatorpeep.in',
      firstName: 'Aarav',
      lastName: 'Mehta',
      roles: ['CREATOR'],
    },
    accessToken: 'tok-test',
  }),
}));

import { REVIEW_TAB_CONFIG, ReviewsHubWorkspace } from './ReviewsHubWorkspace';

const RECENT_ISO = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
const EXPIRED_ISO = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();

const RECEIVED_REVIEW: ReviewResponse = {
  id: 'rev-1',
  projectId: 'proj-1',
  reviewerId: 'brand-1',
  revieweeId: 'usr-reviewer-1',
  rating: 5,
  communicationRating: 5,
  qualityRating: 5,
  adherenceRating: 5,
  feedback: 'Delivered crisp reels ahead of deadline.',
  status: 'PUBLISHED',
  editCount: 0,
  editedAt: null,
  createdAt: RECENT_ISO,
  updatedAt: RECENT_ISO,
};

const GIVEN_FRESH_REVIEW: ReviewResponse = {
  id: 'rev-2',
  projectId: 'proj-2',
  reviewerId: 'usr-reviewer-1',
  revieweeId: 'brand-2',
  rating: 5,
  communicationRating: 5,
  qualityRating: 4,
  adherenceRating: 5,
  feedback: 'Smooth brief and timely milestone approval.',
  status: 'PUBLISHED',
  editCount: 0,
  editedAt: null,
  createdAt: RECENT_ISO,
  updatedAt: RECENT_ISO,
};

const GIVEN_EXPIRED_REVIEW: ReviewResponse = {
  ...GIVEN_FRESH_REVIEW,
  id: 'rev-3',
  projectId: 'proj-3',
  feedback: 'Older completed project review.',
  createdAt: EXPIRED_ISO,
  updatedAt: EXPIRED_ISO,
};

describe('ReviewsHubWorkspace (K02)', () => {
  it('defines Received, Given, and Pending tabs declaratively', () => {
    expect(REVIEW_TAB_CONFIG.map((t) => t.key)).toEqual(['received', 'given', 'pending']);
  });

  it('renders Received Reviews tab with received items and breakdown links', () => {
    const html = renderToStaticMarkup(
      React.createElement(ReviewsHubWorkspace, {
        initialTab: 'received',
        initialReceived: [RECEIVED_REVIEW],
        initialGiven: [],
        disableAutoFetch: true,
      }),
    );

    expect(html).toContain('Received Reviews (1)');
    expect(html).toContain('Delivered crisp reels ahead of deadline.');
    expect(html).toContain('/reviews/rev-1');
  });

  it('renders Given Reviews with 48h edit button on recent reviews and lock indicator on expired reviews', () => {
    const html = renderToStaticMarkup(
      React.createElement(ReviewsHubWorkspace, {
        initialTab: 'given',
        initialReceived: [],
        initialGiven: [
          { review: GIVEN_FRESH_REVIEW, projectTitle: 'Monsoon Shoot' },
          { review: GIVEN_EXPIRED_REVIEW, projectTitle: 'Winter Campaign' },
        ],
        disableAutoFetch: true,
      }),
    );

    expect(html).toContain('Monsoon Shoot');
    expect(html).toContain('Edit Review');
    expect(html).toContain('Winter Campaign');
    expect(html).toContain('48h edit window closed');
  });

  it('renders Pending Reviews tab cleanly', () => {
    const html = renderToStaticMarkup(
      React.createElement(ReviewsHubWorkspace, {
        initialTab: 'pending',
        initialReceived: [],
        initialGiven: [],
        disableAutoFetch: true,
      }),
    );

    expect(html).toContain('Pending Reviews');
    expect(html).toContain('Completed projects ready for your rating and feedback.');
  });
});

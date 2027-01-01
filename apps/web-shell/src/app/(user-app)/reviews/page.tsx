'use client';

import React, { Suspense } from 'react';
import { ReviewsHubWorkspace } from '../../../components/reviews/ReviewsHubWorkspace';

export default function ReviewsHubPage() {
  return (
    <Suspense
      fallback={
        <div
          aria-busy="true"
          className="max-w-[1200px] mx-auto h-80 rounded-[24px] bg-white border border-[#E7E0D5] animate-pulse"
        />
      }
    >
      <ReviewsHubWorkspace />
    </Suspense>
  );
}

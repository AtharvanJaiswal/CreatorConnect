import React, { Suspense } from 'react';
import { MembershipWorkspace } from '../../../components/monetization/MembershipWorkspace';

export default function MembershipPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4" aria-busy="true">
          <div className="h-24 rounded-[24px] bg-[#EFE9DF] animate-pulse" />
          <div className="h-64 rounded-[20px] bg-white border border-[#E8E1D6] animate-pulse" />
        </div>
      }
    >
      <MembershipWorkspace />
    </Suspense>
  );
}

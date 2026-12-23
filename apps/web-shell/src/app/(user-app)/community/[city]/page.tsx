'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { CityCommunityWorkspace } from '../../../../components/community/CityCommunityWorkspace';

export default function CityCommunityPage() {
  const params = useParams<{ city: string }>();
  const citySlug = params?.city ? decodeURIComponent(params.city) : undefined;
  return <CityCommunityWorkspace routeCity={citySlug} />;
}

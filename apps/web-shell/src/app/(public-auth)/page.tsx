import React from 'react';
import { CreateTogetherLanding } from '../../components/landing/CreateTogetherLanding';

/**
 * WEB-01: Root Public Landing Page
 * Renders the interactive Create Together workspace landing page for guests,
 * handles OAuth callback/error query forwarding, and routes signed-in users
 * directly into their CreatorPeep workspace.
 */
export default function SplashPage() {
  return <CreateTogetherLanding />;
}

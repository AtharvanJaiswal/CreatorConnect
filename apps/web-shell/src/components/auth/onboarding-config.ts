export interface OnboardingStepSpec {
  step: 1 | 2 | 3;
  screenId: 'WEB-02' | 'WEB-03' | 'WEB-04';
  heroBgClass: string;
  footerLabel: string;
  description: string;
  nextHref: string;
  ctaLabel: string;
  showSkip: boolean;
}

export const WEB_ONBOARDING_STEPS: Record<1 | 2 | 3, OnboardingStepSpec> = {
  1: {
    step: 1,
    screenId: 'WEB-02',
    heroBgClass: 'bg-[#FFD64A]',
    footerLabel: 'Step 01 of 03 · Creator Economy Workspace',
    description:
      'One platform where creators, production professionals, podcasters, and brands build together.',
    nextHref: '/welcome/2',
    ctaLabel: 'Next →',
    showSkip: true,
  },
  2: {
    step: 2,
    screenId: 'WEB-03',
    heroBgClass: 'bg-[#C9B6F7]',
    footerLabel: 'Step 02 of 03 · Verified Directory',
    description:
      'Search verified creators, brands, and production professionals by skill, category, and city.',
    nextHref: '/welcome/3',
    ctaLabel: 'Next →',
    showSkip: true,
  },
  3: {
    step: 3,
    screenId: 'WEB-04',
    heroBgClass: 'bg-[#B6E09B]',
    footerLabel: 'Step 03 of 03 · Paid Briefs & Collabs',
    description:
      'Apply to verified brand briefs, get shortlisted, and grow your professional network.',
    nextHref: '/signup/role',
    ctaLabel: 'Get Started',
    showSkip: false,
  },
};

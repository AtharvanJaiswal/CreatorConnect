import 'dotenv/config';
import { PrismaClient, RoleType } from '@prisma/client';

import { generateUuidV7 } from '@creatorconnect/utils';

const prisma = new PrismaClient();

const ROLES_TO_SEED: Array<{ name: RoleType; description: string }> = [
  {
    name: RoleType.CREATOR,
    description: 'Content creator persona with media and portfolio capabilities',
  },
  {
    name: RoleType.PROFESSIONAL,
    description: 'Industry professional providing services, editing, and production',
  },
  {
    name: RoleType.BRAND,
    description: 'Brand representative creating campaigns and hiring creators',
  },
  {
    name: RoleType.PODCASTER,
    description: 'Podcaster seeking guests, sponsors, and audio production',
  },
  {
    name: RoleType.ADMIN,
    description: 'System administrator with operational and management access',
  },
];

export async function seedRoles(): Promise<void> {
  console.log('Seeding baseline platform roles...');
  for (const roleData of ROLES_TO_SEED) {
    await prisma.role.upsert({
      where: { name: roleData.name },
      update: { description: roleData.description },
      create: {
        id: generateUuidV7(),
        name: roleData.name,
        description: roleData.description,
      },
    });
  }
  console.log('Roles seeded successfully.');
}

export const DEFAULT_CATEGORIES = [
  {
    id: '018f0001-0000-7000-8000-000000000001',
    slug: 'fashion-lifestyle',
    name: 'Fashion & Lifestyle',
    description: 'Fashion, beauty, styling and lifestyle content',
  },
  {
    id: '018f0001-0000-7000-8000-000000000002',
    slug: 'food',
    name: 'Food',
    description: 'Cooking, recipes, restaurant reviews, and culinary arts',
  },
  {
    id: '018f0001-0000-7000-8000-000000000003',
    slug: 'fitness',
    name: 'Fitness',
    description: 'Health, wellness, gym workouts, nutrition, and yoga',
  },
  {
    id: '018f0001-0000-7000-8000-000000000004',
    slug: 'tech',
    name: 'Tech',
    description: 'Technology reviews, software, gadgets, and consumer tech',
  },
  {
    id: '018f0001-0000-7000-8000-000000000005',
    slug: 'travel',
    name: 'Travel',
    description: 'Travel guides, hospitality, vlogs, and destination cinematics',
  },
  {
    id: '018f0001-0000-7000-8000-000000000006',
    slug: 'education',
    name: 'Education & Career',
    description: 'Tutorials, career guidance, and learning',
  },
  {
    id: '018f0001-0000-7000-8000-000000000007',
    slug: 'gaming',
    name: 'Gaming & Esports',
    description: 'Gameplay, streaming, esports and game reviews',
  },
  {
    id: '018f0001-0000-7000-8000-000000000008',
    slug: 'entertainment',
    name: 'Entertainment & Comedy',
    description: 'Comedy sketches, reaction videos, and cinema',
  },
];

export const DEFAULT_SKILLS = [
  { id: '018f0002-0000-7000-8000-000000000001', slug: 'video-editing', name: 'Video Editing' },
  { id: '018f0002-0000-7000-8000-000000000002', slug: 'color-grading', name: 'Color Grading' },
  { id: '018f0002-0000-7000-8000-000000000003', slug: 'motion-graphics', name: 'Motion Graphics' },
  { id: '018f0002-0000-7000-8000-000000000004', slug: 'drone-operation', name: 'Drone Operation' },
  {
    id: '018f0002-0000-7000-8000-000000000005',
    slug: 'sound-design',
    name: 'Sound Design & Mixing',
  },
  { id: '018f0002-0000-7000-8000-000000000006', slug: 'lighting-grip', name: 'Lighting & Grip' },
  { id: '018f0002-0000-7000-8000-000000000007', slug: 'scriptwriting', name: 'Scriptwriting' },
  {
    id: '018f0002-0000-7000-8000-000000000008',
    slug: 'photography',
    name: 'Commercial Photography',
  },
];

export async function seedTaxonomy(): Promise<void> {
  console.log('Seeding baseline taxonomy categories and skills...');
  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, isActive: true },
      create: {
        id: cat.id,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        isActive: true,
      },
    });
  }
  for (const sk of DEFAULT_SKILLS) {
    await prisma.skill.upsert({
      where: { slug: sk.slug },
      update: { name: sk.name, isActive: true },
      create: { id: sk.id, slug: sk.slug, name: sk.name, isActive: true },
    });
  }
  console.log('Taxonomy seeded successfully.');
}

const ADMIN_PERMISSIONS_TO_SEED = [
  // Users
  {
    name: 'users.read',
    module: 'users',
    description: 'View user accounts, profiles, and activity timeline',
  },
  { name: 'users.update', module: 'users', description: 'Update user profile attributes' },
  { name: 'users.suspend', module: 'users', description: 'Suspend user accounts' },
  { name: 'users.reactivate', module: 'users', description: 'Reactivate suspended user accounts' },
  { name: 'users.export', module: 'users', description: 'Export user data for compliance' },
  {
    name: 'users.privacy',
    module: 'users',
    description: 'Process privacy and legal hold requests',
  },

  // Projects
  {
    name: 'projects.read',
    module: 'projects',
    description: 'Search and view all marketplace projects',
  },
  {
    name: 'projects.moderate',
    module: 'projects',
    description: 'Suspend or moderate suspicious projects',
  },

  // Payments
  {
    name: 'payments.read',
    module: 'payments',
    description: 'View transactions, balances, and escrow details',
  },
  { name: 'payments.refund.request', module: 'payments', description: 'Initiate refund requests' },
  {
    name: 'payments.refund.approve',
    module: 'payments',
    description: 'Approve or reject dual-approval refunds',
  },
  { name: 'payments.reconcile', module: 'payments', description: 'Perform ledger reconciliation' },

  // Moderation
  {
    name: 'reports.review',
    module: 'moderation',
    description: 'Review abuse reports and evidence',
  },
  {
    name: 'reports.resolve',
    module: 'moderation',
    description: 'Take enforcement action on reports',
  },
  {
    name: 'reviews.moderate',
    module: 'moderation',
    description: 'Moderate reported project reviews',
  },

  // Support
  {
    name: 'support.manage',
    module: 'support',
    description: 'Assign tickets and update status/priority',
  },
  { name: 'support.reply', module: 'support', description: 'Send public responses to customers' },
  { name: 'support.notes', module: 'support', description: 'Create internal staff notes' },

  // Analytics
  {
    name: 'analytics.read',
    module: 'analytics',
    description: 'View platform overview and aggregate metrics',
  },

  // Admins
  {
    name: 'admins.manage',
    module: 'admins',
    description: 'Assign/revoke admin roles and manage permissions',
  },
  {
    name: 'admins.read',
    module: 'admins',
    description: 'View administrator roster and assigned roles',
  },

  // Settings
  {
    name: 'settings.read',
    module: 'settings',
    description: 'View platform configuration and feature flags',
  },
  {
    name: 'settings.manage',
    module: 'settings',
    description: 'Modify platform configuration and feature flags',
  },

  // Monetization, Subscriptions, Entitlements, Coupons & Payouts
  {
    name: 'subscriptions.read',
    module: 'subscriptions',
    description: 'View subscription plans, coupons, and subscriber statuses',
  },
  {
    name: 'subscriptions.manage',
    module: 'subscriptions',
    description: 'Create, price, publish, archive, and grant subscriptions',
  },
  {
    name: 'entitlements.manage',
    module: 'entitlements',
    description: 'Configure free-tier limits, plan entitlements, and user overrides',
  },
  {
    name: 'coupons.manage',
    module: 'coupons',
    description: 'Create, edit, activate, and deactivate promotional coupons',
  },
  {
    name: 'payouts.read',
    module: 'payouts',
    description: 'Inspect creator payout accounts and withdrawal requests',
  },
  {
    name: 'payouts.verify',
    module: 'payouts',
    description: 'Verify or reject creator bank/UPI payout accounts',
  },
  {
    name: 'payouts.approve',
    module: 'payouts',
    description: 'Execute dual-approval signoff and dispatch on creator payouts',
  },
  {
    name: 'referrals.read',
    module: 'referrals',
    description: 'View creator referral records and eligibility',
  },
  {
    name: 'referrals.manage',
    module: 'referrals',
    description: 'Manage referral program settings and rewards',
  },

  // Audit
  { name: 'audit.read', module: 'audit', description: 'View and export administrative audit logs' },

  // Wildcard
  { name: '*', module: 'system', description: 'Universal administrative super-permission' },
];

const ADMIN_ROLES_TO_SEED = [
  {
    name: 'SUPER_ADMIN',
    description: 'Full platform authority, security, and administrative management',
    isSystem: true,
    permissions: ['*'],
  },
  {
    name: 'PLATFORM_ADMIN',
    description: 'Day-to-day platform management and marketplace operations',
    isSystem: true,
    permissions: [
      'users.read',
      'users.update',
      'users.suspend',
      'projects.read',
      'projects.moderate',
      'reports.review',
      'reports.resolve',
      'support.manage',
      'support.reply',
      'support.notes',
      'subscriptions.read',
      'payouts.read',
      'referrals.read',
      'settings.read',
      'analytics.read',
      'audit.read',
    ],
  },
  {
    name: 'USER_ADMIN',
    description: 'User directory, suspensions, verification, and privacy requests',
    isSystem: true,
    permissions: [
      'users.read',
      'users.update',
      'users.suspend',
      'users.reactivate',
      'users.export',
      'users.privacy',
      'audit.read',
    ],
  },
  {
    name: 'FINANCE_ADMIN',
    description: 'Financial reconciliation, payment disputes, payouts, and refund management',
    isSystem: true,
    permissions: [
      'payments.read',
      'payments.refund.request',
      'payments.refund.approve',
      'payments.reconcile',
      'subscriptions.read',
      'coupons.manage',
      'payouts.read',
      'payouts.verify',
      'payouts.approve',
      'referrals.read',
      'analytics.read',
      'audit.read',
    ],
  },
  {
    name: 'TRUST_SAFETY_ADMIN',
    description: 'Content moderation, abuse reports, review moderation, and suspensions',
    isSystem: true,
    permissions: [
      'reports.review',
      'reports.resolve',
      'reviews.moderate',
      'users.suspend',
      'projects.moderate',
      'audit.read',
    ],
  },
  {
    name: 'SUPPORT_ADMIN',
    description: 'Customer service escalation, ticket reassignment, and SLA oversight',
    isSystem: true,
    permissions: [
      'support.manage',
      'support.reply',
      'support.notes',
      'users.read',
      'projects.read',
    ],
  },
  {
    name: 'CONTENT_MODERATOR',
    description: 'Front-line review, community, and media content moderation',
    isSystem: true,
    permissions: ['reports.review', 'reviews.moderate', 'projects.read'],
  },
  {
    name: 'ANALYTICS_VIEWER',
    description: 'Read-only access to platform metrics and aggregate reports',
    isSystem: true,
    permissions: ['analytics.read'],
  },
];

export async function seedAdminRbac(): Promise<void> {
  console.log('Seeding administrative permissions...');
  const permissionMap = new Map<string, string>();

  for (const perm of ADMIN_PERMISSIONS_TO_SEED) {
    const record = await prisma.adminPermission.upsert({
      where: { name: perm.name },
      update: { description: perm.description, module: perm.module },
      create: {
        id: generateUuidV7(),
        name: perm.name,
        description: perm.description,
        module: perm.module,
      },
    });
    permissionMap.set(perm.name, record.id);
  }

  console.log('Seeding administrative roles...');
  for (const roleData of ADMIN_ROLES_TO_SEED) {
    const role = await prisma.adminRole.upsert({
      where: { name: roleData.name },
      update: { description: roleData.description, isSystem: roleData.isSystem },
      create: {
        id: generateUuidV7(),
        name: roleData.name,
        description: roleData.description,
        isSystem: roleData.isSystem,
      },
    });

    // Seed role-permission mappings
    for (const permName of roleData.permissions) {
      const permId = permissionMap.get(permName);
      if (permId) {
        await prisma.adminRolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permId,
            },
          },
          update: {},
          create: {
            id: generateUuidV7(),
            roleId: role.id,
            permissionId: permId,
          },
        });
      }
    }
  }
  console.log('Administrative RBAC seeded successfully.');
}

async function main() {
  try {
    await seedRoles();
    await seedTaxonomy();
    await seedAdminRbac();
    await seedMonetizationConfigAndEntitlements();
    await seedPanIndiaNationalCommunity();
  } catch (error) {
    console.error('Seed execution failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

export const PLATFORM_SETTINGS_TO_SEED: Array<{
  key: string;
  value: unknown;
  description: string;
  isSystem?: boolean;
}> = [
  {
    key: 'platform.commission.default_bps',
    value: 1000,
    description: 'Default platform commission rate in basis points (1000 = 10.00%)',
  },
  {
    key: 'platform.commission.min_bps',
    value: 0,
    description: 'Minimum allowable platform commission rate in basis points',
  },
  {
    key: 'platform.commission.max_bps',
    value: 3000,
    description: 'Maximum allowable platform commission rate in basis points',
  },
  {
    key: 'platform.commission.payer_mode',
    value: 'CREATOR_DEDUCTED',
    description: 'Commission payer allocation mode: CREATOR_DEDUCTED | BRAND_ADDED | SPLIT',
  },
  {
    key: 'platform.commission.creator_split_bps',
    value: 5000,
    description: 'Creator share of commission in bps when payer_mode = SPLIT (5000 = 50%)',
  },
  {
    key: 'platform.tax.gst_on_commission_bps',
    value: 1800,
    description: 'GST percentage on platform commission in basis points (1800 = 18%)',
  },
  {
    key: 'platform.tax.gst_on_subscription_bps',
    value: 1800,
    description: 'GST percentage on subscription checkouts in basis points (1800 = 18%)',
  },
  {
    key: 'platform.tax.tds_on_payout_bps',
    value: 0,
    description: 'TDS withholding rate on creator payouts in basis points (e.g. 100 = 1%)',
  },
  {
    key: 'payments.tds_rate_bps',
    value: 0,
    description: 'Canonical TDS withholding rate on creator payouts in basis points (0 = 0%)',
  },
  {
    key: 'payments.auto_release_days',
    value: 7,
    description:
      'Number of days after milestone submission before undisputed escrow releases automatically',
  },
  {
    key: 'payments.auto_approve_max_paise',
    value: 0,
    description:
      'Maximum payout amount in paise eligible for single-step approval (0 = always require dual approval)',
  },
  {
    key: 'platform.payout.min_amount_paise',
    value: 10000,
    description: 'Minimum creator payout withdrawal amount in paise',
  },
  {
    key: 'platform.payout.max_single_paise',
    value: 20000000,
    description: 'Maximum single payout withdrawal amount in paise',
  },
  {
    key: 'platform.payout.escrow_hold_days',
    value: 0,
    description: 'Cooling period in days after escrow release before funds become withdrawable',
  },
  {
    key: 'platform.payout.dual_approval_threshold_paise',
    value: 0,
    description:
      'Threshold in paise above which two distinct Finance/Super Admins must approve payouts',
  },
  {
    key: 'platform.payout.upi_max_paise',
    value: 10000000,
    description: 'Maximum single payout via UPI in paise (₹1,00,000)',
  },
  {
    key: 'platform.payout.imps_max_paise',
    value: 50000000,
    description: 'Maximum single payout via IMPS in paise (₹5,00,000)',
  },
  {
    key: 'platform.payout.rtgs_min_paise',
    value: 20000000,
    description: 'Minimum single payout amount eligible for RTGS in paise (₹2,00,000)',
  },
  {
    key: 'platform.payout.fee_upi_paise',
    value: 0,
    description: 'Platform payout processing fee deducted for UPI transfers in paise',
  },
  {
    key: 'platform.payout.fee_imps_paise',
    value: 0,
    description: 'Platform payout processing fee deducted for IMPS transfers in paise',
  },
  {
    key: 'platform.payout.fee_neft_paise',
    value: 0,
    description: 'Platform payout processing fee deducted for NEFT transfers in paise',
  },
  {
    key: 'platform.payout.fee_rtgs_paise',
    value: 0,
    description: 'Platform payout processing fee deducted for RTGS transfers in paise',
  },
  {
    key: 'platform.subscriptions.razorpay_sync_enabled',
    value: false,
    description: 'Whether recurring plan versions sync to Razorpay Plans API automatically',
  },
  {
    key: 'communities.max_per_user',
    value: 2,
    description: 'Maximum number of active community memberships permitted per user',
  },
];

export const FEATURE_DEFINITIONS_TO_SEED: Array<{
  key: string;
  name: string;
  description: string;
  module: string;
  valueType: 'BOOLEAN' | 'INTEGER_LIMIT' | 'STRING_ENUM';
  defaultValue: string;
  targetRole: 'CREATOR' | 'BRAND' | 'BOTH';
}> = [
  {
    key: 'creator.daily_pitch_limit',
    name: 'Daily Assignment Pitches',
    description: 'Maximum assignment applications allowed per 24h window (-1 = unlimited)',
    module: 'applications',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '5',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.portfolio_max_items',
    name: 'Portfolio Items Limit',
    description: 'Maximum number of active portfolio items (-1 = unlimited)',
    module: 'portfolio',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '6',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.portfolio_max_mb_per_file',
    name: 'Portfolio File Size Limit (MB)',
    description: 'Maximum MB allowed per uploaded portfolio asset',
    module: 'portfolio',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '10',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.collab_active_posts_limit',
    name: 'Active Collaboration Requests',
    description: 'Maximum simultaneous PUBLISHED collaboration posts (-1 = unlimited)',
    module: 'collaboration',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '25',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.profile_badge',
    name: 'Creator Profile Badge',
    description: 'Subscription tier badge displayed on creator discovery cards',
    module: 'profiles',
    valueType: 'STRING_ENUM',
    defaultValue: 'NONE',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.search_boost_tier',
    name: 'Discovery Search Boost Tier',
    description: 'Ranking boost weight applied in creator discovery',
    module: 'discovery',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '0',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.can_see_profile_viewers',
    name: 'Profile Viewer Insights',
    description: 'Allows creator to view who visited their profile',
    module: 'analytics',
    valueType: 'BOOLEAN',
    defaultValue: 'false',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.can_apply_featured_briefs',
    name: 'Featured Briefs Access',
    description: 'Eligibility to pitch on high-value featured brand briefs',
    module: 'applications',
    valueType: 'BOOLEAN',
    defaultValue: 'true',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.commission_discount_bps',
    name: 'Creator Commission Discount (bps)',
    description: 'Basis-point discount deducted from default platform commission for subscriber',
    module: 'payments',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '0',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.direct_dm_quota_daily',
    name: 'Creator Daily Direct DMs',
    description: 'Daily cold direct conversation initiations permitted (-1 = unlimited)',
    module: 'messaging',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '5',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.analytics_tier',
    name: 'Creator Analytics Tier',
    description: 'Level of dashboard analytics available: BASIC | PRO | ENTERPRISE',
    module: 'analytics',
    valueType: 'STRING_ENUM',
    defaultValue: 'BASIC',
    targetRole: 'CREATOR',
  },
  {
    key: 'creator.priority_payout',
    name: 'Priority Payout Processing',
    description: 'Expedites payout approval queue SLA for creator',
    module: 'payouts',
    valueType: 'BOOLEAN',
    defaultValue: 'false',
    targetRole: 'CREATOR',
  },
  {
    key: 'brand.active_briefs_limit',
    name: 'Active Brand Briefs Limit',
    description: 'Maximum concurrent PUBLISHED assignments allowed for brand (-1 = unlimited)',
    module: 'assignments',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '2',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.daily_invite_limit',
    name: 'Brand Daily Creator Invites',
    description: 'Maximum project invitations per day (-1 = unlimited)',
    module: 'invitations',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '5',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.shortlists_limit',
    name: 'Creator Shortlists Limit',
    description: 'Maximum creator shortlist boards allowed (-1 = unlimited)',
    module: 'discovery',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '2',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.can_export_applicants',
    name: 'Export Applicant Data',
    description: 'Allows CSV/structured export of campaign applicants',
    module: 'applications',
    valueType: 'BOOLEAN',
    defaultValue: 'false',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.can_ai_matchmake',
    name: 'AI Matchmaking Access',
    description: 'Unlocks smart talent matchmaking recommendations',
    module: 'discovery',
    valueType: 'BOOLEAN',
    defaultValue: 'false',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.can_bulk_invite',
    name: 'Bulk Creator Invitations',
    description: 'Enables multi-creator campaign invites in a single action',
    module: 'invitations',
    valueType: 'BOOLEAN',
    defaultValue: 'false',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.direct_dm_quota_daily',
    name: 'Brand Daily Direct DMs',
    description: 'Daily cold direct conversation initiations permitted for brands',
    module: 'messaging',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '10',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.team_seats_limit',
    name: 'Brand Team Seats',
    description: 'Number of workspace team collaborators allowed',
    module: 'profiles',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '1',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.priority_support',
    name: 'Priority Brand Support',
    description: 'Enables priority SLA routing for brand support tickets',
    module: 'support',
    valueType: 'BOOLEAN',
    defaultValue: 'false',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.commission_discount_bps',
    name: 'Brand Commission Discount (bps)',
    description: 'Basis-point discount deducted from brand-borne platform fees',
    module: 'payments',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '0',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.analytics_tier',
    name: 'Brand Analytics Tier',
    description: 'Analytics reporting depth for brands: BASIC | PRO | ENTERPRISE',
    module: 'analytics',
    valueType: 'STRING_ENUM',
    defaultValue: 'BASIC',
    targetRole: 'BRAND',
  },
  {
    key: 'brand.verified_badge_priority',
    name: 'Brand Verified Priority',
    description: 'Priority placement and verified seal on brand briefs',
    module: 'assignments',
    valueType: 'BOOLEAN',
    defaultValue: 'false',
    targetRole: 'BRAND',
  },
  {
    key: 'community.max_joined_hubs',
    name: 'Community Hub Membership Limit',
    description: 'Maximum active community hubs a user may join concurrently',
    module: 'community',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '2',
    targetRole: 'BOTH',
  },
  {
    key: 'chat.max_attachments_per_message',
    name: 'Max Chat Attachments Per Message',
    description: 'Maximum number of media/document attachments in a single chat message',
    module: 'messaging',
    valueType: 'INTEGER_LIMIT',
    defaultValue: '5',
    targetRole: 'BOTH',
  },
];

export async function seedMonetizationConfigAndEntitlements(): Promise<void> {
  console.log('Seeding monetization platform settings...');
  for (const setting of PLATFORM_SETTINGS_TO_SEED) {
    const existing = await prisma.platformSetting.findUnique({ where: { key: setting.key } });
    if (!existing) {
      await prisma.platformSetting.create({
        data: {
          id: generateUuidV7(),
          key: setting.key,
          value: setting.value as any,
          description: setting.description,
          isSystem: setting.isSystem ?? false,
          version: 1,
        },
      });
    }
  }

  console.log('Seeding feature definitions and FREE_DEFAULT entitlements...');
  for (const def of FEATURE_DEFINITIONS_TO_SEED) {
    await prisma.featureDefinition.upsert({
      where: { key: def.key },
      update: {
        name: def.name,
        description: def.description,
        module: def.module,
        valueType: def.valueType,
        defaultValue: def.defaultValue,
        isActive: true,
      },
      create: {
        key: def.key,
        name: def.name,
        description: def.description,
        module: def.module,
        valueType: def.valueType,
        defaultValue: def.defaultValue,
        isActive: true,
      },
    });

    const existingFree = await prisma.planEntitlement.findFirst({
      where: {
        scope: 'FREE_DEFAULT',
        planVersionId: null,
        featureKey: def.key,
      },
    });

    if (!existingFree) {
      await prisma.planEntitlement.create({
        data: {
          id: generateUuidV7(),
          scope: 'FREE_DEFAULT',
          planVersionId: null,
          featureKey: def.key,
          targetRole: def.targetRole,
          value: def.defaultValue,
        },
      });
    }
  }

  // Optional DRAFT sample plan shells so Admins can inspect & set live prices before publishing
  const draftPlans: Array<{
    code: string;
    name: string;
    description: string;
    targetRole: 'CREATOR' | 'BRAND';
    displayOrder: number;
  }> = [
    {
      code: 'creator_pro',
      name: 'Creator Pro (Draft Template)',
      description:
        'Draft template — configure pricing, billing mode, and entitlements in Admin Console before publishing.',
      targetRole: 'CREATOR',
      displayOrder: 1,
    },
    {
      code: 'brand_growth',
      name: 'Brand Growth (Draft Template)',
      description:
        'Draft template — configure pricing, billing mode, and entitlements in Admin Console before publishing.',
      targetRole: 'BRAND',
      displayOrder: 2,
    },
  ];

  for (const p of draftPlans) {
    await prisma.subscriptionPlan.upsert({
      where: { code: p.code },
      update: {},
      create: {
        id: generateUuidV7(),
        code: p.code,
        name: p.name,
        description: p.description,
        targetRole: p.targetRole,
        status: 'DRAFT',
        displayOrder: p.displayOrder,
      },
    });
  }

  console.log('Monetization settings, features, and FREE_DEFAULT entitlements seeded.');
}

export async function seedPanIndiaNationalCommunity(): Promise<void> {
  const existing = await prisma.community.findUnique({ where: { slug: 'pan-india' } });
  if (existing) return;

  await prisma.community.create({
    data: {
      id: generateUuidV7(),
      slug: 'pan-india',
      name: 'PAN India Creators & Brands',
      description:
        'National community hub connecting verified creators, production pros, podcasters, and brands across India.',
      communityType: 'NATIONAL',
      city: 'PAN India',
      normalizedCity: 'pan india',
      country: 'IN',
      visibility: 'PUBLIC',
      joinPolicy: 'OPEN',
      status: 'ACTIVE',
      isDiscoverable: true,
      isOfficial: true,
      publishedAt: new Date(),
    },
  });
  console.log('Seeded PAN India national community hub.');
}

if (process.argv[1]?.includes('seed.ts')) {
  main();
}

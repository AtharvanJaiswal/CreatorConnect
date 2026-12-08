import { escapeCsvCell } from '@creatorconnect/utils';
import type { AdminUserListItem } from '@creatorconnect/contracts';
import type { AdminBadgeVariant } from '../ui/AdminBadge';

export function formatRoleLabel(role: string): string {
  switch (role.toUpperCase()) {
    case 'CREATOR':
      return 'Creator';
    case 'PROFESSIONAL':
    case 'PRODUCTION_PRO':
      return 'Production Pro';
    case 'BRAND':
      return 'Brand';
    case 'PODCASTER':
      return 'Podcaster';
    case 'ADMIN':
      return 'Admin';
    default:
      return role;
  }
}

export function getRoleBadgeVariant(role: string): AdminBadgeVariant {
  switch (role.toUpperCase()) {
    case 'CREATOR':
      return 'purple';
    case 'PROFESSIONAL':
    case 'PRODUCTION_PRO':
      return 'info';
    case 'BRAND':
      return 'outline';
    case 'PODCASTER':
      return 'success';
    case 'ADMIN':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function getVerificationBadge(status?: string): {
  label: string;
  variant: AdminBadgeVariant;
} {
  switch (status) {
    case 'VERIFIED':
      return { label: 'Verified', variant: 'success' };
    case 'PENDING':
      return { label: 'Pending', variant: 'warning' };
    default:
      return { label: 'Unverified', variant: 'neutral' };
  }
}

export function getAccountStatusBadge(user: {
  status: string;
  effectiveStatus?: string;
  isBanned?: boolean;
}): {
  label: string;
  variant: AdminBadgeVariant;
} {
  const effective = user.isBanned ? 'BANNED' : user.effectiveStatus || user.status;
  switch (effective) {
    case 'ACTIVE':
      return { label: 'Active', variant: 'success' };
    case 'BANNED':
      return { label: 'Banned', variant: 'danger' };
    case 'SUSPENDED':
      return { label: 'Suspended', variant: 'danger' };
    case 'DEACTIVATED':
      return { label: 'Deactivated', variant: 'warning' };
    default:
      return { label: effective, variant: 'neutral' };
  }
}

export function getMembershipBadge(plan?: string): {
  label: string;
  variant: AdminBadgeVariant;
} {
  switch (plan) {
    case 'BRAND_PREMIUM':
      return { label: 'Brand Premium', variant: 'purple' };
    case 'PREMIUM':
      return { label: 'Premium', variant: 'brand' };
    default:
      return { label: 'Free', variant: 'neutral' };
  }
}

export function getUserInitials(name: string): string {
  const tokens = name.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 'U';
  if (tokens.length === 1) return tokens[0]!.slice(0, 2).toUpperCase();
  return `${tokens[0]![0]}${tokens[tokens.length - 1]![0]}`.toUpperCase();
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return formatDateShort(iso);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDateShort(iso);
}

export function formatInrMinor(minorAmount: number | string | null | undefined): string {
  const num = Number(minorAmount ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  const major = num / 100;
  return `₹${major.toLocaleString('en-IN', {
    maximumFractionDigits: major % 1 === 0 ? 0 : 2,
  })}`;
}

export function buildUsersCsvContent(users: AdminUserListItem[]): string {
  const headers = [
    'User ID',
    'Name',
    'Handle',
    'Roles',
    'Email',
    'Phone',
    'City/State',
    'Verification',
    'Membership Plan',
    'Account Status',
    'Reports',
    'Joined',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const u of users) {
    const name = u.displayName || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email;
    const status = getAccountStatusBadge(u).label;
    const ver = getVerificationBadge(u.verificationStatus).label;
    const plan = getMembershipBadge(u.membershipPlan).label;
    lines.push(
      [
        u.id,
        name,
        u.handle || '—',
        u.roles.map(formatRoleLabel).join('; '),
        u.maskedEmail || u.email,
        u.maskedPhone || '—',
        u.cityState || '—',
        ver,
        plan,
        status,
        u.reportsCount ?? 0,
        u.createdAt,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\r\n');
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function validateBanConfirmation(
  reason: string,
  confirmPhrase: string,
  expectedName: string,
  fallbackEmail?: string,
): string | null {
  if (reason.trim().length < 20) {
    return 'Permanent ban justification must be at least 20 characters.';
  }
  const normalizedInput = confirmPhrase.trim().toUpperCase();
  const matchesName = normalizedInput === `BAN ${expectedName.trim()}`.toUpperCase();
  const matchesEmail = fallbackEmail
    ? normalizedInput === `BAN ${fallbackEmail.trim()}`.toUpperCase()
    : false;
  if (!matchesName && !matchesEmail) {
    return `Please type "BAN ${expectedName}" exactly to confirm permanent ban.`;
  }
  return null;
}

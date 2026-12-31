export interface PublicUserSummaryInput {
  id: string;
  firstName?: string | null | undefined;
  lastName?: string | null | undefined;
  email?: string | null | undefined;
  companyName?: string | null | undefined;
  isBrand?: boolean | undefined;
  isProfessional?: boolean | undefined;
  isPodcaster?: boolean | undefined;
  isVerified?: boolean | undefined;
  resolvedAvatarUrl: string | null;
}

export interface PublicUserSummary {
  userId: string;
  displayName: string;
  handle: string;
  role: 'CREATOR' | 'BRAND' | 'PROFESSIONAL' | 'PODCASTER';
  avatarUrl: string | null;
  isVerified: boolean;
}

/**
 * Canonical public user summary mapper shared across Discovery feeds and Public Profile headers.
 * Keeps display name, handle, role inference, verification badge, and resolved avatarUrl uniform.
 */
export function toPublicUserSummary(input: PublicUserSummaryInput): PublicUserSummary {
  const role: PublicUserSummary['role'] = input.isBrand
    ? 'BRAND'
    : input.isProfessional
      ? 'PROFESSIONAL'
      : input.isPodcaster
        ? 'PODCASTER'
        : 'CREATOR';

  const fullName = [input.firstName, input.lastName].filter(Boolean).join(' ').trim();
  const emailPrefix = input.email ? (input.email.split('@')[0] ?? 'User') : 'User';
  const displayName =
    fullName || (input.companyName ? input.companyName.trim() : '') || emailPrefix;
  const handle = `@${emailPrefix}`;

  return {
    userId: input.id,
    displayName,
    handle,
    role,
    avatarUrl: input.resolvedAvatarUrl ?? null,
    isVerified: Boolean(input.isVerified),
  };
}

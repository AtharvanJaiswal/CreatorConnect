'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  CommunityItem,
  CommunityJoinPolicy,
  CommunityStatus,
  CommunityType,
  CommunityVisibility,
  CreateCommunityInput,
  UpdateCommunityInput,
} from '@creatorconnect/contracts';
import { AdminModal } from '../ui/AdminModal';
import { AdminButton } from '../ui/AdminButton';
import { AdminErrorBanner } from '../ui/AdminErrorBanner';
import { communityService, formatCommunityAdminError } from '../../../lib/community-service';
import { RESERVED_COMMUNITY_SLUGS } from '../../../lib/community-utils';
import type { AdminErrorState } from '../../../lib/admin-error';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function toUrlSlug(input: string): string {
  return input
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export interface CommunityFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  community?: CommunityItem | null | undefined;
  accessToken: string | null;
  onClose: () => void;
  onSaved: (saved: CommunityItem) => void;
}

export function CommunityFormModal({
  isOpen,
  mode,
  community,
  accessToken,
  onClose,
  onSaved,
}: CommunityFormModalProps) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [communityType, setCommunityType] = useState<CommunityType>('CITY');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [country, setCountry] = useState('IN');
  const [visibility, setVisibility] = useState<CommunityVisibility>('PUBLIC');
  const [joinPolicy, setJoinPolicy] = useState<CommunityJoinPolicy>('OPEN');
  const [status, setStatus] = useState<CommunityStatus>('DRAFT');
  const [isDiscoverable, setIsDiscoverable] = useState(true);
  const [coverMediaId, setCoverMediaId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<AdminErrorState | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError(null);
    setApiError(null);

    if (mode === 'edit' && community) {
      setName(community.name);
      setSlug(community.slug);
      setSlugTouched(true);
      setDescription(community.description);
      setRules(community.rules || '');
      setCommunityType(community.communityType);
      setCategory(community.category || '');
      setCity(community.city);
      setStateRegion(community.state || '');
      setCountry(community.country || 'IN');
      setVisibility(community.visibility);
      setJoinPolicy(community.joinPolicy);
      setStatus(community.status);
      setIsDiscoverable(community.isDiscoverable);
      setCoverMediaId(community.coverMediaId || '');
    } else {
      setName('');
      setSlug('');
      setSlugTouched(false);
      setDescription('');
      setRules('');
      setCommunityType('CITY');
      setCategory('');
      setCity('');
      setStateRegion('');
      setCountry('IN');
      setVisibility('PUBLIC');
      setJoinPolicy('OPEN');
      setStatus('DRAFT');
      setIsDiscoverable(true);
      setCoverMediaId('');
    }
  }, [community, isOpen, mode]);

  const handleNameChange = (val: string) => {
    setName(val);
    if (mode === 'create' && !slugTouched) {
      setSlug(toUrlSlug(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setApiError(null);

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();
    const trimmedCity = city.trim();
    const trimmedSlug = toUrlSlug(slug);
    const trimmedRules = rules.trim();
    const trimmedCategory = category.trim();
    const trimmedState = stateRegion.trim();
    const trimmedCountry = country.trim().toUpperCase() || 'IN';
    const trimmedCoverId = coverMediaId.trim();

    if (trimmedName.length < 3 || trimmedName.length > 120) {
      setValidationError('Community name must be between 3 and 120 characters.');
      return;
    }
    if (mode === 'create' && trimmedSlug) {
      if (trimmedSlug.length < 3 || !SLUG_REGEX.test(trimmedSlug)) {
        setValidationError(
          'Slug must be at least 3 URL-safe characters (lowercase letters, numbers, hyphens).',
        );
        return;
      }
      if (RESERVED_COMMUNITY_SLUGS.has(trimmedSlug)) {
        setValidationError(`Slug "${trimmedSlug}" is reserved and cannot be used.`);
        return;
      }
    }
    if (trimmedDesc.length < 10 || trimmedDesc.length > 5000) {
      setValidationError('Description must be between 10 and 5000 characters.');
      return;
    }
    if (trimmedCity.length < 2 || trimmedCity.length > 80) {
      setValidationError('City must be between 2 and 80 characters.');
      return;
    }
    if (trimmedCategory && (trimmedCategory.length < 2 || trimmedCategory.length > 64)) {
      setValidationError('Category must be between 2 and 64 characters when set.');
      return;
    }
    if (trimmedState && (trimmedState.length < 2 || trimmedState.length > 80)) {
      setValidationError('State must be between 2 and 80 characters when set.');
      return;
    }
    if (trimmedCountry.length !== 2) {
      setValidationError('Country must be a 2-letter ISO code (e.g., IN).');
      return;
    }
    if (trimmedCoverId && !UUID_REGEX.test(trimmedCoverId)) {
      setValidationError('Cover Media ID must be a valid UUID.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const payload: CreateCommunityInput = {
          name: trimmedName,
          ...(trimmedSlug ? { slug: trimmedSlug } : {}),
          description: trimmedDesc,
          rules: trimmedRules || null,
          communityType,
          category: trimmedCategory || null,
          city: trimmedCity,
          state: trimmedState || null,
          country: trimmedCountry,
          visibility,
          joinPolicy,
          status,
          isDiscoverable,
          coverMediaId: trimmedCoverId || null,
        };
        const created = await communityService.adminCreateCommunity(payload, accessToken);
        onSaved(created);
        onClose();
      } else if (community) {
        const payload: UpdateCommunityInput = {
          name: trimmedName,
          description: trimmedDesc,
          rules: trimmedRules || null,
          communityType,
          category: trimmedCategory || null,
          city: trimmedCity,
          state: trimmedState || null,
          visibility,
          joinPolicy,
          status,
          isDiscoverable,
          coverMediaId: trimmedCoverId || null,
        };
        const updated = await communityService.adminUpdateCommunity(
          community.id,
          payload,
          accessToken,
        );
        onSaved(updated);
        onClose();
      }
    } catch (err) {
      setApiError(
        formatCommunityAdminError(
          err,
          mode === 'create' ? 'Failed to create community.' : 'Failed to update community.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title={
        mode === 'create' ? 'Create Managed Community' : `Edit ${community?.name || 'Community'}`
      }
      subtitle={
        mode === 'create'
          ? 'Provision a dynamic city, interest, or hybrid community directly from Operations.'
          : 'Update community metadata, visibility, join policy, and lifecycle state.'
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <AdminButton type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </AdminButton>
          <AdminButton type="submit" form="community-form" variant="primary" loading={submitting}>
            {mode === 'create' ? 'Create Community' : 'Save Changes'}
          </AdminButton>
        </div>
      }
    >
      <form id="community-form" onSubmit={handleSubmit} className="space-y-4">
        {validationError ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F3C3BF] bg-[#FBE9E7] px-3.5 py-2.5 text-xs font-semibold text-[#D8483C]"
          >
            {validationError}
          </div>
        ) : null}

        {apiError ? <AdminErrorBanner error={apiError} /> : null}

        {mode === 'create' ? (
          <div className="rounded-2xl border border-[#EED096] bg-[#FFF5DD] p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#6E5118]">
              <strong className="text-[#14110F]">All-India Community Preset:</strong> Provision the
              single national community (<code className="font-mono">pan-india</code>).
            </div>
            <button
              type="button"
              onClick={() => {
                setName('PAN India');
                setSlugTouched(true);
                setSlug('pan-india');
                setCommunityType('HYBRID');
                setCity('All India');
                setStateRegion('');
                setCountry('IN');
                setVisibility('PUBLIC');
                setJoinPolicy('OPEN');
                setIsDiscoverable(true);
                setStatus('ACTIVE');
                if (!description.trim()) {
                  setDescription(
                    'Official PAN India community uniting creators, professionals, podcasters, and brands nationwide.',
                  );
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-[#14110F] text-[#FFD64A] text-xs font-bold shrink-0 hover:bg-[#2A2521]"
            >
              Use PAN India Preset
            </button>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="comm-name"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Community Name *
            </label>
            <input
              id="comm-name"
              type="text"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Greater Noida Filmmakers"
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] focus:outline-none focus:border-[#14110F]"
            />
          </div>

          <div>
            <label
              htmlFor="comm-slug"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              URL Slug {mode === 'edit' ? '(Immutable)' : '(Optional)'}
            </label>
            <input
              id="comm-slug"
              type="text"
              disabled={mode === 'edit'}
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
              placeholder="greater-noida-filmmakers"
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm font-mono text-[#14110F] disabled:opacity-60 focus:outline-none focus:border-[#14110F]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="comm-type"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Type
            </label>
            <select
              id="comm-type"
              value={communityType}
              onChange={(e) => setCommunityType(e.target.value as CommunityType)}
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm font-semibold text-[#14110F]"
            >
              <option value="CITY">CITY</option>
              <option value="INTEREST">INTEREST</option>
              <option value="HYBRID">HYBRID</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="comm-category"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Category (Optional)
            </label>
            <input
              id="comm-category"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Video Production"
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F]"
            />
          </div>

          <div>
            <label
              htmlFor="comm-status"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Lifecycle Status
            </label>
            <select
              id="comm-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CommunityStatus)}
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm font-semibold text-[#14110F]"
            >
              <option value="DRAFT">DRAFT (Admin only)</option>
              <option value="ACTIVE">ACTIVE (Published)</option>
              <option value="ARCHIVED">ARCHIVED (Read-only)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="comm-city"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              City *
            </label>
            <input
              id="comm-city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Noida"
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F]"
            />
          </div>

          <div>
            <label
              htmlFor="comm-state"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              State (Optional)
            </label>
            <input
              id="comm-state"
              type="text"
              value={stateRegion}
              onChange={(e) => setStateRegion(e.target.value)}
              placeholder="Uttar Pradesh"
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F]"
            />
          </div>

          <div>
            <label
              htmlFor="comm-country"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Country Code
            </label>
            <input
              id="comm-country"
              type="text"
              maxLength={2}
              disabled={mode === 'edit'}
              value={country}
              onChange={(e) => setCountry(e.target.value.toUpperCase())}
              placeholder="IN"
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm uppercase text-[#14110F] disabled:opacity-60"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-[#EFE9DF] bg-[#FAF6EF] p-4">
          <div>
            <label
              htmlFor="comm-visibility"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Visibility
            </label>
            <select
              id="comm-visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as CommunityVisibility)}
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-white px-3 text-sm font-semibold text-[#14110F]"
            >
              <option value="PUBLIC">PUBLIC — Anyone can view content</option>
              <option value="PRIVATE">PRIVATE — Members only</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="comm-join-policy"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Join Policy
            </label>
            <select
              id="comm-join-policy"
              value={joinPolicy}
              onChange={(e) => setJoinPolicy(e.target.value as CommunityJoinPolicy)}
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-white px-3 text-sm font-semibold text-[#14110F]"
            >
              <option value="OPEN">OPEN — Anyone can join immediately</option>
              <option value="APPROVAL_REQUIRED">APPROVAL_REQUIRED — Admin/Mod must approve</option>
            </select>
          </div>

          <label className="sm:col-span-2 flex items-center gap-2.5 text-xs font-semibold text-[#14110F] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isDiscoverable}
              onChange={(e) => setIsDiscoverable(e.target.checked)}
              className="w-4 h-4 rounded accent-[#14110F]"
            />
            <span>Discoverable in creator community directory (`isDiscoverable`)</span>
          </label>
        </div>

        <div>
          <label
            htmlFor="comm-description"
            className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
          >
            Description *
          </label>
          <textarea
            id="comm-description"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe who this community serves, local production focus, and collaboration goals..."
            className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F]"
          />
        </div>

        <div>
          <label
            htmlFor="comm-rules"
            className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
          >
            Community Rules (Optional)
          </label>
          <textarea
            id="comm-rules"
            rows={3}
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            placeholder="1. No unverified off-platform solicitations. 2. Be constructive in critiques."
            className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="comm-cover-id"
              className="block text-xs font-bold uppercase tracking-wider text-[#6F675E]"
            >
              Cover Media Asset ID (Optional UUID)
            </label>
            <Link
              href="/admin/media"
              target="_blank"
              className="text-[11px] font-bold text-[#9E7823] hover:underline"
            >
              Open Media Studio ↗
            </Link>
          </div>
          <input
            id="comm-cover-id"
            type="text"
            value={coverMediaId}
            onChange={(e) => setCoverMediaId(e.target.value)}
            placeholder="019..."
            className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm font-mono text-[#14110F]"
          />
        </div>
      </form>
    </AdminModal>
  );
}

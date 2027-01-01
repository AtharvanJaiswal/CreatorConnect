'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CollabWorkMode, CreateCollabRoleInput } from '@creatorconnect/contracts';
import { ArrowLeft, Info, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import {
  collaborationsService,
  hasEligibleCollabRole,
} from '../../../../lib/collaborations-service';
import { PageContainer } from '../../../../components/layout/PageContainer';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function NewCollabRequestPage() {
  const router = useRouter();
  const { user, accessToken } = useAuth();
  const canCreate = hasEligibleCollabRole(user?.roles);

  const [title, setTitle] = useState('');
  const [collaborationGoal, setCollaborationGoal] = useState('');
  const [summary, setSummary] = useState('');
  const [deliverableSummary, setDeliverableSummary] = useState('');
  const [workMode, setWorkMode] = useState<CollabWorkMode>('REMOTE');
  const [city, setCity] = useState('');
  const countryCode = 'IN';
  const [vibeRaw, setVibeRaw] = useState('');
  const [responseDeadline, setResponseDeadline] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [roles, setRoles] = useState<CreateCollabRoleInput[]>([
    { roleTitle: 'Video Editor', description: '', requiredCount: 1 },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const addRoleSlot = () => {
    if (roles.length >= 5) return;
    setRoles((prev) => [...prev, { roleTitle: '', description: '', requiredCount: 1 }]);
  };

  const removeRoleSlot = (idx: number) => {
    if (roles.length <= 1) return;
    setRoles((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateRoleSlot = (idx: number, patch: Partial<CreateCollabRoleInput>) => {
    setRoles((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !canCreate) return;
    setErrorMsg(null);

    const sanitizedRoles = roles
      .map((r) => ({
        roleTitle: r.roleTitle.trim(),
        ...(r.description?.trim() ? { description: r.description.trim() } : {}),
        requiredCount: Math.max(1, Math.min(20, Math.trunc(r.requiredCount || 1))),
      }))
      .filter((r) => r.roleTitle.length > 0);

    if (sanitizedRoles.length === 0) {
      setErrorMsg('Add at least one collaborator role title.');
      return;
    }

    if ((workMode === 'HYBRID' || workMode === 'IN_PERSON') && !city.trim()) {
      setErrorMsg('City is required for Hybrid or In-Person collaboration requests.');
      return;
    }

    const vibeTags = vibeRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    setSubmitting(true);
    try {
      const created = await collaborationsService.createRequest(
        {
          title: title.trim(),
          collaborationGoal: collaborationGoal.trim(),
          summary: summary.trim(),
          ...(deliverableSummary.trim() ? { deliverableSummary: deliverableSummary.trim() } : {}),
          workMode,
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(countryCode.trim().length === 2
            ? { countryCode: countryCode.trim().toUpperCase() }
            : {}),
          ...(vibeTags.length > 0 ? { vibeTags } : {}),
          ...(responseDeadline
            ? { responseDeadline: new Date(`${responseDeadline}T23:59:59.000Z`).toISOString() }
            : {}),
          roles: sanitizedRoles,
          publishNow,
        },
        accessToken,
      );
      router.push(`/collabs/${created.id}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create collaboration request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageContainer variant="narrow" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/collabs"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#14110F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Collabs</span>
        </Link>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E0D5] text-[10.5px] font-mono font-bold text-[#6F675E]">
          NON-MONETARY PEER COLLAB
        </span>
      </div>

      {!canCreate ? (
        <div
          role="alert"
          className="rounded-[20px] border-[1.5px] border-[#F2BCB8] bg-[#FFF4F3] p-6 space-y-2"
        >
          <h1 className="text-[18px] font-black text-[#14110F]">Creator Account Required</h1>
          <p className="text-[13px] text-[#6F675E]">
            Peer collaboration requests are reserved for Creator, Production Pro, and Podcaster
            accounts. Brand accounts should post paid briefs under Brand Briefs.
          </p>
          <Link href="/brand/briefs/new" className="inline-block pt-2">
            <AuthButton variant="primary" size="sm">
              Create Paid Brand Brief →
            </AuthButton>
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-7 shadow-[0_6px_24px_rgba(20,17,15,0.04)] space-y-5"
        >
          <div>
            <h1 className="text-[22px] font-black text-[#14110F]">Post a Peer Collaboration</h1>
            <p className="text-[12.5px] text-[#6F675E] mt-1">
              Co-create reels, podcasts, short films, or studio experiments with other verified
              creators.
            </p>
          </div>

          <div className="rounded-[14px] border border-[#EED096] bg-[#FFF9EC] px-3.5 py-2.5 text-[12px] text-[#6E5118] flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#C98A16]" aria-hidden="true" />
            <span>
              Peer collabs are strictly non-financial creative exchanges (credits, cross-promo,
              shared output). Do not include payment offers, rates, or budgets.
            </span>
          </div>

          <div>
            <label
              htmlFor="collab-title"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Project Title *
            </label>
            <input
              id="collab-title"
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="3-Part Street Photography & Reels Mini-Doc in Bengaluru"
              className="w-full h-11 px-3.5 rounded-[13px] border-[1.5px] border-[#14110F] bg-[#FAF6EF] text-[13.5px] font-bold text-[#14110F]"
            />
          </div>

          <div>
            <label
              htmlFor="collab-goal"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Collaboration Goal *
            </label>
            <input
              id="collab-goal"
              type="text"
              required
              maxLength={240}
              value={collaborationGoal}
              onChange={(e) => setCollaborationGoal(e.target.value)}
              placeholder="Cross-posted 60-second vertical series with joint credit"
              className="w-full h-10 px-3.5 rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
            />
          </div>

          <div>
            <label
              htmlFor="collab-summary"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
            >
              Concept &amp; Shoot Details *
            </label>
            <textarea
              id="collab-summary"
              required
              rows={4}
              maxLength={5000}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe creative direction, schedule, equipment available, and how credits will be shared..."
              className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-3.5 text-[13px] text-[#14110F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label
                htmlFor="collab-workmode"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
              >
                Work Mode *
              </label>
              <select
                id="collab-workmode"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value as CollabWorkMode)}
                className="w-full h-10 px-3 rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] text-[13px] font-semibold text-[#14110F]"
              >
                <option value="REMOTE">Remote</option>
                <option value="HYBRID">Hybrid</option>
                <option value="IN_PERSON">In-Person</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="collab-city"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
              >
                City {workMode === 'REMOTE' ? '(optional)' : '*'}
              </label>
              <input
                id="collab-city"
                type="text"
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                className="w-full h-10 px-3 rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
              />
            </div>

            <div>
              <label
                htmlFor="collab-deadline"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
              >
                Response Deadline
              </label>
              <input
                id="collab-deadline"
                type="date"
                value={responseDeadline}
                onChange={(e) => setResponseDeadline(e.target.value)}
                className="w-full h-10 px-3 rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]">
                Collaborator Role Slots (1–5) *
              </span>
              {roles.length < 5 ? (
                <button
                  type="button"
                  onClick={addRoleSlot}
                  className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-[#14110F] underline"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Role</span>
                </button>
              ) : null}
            </div>

            {roles.map((role, idx) => (
              <div
                key={idx}
                className="rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 grid grid-cols-1 sm:grid-cols-[1.3fr_0.5fr_auto] gap-2.5 items-end"
              >
                <div>
                  <label
                    htmlFor={`role-title-${idx}`}
                    className="block text-[10.5px] font-bold text-[#6F675E] mb-1"
                  >
                    Role Title *
                  </label>
                  <input
                    id={`role-title-${idx}`}
                    type="text"
                    required
                    maxLength={100}
                    value={role.roleTitle}
                    onChange={(e) => updateRoleSlot(idx, { roleTitle: e.target.value })}
                    placeholder="Colorist / Audio Engineer"
                    className="w-full h-9 px-3 rounded-[10px] border border-[#E7E0D5] bg-white text-[13px] font-bold text-[#14110F]"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`role-count-${idx}`}
                    className="block text-[10.5px] font-bold text-[#6F675E] mb-1"
                  >
                    Spots
                  </label>
                  <input
                    id={`role-count-${idx}`}
                    type="number"
                    min={1}
                    max={20}
                    value={role.requiredCount ?? 1}
                    onChange={(e) =>
                      updateRoleSlot(idx, { requiredCount: Number(e.target.value) || 1 })
                    }
                    className="w-full h-9 px-3 rounded-[10px] border border-[#E7E0D5] bg-white text-[13px] font-bold text-[#14110F]"
                  />
                </div>
                {roles.length > 1 ? (
                  <button
                    type="button"
                    aria-label="Remove role slot"
                    onClick={() => removeRoleSlot(idx)}
                    className="h-9 px-2.5 rounded-[10px] border border-[#F2BCB8] bg-white text-[#D8483C]"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="collab-deliverables"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
              >
                Deliverable Summary (optional)
              </label>
              <input
                id="collab-deliverables"
                type="text"
                maxLength={2000}
                value={deliverableSummary}
                onChange={(e) => setDeliverableSummary(e.target.value)}
                placeholder="3 vertical reels + raw behind-the-scenes clips"
                className="w-full h-10 px-3 rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
              />
            </div>

            <div>
              <label
                htmlFor="collab-vibe"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
              >
                Vibe Tags (comma-separated)
              </label>
              <input
                id="collab-vibe"
                type="text"
                value={vibeRaw}
                onChange={(e) => setVibeRaw(e.target.value)}
                placeholder="cinematic, street-style, analog"
                className="w-full h-10 px-3 rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-[13px] font-bold text-[#14110F] cursor-pointer">
            <input
              type="checkbox"
              checked={publishNow}
              onChange={(e) => setPublishNow(e.target.checked)}
              className="h-4 w-4 accent-[#14110F]"
            />
            <span>Publish immediately so creators can respond right away</span>
          </label>

          {errorMsg ? (
            <div
              role="alert"
              className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] p-3 text-[12.5px] font-bold text-[#D8483C]"
            >
              {errorMsg}
            </div>
          ) : null}

          <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
            <Link href="/collabs">
              <AuthButton variant="outline" size="sm">
                Cancel
              </AuthButton>
            </Link>
            <AuthButton type="submit" variant="primary" size="md" loading={submitting}>
              {publishNow ? 'Publish Collab Request →' : 'Save Draft'}
            </AuthButton>
          </div>
        </form>
      )}
    </PageContainer>
  );
}

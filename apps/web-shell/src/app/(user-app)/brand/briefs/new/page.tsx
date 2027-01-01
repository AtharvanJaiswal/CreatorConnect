'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Trash2, UploadCloud } from 'lucide-react';
import type { CategoryResponse, SkillResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import { discoveryService } from '../../../../../lib/discovery-service';
import { CREATOR_HUB_CITIES } from '../../../../../lib/profile-config';
import { assignmentsWorkflowService } from '../../../../../lib/assignments-workflow-service';
import {
  generateAssignmentIdempotencyKey,
  getWizardDraftStorageKey,
  INITIAL_WIZARD_DRAFT,
  validateBriefWizardStep,
  validateWizardAttachmentFile,
  type BriefWizardDraft,
} from '../../../../../lib/assignments-utils';
import { formatInrExact } from '../../../../../lib/discovery-utils';
import { rupeesInputToPaise } from '../../../../../lib/monetization/money-math';
import { BriefWizardStepper } from '../../../../../components/assignments/BriefWizardStepper';
import { AuthButton } from '../../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../../components/layout/PageContainer';

export default function NewBrandBriefPage() {
  const router = useRouter();
  const { user, accessToken, isLoading: authLoading } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [draft, setDraft] = useState<BriefWizardDraft>(INITIAL_WIZARD_DRAFT);
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [skills, setSkills] = useState<SkillResponse[]>([]);
  const [customSkill, setCustomSkill] = useState('');
  const [newDeliverable, setNewDeliverable] = useState('');
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || authLoading) return;
    const key = getWizardDraftStorageKey(user?.id);
    try {
      const saved = window.sessionStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<BriefWizardDraft>;
        setDraft({ ...INITIAL_WIZARD_DRAFT, ...parsed });
      }
    } catch {
      // Ignore malformed draft
    } finally {
      setHydrated(true);
    }
  }, [user?.id, authLoading]);

  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(getWizardDraftStorageKey(user?.id), JSON.stringify(draft));
    } catch {
      // Ignore storage quota errors
    }
  }, [draft, user?.id, hydrated]);

  useEffect(() => {
    if (authLoading || !accessToken) return;
    discoveryService
      .getTaxonomy(accessToken)
      .then((tax) => {
        setCategories(tax.categories || []);
        setSkills(tax.skills || []);
      })
      .catch(() => {
        setCategories([]);
        setSkills([]);
      });
  }, [accessToken, authLoading]);

  const toggleSkill = (name: string) => {
    setDraft((prev) => ({
      ...prev,
      skills: prev.skills.includes(name)
        ? prev.skills.filter((s) => s !== name)
        : [...prev.skills, name],
    }));
  };

  const handleAddCustomSkill = () => {
    const clean = customSkill.trim();
    if (!clean) return;
    if (!draft.skills.includes(clean)) {
      setDraft((prev) => ({ ...prev, skills: [...prev.skills, clean] }));
    }
    setCustomSkill('');
  };

  const handleAddDeliverable = () => {
    const clean = newDeliverable.trim();
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      deliverablesSummary: [...prev.deliverablesSummary, clean],
    }));
    setNewDeliverable('');
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const clientCheck = validateWizardAttachmentFile(file);
    if (!clientCheck.valid) {
      setStepErrors([clientCheck.error || 'Invalid attachment file.']);
      return;
    }

    setStepErrors([]);
    setUploading(true);
    try {
      const uploaded = await assignmentsWorkflowService.uploadMediaAsset(
        file,
        'GENERAL',
        accessToken || undefined,
      );
      setDraft((prev) => ({
        ...prev,
        attachments: [
          ...prev.attachments,
          {
            id: uploaded.assetId,
            name: uploaded.filename,
            sizeBytes: uploaded.byteSize,
            mimeType: uploaded.mimeType,
          },
        ],
      }));
    } catch (err: unknown) {
      setStepErrors([err instanceof Error ? err.message : 'Failed to upload attachment.']);
    } finally {
      setUploading(false);
    }
  };

  const handleNextStep = () => {
    const result = validateBriefWizardStep(step, draft);
    if (!result.valid) {
      setStepErrors(result.errors);
      return;
    }
    setStepErrors([]);
    if (step < 5) {
      setStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5);
    }
  };

  const handlePublish = async () => {
    const validation = validateBriefWizardStep(5, draft);
    if (!validation.valid) {
      setStepErrors(validation.errors);
      return;
    }
    if (!accessToken) {
      router.push('/login?redirect=/brand/briefs/new');
      return;
    }

    setPublishing(true);
    setSubmitError(null);
    try {
      const baseReqItems = draft.deliverablesSummary.map((title) => ({
        title: title.slice(0, 150),
        isMandatory: true,
      }));
      const skillReq =
        draft.skills.length > 0
          ? [
              {
                title: `Target Role (${draft.role}) Skills: ${draft.skills.join(', ')}`.slice(
                  0,
                  150,
                ),
                isMandatory: true,
              },
            ]
          : [];
      const attachmentNotes =
        draft.attachments.length > 0
          ? `\n\nReference Files Uploaded:\n${draft.attachments.map((a) => `- ${a.name} (Asset ID: ${a.id})`).join('\n')}`
          : '';

      const created = await assignmentsWorkflowService.createAssignment(
        {
          title: draft.title.trim(),
          description: `${draft.description.trim()}${attachmentNotes}`.slice(0, 10000),
          ...(draft.categoryId ? { categoryId: draft.categoryId } : {}),
          budgetType: Number(draft.budgetMin) === Number(draft.budgetMax) ? 'FIXED' : 'RANGE',
          budgetMin: rupeesInputToPaise(draft.budgetMin),
          budgetMax: rupeesInputToPaise(draft.budgetMax),
          currency: 'INR',
          deadline: new Date(`${draft.deadlineDate}T23:59:59.000Z`).toISOString(),
          isRemote: draft.workMode === 'REMOTE',
          ...(draft.workMode === 'ON_SITE' && draft.city.trim()
            ? { location: draft.city.trim() }
            : {}),
          requirements: [...baseReqItems, ...skillReq].slice(0, 20),
        },
        accessToken,
        generateAssignmentIdempotencyKey(),
      );

      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(getWizardDraftStorageKey(user?.id));
      }
      router.push(`/brand/briefs/${encodeURIComponent(created.id)}/applicants`);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to publish brief.');
    } finally {
      setPublishing(false);
    }
  };

  const isBrandAccount = Boolean(user?.roles?.includes('BRAND'));

  return (
    <PageContainer variant="narrow" padded={false} className="pb-12">
      <Link
        href="/brand/briefs"
        className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Briefs</span>
      </Link>

      <div className="mb-5">
        <h1 className="text-[24px] font-black tracking-tight text-[#14110F]">
          Post Paid Brief (G11–G15)
        </h1>
        <p className="text-[13px] text-[#6F675E]">
          Publish an open creator brief backed by live CreatorPeep categories and escrow.
        </p>
      </div>

      {!authLoading && user && !isBrandAccount ? (
        <div
          role="alert"
          className="mb-5 rounded-[16px] border border-[#E7E0D5] bg-[#FFF5DD] p-4 text-[13px] text-[#8C6A0A] flex flex-wrap items-center justify-between gap-3"
        >
          <span>
            Publishing briefs requires a <strong>BRAND</strong> profile. Your active roles:{' '}
            <strong>{user.roles.join(', ')}</strong>.
          </span>
          <Link
            href="/profile/company-details"
            className="px-3 py-1.5 rounded-full bg-white border border-[#C98A16] text-[12px] font-extrabold text-[#14110F]"
          >
            Company Details
          </Link>
        </div>
      ) : null}

      <BriefWizardStepper
        currentStep={step}
        onStepSelect={(target) => {
          setStepErrors([]);
          setStep(target);
        }}
      />

      {stepErrors.length > 0 ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] p-3.5 text-[12.5px] text-[#D8483C]"
        >
          <ul className="list-disc pl-4 space-y-0.5 font-semibold">
            {stepErrors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {submitError ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] p-3.5 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {submitError}
        </div>
      ) : null}

      <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 sm:p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-5">
        {step === 1 ? (
          <>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-2">
                1. Who are you hiring?
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['CREATOR', 'PROFESSIONAL', 'PODCASTER'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, role: r }))}
                    className={`rounded-[14px] px-4 py-3 text-left border transition-colors ${
                      draft.role === r
                        ? 'bg-[#FFFDF7] border-[1.5px] border-[#FFD64A] text-[#14110F]'
                        : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E]'
                    }`}
                  >
                    <div className="text-[13.5px] font-black">{r.replace('_', ' ')}</div>
                    <div className="text-[11.5px] mt-0.5">
                      {r === 'CREATOR'
                        ? 'Influencers & Reel Talent'
                        : r === 'PROFESSIONAL'
                          ? 'Editors, DOP & Crew'
                          : 'Podcast Shows & Hosts'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="brief-category"
                className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
              >
                Primary Category
              </label>
              <select
                id="brief-category"
                value={draft.categoryId}
                onChange={(e) => {
                  const cat = categories.find((c) => c.id === e.target.value);
                  setDraft((p) => ({
                    ...p,
                    categoryId: e.target.value,
                    categoryName: cat?.name || '',
                  }));
                }}
                className="w-full h-11 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13.5px] text-[#14110F]"
              >
                <option value="">Select category…</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {categories.length === 0 ? (
                <input
                  type="text"
                  value={draft.categoryName}
                  onChange={(e) => setDraft((p) => ({ ...p, categoryName: e.target.value }))}
                  placeholder="Or type category (e.g., Fashion, Tech, Reels Editing)"
                  className="mt-2 w-full h-10 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
                />
              ) : null}
            </div>

            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-2">
                Required Skills (Select at least 1)
              </div>
              {skills.length > 0 ? (
                <div className="flex flex-wrap gap-2 mb-3">
                  {skills.slice(0, 18).map((skill) => {
                    const active = draft.skills.includes(skill.name);
                    return (
                      <button
                        key={skill.id}
                        type="button"
                        onClick={() => toggleSkill(skill.name)}
                        className={`px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${
                          active
                            ? 'bg-[#FFD64A] border-[#14110F] text-[#14110F]'
                            : 'bg-white border-[#E7E0D5] text-[#6F675E]'
                        }`}
                      >
                        {skill.name}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customSkill}
                  onChange={(e) => setCustomSkill(e.target.value)}
                  placeholder="Add skill tag (e.g., Hinglish Storytelling)"
                  className="flex-1 h-10 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
                />
                <AuthButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddCustomSkill}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Skill</span>
                </AuthButton>
              </div>

              {draft.skills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {draft.skills.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F2ECE1] text-[11.5px] font-bold text-[#14110F]"
                    >
                      {s}
                      <button
                        type="button"
                        onClick={() => toggleSkill(s)}
                        aria-label={`Remove ${s}`}
                        className="text-[#6F675E] hover:text-[#D8483C]"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <div>
              <label
                htmlFor="brief-title"
                className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
              >
                Campaign Brief Title
              </label>
              <input
                id="brief-title"
                type="text"
                maxLength={160}
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., Festive Skincare Launch Reels — Hinglish"
                className="w-full h-11 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[14px] text-[#14110F]"
              />
            </div>

            <div>
              <label
                htmlFor="brief-desc"
                className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
              >
                Scope &amp; Creative Requirements
              </label>
              <textarea
                id="brief-desc"
                rows={5}
                maxLength={10000}
                value={draft.description}
                onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe deliverables, tone, usage rights, hooks, and target audience…"
                className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 text-[13.5px] text-[#14110F] focus:outline-none focus:border-[#14110F]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
                  Work Mode
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['REMOTE', 'ON_SITE'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, workMode: m }))}
                      className={`h-10 rounded-[12px] text-[12.5px] font-extrabold border ${
                        draft.workMode === m
                          ? 'bg-[#14110F] text-white border-[#14110F]'
                          : 'bg-[#FAF6EF] text-[#6F675E] border-[#E7E0D5]'
                      }`}
                    >
                      {m === 'REMOTE' ? 'Remote' : 'On-Site Shoot'}
                    </button>
                  ))}
                </div>
              </div>

              {draft.workMode === 'ON_SITE' ? (
                <div>
                  <label
                    htmlFor="brief-city"
                    className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                  >
                    Target City
                  </label>
                  <select
                    id="brief-city"
                    value={draft.city}
                    onChange={(e) => setDraft((p) => ({ ...p, city: e.target.value }))}
                    className="w-full h-10 px-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13.5px] text-[#14110F]"
                  >
                    <option value="">Select city…</option>
                    {CREATOR_HUB_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="budget-min"
                  className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Budget Min (INR ₹)
                </label>
                <input
                  id="budget-min"
                  type="number"
                  min={0}
                  value={draft.budgetMin}
                  onChange={(e) => setDraft((p) => ({ ...p, budgetMin: e.target.value }))}
                  placeholder="15000"
                  className="w-full h-11 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[14px] text-[#14110F]"
                />
              </div>

              <div>
                <label
                  htmlFor="budget-max"
                  className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Budget Max (INR ₹)
                </label>
                <input
                  id="budget-max"
                  type="number"
                  min={0}
                  value={draft.budgetMax}
                  onChange={(e) => setDraft((p) => ({ ...p, budgetMax: e.target.value }))}
                  placeholder="35000"
                  className="w-full h-11 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[14px] text-[#14110F]"
                />
              </div>

              <div>
                <label
                  htmlFor="brief-deadline"
                  className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Submission Deadline
                </label>
                <input
                  id="brief-deadline"
                  type="date"
                  value={draft.deadlineDate}
                  onChange={(e) => setDraft((p) => ({ ...p, deadlineDate: e.target.value }))}
                  className="w-full h-11 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[14px] text-[#14110F]"
                />
              </div>
            </div>

            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
                Deliverable Checklist Requirements
              </div>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newDeliverable}
                  onChange={(e) => setNewDeliverable(e.target.value)}
                  placeholder="e.g., 2x 45s Vertical Reels + Raw Footage"
                  className="flex-1 h-10 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
                />
                <AuthButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddDeliverable}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add</span>
                </AuthButton>
              </div>

              {draft.deliverablesSummary.length > 0 ? (
                <ul className="space-y-1.5">
                  {draft.deliverablesSummary.map((item, idx) => (
                    <li
                      key={`${item}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-[10px] bg-[#FAF6EF] border border-[#E7E0D5] px-3 py-2 text-[12.5px] font-semibold text-[#14110F]"
                    >
                      <span>{item}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            deliverablesSummary: p.deliverablesSummary.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={`Delete ${item}`}
                        className="text-[#A39A8F] hover:text-[#D8483C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F]">
              4. Upload Moodboards &amp; Brand References (Optional, Images &amp; Docs up to 10 MB)
            </div>

            <label className="flex flex-col items-center justify-center gap-2 rounded-[16px] border-2 border-dashed border-[#D8D1C6] bg-[#FAF6EF] p-6 cursor-pointer hover:border-[#14110F] transition-colors">
              <UploadCloud className="w-7 h-7 text-[#6F675E]" aria-hidden="true" />
              <span className="text-[13px] font-extrabold text-[#14110F]">
                {uploading
                  ? 'Uploading to S3…'
                  : 'Choose image or document (JPG, PNG, WebP, PDF, DOC, DOCX, TXT)'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,text/plain"
                disabled={uploading}
                onChange={handleAttachmentUpload}
                className="sr-only"
              />
            </label>

            <p className="text-[11.5px] text-[#A39A8F]">
              Note: Because <code>POST /api/v1/assignments</code> does not yet persist standalone{' '}
              <code>mediaAssetIds</code>, uploaded asset references are appended cleanly into the
              published brief notes so applicants receive the verified asset IDs.
            </p>

            {draft.attachments.length > 0 ? (
              <ul className="space-y-2">
                {draft.attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between gap-2 rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5] px-3.5 py-2.5 text-[12.5px]"
                  >
                    <span className="font-bold text-[#14110F] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          attachments: p.attachments.filter((a) => a.id !== att.id),
                        }))
                      }
                      className="text-[#D8483C] text-[12px] font-bold"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F]">
              5. Review &amp; Publish Brief
            </div>

            <div className="rounded-[16px] bg-[#FFFDF7] border border-[#FFD64A] p-4 space-y-2">
              <div className="text-[17px] font-black text-[#14110F]">
                {draft.title || 'Untitled Brief'}
              </div>
              <div className="text-[12.5px] text-[#6F675E]">
                {draft.role} · {draft.categoryName || 'General'} ·{' '}
                {draft.workMode === 'REMOTE' ? 'Remote' : draft.city}
              </div>
              <div className="text-[14px] font-black text-[#14110F]">
                Budget:{' '}
                {draft.budgetMin === draft.budgetMax
                  ? formatInrExact(Number(draft.budgetMin || 0))
                  : `${formatInrExact(Number(draft.budgetMin || 0))} – ${formatInrExact(Number(draft.budgetMax || 0))}`}
              </div>
              <p className="text-[13px] text-[#6F675E] whitespace-pre-wrap pt-1">
                {draft.description}
              </p>
              <div className="text-[12px] text-[#6F675E] pt-1">
                Skills: {draft.skills.join(', ')} · Deadline: {draft.deadlineDate} ·{' '}
                {draft.attachments.length} uploaded reference(s)
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#EFE9DF]">
          {step > 1 ? (
            <AuthButton
              type="button"
              variant="outline"
              size="md"
              onClick={() => {
                setStepErrors([]);
                setStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5);
              }}
            >
              Previous
            </AuthButton>
          ) : (
            <span />
          )}

          {step < 5 ? (
            <AuthButton type="button" variant="dark" size="md" onClick={handleNextStep}>
              Continue →
            </AuthButton>
          ) : (
            <AuthButton
              type="button"
              variant="primary"
              size="md"
              disabled={publishing}
              onClick={handlePublish}
            >
              {publishing ? 'Publishing Brief…' : 'Publish Brief & Open Applications →'}
            </AuthButton>
          )}
        </div>
      </div>
    </PageContainer>
  );
}

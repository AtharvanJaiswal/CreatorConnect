'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { CollabInterestResponse, CollabRequestResponse } from '@creatorconnect/contracts';
import { ArrowLeft, Calendar, CheckCircle2, MapPin, MessageSquare } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import {
  collaborationsService,
  formatCollabWorkMode,
  getCollabStatusBadgeClass,
  hasEligibleCollabRole,
} from '../../../../lib/collaborations-service';
import { sanitizeRemoteImageUrl } from '../../../../lib/responsive-utils';
import { PageContainer } from '../../../../components/layout/PageContainer';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function CollabRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const requestId = params?.id ? decodeURIComponent(params.id) : '';
  const { user, accessToken } = useAuth();

  const [request, setRequest] = useState<CollabRequestResponse | null>(null);
  const [interests, setInterests] = useState<CollabInterestResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [pitch, setPitch] = useState('');
  const [linksRaw, setLinksRaw] = useState('');

  const canRespond = hasEligibleCollabRole(user?.roles);

  const loadDetail = useCallback(async () => {
    if (!accessToken || !requestId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const detail = await collaborationsService.getRequestById(requestId, accessToken);
      setRequest(detail);
      const firstOpenRole = detail.roles.find((r) => r.openSlots > 0) || detail.roles[0];
      if (firstOpenRole) {
        setSelectedRoleId((prev) => prev || firstOpenRole.id);
      }

      if (detail.viewerState?.isAuthor) {
        const res = await collaborationsService
          .listRequestInterests(requestId, { limit: 50 }, accessToken)
          .catch(() => ({ items: [] as CollabInterestResponse[] }));
        setInterests(res.items || []);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load collaboration request.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, requestId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleLifecycleAction = async (action: 'publish' | 'pause' | 'close' | 'cancel') => {
    if (!request || !accessToken) return;
    setBusyKey(action);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const updated =
        action === 'publish'
          ? await collaborationsService.publishRequest(request.id, request.version, accessToken)
          : action === 'pause'
            ? await collaborationsService.pauseRequest(request.id, request.version, accessToken)
            : action === 'close'
              ? await collaborationsService.closeRequest(request.id, request.version, accessToken)
              : await collaborationsService.cancelRequest(
                  request.id,
                  { version: request.version, reason: 'Closed by creator' },
                  accessToken,
                );
      setRequest(updated);
      setNoticeMsg(`Collaboration request updated to ${updated.status}.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update collaboration request.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitInterest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!request || !accessToken || !selectedRoleId) return;
    setBusyKey('submit-interest');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const portfolioLinks = linksRaw
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter((s) => s.startsWith('http://') || s.startsWith('https://'))
        .slice(0, 5);

      await collaborationsService.submitInterest(
        request.id,
        {
          roleRequirementId: selectedRoleId,
          pitch: pitch.trim(),
          ...(portfolioLinks.length > 0 ? { portfolioLinks } : {}),
        },
        accessToken,
      );
      setPitch('');
      setLinksRaw('');
      setNoticeMsg('Your pitch has been sent to the creator.');
      await loadDetail();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit pitch.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleInterestDecision = async (
    interest: CollabInterestResponse,
    action: 'shortlist' | 'select' | 'decline',
  ) => {
    if (!request || !accessToken) return;
    setBusyKey(`${action}-${interest.id}`);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      if (action === 'select') {
        const res = await collaborationsService.selectInterest(
          request.id,
          interest.id,
          undefined,
          accessToken,
        );
        setRequest(res.request);
        setInterests((prev) => prev.map((i) => (i.id === interest.id ? res.interest : i)));
        setNoticeMsg(
          res.conversationId
            ? 'Collaborator selected! Direct chat thread is now ready.'
            : 'Collaborator selected!',
        );
      } else if (action === 'shortlist') {
        const updated = await collaborationsService.shortlistInterest(
          request.id,
          interest.id,
          undefined,
          accessToken,
        );
        setInterests((prev) => prev.map((i) => (i.id === interest.id ? updated : i)));
      } else {
        const updated = await collaborationsService.declineInterest(
          request.id,
          interest.id,
          undefined,
          accessToken,
        );
        setInterests((prev) => prev.map((i) => (i.id === interest.id ? updated : i)));
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update responder decision.');
    } finally {
      setBusyKey(null);
    }
  };

  const isAuthor = Boolean(
    request?.viewerState?.isAuthor || (user?.id && request?.authorUserId === user.id),
  );
  const safeAuthorAvatar = sanitizeRemoteImageUrl(request?.author.avatarUrl);

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/collabs"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#14110F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Collab Requests</span>
        </Link>
        {isAuthor ? (
          <Link
            href="/collabs/mine"
            className="text-[12px] font-extrabold text-[#6F675E] underline"
          >
            My Collab Requests
          </Link>
        ) : null}
      </div>

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#B6E09B] bg-[#F2FAF3] px-4 py-3 text-[12.5px] font-bold text-[#2E9E6B]"
        >
          {noticeMsg}
        </div>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && !request}
        emptyTitle="Collaboration request not found"
        emptyDescription="This collaboration brief may have been closed or removed."
        skeletonVariant="detail"
        onRetry={() => void loadDetail()}
      >
        {request ? (
          <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5 items-start">
            <div className="space-y-5">
              <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {safeAuthorAvatar ? (
                      <img
                        src={safeAuthorAvatar}
                        alt={request.author.displayName}
                        className="w-11 h-11 rounded-full object-cover border-[1.5px] border-[#14110F] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[13px] font-black text-[#14110F] shrink-0">
                        {request.author.displayName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[14px] font-black text-[#14110F]">
                          {request.author.displayName}
                        </span>
                        {request.author.isVerified ? (
                          <CheckCircle2 className="w-4 h-4 text-[#2E9E6B]" aria-hidden="true" />
                        ) : null}
                      </div>
                      <div className="text-[12px] text-[#6F675E] flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          {request.city || formatCollabWorkMode(request.workMode)}
                        </span>
                        {request.responseDeadline ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                            Due {new Date(request.responseDeadline).toLocaleDateString('en-IN')}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full border text-[11px] font-extrabold ${getCollabStatusBadgeClass(
                      request.status,
                    )}`}
                  >
                    {request.status}
                  </span>
                </div>

                <div>
                  <h1 className="text-[22px] sm:text-[26px] font-black text-[#14110F] leading-snug">
                    {request.title}
                  </h1>
                  <p className="text-[13.5px] font-bold text-[#C98A16] mt-1">
                    Goal: {request.collaborationGoal}
                  </p>
                </div>

                <p className="text-[13.5px] text-[#3F3933] whitespace-pre-line leading-relaxed">
                  {request.summary}
                </p>

                {request.deliverableSummary ? (
                  <div className="rounded-[14px] bg-[#FAF6EF] border border-[#E7E0D5] p-3.5 text-[12.5px] text-[#14110F]">
                    <span className="font-black">Expected Shared Output:</span>{' '}
                    {request.deliverableSummary}
                  </div>
                ) : null}

                {request.vibeTags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {request.vibeTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11px] font-bold text-[#6F675E]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                ) : null}

                {isAuthor ? (
                  <div className="pt-3 border-t border-[#E7E0D5] flex flex-wrap gap-2">
                    {(request.status === 'DRAFT' || request.status === 'PAUSED') && (
                      <AuthButton
                        variant="primary"
                        size="sm"
                        loading={busyKey === 'publish'}
                        onClick={() => void handleLifecycleAction('publish')}
                      >
                        Publish Request
                      </AuthButton>
                    )}
                    {request.status === 'PUBLISHED' && (
                      <AuthButton
                        variant="outline"
                        size="sm"
                        loading={busyKey === 'pause'}
                        onClick={() => void handleLifecycleAction('pause')}
                      >
                        Pause
                      </AuthButton>
                    )}
                    {(request.status === 'PUBLISHED' ||
                      request.status === 'PAUSED' ||
                      request.status === 'FILLED') && (
                      <AuthButton
                        variant="outline"
                        size="sm"
                        loading={busyKey === 'close'}
                        onClick={() => void handleLifecycleAction('close')}
                      >
                        Close Request
                      </AuthButton>
                    )}
                    {request.status !== 'CLOSED' &&
                    request.status !== 'CANCELLED' &&
                    request.status !== 'EXPIRED' ? (
                      <AuthButton
                        variant="ghost"
                        size="sm"
                        loading={busyKey === 'cancel'}
                        onClick={() => void handleLifecycleAction('cancel')}
                      >
                        Cancel
                      </AuthButton>
                    ) : null}
                  </div>
                ) : null}
              </section>

              {isAuthor ? (
                <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[17px] font-black text-[#14110F]">
                      Incoming Pitches ({interests.length})
                    </h2>
                  </div>

                  {interests.length === 0 ? (
                    <p className="text-[13px] text-[#6F675E]">
                      No creator pitches yet. Once peers apply for an open role slot, you can
                      shortlist, select, or decline right here.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {interests.map((interest) => {
                        const respAvatar = sanitizeRemoteImageUrl(interest.responder.avatarUrl);
                        const decided =
                          interest.status === 'SELECTED' ||
                          interest.status === 'DECLINED' ||
                          interest.status === 'WITHDRAWN';
                        return (
                          <article
                            key={interest.id}
                            className="rounded-[18px] border border-[#E7E0D5] bg-[#FAF6EF] p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {respAvatar ? (
                                  <img
                                    src={respAvatar}
                                    alt={interest.responder.displayName}
                                    className="w-9 h-9 rounded-full object-cover border border-[#14110F] shrink-0"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-[#FFD64A] border border-[#14110F] grid place-items-center text-[11px] font-black text-[#14110F] shrink-0">
                                    {interest.responder.displayName.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="text-[13.5px] font-black text-[#14110F]">
                                    {interest.responder.displayName}
                                  </div>
                                  <div className="text-[11px] font-bold text-[#6F675E]">
                                    Role: {interest.roleTitle}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold ${getCollabStatusBadgeClass(
                                  interest.status,
                                )}`}
                              >
                                {interest.status}
                              </span>
                            </div>

                            <p className="text-[12.5px] text-[#3F3933] whitespace-pre-line">
                              {interest.pitch}
                            </p>

                            {interest.portfolioLinks.length > 0 ? (
                              <div className="flex flex-wrap gap-2">
                                {interest.portfolioLinks.map((url) => (
                                  <a
                                    key={url}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11.5px] font-bold text-[#1D4ED8] underline truncate max-w-[260px]"
                                  >
                                    {url}
                                  </a>
                                ))}
                              </div>
                            ) : null}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {interest.conversationId ? (
                                <Link
                                  href={`/messages/${encodeURIComponent(interest.conversationId)}`}
                                >
                                  <AuthButton variant="primary" size="sm">
                                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Open Chat</span>
                                  </AuthButton>
                                </Link>
                              ) : null}
                              {!decided ? (
                                <>
                                  {interest.status !== 'SHORTLISTED' ? (
                                    <AuthButton
                                      variant="outline"
                                      size="sm"
                                      loading={busyKey === `shortlist-${interest.id}`}
                                      onClick={() =>
                                        void handleInterestDecision(interest, 'shortlist')
                                      }
                                    >
                                      Shortlist
                                    </AuthButton>
                                  ) : null}
                                  <AuthButton
                                    variant="primary"
                                    size="sm"
                                    loading={busyKey === `select-${interest.id}`}
                                    onClick={() => void handleInterestDecision(interest, 'select')}
                                  >
                                    Select &amp; Open Chat
                                  </AuthButton>
                                  <AuthButton
                                    variant="ghost"
                                    size="sm"
                                    loading={busyKey === `decline-${interest.id}`}
                                    onClick={() => void handleInterestDecision(interest, 'decline')}
                                  >
                                    Decline
                                  </AuthButton>
                                </>
                              ) : null}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              ) : null}
            </div>

            <aside className="space-y-5">
              <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 space-y-3">
                <h2 className="text-[15.5px] font-black text-[#14110F]">Role Slots</h2>
                <div className="space-y-2.5">
                  {request.roles.map((role) => (
                    <div
                      key={role.id}
                      className="rounded-[14px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-[13.5px] text-[#14110F]">{role.roleTitle}</strong>
                        <span className="text-[11px] font-extrabold text-[#2E9E6B]">
                          {role.openSlots}/{role.requiredCount} open
                        </span>
                      </div>
                      {role.description ? (
                        <p className="text-[12px] text-[#6F675E]">{role.description}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>

              {!isAuthor ? (
                <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 space-y-4">
                  <h2 className="text-[15.5px] font-black text-[#14110F]">Pitch Your Collab</h2>

                  {request.viewerState?.hasResponded ? (
                    <div className="space-y-3">
                      <div className="rounded-[14px] bg-[#FAF6EF] border border-[#E7E0D5] p-3.5 text-[12.5px]">
                        Pitch status:{' '}
                        <strong>{request.viewerState.myInterestStatus || 'SUBMITTED'}</strong>
                      </div>
                      {request.viewerState.conversationId ? (
                        <Link
                          href={`/messages/${encodeURIComponent(request.viewerState.conversationId)}`}
                          className="block"
                        >
                          <AuthButton variant="primary" size="sm" fullWidth>
                            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Open Collaboration Chat</span>
                          </AuthButton>
                        </Link>
                      ) : null}
                      <Link href="/collabs/interests" className="block">
                        <AuthButton variant="outline" size="sm" fullWidth>
                          Manage My Pitches
                        </AuthButton>
                      </Link>
                    </div>
                  ) : !canRespond ? (
                    <p className="text-[12.5px] text-[#6F675E]">
                      Only Creator, Production Pro, and Podcaster accounts can submit collaboration
                      pitches.
                    </p>
                  ) : request.status !== 'PUBLISHED' ? (
                    <p className="text-[12.5px] text-[#6F675E]">
                      This collaboration board is currently {request.status.toLowerCase()} and not
                      accepting new pitches.
                    </p>
                  ) : (
                    <form onSubmit={handleSubmitInterest} className="space-y-3.5">
                      <div>
                        <label
                          htmlFor="pitch-role"
                          className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
                        >
                          Select Role *
                        </label>
                        <select
                          id="pitch-role"
                          value={selectedRoleId}
                          onChange={(e) => setSelectedRoleId(e.target.value)}
                          className="w-full h-10 px-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] font-semibold text-[#14110F]"
                        >
                          {request.roles
                            .filter((r) => r.openSlots > 0)
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.roleTitle} ({r.openSlots} open)
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="pitch-body"
                          className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
                        >
                          Why we&apos;d create great work together *
                        </label>
                        <textarea
                          id="pitch-body"
                          rows={4}
                          required
                          maxLength={3000}
                          value={pitch}
                          onChange={(e) => setPitch(e.target.value)}
                          placeholder="Share your relevant shoots, availability, gear/workflow, and ideas for this collaboration..."
                          className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="pitch-links"
                          className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
                        >
                          Portfolio Links (optional, comma/newline)
                        </label>
                        <textarea
                          id="pitch-links"
                          rows={2}
                          value={linksRaw}
                          onChange={(e) => setLinksRaw(e.target.value)}
                          placeholder="https://youtube.com/@handle"
                          className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-2.5 text-[12px] text-[#14110F]"
                        />
                      </div>

                      <AuthButton
                        type="submit"
                        variant="primary"
                        size="md"
                        fullWidth
                        loading={busyKey === 'submit-interest'}
                      >
                        Send Collaboration Pitch →
                      </AuthButton>
                    </form>
                  )}
                </section>
              ) : null}
            </aside>
          </div>
        ) : null}
      </ModuleStateView>
    </PageContainer>
  );
}

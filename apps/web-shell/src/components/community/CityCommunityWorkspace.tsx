'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Calendar, ChevronDown, Info, MapPin, Shield } from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { apiClient } from '../../lib/api-client';
import { communityService } from '../../lib/community-service';
import {
  buildCityHubs,
  computeHubQuota,
  enrichCommunityPost,
  extractUserPrimaryCity,
  findPanIndiaCommunity,
  formatCityDisplayName,
  markRulesAccepted,
  MAX_FOLLOWED_HUBS,
  mergePostsById,
  readEventRsvpPref,
  readRulesAccepted,
  saveEventRsvpPref,
  shouldPromptPanIndiaJoin,
  slugifyCity,
} from '../../lib/community-utils';
import type {
  CommunityDialogId,
  CommunityEvent,
  CommunityPost,
  EventRsvpGuestChoice,
  ManagedCommunity,
} from '../../types/community';
import { ModuleStateView } from '../applications-invites/ModuleStateView';
import { ReportAbuseDialog } from '../messaging/report-abuse-dialog';
import { CommunitySubnav, type CommunityFeedTabKey } from './CommunitySubnav';
import { CommunityMembersPanel } from './CommunityMembersPanel';
import { CommunityPostCard } from './CommunityPostCard';
import { HubQuotaCard } from './HubQuotaCard';
import { CommunityActionModal } from './CommunityActionModal';
import { PanIndiaJoinDialog } from './PanIndiaJoinDialog';
import { ProfileModal } from '../profile/ProfileModal';
import { ConfirmActionDialog } from '../common/ConfirmActionDialog';
import { AuthButton } from '../auth/AuthButton';

export interface CityCommunityWorkspaceProps {
  routeCity?: string | undefined;
}

interface ProfileMeShape {
  locationCity?: string | null;
}

export function CityCommunityWorkspace({ routeCity }: CityCommunityWorkspaceProps) {
  const router = useRouter();
  const { user, accessToken } = useAuth();

  const [tab, setTab] = useState<CommunityFeedTabKey>('ALL');
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [followedCities, setFollowedCities] = useState<string[]>([]);
  const [managedCommunities, setManagedCommunities] = useState<ManagedCommunity[]>([]);
  const [primaryCity, setPrimaryCity] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [busyCity, setBusyCity] = useState<string | null>(null);

  const [activeDialog, setActiveDialog] = useState<CommunityDialogId | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [targetPost, setTargetPost] = useState<CommunityPost | null>(null);
  const [targetEvent, setTargetEvent] = useState<CommunityEvent | null>(null);
  const [editTargetPost, setEditTargetPost] = useState<CommunityPost | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [savingPostEdit, setSavingPostEdit] = useState(false);
  const [leaveHubConfirmOpen, setLeaveHubConfirmOpen] = useState(false);
  const [pendingHubCity, setPendingHubCity] = useState<string>('Delhi');
  const [reportTargetPost, setReportTargetPost] = useState<CommunityPost | null>(null);
  const [panIndiaDismissed, setPanIndiaDismissed] = useState(false);
  const [joiningPanIndia, setJoiningPanIndia] = useState(false);
  const [panIndiaJoinError, setPanIndiaJoinError] = useState<string | null>(null);

  const panIndiaCommunity = useMemo(
    () => findPanIndiaCommunity(managedCommunities),
    [managedCommunities],
  );

  const activeCity = useMemo(() => {
    if (routeCity) return formatCityDisplayName(routeCity);
    return primaryCity || panIndiaCommunity?.city || null;
  }, [panIndiaCommunity?.city, primaryCity, routeCity]);

  const loadWorkspace = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const explicitCityFilter = routeCity ? formatCityDisplayName(routeCity) : undefined;

      const [profileRes, followedRes, managedRes] = await Promise.all([
        apiClient
          .get<ProfileMeShape>('/api/v1/profiles/me', { token: accessToken })
          .catch(() => ({ locationCity: null })),
        communityService.getFollowedHubs(accessToken).catch(() => ({ cities: [] as string[] })),
        communityService.listCommunities({ limit: 50 }, accessToken).catch(() => ({
          items: [] as ManagedCommunity[],
          nextCursor: null,
          hasMore: false,
          total: 0,
        })),
      ]);

      const resolvedFollowed = Array.isArray(followedRes?.cities) ? followedRes.cities : [];
      const resolvedPrimary = extractUserPrimaryCity(profileRes?.locationCity, resolvedFollowed);
      const liveCommunities = managedRes.items || [];
      const resolvedPanIndia = findPanIndiaCommunity(liveCommunities);

      setFollowedCities(resolvedFollowed);
      setManagedCommunities(liveCommunities);
      setPrimaryCity(resolvedPrimary);

      const activeCommForFeed = explicitCityFilter
        ? liveCommunities.find(
            (c) =>
              c.city.toLowerCase() === explicitCityFilter.toLowerCase() ||
              c.slug.toLowerCase() === explicitCityFilter.toLowerCase(),
          ) || null
        : resolvedPanIndia ||
          (resolvedPrimary
            ? liveCommunities.find((c) => c.city.toLowerCase() === resolvedPrimary.toLowerCase()) ||
              null
            : null);

      const feedCity = explicitCityFilter || resolvedPrimary || undefined;

      const [postsRes, eventsRes] = await Promise.all([
        communityService.listPosts(
          {
            ...(activeCommForFeed
              ? { communityId: activeCommForFeed.id }
              : feedCity
                ? { city: feedCity }
                : {}),
            ...(tab !== 'ALL' && tab !== 'MEMBERS' ? { type: tab } : {}),
            limit: 18,
          },
          accessToken,
        ),
        communityService
          .listEvents(
            {
              ...(activeCommForFeed
                ? { communityId: activeCommForFeed.id }
                : feedCity
                  ? { city: feedCity }
                  : {}),
              limit: 4,
            },
            accessToken,
          )
          .catch(() => ({
            items: [] as CommunityEvent[],
            nextCursor: null,
            hasMore: false,
            total: 0,
          })),
      ]);

      setPosts((postsRes.items || []).map(enrichCommunityPost));
      setNextCursor(postsRes.nextCursor ?? null);
      setHasMore(Boolean(postsRes.hasMore));
      setEvents(eventsRes.items || []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load city community feed.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, routeCity, tab]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleLoadMore = async () => {
    if (!accessToken || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const feedCity = activeCity || undefined;
      const res = await communityService.listPosts(
        {
          ...(feedCity ? { city: feedCity } : {}),
          ...(tab !== 'ALL' && tab !== 'MEMBERS' ? { type: tab } : {}),
          cursor: nextCursor,
          limit: 18,
        },
        accessToken,
      );
      setPosts((prev) => mergePostsById(prev, (res.items || []).map(enrichCommunityPost)));
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Could not load older posts.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleApplaud = async (postId: string) => {
    if (!accessToken) return;
    try {
      const res = await communityService.applaudPost(postId, accessToken);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, hasApplauded: res.applauded, applaudsCount: res.applaudsCount }
            : p,
        ),
      );
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Unable to applaud post.');
    }
  };

  const handleFollowHub = async (city: string) => {
    if (!accessToken) return;
    const quota = computeHubQuota(followedCities, MAX_FOLLOWED_HUBS);
    const alreadyFollowing = followedCities.some(
      (c) => c.trim().toLowerCase() === city.trim().toLowerCase(),
    );
    if (!alreadyFollowing && quota.isFull) {
      setPendingHubCity(city);
      setActiveDialog('DLG-71');
      return;
    }
    setBusyCity(city);
    try {
      await communityService.followHub(city, accessToken);
      setFollowedCities((prev) => (alreadyFollowing ? prev : [...prev, city]));
      setNoticeMsg(`Now following ${city} Hub.`);
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Could not follow city hub.');
    } finally {
      setBusyCity(null);
    }
  };

  const handleUnfollowHub = async (city: string) => {
    if (!accessToken) return;
    if (primaryCity && primaryCity.toLowerCase() === city.toLowerCase()) {
      setNoticeMsg('Your primary city hub cannot be unfollowed.');
      return;
    }
    setBusyCity(city);
    try {
      await communityService.unfollowHub(city, accessToken);
      setFollowedCities((prev) =>
        prev.filter((c) => c.trim().toLowerCase() !== city.trim().toLowerCase()),
      );
      setNoticeMsg(`Unfollowed ${city} Hub.`);
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Could not unfollow city hub.');
    } finally {
      setBusyCity(null);
    }
  };

  const handleNewPostClick = () => {
    const newUrl = activeCity
      ? `/community/new?city=${encodeURIComponent(activeCity)}`
      : '/community/new';
    if (!readRulesAccepted(user?.id)) {
      setActiveDialog('DLG-75');
      return;
    }
    router.push(newUrl);
  };

  const hubs = useMemo(
    () => buildCityHubs(followedCities, primaryCity, managedCommunities),
    [followedCities, primaryCity, managedCommunities],
  );

  const rsvpPref = targetEvent ? readEventRsvpPref(targetEvent.id) : null;
  const activeHubMeta = activeCity
    ? hubs.find((h) => h.city.toLowerCase() === activeCity.toLowerCase())
    : null;
  const activeManagedCommunity = routeCity
    ? managedCommunities.find(
        (c) =>
          c.city.toLowerCase() === routeCity.toLowerCase() ||
          c.slug.toLowerCase() === routeCity.toLowerCase(),
      ) || null
    : panIndiaCommunity ||
      (primaryCity
        ? managedCommunities.find((c) => c.city.toLowerCase() === primaryCity.toLowerCase()) || null
        : managedCommunities[0] || null);

  const showPanIndiaJoinDialog =
    !loading && shouldPromptPanIndiaJoin(panIndiaCommunity, panIndiaDismissed);

  const handleJoinPanIndia = async (note?: string) => {
    if (!panIndiaCommunity || !accessToken) return;
    setJoiningPanIndia(true);
    setPanIndiaJoinError(null);
    try {
      const joined = await communityService.joinCommunity(
        panIndiaCommunity.slug || panIndiaCommunity.id,
        note,
        accessToken,
      );
      setManagedCommunities((prev) =>
        prev.map((c) =>
          c.id === panIndiaCommunity.id
            ? {
                ...c,
                membersCount: joined.membersCount,
                viewerMembershipStatus: joined.membership.status,
                viewerRole: joined.membership.role,
              }
            : c,
        ),
      );
      setPanIndiaDismissed(true);
      setNoticeMsg(
        joined.membership.status === 'PENDING'
          ? 'Join request submitted for PAN India. Waiting for admin approval.'
          : `Welcome! You joined ${panIndiaCommunity.name}.`,
      );
      void loadWorkspace();
    } catch (err: unknown) {
      setPanIndiaJoinError(
        err instanceof Error ? err.message : 'Unable to join PAN India community right now.',
      );
    } finally {
      setJoiningPanIndia(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveDialog('DLG-71')}
            className="inline-flex items-center gap-2 bg-white border-[1.5px] border-[#14110F] rounded-full px-4 py-2 text-[13.5px] font-black text-[#14110F] hover:bg-[#FFFDF4] transition-colors"
          >
            <MapPin className="w-4 h-4 text-[#C98A16]" aria-hidden="true" />
            <span>{activeCity ? `${activeCity} Hub` : 'All City Hubs'}</span>
            {activeHubMeta ? (
              <span className="text-[11.5px] font-bold text-[#A39A8F]">
                · {activeHubMeta.membersCount.toLocaleString('en-IN')} creators
              </span>
            ) : null}
            <ChevronDown className="w-3.5 h-3.5 text-[#6F675E]" aria-hidden="true" />
          </button>

          {activeCity && primaryCity && activeCity.toLowerCase() === primaryCity.toLowerCase() ? (
            <span className="px-2.5 py-1 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black text-[#14110F]">
              Primary Hub
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeManagedCommunity?.viewerMembershipStatus === 'ACTIVE' ? (
            <button
              type="button"
              onClick={() => setLeaveHubConfirmOpen(true)}
              className="px-3 py-1.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] hover:border-[#D8483C] text-[11.5px] font-extrabold text-[#D8483C] transition-colors"
            >
              Leave Hub
            </button>
          ) : null}
          <Link
            href="/community/rules"
            className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-[#6F675E] hover:text-[#14110F]"
          >
            <Shield className="w-3.5 h-3.5 text-[#C98A16]" aria-hidden="true" />
            <span>Hub Rules &amp; Moderators</span>
          </Link>
        </div>
      </div>

      {activeManagedCommunity &&
      (activeManagedCommunity.owner || (activeManagedCommunity.admins?.length ?? 0) > 0) ? (
        <div className="rounded-[16px] border border-[#E7E0D5] bg-[#FFFDF4] px-4 py-2.5 flex flex-wrap items-center gap-2.5 text-[12px]">
          {activeManagedCommunity.owner ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[9.5px] font-black text-[#14110F]">
                Owner
              </span>
              <strong className="text-[#14110F]">{activeManagedCommunity.owner.name}</strong>
            </span>
          ) : null}
          {activeManagedCommunity.admins?.map((adm) => (
            <span key={adm.id} className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[#14110F] text-[9.5px] font-black text-[#FFD64A]">
                Admin
              </span>
              <span className="font-semibold text-[#6F675E]">{adm.name}</span>
            </span>
          ))}
        </div>
      ) : null}

      {activeManagedCommunity?.viewerMembershipStatus === 'PENDING' ? (
        <div
          role="status"
          data-testid="pending-approval-banner"
          className="rounded-[16px] border border-[#EED096] bg-[#FFF5DD] px-4 py-3 text-[12.5px] font-bold text-[#6E5118]"
        >
          Request Pending Approval — An administrator is reviewing your request to join{' '}
          <strong>{activeManagedCommunity.name}</strong>.
        </div>
      ) : null}

      {/* Explicit missing-city prompt (Contract Honesty guardrail: never silently default to Mumbai) */}
      {!loading && !activeCity ? (
        <div className="rounded-[18px] border-[1.5px] border-[#EED096] bg-gradient-to-r from-[#FFF5DD] to-[#FDF6E8] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-[12.5px] text-[#6E5118]">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#C98A16]" aria-hidden="true" />
            <span>
              <strong>No home city set on your profile:</strong> Set your city in{' '}
              <Link href="/profile/basic-info" className="underline font-extrabold">
                Basic Info
              </Link>{' '}
              or pick a regional hub below to filter posts without guessing your location.
            </span>
          </div>
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setActiveDialog('DLG-71')}
          >
            Choose Hub
          </AuthButton>
        </div>
      ) : null}

      {/* Shared Subnav */}
      <CommunitySubnav
        activeCity={activeCity}
        activeTab={tab}
        onSelectFeedTab={(nextTab) => setTab(nextTab)}
        onNewPostClick={handleNewPostClick}
      />

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#E7E0D5] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#14110F] flex items-center justify-between gap-2"
        >
          <span>{noticeMsg}</span>
          <button
            type="button"
            onClick={() => setNoticeMsg(null)}
            className="text-[11px] font-extrabold text-[#6F675E] underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={
          !loading && !errorMsg && tab !== 'MEMBERS' && posts.length === 0 && events.length === 0
        }
        emptyTitle={activeCity ? `No posts yet in ${activeCity} Hub` : 'No community posts yet'}
        emptyDescription="Start a conversation, ask city creators for studio recommendations, or share a paid collaboration call."
        emptyAction={
          <AuthButton type="button" variant="primary" size="sm" onClick={handleNewPostClick}>
            Create First Post →
          </AuthButton>
        }
        skeletonVariant="grid"
        onRetry={() => void loadWorkspace()}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_0.95fr] gap-5 items-start">
          {/* Feed Posts Grid or Members Directory */}
          <div className="space-y-4">
            {tab === 'MEMBERS' ? (
              <CommunityMembersPanel
                communityIdOrSlug={
                  activeManagedCommunity?.id || activeManagedCommunity?.slug || routeCity || null
                }
                communityName={activeManagedCommunity?.name || activeCity}
                accessToken={accessToken}
              />
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {posts.map((post) => (
                    <CommunityPostCard
                      key={post.id}
                      post={post}
                      currentUserId={user?.id}
                      onApplaud={(postId) => void handleApplaud(postId)}
                      onDeleteRequest={(p) => {
                        setTargetPost(p);
                        setActiveDialog('DLG-69');
                      }}
                      onEditRequest={(p) => {
                        setEditTargetPost(p);
                        setEditTitle(p.title);
                        setEditBody(p.body);
                      }}
                      onReportRequest={(p) => setReportTargetPost(p)}
                      onConvertToAssignment={(p) => {
                        setTargetPost(p);
                        setActiveDialog('DLG-73');
                      }}
                      onRsvpClick={(p) => {
                        if (p.linkedEvent) {
                          const matched = events.find((e) => e.id === p.linkedEventId);
                          if (matched) {
                            setTargetEvent(matched);
                            setActiveDialog('DLG-72');
                            return;
                          }
                        }
                        router.push(
                          p.linkedEventId
                            ? `/community/events/${p.linkedEventId}`
                            : '/community/events',
                        );
                      }}
                    />
                  ))}
                </div>

                {hasMore ? (
                  <div className="flex justify-center pt-2">
                    <AuthButton
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={loadingMore}
                      onClick={() => void handleLoadMore()}
                    >
                      Load Older Posts
                    </AuthButton>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {/* Right Rail: Upcoming City Events + 5-City Hub Quota Card */}
          <aside className="space-y-5">
            <section className="bg-gradient-to-br from-[#F6F2FF] to-white border-[1.5px] border-[#E7E0D5] border-l-4 border-l-[#C9B6F7] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[15px] font-black text-[#14110F]">Upcoming Meetups</h2>
                <Link
                  href="/community/events"
                  className="text-[11.5px] font-extrabold text-[#4C29A3] hover:underline"
                >
                  All Events →
                </Link>
              </div>

              {events.length === 0 ? (
                <p className="text-[12px] text-[#6F675E]">
                  No upcoming events scheduled in {activeCity || 'your hubs'} yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {events.slice(0, 3).map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-[14px] border border-[#E7E0D5] bg-white p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10px] font-black text-[#14110F]">
                          {new Date(ev.eventDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                        <span className="text-[10.5px] font-extrabold text-[#6F675E]">
                          {ev.rsvpCount} going
                        </span>
                      </div>
                      <Link
                        href={`/community/events/${ev.id}`}
                        className="block text-[13px] font-black text-[#14110F] hover:underline"
                      >
                        {ev.title}
                      </Link>
                      <div className="text-[11px] text-[#6F675E] truncate">{ev.venue}</div>
                      <div className="pt-1 flex items-center justify-between">
                        <span className="text-[10.5px] font-bold text-[#2E9E6B]">
                          {ev.isRsvpd ? 'Going ✓' : 'Open RSVP'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTargetEvent(ev);
                            setActiveDialog('DLG-72');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-extrabold text-[#14110F]"
                        >
                          <Calendar className="w-3 h-3" aria-hidden="true" />
                          <span>{ev.isRsvpd ? 'Manage RSVP' : 'RSVP'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <HubQuotaCard
              hubs={hubs}
              followedCities={followedCities}
              busyCity={busyCity}
              onFollow={(c) => void handleFollowHub(c)}
              onUnfollow={(c) => void handleUnfollowHub(c)}
              onOpenPickerModal={() => setActiveDialog('DLG-71')}
            />
          </aside>
        </div>
      </ModuleStateView>

      {/* Reusable Community Dialogs (DLG-69, DLG-71, DLG-72, DLG-73, DLG-75) */}
      <CommunityActionModal
        isOpen={Boolean(activeDialog)}
        dialogId={activeDialog || 'DLG-71'}
        busy={modalBusy}
        targetCity={pendingHubCity}
        availableHubs={hubs}
        followedCitiesCount={followedCities.length}
        eventTitle={targetEvent?.title}
        eventWhenText={
          targetEvent
            ? new Date(targetEvent.eventDate).toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
              })
            : undefined
        }
        isAlreadyGoing={targetEvent?.isRsvpd}
        initialGuestChoice={
          (rsvpPref?.guestChoice as EventRsvpGuestChoice | undefined) || 'just_me'
        }
        initialDietaryNote={rsvpPref?.dietaryNote || ''}
        opportunityTitle={targetPost?.title}
        onClose={() => {
          setActiveDialog(null);
          setTargetPost(null);
          setTargetEvent(null);
        }}
        onFollowHubFromModal={async (city) => {
          await handleFollowHub(city);
          router.push(`/community/${slugifyCity(city)}`);
        }}
        onNavigateHubs={() => router.push('/community/hubs')}
        onAgreeCommunityRules={() => {
          markRulesAccepted(user?.id);
          const newUrl = activeCity
            ? `/community/new?city=${encodeURIComponent(activeCity)}`
            : '/community/new';
          router.push(newUrl);
        }}
        onConfirmDeletePost={async () => {
          if (!targetPost || !accessToken) return;
          setModalBusy(true);
          try {
            await communityService.deletePost(targetPost.id, accessToken);
            setPosts((prev) => prev.filter((p) => p.id !== targetPost.id));
            setNoticeMsg('Post deleted.');
            setActiveDialog(null);
          } catch (err: unknown) {
            setNoticeMsg(err instanceof Error ? err.message : 'Unable to delete post.');
          } finally {
            setModalBusy(false);
          }
        }}
        onConfirmRsvp={async ({ status, guestChoice, dietaryNote, reminderEnabled }) => {
          if (!targetEvent || !accessToken) return;
          setModalBusy(true);
          try {
            const res = await communityService.rsvpEvent(targetEvent.id, status, accessToken);
            saveEventRsvpPref(targetEvent.id, { guestChoice, dietaryNote, reminderEnabled });
            setEvents((prev) =>
              prev.map((e) =>
                e.id === targetEvent.id
                  ? {
                      ...e,
                      isRsvpd: res.status === 'CONFIRMED',
                      rsvpCount: res.rsvpCount,
                    }
                  : e,
              ),
            );
            setNoticeMsg(
              res.status === 'CONFIRMED'
                ? 'RSVP confirmed! Event saved to your meetup calendar.'
                : 'Your RSVP was cancelled.',
            );
            setActiveDialog(null);
          } catch (err: unknown) {
            setNoticeMsg(err instanceof Error ? err.message : 'Unable to update RSVP.');
          } finally {
            setModalBusy(false);
          }
        }}
        onConfirmConvertAssignment={async ({ budgetInr, deadlineIso }) => {
          if (!targetPost || !accessToken) return;
          setModalBusy(true);
          try {
            const assignment = await communityService.convertOpportunityToAssignment(
              targetPost,
              { budgetInr, deadlineIso },
              accessToken,
            );
            setNoticeMsg(`Converted to assignment "${assignment.title}".`);
            setActiveDialog(null);
            router.push(`/assignments/${assignment.id}`);
          } catch (err: unknown) {
            setNoticeMsg(
              err instanceof Error ? err.message : 'Unable to convert opportunity post.',
            );
          } finally {
            setModalBusy(false);
          }
        }}
      />

      {/* Shared DLG-95 Report Dialog */}
      {reportTargetPost ? (
        <ReportAbuseDialog
          isOpen={Boolean(reportTargetPost)}
          onClose={() => setReportTargetPost(null)}
          targetType="COMMUNITY_POST"
          targetId={reportTargetPost.id}
          targetName={reportTargetPost.title}
          onSubmitReport={async (input) => {
            return await communityService.submitPostReport(input, accessToken);
          }}
        />
      ) : null}

      <PanIndiaJoinDialog
        isOpen={showPanIndiaJoinDialog}
        community={panIndiaCommunity}
        joining={joiningPanIndia}
        errorMessage={panIndiaJoinError}
        onJoin={handleJoinPanIndia}
        onDismiss={() => setPanIndiaDismissed(true)}
      />

      {/* Edit Post Modal */}
      <ProfileModal
        isOpen={Boolean(editTargetPost)}
        onClose={() => setEditTargetPost(null)}
        title="Edit Community Post"
        description="Update your post headline or body details cleanly."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editTargetPost || !accessToken || !editTitle.trim() || !editBody.trim()) return;
            setSavingPostEdit(true);
            try {
              const updated = await communityService.updatePost(
                editTargetPost.id,
                { title: editTitle.trim(), body: editBody.trim() },
                accessToken,
              );
              setPosts((prev) =>
                prev.map((p) => (p.id === updated.id ? enrichCommunityPost(updated) : p)),
              );
              setEditTargetPost(null);
              setNoticeMsg('Post updated.');
            } catch (err: unknown) {
              setNoticeMsg(err instanceof Error ? err.message : 'Unable to update post.');
            } finally {
              setSavingPostEdit(false);
            }
          }}
          className="space-y-3"
        >
          <input
            type="text"
            required
            maxLength={200}
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            aria-label="Post title"
            className="w-full h-10 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13.5px] font-bold text-[#14110F]"
          />
          <textarea
            rows={4}
            required
            maxLength={10000}
            value={editBody}
            onChange={(e) => setEditBody(e.target.value)}
            aria-label="Post content"
            className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
          />
          <div className="flex justify-end gap-2">
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditTargetPost(null)}
            >
              Cancel
            </AuthButton>
            <AuthButton type="submit" variant="primary" size="sm" loading={savingPostEdit}>
              Save Changes
            </AuthButton>
          </div>
        </form>
      </ProfileModal>

      {/* Leave Hub Confirmation Dialog */}
      <ConfirmActionDialog
        isOpen={leaveHubConfirmOpen}
        onClose={() => setLeaveHubConfirmOpen(false)}
        onConfirm={async () => {
          if (!activeManagedCommunity || !accessToken) return;
          try {
            await communityService.leaveCommunity(activeManagedCommunity.id, accessToken);
            setLeaveHubConfirmOpen(false);
            setNoticeMsg(`You have left ${activeManagedCommunity.name}.`);
            await loadWorkspace();
          } catch (err: unknown) {
            setNoticeMsg(err instanceof Error ? err.message : 'Unable to leave hub.');
          }
        }}
        title={`Leave ${activeManagedCommunity?.name || 'Community Hub'}?`}
        description="You can re-join anytime according to the hub's membership policy."
        confirmLabel="Leave Hub"
        destructive
      />
    </div>
  );
}

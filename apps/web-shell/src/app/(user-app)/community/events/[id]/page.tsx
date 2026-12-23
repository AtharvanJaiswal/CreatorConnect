'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Users } from 'lucide-react';
import { useAuth } from '../../../../../providers/auth-provider';
import { communityService } from '../../../../../lib/community-service';
import { readEventRsvpPref, saveEventRsvpPref } from '../../../../../lib/community-utils';
import type { CommunityEvent, EventRsvpGuestChoice } from '../../../../../types/community';
import { ModuleStateView } from '../../../../../components/applications-invites/ModuleStateView';
import { CommunityActionModal } from '../../../../../components/community/CommunityActionModal';
import { AuthButton } from '../../../../../components/auth/AuthButton';

export default function CommunityEventDetailPage() {
  const params = useParams<{ id: string }>();
  const { accessToken } = useAuth();
  const eventId = params?.id ? decodeURIComponent(params.id) : '';

  const [eventItem, setEventItem] = useState<CommunityEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [rsvpModalOpen, setRsvpModalOpen] = useState(false);
  const [rsvpBusy, setRsvpBusy] = useState(false);

  const loadEvent = useCallback(async () => {
    if (!accessToken || !eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await communityService.getEventById(eventId, accessToken);
      setEventItem(data);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load city event details.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, eventId]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  const savedPref = eventItem ? readEventRsvpPref(eventItem.id) : null;

  return (
    <div className="max-w-[960px] mx-auto space-y-5 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/community/events"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#14110F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to City Events</span>
        </Link>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E0D5] text-[10.5px] font-mono font-bold text-[#6F675E]">
          J07 · EVENT DETAIL
        </span>
      </div>

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#E7E0D5] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#14110F]"
        >
          {noticeMsg}
        </div>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && !eventItem}
        emptyTitle="Event not found"
        emptyDescription="This event may have been removed or belongs to a private community."
        emptyAction={
          <Link
            href="/community/events"
            className="inline-flex items-center justify-center h-9 px-5 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[12.5px] font-extrabold"
          >
            Browse Events
          </Link>
        }
        skeletonVariant="detail"
        onRetry={() => void loadEvent()}
      >
        {eventItem ? (
          <div className="bg-gradient-to-br from-[#FFFBE8] to-white border-[1.5px] border-[#F2CE54] border-t-[4px] border-t-[#FFD64A] rounded-[24px] p-6 sm:p-8 shadow-[0_6px_24px_rgba(20,17,15,0.05)] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#14110F] text-[#FFD64A] text-[11px] font-black">
                  {new Date(eventItem.eventDate).toLocaleString('en-IN', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
                {eventItem.isOfficial ? (
                  <span className="px-2.5 py-1 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black">
                    OFFICIAL MIXER ✓
                  </span>
                ) : null}
              </div>

              <span
                className={`px-3 py-1 rounded-full text-[11.5px] font-extrabold ${
                  eventItem.isRsvpd ? 'bg-[#E7F6EE] text-[#2E9E6B]' : 'bg-[#F2ECE1] text-[#6F675E]'
                }`}
              >
                {eventItem.isRsvpd ? 'Going ✓' : eventItem.status}
              </span>
            </div>

            <h1 className="text-[24px] sm:text-[28px] font-black text-[#14110F] leading-tight">
              {eventItem.title}
            </h1>

            <p className="text-[13.5px] text-[#6F675E] leading-relaxed whitespace-pre-wrap">
              {eventItem.description}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="rounded-[14px] border border-[#E7E0D5] bg-white p-3.5 flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#C98A16] shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-[10.5px] font-extrabold uppercase text-[#A39A8F]">
                    Location
                  </div>
                  <div className="text-[13px] font-bold text-[#14110F]">
                    {eventItem.venue} · {eventItem.city}
                  </div>
                </div>
              </div>

              <div className="rounded-[14px] border border-[#E7E0D5] bg-white p-3.5 flex items-center gap-2.5">
                <Users className="w-4 h-4 text-[#4C29A3] shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-[10.5px] font-extrabold uppercase text-[#A39A8F]">
                    Attendance &amp; Host
                  </div>
                  <div className="text-[13px] font-bold text-[#14110F]">
                    {eventItem.rsvpCount} going
                    {eventItem.capacity ? ` / ${eventItem.capacity} cap` : ''} · Host:{' '}
                    {eventItem.organizer?.name}
                  </div>
                </div>
              </div>
            </div>

            {savedPref && eventItem.isRsvpd ? (
              <div className="rounded-[14px] border border-[#B6E09B] bg-[#E7F6EE] px-4 py-2.5 text-[12px] font-bold text-[#2E9E6B] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Saved guest preference:{' '}
                  {savedPref.guestChoice === 'just_me' ? 'Just Me' : savedPref.guestChoice}
                  {savedPref.dietaryNote ? ` · Dietary: ${savedPref.dietaryNote}` : ''}
                </span>
              </div>
            ) : null}

            <div className="pt-3 border-t border-[#EFE9DF] flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/community"
                className="text-[12.5px] font-extrabold text-[#6F675E] underline"
              >
                Explore City Feed
              </Link>
              <AuthButton
                type="button"
                variant="primary"
                size="md"
                onClick={() => setRsvpModalOpen(true)}
              >
                <Calendar className="w-4 h-4" aria-hidden="true" />
                <span>{eventItem.isRsvpd ? 'Update / Cancel RSVP' : 'RSVP Now'}</span>
              </AuthButton>
            </div>
          </div>
        ) : null}
      </ModuleStateView>

      {/* DLG-72 Event RSVP Sheet */}
      <CommunityActionModal
        isOpen={rsvpModalOpen}
        dialogId="DLG-72"
        busy={rsvpBusy}
        eventTitle={eventItem?.title}
        eventWhenText={
          eventItem
            ? new Date(eventItem.eventDate).toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
              })
            : undefined
        }
        isAlreadyGoing={eventItem?.isRsvpd}
        initialGuestChoice={
          (savedPref?.guestChoice as EventRsvpGuestChoice | undefined) || 'just_me'
        }
        initialDietaryNote={savedPref?.dietaryNote || ''}
        onClose={() => setRsvpModalOpen(false)}
        onConfirmRsvp={async ({ status, guestChoice, dietaryNote, reminderEnabled }) => {
          if (!eventItem || !accessToken) return;
          setRsvpBusy(true);
          try {
            const res = await communityService.rsvpEvent(eventItem.id, status, accessToken);
            saveEventRsvpPref(eventItem.id, { guestChoice, dietaryNote, reminderEnabled });
            setEventItem((prev) =>
              prev
                ? {
                    ...prev,
                    isRsvpd: res.status === 'CONFIRMED',
                    rsvpCount: res.rsvpCount,
                  }
                : prev,
            );
            setNoticeMsg(
              res.status === 'CONFIRMED' ? 'RSVP confirmed! See you there.' : 'RSVP cancelled.',
            );
            setRsvpModalOpen(false);
          } catch (err: unknown) {
            setNoticeMsg(err instanceof Error ? err.message : 'Unable to update RSVP.');
          } finally {
            setRsvpBusy(false);
          }
        }}
      />
    </div>
  );
}

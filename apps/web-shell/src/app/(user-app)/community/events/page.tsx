'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, MapPin, Plus, Users } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { communityService } from '../../../../lib/community-service';
import { readEventRsvpPref, saveEventRsvpPref } from '../../../../lib/community-utils';
import type { CommunityEvent, EventRsvpGuestChoice } from '../../../../types/community';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { CommunitySubnav } from '../../../../components/community/CommunitySubnav';
import { CommunityActionModal } from '../../../../components/community/CommunityActionModal';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function CommunityEventsPage() {
  const { accessToken } = useAuth();

  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [selectedEvent, setSelectedEvent] = useState<CommunityEvent | null>(null);
  const [rsvpBusy, setRsvpBusy] = useState(false);

  const [showHostForm, setShowHostForm] = useState(false);
  const [hostTitle, setHostTitle] = useState('');
  const [hostVenue, setHostVenue] = useState('');
  const [hostCity, setHostCity] = useState('');
  const [hostDate, setHostDate] = useState('');
  const [hostDesc, setHostDesc] = useState('');
  const [creatingEvent, setCreatingEvent] = useState(false);

  const loadEvents = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await communityService.listEvents({ limit: 24 }, accessToken);
      setEvents(res.items || []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load city events.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const handleHostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || creatingEvent) return;
    if (
      hostTitle.trim().length < 3 ||
      hostDesc.trim().length < 10 ||
      hostVenue.trim().length < 3 ||
      !hostDate
    ) {
      setNoticeMsg(
        'Please enter title (3+ chars), venue, future date, and description (10+ chars).',
      );
      return;
    }
    setCreatingEvent(true);
    try {
      const created = await communityService.createEvent(
        {
          title: hostTitle.trim(),
          description: hostDesc.trim(),
          venue: hostVenue.trim(),
          ...(hostCity.trim() ? { city: hostCity.trim() } : {}),
          eventDate: new Date(hostDate).toISOString(),
        },
        accessToken,
      );
      setEvents((prev) => [created, ...prev]);
      setShowHostForm(false);
      setHostTitle('');
      setHostVenue('');
      setHostDesc('');
      setNoticeMsg(`Event "${created.title}" published!`);
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Unable to create city event.');
    } finally {
      setCreatingEvent(false);
    }
  };

  const rsvpPref = selectedEvent ? readEventRsvpPref(selectedEvent.id) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#F2ECFF] text-[#4C29A3] text-[10.5px] font-black mb-1.5">
            J03 · CITY EVENTS &amp; MIXERS
          </span>
          <h1 className="text-[28px] font-black tracking-[-0.03em] text-[#14110F]">
            City Events &amp;{' '}
            <em className="font-auth-serif-italic font-normal text-[#C98A16]">Meetups</em>
          </h1>
          <p className="text-[13px] text-[#6F675E]">
            In-person workshops, photowalks, and studio mixers across CreatorConnect city hubs.
          </p>
        </div>

        <AuthButton
          type="button"
          variant="primary"
          size="sm"
          onClick={() => setShowHostForm((v) => !v)}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{showHostForm ? 'Close Host Form' : 'Host a City Event'}</span>
        </AuthButton>
      </div>

      <CommunitySubnav activeTab="EVENTS" />

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#E7E0D5] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#14110F]"
        >
          {noticeMsg}
        </div>
      ) : null}

      {showHostForm ? (
        <form
          onSubmit={handleHostSubmit}
          className="bg-white border-[1.5px] border-[#14110F] rounded-[20px] p-5 space-y-4 shadow-[0_6px_18px_rgba(20,17,15,0.06)]"
        >
          <h2 className="text-[16px] font-black text-[#14110F]">Host a City Event</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="event-host-title"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                Title *
              </label>
              <input
                id="event-host-title"
                type="text"
                required
                minLength={3}
                value={hostTitle}
                onChange={(e) => setHostTitle(e.target.value)}
                placeholder="e.g., Noida Winter Creators Mixer"
                className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label
                htmlFor="event-host-date"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                Date &amp; Time *
              </label>
              <input
                id="event-host-date"
                type="datetime-local"
                required
                value={hostDate}
                onChange={(e) => setHostDate(e.target.value)}
                className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label
                htmlFor="event-host-venue"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                Venue / Studio *
              </label>
              <input
                id="event-host-venue"
                type="text"
                required
                minLength={3}
                value={hostVenue}
                onChange={(e) => setHostVenue(e.target.value)}
                placeholder="Sector 18 Studio Cafe"
                className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label
                htmlFor="event-host-city"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                City Hub (optional if set on profile)
              </label>
              <input
                id="event-host-city"
                type="text"
                value={hostCity}
                onChange={(e) => setHostCity(e.target.value)}
                placeholder="e.g., Noida"
                className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3 py-2 text-[13px]"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="event-host-desc"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
            >
              Details *
            </label>
            <textarea
              id="event-host-desc"
              rows={3}
              required
              minLength={10}
              value={hostDesc}
              onChange={(e) => setHostDesc(e.target.value)}
              placeholder="Agenda, entry guidelines, and what to bring..."
              className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowHostForm(false)}
            >
              Cancel
            </AuthButton>
            <AuthButton type="submit" variant="primary" size="sm" loading={creatingEvent}>
              Publish Event
            </AuthButton>
          </div>
        </form>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && events.length === 0}
        emptyTitle="No upcoming city events yet"
        emptyDescription="Be the first to host a creator meetup, lighting workshop, or coffee networking session."
        emptyAction={
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setShowHostForm(true)}
          >
            Host a City Event
          </AuthButton>
        }
        skeletonVariant="grid"
        onRetry={() => void loadEvents()}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((ev) => (
            <article
              key={ev.id}
              className="bg-gradient-to-br from-[#F6F2FF] to-white border-[1.5px] border-[#E7E0D5] border-l-4 border-l-[#C9B6F7] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col h-full"
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black text-[#14110F]">
                  {new Date(ev.eventDate).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                    ev.isRsvpd ? 'bg-[#E7F6EE] text-[#2E9E6B]' : 'bg-[#F2ECE1] text-[#6F675E]'
                  }`}
                >
                  {ev.isRsvpd ? 'Going ✓' : `${ev.rsvpCount} going`}
                </span>
              </div>

              <Link href={`/community/events/${ev.id}`} className="hover:underline">
                <h2 className="text-[15.5px] font-black text-[#14110F]">{ev.title}</h2>
              </Link>

              <p className="text-[12px] text-[#6F675E] mt-1.5 line-clamp-2">{ev.description}</p>

              <div className="mt-3 space-y-1 text-[11.5px] font-semibold text-[#6F675E]">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#C98A16]" aria-hidden="true" />
                  <span>
                    {ev.venue} · {ev.city}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#4C29A3]" aria-hidden="true" />
                  <span>
                    Hosted by {ev.organizer?.name} · {ev.rsvpCount} attending
                  </span>
                </div>
              </div>

              <div className="mt-auto pt-4 mt-3 border-t border-[#EFE9DF] flex items-center gap-2">
                <Link
                  href={`/community/events/${ev.id}`}
                  className="flex-1 inline-flex items-center justify-center h-8 rounded-full bg-white border-[1.5px] border-[#14110F] text-[#14110F] text-[11.5px] font-extrabold"
                >
                  Details
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedEvent(ev)}
                  className="flex-[1.2] inline-flex items-center justify-center gap-1 h-8 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] text-[11.5px] font-extrabold hover:bg-[#F0C52F]"
                >
                  <Calendar className="w-3 h-3" aria-hidden="true" />
                  <span>{ev.isRsvpd ? 'Manage RSVP' : 'RSVP Now'}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </ModuleStateView>

      {/* DLG-72 Event RSVP Sheet */}
      <CommunityActionModal
        isOpen={Boolean(selectedEvent)}
        dialogId="DLG-72"
        busy={rsvpBusy}
        eventTitle={selectedEvent?.title}
        eventWhenText={
          selectedEvent
            ? new Date(selectedEvent.eventDate).toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
              })
            : undefined
        }
        isAlreadyGoing={selectedEvent?.isRsvpd}
        initialGuestChoice={
          (rsvpPref?.guestChoice as EventRsvpGuestChoice | undefined) || 'just_me'
        }
        initialDietaryNote={rsvpPref?.dietaryNote || ''}
        onClose={() => setSelectedEvent(null)}
        onConfirmRsvp={async ({ status, guestChoice, dietaryNote, reminderEnabled }) => {
          if (!selectedEvent || !accessToken) return;
          setRsvpBusy(true);
          try {
            const res = await communityService.rsvpEvent(selectedEvent.id, status, accessToken);
            saveEventRsvpPref(selectedEvent.id, { guestChoice, dietaryNote, reminderEnabled });
            setEvents((prev) =>
              prev.map((e) =>
                e.id === selectedEvent.id
                  ? { ...e, isRsvpd: res.status === 'CONFIRMED', rsvpCount: res.rsvpCount }
                  : e,
              ),
            );
            setNoticeMsg(
              res.status === 'CONFIRMED'
                ? `RSVP confirmed for "${selectedEvent.title}"!`
                : `RSVP cancelled for "${selectedEvent.title}".`,
            );
            setSelectedEvent(null);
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

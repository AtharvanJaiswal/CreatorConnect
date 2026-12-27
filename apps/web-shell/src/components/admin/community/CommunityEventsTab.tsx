'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Edit3, RefreshCw, XCircle } from 'lucide-react';
import type { CommunityEventItem, CommunityItem } from '@creatorconnect/contracts';
import { AdminCard } from '../ui/AdminCard';
import { AdminBadge } from '../ui/AdminBadge';
import { AdminButton } from '../ui/AdminButton';
import { AdminModal } from '../ui/AdminModal';
import { AdminErrorBanner } from '../ui/AdminErrorBanner';
import { communityService, formatCommunityAdminError } from '../../../lib/community-service';
import type { AdminErrorState } from '../../../lib/admin-error';

export interface CommunityEventsTabProps {
  community: CommunityItem;
  accessToken: string | null;
  canManageEvents: boolean;
}

export function CommunityEventsTab({
  community,
  accessToken,
  canManageEvents,
}: CommunityEventsTabProps) {
  const [events, setEvents] = useState<CommunityEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<AdminErrorState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Official Event state
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState(community.city);
  const [eventDate, setEventDate] = useState('');
  const [capacity, setCapacity] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit Event Modal state
  const [editTarget, setEditTarget] = useState<CommunityEventItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Cancel Event Modal state
  const [cancelTarget, setCancelTarget] = useState<CommunityEventItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadEvents = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorState(null);
    try {
      const res = await communityService.adminListCommunityEvents(
        community.id,
        { limit: 30, includeTotal: true },
        accessToken,
      );
      setEvents(res.items ?? []);
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to load community events.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken, community.id]);

  useEffect(() => {
    setCity(community.city);
  }, [community.city]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !canManageEvents) return;
    if (
      title.trim().length < 3 ||
      venue.trim().length < 3 ||
      description.trim().length < 10 ||
      !eventDate
    ) {
      setNotice('Please provide event title, venue, date/time, and description (min 10 chars).');
      return;
    }

    const parsedCap = capacity.trim() ? Number.parseInt(capacity.trim(), 10) : undefined;
    setCreating(true);
    setErrorState(null);
    setNotice(null);
    try {
      await communityService.adminCreateCommunityEvent(
        community.id,
        {
          title: title.trim(),
          description: description.trim(),
          city: city.trim() || community.city,
          venue: venue.trim(),
          eventDate: new Date(eventDate).toISOString(),
          ...(parsedCap && parsedCap > 0 ? { capacity: parsedCap } : {}),
          isOfficial: true,
        },
        accessToken,
      );
      setTitle('');
      setVenue('');
      setEventDate('');
      setCapacity('');
      setDescription('');
      setNotice('Official community event scheduled.');
      await loadEvents();
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to create official event.'));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editTarget || !accessToken || !canManageEvents) return;
    setEditSaving(true);
    setErrorState(null);
    try {
      await communityService.adminUpdateEvent(
        editTarget.id,
        {
          title: editTitle.trim(),
          venue: editVenue.trim(),
          description: editDesc.trim(),
        },
        accessToken,
      );
      setEditTarget(null);
      setNotice('Event updated.');
      await loadEvents();
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to update event.'));
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || !accessToken || !canManageEvents) return;
    if (cancelReason.trim().length < 3) {
      setCancelError('Cancellation reason must be at least 3 characters.');
      return;
    }
    setCancelling(true);
    setErrorState(null);
    try {
      await communityService.adminCancelEvent(cancelTarget.id, cancelReason.trim(), accessToken);
      setCancelTarget(null);
      setNotice('Event cancelled.');
      await loadEvents();
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to cancel event.'));
    } finally {
      setCancelling(false);
    }
  };

  const canCreate = canManageEvents && community.status === 'ACTIVE';

  return (
    <div className="space-y-5">
      {canManageEvents && (
        <AdminCard className="p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-[#C98A16]" />
              <h3 className="text-sm font-bold text-[#14110F]">Create Official Community Event</h3>
            </div>
            {community.status !== 'ACTIVE' && (
              <AdminBadge variant="warning">Requires ACTIVE status</AdminBadge>
            )}
          </div>

          <form onSubmit={handleCreateEvent} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={title}
                disabled={!canCreate || creating}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event title (e.g., Creator Mixer & Gear Showcase)"
                className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] disabled:opacity-60"
              />
              <input
                type="text"
                value={venue}
                disabled={!canCreate || creating}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Venue address"
                className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] disabled:opacity-60"
              />
              <input
                type="datetime-local"
                value={eventDate}
                disabled={!canCreate || creating}
                onChange={(e) => setEventDate(e.target.value)}
                className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] disabled:opacity-60"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={city}
                  disabled={!canCreate || creating}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm text-[#14110F] disabled:opacity-60"
                />
                <input
                  type="number"
                  min={1}
                  value={capacity}
                  disabled={!canCreate || creating}
                  onChange={(e) => setCapacity(e.target.value)}
                  placeholder="Capacity (opt.)"
                  className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm text-[#14110F] disabled:opacity-60"
                />
              </div>
            </div>
            <textarea
              rows={2}
              value={description}
              disabled={!canCreate || creating}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agenda, speaker notes, and RSVP instructions..."
              className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F] disabled:opacity-60"
            />
            <div className="flex justify-end">
              <AdminButton
                type="submit"
                size="sm"
                variant="primary"
                loading={creating}
                disabled={!canCreate}
              >
                Create Official Event
              </AdminButton>
            </div>
          </form>
        </AdminCard>
      )}

      {errorState ? (
        <AdminErrorBanner error={errorState} onRetry={() => void loadEvents()} />
      ) : null}
      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-[#BDE5D2] bg-[#E7F6EE] px-4 py-2.5 text-xs font-bold text-[#1D7A52]"
        >
          {notice}
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#14110F]">Scheduled Events ({events.length})</h3>
        <AdminButton
          size="sm"
          variant="secondary"
          onClick={() => void loadEvents()}
          icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Refresh Events
        </AdminButton>
      </div>

      <AdminCard className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((k) => (
              <div key={k} className="h-16 rounded-xl bg-[#F5F1E9] animate-pulse" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6F675E]">
            No events scheduled for this community yet.
          </div>
        ) : (
          <div className="divide-y divide-[#EFE9DF]">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-[#14110F]">{ev.title}</span>
                    {ev.isOfficial && <AdminBadge variant="warning">OFFICIAL</AdminBadge>}
                    <AdminBadge
                      variant={
                        ev.status === 'CANCELLED'
                          ? 'danger'
                          : ev.status === 'COMPLETED'
                            ? 'neutral'
                            : 'success'
                      }
                    >
                      {ev.status}
                    </AdminBadge>
                  </div>
                  <p className="text-xs text-[#6F675E]">
                    {ev.venue} · {ev.city} · {new Date(ev.eventDate).toLocaleString()} ·{' '}
                    {ev.rsvpCount} RSVPs
                    {ev.capacity ? ` / ${ev.capacity} cap` : ''}
                  </p>
                  {ev.cancellationReason ? (
                    <p className="text-xs text-[#D8483C]">
                      Cancellation reason: {ev.cancellationReason}
                    </p>
                  ) : null}
                </div>

                {canManageEvents && ev.status !== 'CANCELLED' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <AdminButton
                      size="sm"
                      variant="secondary"
                      icon={<Edit3 className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setEditTarget(ev);
                        setEditTitle(ev.title);
                        setEditVenue(ev.venue);
                        setEditDesc(ev.description);
                      }}
                    >
                      Edit
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="danger"
                      icon={<XCircle className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setCancelTarget(ev);
                        setCancelReason('');
                        setCancelError(null);
                      }}
                    >
                      Cancel
                    </AdminButton>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </AdminCard>

      {/* Edit Event Modal */}
      <AdminModal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        maxWidth="md"
        title="Edit Community Event"
        footer={
          <div className="flex justify-end gap-2">
            <AdminButton variant="secondary" onClick={() => setEditTarget(null)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant="primary"
              loading={editSaving}
              onClick={() => void handleSaveEdit()}
            >
              Save Event
            </AdminButton>
          </div>
        }
      >
        <div className="space-y-3">
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            placeholder="Event title"
            className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F]"
          />
          <input
            type="text"
            value={editVenue}
            onChange={(e) => setEditVenue(e.target.value)}
            placeholder="Venue"
            className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F]"
          />
          <textarea
            rows={3}
            value={editDesc}
            onChange={(e) => setEditDesc(e.target.value)}
            placeholder="Description"
            className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F]"
          />
        </div>
      </AdminModal>

      {/* Cancel Event Modal */}
      <AdminModal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        maxWidth="sm"
        titleVariant="danger"
        title="Cancel Community Event?"
        subtitle={cancelTarget?.title}
        footer={
          <div className="flex justify-end gap-2">
            <AdminButton variant="secondary" onClick={() => setCancelTarget(null)}>
              Keep Event
            </AdminButton>
            <AdminButton
              variant="danger"
              loading={cancelling}
              onClick={() => void handleConfirmCancel()}
            >
              Confirm Cancellation
            </AdminButton>
          </div>
        }
      >
        <div className="space-y-2">
          <label
            htmlFor="cancel-event-reason"
            className="block text-xs font-bold uppercase tracking-wider text-[#6F675E]"
          >
            Cancellation Reason *
          </label>
          <textarea
            id="cancel-event-reason"
            rows={3}
            value={cancelReason}
            onChange={(e) => {
              setCancelReason(e.target.value);
              setCancelError(null);
            }}
            placeholder="Provide reason visible in event audit trail..."
            className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F]"
          />
          {cancelError ? <p className="text-xs font-bold text-[#D8483C]">{cancelError}</p> : null}
        </div>
      </AdminModal>
    </div>
  );
}

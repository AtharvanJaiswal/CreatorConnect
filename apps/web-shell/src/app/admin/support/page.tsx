'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  User,
} from 'lucide-react';
import { AdminTable, Column } from '../../../components/admin/ui/AdminTable';
import { AdminBadge, type AdminBadgeVariant } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminInput, AdminSelect } from '../../../components/admin/ui/AdminInput';
import { AdminModal } from '../../../components/admin/ui/AdminModal';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { apiClient } from '../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';
import type {
  SupportTicketResponse,
  SupportTicketListResponse,
  SupportTicketMessageResponse,
  SupportTicketMessageListResponse,
} from '@creatorconnect/contracts';

function getSupportStatusVariant(status: string): AdminBadgeVariant {
  switch (status) {
    case 'RESOLVED':
      return 'success';
    case 'CLOSED':
      return 'neutral';
    case 'WAITING_FOR_CUSTOMER':
    case 'OPEN':
      return 'warning';
    case 'IN_PROGRESS':
      return 'info';
    default:
      return 'neutral';
  }
}

function getPriorityVariant(priority: string): AdminBadgeVariant {
  switch (priority) {
    case 'URGENT':
    case 'HIGH':
      return 'danger';
    case 'NORMAL':
      return 'info';
    case 'LOW':
    default:
      return 'neutral';
  }
}

function formatRequesterLabel(row: SupportTicketResponse): {
  primary: string;
  secondary?: string;
} {
  const first = row.requester?.firstName?.trim() || '';
  const last = row.requester?.lastName?.trim() || '';
  const fullName = [first, last].filter(Boolean).join(' ');
  const email = row.requester?.email?.trim();

  if (email && fullName) {
    return { primary: fullName, secondary: email };
  }
  if (email) {
    return { primary: email };
  }
  if (fullName) {
    return { primary: fullName, secondary: `${row.requesterId.slice(0, 8)}...` };
  }
  return { primary: `${row.requesterId.slice(0, 8)}...` };
}

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState<SupportTicketResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);

  // Filters & Lookup
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [copiedTicketId, setCopiedTicketId] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);

  // Detail & Reply Modal State
  const [selectedTicket, setSelectedTicket] = useState<SupportTicketResponse | null>(null);
  const [messages, setMessages] = useState<SupportTicketMessageResponse[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<AdminErrorState | null>(null);
  const [replyMessage, setReplyMessage] = useState('');
  const [newStatus, setNewStatus] = useState<string>('RESOLVED');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const threadSeqRef = useRef(0);

  const fetchTickets = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const params: Record<string, string | number> = { limit: 50 };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (priorityFilter !== 'ALL') params.priority = priorityFilter;

      const data = await apiClient.get<SupportTicketListResponse>('/api/v1/admin/support/tickets', {
        params,
      });
      setTickets(data?.items || []);
    } catch (err) {
      setTickets([]);
      setFetchError(parseAdminApiError(err, 'Failed to fetch support tickets from backend API.'));
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, priorityFilter]);

  useEffect(() => {
    void fetchTickets();
  }, [fetchTickets]);

  const loadTicketThread = useCallback(async (ticketId: string) => {
    const seq = ++threadSeqRef.current;
    setIsLoadingMessages(true);
    setMessagesError(null);
    try {
      const data = await apiClient.get<SupportTicketMessageListResponse>(
        `/api/v1/admin/support/tickets/${encodeURIComponent(ticketId)}/messages`,
        { params: { limit: 100 } },
      );
      if (threadSeqRef.current !== seq) return;
      setMessages(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      if (threadSeqRef.current !== seq) return;
      setMessagesError(parseAdminApiError(err, 'Failed to load ticket conversation messages.'));
    } finally {
      if (threadSeqRef.current === seq) {
        setIsLoadingMessages(false);
      }
    }
  }, []);

  const closeTicketModal = useCallback(() => {
    threadSeqRef.current += 1;
    setSelectedTicket(null);
    setMessages([]);
    setMessagesError(null);
    setIsLoadingMessages(false);
    setReplyMessage('');
    setErrorMsg(null);
  }, []);

  const openTicketModal = useCallback(
    async (ticket: SupportTicketResponse) => {
      setSelectedTicket(ticket);
      setReplyMessage('');
      setNewStatus(ticket.status === 'OPEN' ? 'IN_PROGRESS' : ticket.status);
      setErrorMsg(null);
      setMessages([]);
      await loadTicketThread(ticket.id);
    },
    [loadTicketThread],
  );

  const handleCopyTicketNumber = useCallback(async (ticketNumber: string) => {
    try {
      await navigator.clipboard.writeText(ticketNumber);
      setCopiedTicketId(ticketNumber);
      window.setTimeout(() => {
        setCopiedTicketId((prev) => (prev === ticketNumber ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }, []);

  const handleDirectLookup = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setLookupBusy(true);
    setFetchError(null);
    try {
      const found = await apiClient.get<SupportTicketResponse>(
        `/api/v1/admin/support/tickets/${encodeURIComponent(q)}`,
      );
      if (found) {
        setTickets((prev) => {
          const rest = prev.filter((item) => item.id !== found.id);
          return [found, ...rest];
        });
        await openTicketModal(found);
      }
    } catch (err) {
      setFetchError(parseAdminApiError(err, `Ticket "${q}" could not be found.`));
    } finally {
      setLookupBusy(false);
    }
  };

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && row.priority !== priorityFilter) return false;
      if (!q) return true;
      const reqInfo = formatRequesterLabel(row);
      return (
        row.ticketNumber.toLowerCase().includes(q) ||
        row.subject.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.requesterId.toLowerCase().includes(q) ||
        reqInfo.primary.toLowerCase().includes(q) ||
        (reqInfo.secondary || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, searchQuery, statusFilter, priorityFilter]);

  const handleSendReply = async () => {
    if (!selectedTicket) return;
    const trimmedReply = replyMessage.trim();
    const statusChanged = newStatus !== selectedTicket.status;

    if (!trimmedReply && !statusChanged) {
      setErrorMsg('Enter a reply message or select a new ticket status.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      if (trimmedReply) {
        await apiClient.post(
          `/api/v1/admin/support/tickets/${encodeURIComponent(selectedTicket.id)}/reply`,
          { body: trimmedReply },
        );
      }

      let updatedTicket = selectedTicket;
      if (statusChanged) {
        updatedTicket = await apiClient.post<SupportTicketResponse>(
          `/api/v1/admin/support/tickets/${encodeURIComponent(selectedTicket.id)}/status`,
          {
            status: newStatus,
            expectedVersion: selectedTicket.version,
          },
        );
      } else {
        updatedTicket = await apiClient.get<SupportTicketResponse>(
          `/api/v1/admin/support/tickets/${encodeURIComponent(selectedTicket.id)}`,
        );
      }

      setSelectedTicket(updatedTicket);
      setNewStatus(updatedTicket.status);
      setReplyMessage('');
      await Promise.all([loadTicketThread(updatedTicket.id), fetchTickets()]);
    } catch (err: unknown) {
      setErrorMsg(parseAdminApiError(err, 'Failed to submit support update.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: Column<SupportTicketResponse>[] = [
    {
      key: 'subject',
      header: 'Ticket & Subject',
      render: (row) => (
        <div className="flex flex-col gap-1 max-w-md">
          <div className="flex items-center flex-wrap gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleCopyTicketNumber(row.ticketNumber);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11px] font-mono-code font-bold text-[#14110F] hover:bg-[#F2ECE1] transition-colors"
              title="Copy ticket number"
            >
              <span>#{row.ticketNumber}</span>
              {copiedTicketId === row.ticketNumber ? (
                <Check className="w-3 h-3 text-[#2E9E6B]" />
              ) : (
                <Copy className="w-3 h-3 text-[#6F675E]" />
              )}
            </button>
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#6F675E]">
              {row.category}
            </span>
          </div>
          <span className="font-bold text-[#14110F] text-sm leading-snug">{row.subject}</span>
        </div>
      ),
    },
    {
      key: 'requester',
      header: 'Requester',
      render: (row) => {
        const info = formatRequesterLabel(row);
        return (
          <div className="flex flex-col min-w-[150px]">
            <span className="text-xs font-bold text-[#14110F]">{info.primary}</span>
            {info.secondary && (
              <span className="text-[11px] text-[#6F675E] truncate max-w-[200px]">
                {info.secondary}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => (
        <AdminBadge variant={getPriorityVariant(row.priority)} size="sm">
          {row.priority}
        </AdminBadge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <AdminBadge variant={getSupportStatusVariant(row.status)} size="sm" dot>
          {row.status}
        </AdminBadge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Submitted',
      render: (row) => (
        <span className="text-xs text-[#6F675E] whitespace-nowrap">
          {new Date(row.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Response',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          <PermissionGate permission="support.reply">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                void openTicketModal(row);
              }}
              className="text-xs"
            >
              Respond
            </AdminButton>
          </PermissionGate>
        </div>
      ),
    },
  ];

  const looksLikeReferenceLookup = /^sup-\d{4}-/i.test(searchQuery.trim());

  return (
    <div className="space-y-6 font-sans-body">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
            Customer Support Inquiries
          </h1>
          <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
            Staff ticketing hub for user technical assistance, billing inquiries, and escrow
            clarifications.
          </p>
        </div>

        <AdminButton
          variant="outline"
          size="sm"
          onClick={fetchTickets}
          loading={isLoading}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh
        </AdminButton>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white border border-[#E7E0D5] rounded-2xl p-4">
        <div className="md:col-span-2 flex items-end gap-2">
          <div className="flex-1">
            <AdminInput
              label="Search Tickets"
              placeholder="SUP-2026-XXXXX, subject, or requester email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && looksLikeReferenceLookup) {
                  void handleDirectLookup();
                }
              }}
              icon={<Search className="w-4 h-4" />}
            />
          </div>
          {looksLikeReferenceLookup && (
            <AdminButton
              variant="primary"
              size="sm"
              loading={lookupBusy}
              onClick={handleDirectLookup}
            >
              Lookup
            </AdminButton>
          )}
        </div>

        <AdminSelect
          label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'ALL', label: 'All Statuses' },
            { value: 'OPEN', label: 'Open' },
            { value: 'IN_PROGRESS', label: 'In Progress' },
            { value: 'WAITING_FOR_CUSTOMER', label: 'Waiting for Customer' },
            { value: 'RESOLVED', label: 'Resolved' },
            { value: 'CLOSED', label: 'Closed' },
          ]}
        />

        <AdminSelect
          label="Priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          options={[
            { value: 'ALL', label: 'All Priorities' },
            { value: 'URGENT', label: 'Urgent' },
            { value: 'HIGH', label: 'High' },
            { value: 'NORMAL', label: 'Normal' },
            { value: 'LOW', label: 'Low' },
          ]}
        />
      </div>

      {/* Table */}
      {fetchError && <AdminErrorBanner error={fetchError} onRetry={fetchTickets} />}
      <AdminTable
        columns={columns}
        data={filteredTickets}
        isLoading={isLoading}
        onRowClick={(row) => {
          void openTicketModal(row);
        }}
      />

      {/* Full Ticket & Conversation Modal */}
      <AdminModal
        isOpen={Boolean(selectedTicket)}
        onClose={closeTicketModal}
        maxWidth="xl"
        title={selectedTicket ? `Ticket #${selectedTicket.ticketNumber}` : 'Support Ticket'}
        subtitle={selectedTicket?.subject}
        footer={
          selectedTicket ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <AdminButton variant="outline" size="sm" onClick={closeTicketModal}>
                Close
              </AdminButton>
              <PermissionGate permission="support.reply">
                <AdminButton
                  variant="primary"
                  size="sm"
                  loading={isSubmitting}
                  onClick={handleSendReply}
                  icon={<Send className="w-3.5 h-3.5" />}
                >
                  {replyMessage.trim() ? 'Send Reply & Save Status' : 'Update Status'}
                </AdminButton>
              </PermissionGate>
            </div>
          ) : undefined
        }
      >
        {selectedTicket && (
          <div className="space-y-5">
            {errorMsg && (
              <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Metadata Header */}
            <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF6EF] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyTicketNumber(selectedTicket.ticketNumber)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E7E0D5] text-xs font-mono-code font-bold text-[#14110F] hover:bg-[#F2ECE1]"
                  >
                    <span>#{selectedTicket.ticketNumber}</span>
                    {copiedTicketId === selectedTicket.ticketNumber ? (
                      <Check className="w-3.5 h-3.5 text-[#2E9E6B]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#6F675E]" />
                    )}
                  </button>
                  <AdminBadge
                    variant={getSupportStatusVariant(selectedTicket.status)}
                    size="sm"
                    dot
                  >
                    {selectedTicket.status}
                  </AdminBadge>
                  <AdminBadge variant={getPriorityVariant(selectedTicket.priority)} size="sm">
                    {selectedTicket.priority}
                  </AdminBadge>
                  <AdminBadge variant="neutral" size="sm">
                    {selectedTicket.category}
                  </AdminBadge>
                </div>

                <Link
                  href={`/admin/users/${selectedTicket.requesterId}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#14110F] hover:underline"
                >
                  <User className="w-3.5 h-3.5 text-[#6F675E]" />
                  <span>
                    {formatRequesterLabel(selectedTicket).primary}
                    {formatRequesterLabel(selectedTicket).secondary
                      ? ` (${formatRequesterLabel(selectedTicket).secondary})`
                      : ''}
                  </span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>

              {(selectedTicket.linkedAssignmentId || selectedTicket.linkedProjectId) && (
                <div className="flex flex-wrap gap-3 text-[11px] font-mono-code text-[#6F675E]">
                  {selectedTicket.linkedAssignmentId && (
                    <span>Assignment ID: {selectedTicket.linkedAssignmentId}</span>
                  )}
                  {selectedTicket.linkedProjectId && (
                    <span>Project ID: {selectedTicket.linkedProjectId}</span>
                  )}
                </div>
              )}

              <div className="bg-white border border-[#E7E0D5] rounded-xl p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E] mb-1">
                  Original Description
                </p>
                <p className="text-xs sm:text-sm text-[#14110F] whitespace-pre-wrap leading-relaxed">
                  {selectedTicket.description}
                </p>
              </div>

              {selectedTicket.resolutionSummary && (
                <div className="bg-[#E6F4EC] border border-[#BEE4D0] rounded-xl p-3 text-xs text-[#14110F]">
                  <span className="font-bold">Resolution Summary: </span>
                  {selectedTicket.resolutionSummary}
                </div>
              )}
            </div>

            {/* Conversation Thread */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6F675E] flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Conversation Thread ({messages.length})</span>
                </h3>
                <AdminButton
                  size="sm"
                  variant="ghost"
                  onClick={() => void loadTicketThread(selectedTicket.id)}
                  loading={isLoadingMessages}
                  icon={<RefreshCw className="w-3 h-3" />}
                >
                  Reload
                </AdminButton>
              </div>

              {messagesError && (
                <AdminErrorBanner
                  error={messagesError}
                  onRetry={() => void loadTicketThread(selectedTicket.id)}
                />
              )}

              {isLoadingMessages && messages.length === 0 ? (
                <div className="rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-4 text-xs text-[#6F675E] flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading conversation messages...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-4 text-xs text-[#6F675E]">
                  No messages found for this ticket.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {messages.map((msg) => {
                    const authorName =
                      [msg.author?.firstName, msg.author?.lastName].filter(Boolean).join(' ') ||
                      (msg.authorRole === 'CUSTOMER' ? 'Customer' : msg.authorRole);
                    const isStaff = msg.authorRole === 'STAFF';
                    const isSystem = msg.authorRole === 'SYSTEM';

                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl border p-3 ${
                          msg.isInternal
                            ? 'bg-[#FBF1DC] border-[#F5DFB3]'
                            : isStaff
                              ? 'bg-[#FAF6EF] border-[#E7E0D5]'
                              : isSystem
                                ? 'bg-[#F2ECE1] border-[#E7E0D5]'
                                : 'bg-white border-[#E7E0D5]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[#14110F]">{authorName}</span>
                            <AdminBadge
                              variant={
                                msg.isInternal
                                  ? 'warning'
                                  : isStaff
                                    ? 'info'
                                    : isSystem
                                      ? 'neutral'
                                      : 'success'
                              }
                              size="sm"
                            >
                              {msg.isInternal ? 'INTERNAL NOTE' : msg.authorRole}
                            </AdminBadge>
                            {msg.isInternal && (
                              <Lock className="w-3 h-3 text-[#7A5B00]" aria-hidden="true" />
                            )}
                          </div>
                          <span className="text-[11px] text-[#6F675E]">
                            {new Date(msg.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-[#14110F] whitespace-pre-wrap leading-relaxed">
                          {msg.body}
                        </p>
                        {msg.attachmentName && (
                          <p className="text-[11px] font-mono-code text-[#6F675E] mt-1.5">
                            Attachment: {msg.attachmentName}
                            {msg.attachmentSize ? ` (${msg.attachmentSize})` : ''}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Reply & Transition Controls */}
            <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF6EF] p-4 space-y-3">
              <div>
                <label className="text-xs font-bold text-[#14110F] block mb-1.5">
                  Customer-Visible Staff Reply
                </label>
                <textarea
                  className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
                  rows={3}
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  placeholder="Type your official response to the customer..."
                />
              </div>

              <AdminSelect
                label="Ticket Status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                options={[
                  { value: 'OPEN', label: 'Open' },
                  { value: 'IN_PROGRESS', label: 'In Progress' },
                  { value: 'WAITING_FOR_CUSTOMER', label: 'Waiting for Customer' },
                  { value: 'RESOLVED', label: 'Resolved' },
                  { value: 'CLOSED', label: 'Closed' },
                ]}
              />
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}

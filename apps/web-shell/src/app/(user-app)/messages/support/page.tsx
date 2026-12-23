'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, LifeBuoy, Plus, Send } from 'lucide-react';
import type {
  SupportTicketCategory,
  SupportTicketMessageResponse,
  SupportTicketResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import {
  formatConversationTime,
  messagingWorkflowService,
} from '../../../../lib/messaging-workflow-service';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { AuthButton } from '../../../../components/auth/AuthButton';

const SUPPORT_CATEGORIES: ReadonlyArray<{ value: SupportTicketCategory; label: string }> = [
  { value: 'ESCROW_RECONCILIATION', label: 'Escrow & Milestone Payouts' },
  { value: 'PAYMENT_DISPUTE', label: 'Payment or Dispute Help' },
  { value: 'CONTRACT_VALIDATION', label: 'Brief or Contract Terms' },
  { value: 'ACCOUNT_ACCESS', label: 'Account & Verification' },
  { value: 'TRUST_SAFETY', label: 'SafeChat & Safety Appeal' },
  { value: 'OTHER', label: 'General Question' },
];

export default function SupportChatPage() {
  const { user, accessToken } = useAuth();

  const [tickets, setTickets] = useState<SupportTicketResponse[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportTicketMessageResponse[]>([]);
  const [replyText, setReplyText] = useState('');

  const [newCategory, setNewCategory] = useState<SupportTicketCategory>('TRUST_SAFETY');
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await messagingWorkflowService.listSupportTickets({ limit: 30 }, accessToken);
      setTickets(res.items);
      if (res.items.length > 0) {
        setActiveTicketId((prev) => prev || res.items[0]!.id);
        setShowCreateForm(false);
      } else {
        setShowCreateForm(true);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load support conversations.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const loadTicketMessages = useCallback(
    async (ticketId: string) => {
      if (!accessToken) return;
      setLoadingMessages(true);
      try {
        const res = await messagingWorkflowService.listSupportMessages(
          ticketId,
          { limit: 50 },
          accessToken,
        );
        setMessages(res.items);
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load ticket messages.');
      } finally {
        setLoadingMessages(false);
      }
    },
    [accessToken],
  );

  useEffect(() => {
    if (activeTicketId) {
      void loadTicketMessages(activeTicketId);
    }
  }, [activeTicketId, loadTicketMessages]);

  const activeTicket = tickets.find((t) => t.id === activeTicketId) || null;

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || submitting) return;
    if (newSubject.trim().length < 5 || newDescription.trim().length < 5) {
      setErrorMsg('Please provide a subject and description (at least 5 characters each).');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const created = await messagingWorkflowService.createSupportTicket(
        {
          category: newCategory,
          subject: newSubject.trim(),
          description: newDescription.trim(),
        },
        accessToken,
      );
      setTickets((prev) => [created, ...prev]);
      setActiveTicketId(created.id);
      setShowCreateForm(false);
      setNewSubject('');
      setNewDescription('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !accessToken || !replyText.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await messagingWorkflowService.sendSupportMessage(
        activeTicket.id,
        { body: replyText.trim() },
        accessToken,
      );
      setMessages((prev) => [...prev, created]);
      setReplyText('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async () => {
    if (!activeTicket || !accessToken || submitting) return;
    setSubmitting(true);
    try {
      const updated = await messagingWorkflowService.resolveSupportTicket(
        activeTicket.id,
        accessToken,
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to mark ticket resolved.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/messages"
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Messages</span>
        </Link>

        <AuthButton
          type="button"
          variant="primary"
          size="sm"
          onClick={() => setShowCreateForm((prev) => !prev)}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{showCreateForm ? 'View Ticket Thread' : 'New Support Ticket'}</span>
        </AuthButton>
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        skeletonVariant="split"
        onRetry={() => void loadTickets()}
      >
        <div className="bg-[#FAF6EF] border border-[#DDD4C6] rounded-[24px] shadow-[0_18px_50px_rgba(20,17,15,0.08)] overflow-hidden grid grid-cols-1 lg:grid-cols-[320px_1fr] min-h-[540px]">
          <aside className="bg-white border-b lg:border-b-0 lg:border-r border-[#E7E0D5] flex flex-col">
            <div className="p-4 border-b border-[#EFE9DF]">
              <h1 className="text-[18px] font-black text-[#14110F] flex items-center gap-2">
                <LifeBuoy className="w-5 h-5 text-[#C98A16]" aria-hidden="true" />
                <span>Support Chat</span>
              </h1>
              <p className="text-[11.5px] text-[#6F675E] mt-0.5">
                Direct escalation channel with CreatorConnect Ops &amp; Trust admins.
              </p>
            </div>

            <div className="flex-1 divide-y divide-[#EFE9DF]">
              {tickets.length === 0 ? (
                <div className="p-6 text-center text-[12.5px] text-[#A39A8F]">
                  No support tickets opened yet.
                </div>
              ) : (
                tickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTicketId(t.id);
                      setShowCreateForm(false);
                    }}
                    className={`w-full text-left p-4 transition-colors ${
                      activeTicket?.id === t.id && !showCreateForm
                        ? 'bg-[#FFF8E1] border-l-4 border-l-[#FFD64A]'
                        : 'hover:bg-[#FAF6EF]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#A39A8F]">
                        {t.ticketNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          t.status === 'RESOLVED' || t.status === 'CLOSED'
                            ? 'bg-[#E7F6EE] text-[#2E9E6B]'
                            : 'bg-[#FFF5DD] text-[#C98A16]'
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <div className="text-[13.5px] font-black text-[#14110F] mt-1 truncate">
                      {t.subject}
                    </div>
                    <div className="text-[11px] text-[#6F675E] mt-0.5">
                      Updated {formatConversationTime(t.updatedAt)}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          <section className="flex flex-col bg-[#FAF6EF]">
            {showCreateForm || !activeTicket ? (
              <form onSubmit={handleCreateTicket} className="p-6 space-y-4 max-w-xl">
                <h2 className="text-[19px] font-black text-[#14110F]">
                  Start a Support Conversation
                </h2>
                <div>
                  <label
                    htmlFor="support-cat"
                    className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                  >
                    Topic Category
                  </label>
                  <select
                    id="support-cat"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as SupportTicketCategory)}
                    className="w-full h-10 rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-white px-3 text-[13px] font-bold text-[#14110F]"
                  >
                    {SUPPORT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="support-subj"
                    className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                  >
                    Subject *
                  </label>
                  <input
                    id="support-subj"
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="e.g. SafeChat false positive or escrow payout question"
                    className="w-full h-10 rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-white px-3 text-[13px] font-bold text-[#14110F]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="support-desc"
                    className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                  >
                    Message *
                  </label>
                  <textarea
                    id="support-desc"
                    rows={4}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Describe your issue so a support specialist can respond promptly…"
                    className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-white p-3 text-[13px] text-[#14110F]"
                  />
                </div>

                <AuthButton type="submit" variant="primary" size="sm" loading={submitting}>
                  Send to Support Team →
                </AuthButton>
              </form>
            ) : (
              <>
                <div className="px-5 py-3.5 bg-white border-b border-[#E7E0D5] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[15px] font-black text-[#14110F]">
                      {activeTicket.subject}
                    </div>
                    <div className="text-[11.5px] font-mono text-[#A39A8F]">
                      {activeTicket.ticketNumber} · {activeTicket.category}
                    </div>
                  </div>
                  {activeTicket.status !== 'RESOLVED' && activeTicket.status !== 'CLOSED' ? (
                    <AuthButton
                      variant="outline"
                      size="sm"
                      loading={submitting}
                      onClick={() => void handleResolve()}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2E9E6B]" aria-hidden="true" />
                      <span>Mark Resolved</span>
                    </AuthButton>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[11px] font-bold">
                      Resolved
                    </span>
                  )}
                </div>

                <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[420px]">
                  <div className="rounded-[16px] bg-white border border-[#E7E0D5] p-3.5 text-[13px] text-[#14110F]">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1">
                      Original Inquiry
                    </div>
                    {activeTicket.description}
                  </div>

                  {loadingMessages ? (
                    <div className="h-24 rounded-[16px] bg-white border border-[#E7E0D5] animate-pulse" />
                  ) : (
                    messages.map((m) => {
                      const isSelf = m.authorId === user?.id || m.authorRole === 'CUSTOMER';
                      return (
                        <div
                          key={m.id}
                          className={`max-w-[80%] px-4 py-3 rounded-[18px] text-[13px] ${
                            isSelf
                              ? 'ml-auto bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F]'
                              : 'mr-auto bg-white border border-[#E7E0D5] text-[#14110F]'
                          }`}
                        >
                          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] opacity-70 mb-0.5">
                            {m.authorRole === 'STAFF' ? 'Support Specialist' : 'You'}
                          </div>
                          <div>{m.body}</div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleSendReply}
                  className="p-4 bg-white border-t border-[#E7E0D5] flex items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply to Support…"
                    className="flex-1 h-10 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] px-4 text-[13px] text-[#14110F]"
                  />
                  <AuthButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={submitting}
                    disabled={!replyText.trim()}
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Send</span>
                  </AuthButton>
                </form>
              </>
            )}
          </section>
        </div>
      </ModuleStateView>
    </div>
  );
}

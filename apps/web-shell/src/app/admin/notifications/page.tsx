'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Send, RefreshCw, Eye, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { AdminTable, Column } from '../../../components/admin/ui/AdminTable';
import { AdminBadge } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminInput, AdminSelect } from '../../../components/admin/ui/AdminInput';
import { AdminModal } from '../../../components/admin/ui/AdminModal';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { apiClient } from '../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';
import type {
  BroadcastCampaignDetailResponse,
  BroadcastTargetAudience,
  CampaignListResponse,
  EstimateAudienceResponse,
  NotificationCampaignResponse,
} from '@creatorconnect/contracts';

type ChannelKey = 'PUSH' | 'IN_APP' | 'BOTH';

function statusBadgeVariant(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' | 'purple' {
  switch (status) {
    case 'COMPLETED':
    case 'SENT':
      return 'success';
    case 'PROCESSING':
    case 'QUEUED':
      return 'warning';
    case 'FAILED':
    case 'CANCELLED':
      return 'danger';
    case 'SCHEDULED':
      return 'purple';
    default:
      return 'neutral';
  }
}

export default function AdminNotificationsPage() {
  const [campaigns, setCampaigns] = useState<NotificationCampaignResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);

  // Composer State
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [channel, setChannel] = useState<ChannelKey>('BOTH');
  const [targetAudience, setTargetAudience] = useState<BroadcastTargetAudience>('ALL_USERS');
  const [targetCity, setTargetCity] = useState('');
  const [deepLink, setDeepLink] = useState('');
  const [estimate, setEstimate] = useState<EstimateAudienceResponse | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [isEstimating, setIsEstimating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Detail modal state
  const [detailCampaign, setDetailCampaign] = useState<BroadcastCampaignDetailResponse | null>(
    null,
  );
  const [isDetailLoading, setIsDetailLoading] = useState(false);

  const fetchCampaigns = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const data = await apiClient.get<CampaignListResponse>(
        '/api/v1/admin/notifications/broadcasts',
      );
      setCampaigns(data?.items || []);
    } catch (err) {
      setCampaigns([]);
      setFetchError(
        parseAdminApiError(err, 'Failed to fetch notification broadcast campaigns from API.'),
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCampaigns();
  }, [fetchCampaigns]);

  // Dynamic audience estimator (GET /api/v1/admin/notifications/broadcasts/estimate)
  useEffect(() => {
    if (!isComposerOpen) return;
    if (targetAudience === 'CITY' && !targetCity.trim()) {
      setEstimate({
        targetType: 'CITY',
        targetAudience: 'CITY',
        estimatedCount: 0,
        userCount: 0,
        deviceCount: 0,
      });
      setEstimateError(null);
      return;
    }

    let cancelled = false;
    const calculateEstimate = async () => {
      setIsEstimating(true);
      setEstimateError(null);
      try {
        const params = new URLSearchParams({
          targetAudience,
          channel,
        });
        if (targetAudience === 'CITY' && targetCity.trim()) {
          params.set('targetCity', targetCity.trim());
        }
        const res = await apiClient.get<EstimateAudienceResponse>(
          `/api/v1/admin/notifications/broadcasts/estimate?${params.toString()}`,
        );
        if (!cancelled) {
          setEstimate(res);
        }
      } catch (err) {
        if (!cancelled) {
          setEstimate(null);
          setEstimateError(parseAdminApiError(err, 'Unable to estimate audience size.').detail);
        }
      } finally {
        if (!cancelled) {
          setIsEstimating(false);
        }
      }
    };
    calculateEstimate();
    return () => {
      cancelled = true;
    };
  }, [isComposerOpen, targetAudience, targetCity, channel]);

  const handleOpenDetail = async (id: string) => {
    setIsDetailLoading(true);
    try {
      const detail = await apiClient.get<BroadcastCampaignDetailResponse>(
        `/api/v1/admin/notifications/broadcasts/${id}`,
      );
      setDetailCampaign(detail);
    } catch (err) {
      setFetchError(parseAdminApiError(err, 'Failed to load campaign delivery breakdown.'));
    } finally {
      setIsDetailLoading(false);
    }
  };

  const handleSendCampaign = async () => {
    if (title.trim().length < 3 || body.trim().length < 5) {
      setErrorMsg('Title (min 3 chars) and message body (min 5 chars) are required.');
      return;
    }
    if (targetAudience === 'CITY' && targetCity.trim().length < 2) {
      setErrorMsg('Target city is required when targeting by city.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await apiClient.post('/api/v1/admin/notifications/broadcasts', {
        title: title.trim(),
        message: body.trim(),
        body: body.trim(),
        targetType: targetAudience,
        targetAudience,
        ...(targetAudience === 'CITY' ? { targetCity: targetCity.trim() } : {}),
        ...(deepLink.trim() ? { deepLink: deepLink.trim() } : {}),
        channel,
        channels: channel === 'BOTH' ? ['PUSH', 'IN_APP'] : [channel],
      });

      setIsComposerOpen(false);
      setTitle('');
      setBody('');
      setDeepLink('');
      setTargetCity('');
      await fetchCampaigns();
    } catch (err: unknown) {
      setErrorMsg(parseAdminApiError(err, 'Failed to dispatch notification campaign.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: Column<NotificationCampaignResponse>[] = [
    {
      key: 'title',
      header: 'Campaign Title & Message',
      render: (row) => (
        <div className="flex flex-col max-w-md">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#14110F]">{row.title}</span>
            <AdminBadge variant={statusBadgeVariant(row.status)} size="sm">
              {row.status}
            </AdminBadge>
          </div>
          <span className="text-xs text-[#6F675E] line-clamp-1">{row.message}</span>
          {row.deepLink && (
            <span className="text-[11px] font-mono-code text-[#8A7D6D] mt-0.5">
              → {row.deepLink}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'channel',
      header: 'Channels & Target',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {row.channels.map((ch) => (
            <AdminBadge key={ch} variant="neutral" size="sm">
              {ch}
            </AdminBadge>
          ))}
          <AdminBadge variant="purple" size="sm">
            {row.targetType}
            {row.targetCity ? `: ${row.targetCity}` : ''}
          </AdminBadge>
        </div>
      ),
    },
    {
      key: 'metrics',
      header: 'Delivery Metrics',
      render: (row) => {
        const delivered = row.deliveredCount ?? row.sentCount;
        const pct =
          row.deliveryRate ??
          (row.estimatedRecipients > 0
            ? Math.min(100, Math.round((delivered / row.estimatedRecipients) * 100))
            : 0);
        return (
          <div className="flex flex-col">
            <span className="text-xs font-mono-code font-bold text-[#14110F]">
              {delivered.toLocaleString()} / {row.estimatedRecipients.toLocaleString()}
              <span className="text-[#2E9E6B] ml-1">({pct}%)</span>
            </span>
            {row.failedCount > 0 && (
              <span className="text-[11px] text-[#D8483C] font-mono-code">
                {row.failedCount.toLocaleString()} failed
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'createdAt',
      header: 'Dispatched At',
      render: (row) => (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#6F675E]">
            {new Date(row.dispatchedAt || row.createdAt).toLocaleString()}
          </span>
          <AdminButton
            variant="outline"
            size="sm"
            onClick={() => handleOpenDetail(row.id)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            Inspect
          </AdminButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 font-sans-body">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
            Broadcast Notification Campaigns
          </h1>
          <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
            Dispatch announcements, product updates, and alerts via FCM push and in-app
            notifications.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <PermissionGate permission="settings.manage">
            <AdminButton
              variant="primary"
              size="sm"
              onClick={() => {
                setIsComposerOpen(true);
                setErrorMsg(null);
              }}
              icon={<Send className="w-3.5 h-3.5" />}
            >
              Compose Broadcast
            </AdminButton>
          </PermissionGate>

          <AdminButton
            variant="outline"
            size="sm"
            onClick={fetchCampaigns}
            loading={isLoading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </AdminButton>
        </div>
      </div>

      {fetchError && <AdminErrorBanner error={fetchError} onRetry={fetchCampaigns} />}
      <AdminTable columns={columns} data={campaigns} isLoading={isLoading} />

      {/* Composer Modal */}
      <AdminModal
        isOpen={isComposerOpen}
        onClose={() => setIsComposerOpen(false)}
        title="Broadcast Notification Composer"
        subtitle="Queues chunked push + in-app delivery across active CreatorPeep members"
        maxWidth="lg"
        footer={
          <>
            <AdminButton variant="outline" size="sm" onClick={() => setIsComposerOpen(false)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant="primary"
              size="sm"
              loading={isSubmitting}
              onClick={handleSendCampaign}
              icon={<Send className="w-3.5 h-3.5" />}
            >
              Dispatch Broadcast
            </AdminButton>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            {errorMsg && (
              <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
                {errorMsg}
              </div>
            )}

            <AdminInput
              label="Notification Title"
              placeholder="e.g. Platform Maintenance Notice..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />

            <div>
              <label className="text-xs font-bold text-[#14110F] block mb-1.5">
                Message Body <span className="text-[#D8483C]">*</span>
              </label>
              <textarea
                className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Concise message for mobile lock screen & bell..."
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <AdminSelect
                label="Delivery Channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as ChannelKey)}
                options={[
                  { value: 'BOTH', label: 'Push + In-App Bell (Both)' },
                  { value: 'PUSH', label: 'Push Notification Only' },
                  { value: 'IN_APP', label: 'In-App Bell Only' },
                ]}
              />

              <AdminSelect
                label="Target Audience"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value as BroadcastTargetAudience)}
                options={[
                  { value: 'ALL_USERS', label: 'All Users' },
                  { value: 'CREATORS', label: 'Creators Only' },
                  { value: 'BRANDS', label: 'Brand Sponsors' },
                  { value: 'VERIFIED_ONLY', label: 'Verified Only' },
                  { value: 'CITY', label: 'Specific City' },
                ]}
              />
            </div>

            {targetAudience === 'CITY' && (
              <AdminInput
                label="Target City"
                placeholder="e.g. Mumbai"
                value={targetCity}
                onChange={(e) => setTargetCity(e.target.value)}
                required
              />
            )}

            <AdminInput
              label="Optional Deep Link"
              placeholder="e.g. /assignments or /community"
              value={deepLink}
              onChange={(e) => setDeepLink(e.target.value)}
            />

            <div className="p-3 rounded-xl bg-[#FAF6EF] border border-[#E7E0D5] flex items-center justify-between text-xs">
              <span className="text-[#6F675E] font-medium">Estimated Audience:</span>
              <strong className="text-[#14110F] font-mono-code font-bold text-right">
                {isEstimating
                  ? 'Calculating...'
                  : estimateError
                    ? 'Estimate unavailable'
                    : estimate !== null
                      ? `${estimate.userCount.toLocaleString()} users · ${estimate.deviceCount.toLocaleString()} devices`
                      : '—'}
              </strong>
            </div>
          </div>

          {/* Mobile Preview */}
          <div className="flex flex-col items-center justify-center p-4 bg-[#FAF6EF] rounded-2xl border border-[#E7E0D5]">
            <span className="text-[10px] font-bold text-[#6F675E] uppercase tracking-wider mb-3">
              Mobile Lock Screen Preview
            </span>
            <div className="w-full max-w-[260px] bg-white rounded-2xl p-3.5 border border-[#E7E0D5] shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-5 h-5 rounded-md bg-[#14110F] text-[#FFD64A] text-[9px] font-black flex items-center justify-center">
                  CP
                </div>
                <span className="text-[10px] font-bold text-[#14110F]">CreatorPeep</span>
                <span className="text-[9px] text-[#A39A8F] ml-auto">Now</span>
              </div>
              <h5 className="text-xs font-bold text-[#14110F] leading-tight">
                {title || 'Campaign Title'}
              </h5>
              <p className="text-[11px] text-[#6F675E] mt-1 leading-snug line-clamp-3">
                {body || 'Your message will appear here on user mobile devices and in-app bell.'}
              </p>
            </div>
          </div>
        </div>
      </AdminModal>

      {/* Campaign Delivery Detail Modal */}
      <AdminModal
        isOpen={Boolean(detailCampaign) || isDetailLoading}
        onClose={() => setDetailCampaign(null)}
        title={detailCampaign?.title || 'Broadcast Delivery Details'}
        subtitle={
          detailCampaign
            ? `Audience: ${detailCampaign.targetType}${detailCampaign.targetCity ? ` (${detailCampaign.targetCity})` : ''}`
            : 'Loading delivery breakdown...'
        }
        maxWidth="md"
        footer={
          <AdminButton variant="outline" size="sm" onClick={() => setDetailCampaign(null)}>
            Close
          </AdminButton>
        }
      >
        {isDetailLoading || !detailCampaign ? (
          <div className="py-6 text-center text-sm text-[#6F675E]">Loading metrics...</div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-[#FAF6EF] border border-[#E7E0D5]">
                <div className="flex items-center justify-center gap-1 text-[11px] text-[#6F675E]">
                  <Clock className="w-3.5 h-3.5" /> Targeted
                </div>
                <div className="text-lg font-extrabold font-mono-code text-[#14110F] mt-1">
                  {detailCampaign.estimatedRecipients.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#E8F8F0] border border-[#BCE5CE]">
                <div className="flex items-center justify-center gap-1 text-[11px] text-[#1D744C]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Delivered
                </div>
                <div className="text-lg font-extrabold font-mono-code text-[#1D744C] mt-1">
                  {(detailCampaign.deliveredCount ?? detailCampaign.sentCount).toLocaleString()} (
                  {detailCampaign.deliveryRate ?? 0}%)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#FBE9E7] border border-[#F5C6CB]">
                <div className="flex items-center justify-center gap-1 text-[11px] text-[#D8483C]">
                  <AlertTriangle className="w-3.5 h-3.5" /> Failed
                </div>
                <div className="text-lg font-extrabold font-mono-code text-[#D8483C] mt-1">
                  {detailCampaign.failedCount.toLocaleString()}
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-[#14110F] uppercase tracking-wider mb-2">
                Failure Breakdown
              </h4>
              {detailCampaign.failureBreakdown.length === 0 ? (
                <div className="p-3 rounded-xl bg-[#FAF6EF] text-xs text-[#6F675E]">
                  No delivery errors recorded for this campaign.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {detailCampaign.failureBreakdown.map((item) => (
                    <div
                      key={item.errorCode}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E7E0D5] text-xs"
                    >
                      <span className="font-mono-code text-[#14110F]">{item.errorCode}</span>
                      <AdminBadge variant="danger" size="sm">
                        {item.count.toLocaleString()}
                      </AdminBadge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}

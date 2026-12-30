'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Loader2, Moon, Save } from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { notificationsClient, type NotificationSettings } from '../../lib/notifications-client';
import { useFirebaseNotifications } from '../../hooks/useFirebaseNotifications';
import { AuthButton } from '../auth/AuthButton';

function minutesToTimeString(minutes: number | null | undefined, fallback: string): string {
  if (minutes === null || minutes === undefined || minutes < 0 || minutes >= 1440) {
    return fallback;
  }
  const hrs = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mins = String(minutes % 60).padStart(2, '0');
  return `${hrs}:${mins}`;
}

function timeStringToMinutes(value: string): number | null {
  const parts = value.split(':');
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <label className="flex items-start justify-between gap-4 py-2.5 border-b border-[#F3EDE3] last:border-b-0 cursor-pointer">
      <div className="min-w-0">
        <div className="text-[13px] font-bold text-[#14110F]">{label}</div>
        <div className="text-[11.5px] text-[#6F675E]">{description}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 accent-[#14110F] rounded cursor-pointer shrink-0"
      />
    </label>
  );
}

export function NotificationPreferencesPanel() {
  const { user, accessToken } = useAuth();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { isConfigured, permission, registering, pushError, enableBrowserPush } =
    useFirebaseNotifications({
      userId: user?.id,
      accessToken,
    });

  const loadSettings = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await notificationsClient.getSettings(accessToken);
      setSettings(data);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load notification preferences.',
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    if (!settings || !accessToken) return;
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const updated = await notificationsClient.updateSettings(
        {
          pushEnabled: settings.pushEnabled,
          followsEnabled: settings.followsEnabled,
          chatsEnabled: settings.chatsEnabled,
          communityEnabled: settings.communityEnabled,
          collabsEnabled: settings.collabsEnabled,
          quietHoursEnabled: settings.quietHoursEnabled,
          quietHoursStart: settings.quietHoursStart,
          quietHoursEnd: settings.quietHoursEnd,
          timezone: settings.timezone,
        },
        accessToken,
      );
      setSettings(updated);
      setStatusMessage('Notification preferences saved.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save notification preferences.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-[20px] border border-[#E7E0D5] bg-white p-5 flex items-center gap-2.5 text-[12.5px] font-semibold text-[#6F675E]">
        <Loader2 className="w-4 h-4 animate-spin text-[#FFD64A]" />
        Loading notification preferences…
      </div>
    );
  }

  if (!settings) {
    return null;
  }

  return (
    <section
      aria-label="Notification Preferences"
      className="rounded-[20px] border border-[#E7E0D5] bg-white p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#EFE8DC] pb-4">
        <div>
          <h2 className="text-[16px] font-extrabold text-[#14110F] flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#C98A16]" aria-hidden="true" />
            Push & Alert Preferences
          </h2>
          <p className="text-[12px] text-[#6F675E] mt-0.5">
            Control real-time browser notifications, categories, and overnight quiet hours.
          </p>
        </div>

        {isConfigured ? (
          <div className="flex items-center gap-2">
            {permission === 'granted' ? (
              <span className="inline-flex items-center rounded-full bg-[#EAF7F0] border border-[#BFE6D1] px-3 py-1 text-[11px] font-bold text-[#21784F]">
                Browser Push Active
              </span>
            ) : permission === 'denied' ? (
              <span className="inline-flex items-center rounded-full bg-[#FDF0EE] border border-[#F6C4C0] px-3 py-1 text-[11px] font-bold text-[#D8483C]">
                Browser Blocked
              </span>
            ) : (
              <AuthButton
                variant="primary"
                size="sm"
                disabled={registering}
                onClick={() => void enableBrowserPush()}
              >
                {registering ? 'Enabling…' : 'Enable Browser Push'}
              </AuthButton>
            )}
          </div>
        ) : (
          <span className="text-[11px] font-mono text-[#8E8479]">
            Web Push requires NEXT_PUBLIC_FIREBASE_*
          </span>
        )}
      </div>

      {pushError ? (
        <div className="rounded-[12px] border border-[#F6C4C0] bg-[#FDF0EE] px-3.5 py-2 text-[12px] font-semibold text-[#D8483C]">
          {pushError}
        </div>
      ) : null}

      {statusMessage ? (
        <div className="rounded-[12px] border border-[#BFE6D1] bg-[#EAF7F0] px-3.5 py-2 text-[12px] font-semibold text-[#21784F]">
          {statusMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-[12px] border border-[#F6C4C0] bg-[#FDF0EE] px-3.5 py-2 text-[12px] font-semibold text-[#D8483C]">
          {errorMessage}
        </div>
      ) : null}

      <div>
        <ToggleRow
          label="Master Push Delivery"
          description="Allow push notifications across registered devices."
          checked={settings.pushEnabled}
          onChange={(pushEnabled) => setSettings({ ...settings, pushEnabled })}
        />
        <ToggleRow
          label="New Followers"
          description="Batched alerts when creators or brands follow your profile."
          checked={settings.followsEnabled}
          onChange={(followsEnabled) => setSettings({ ...settings, followsEnabled })}
        />
        <ToggleRow
          label="Messages & Mentions"
          description="Direct messages, chat requests, and @mentions."
          checked={settings.chatsEnabled}
          onChange={(chatsEnabled) => setSettings({ ...settings, chatsEnabled })}
        />
        <ToggleRow
          label="Community Activity"
          description="Applause, comments, replies, and new community posts."
          checked={settings.communityEnabled}
          onChange={(communityEnabled) => setSettings({ ...settings, communityEnabled })}
        />
        <ToggleRow
          label="Collaborations & Briefs"
          description="Direct collab requests, acceptances, and brief matches."
          checked={settings.collabsEnabled}
          onChange={(collabsEnabled) => setSettings({ ...settings, collabsEnabled })}
        />
      </div>

      <div className="rounded-[14px] border border-[#EFE8DC] bg-[#FAF6EF] p-4 space-y-3">
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <div className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-[#6F675E]" aria-hidden="true" />
            <div>
              <div className="text-[13px] font-bold text-[#14110F]">Quiet Hours</div>
              <div className="text-[11.5px] text-[#6F675E]">
                Pause non-critical push alerts overnight while preserving in-app inbox updates.
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.quietHoursEnabled}
            onChange={(e) =>
              setSettings({
                ...settings,
                quietHoursEnabled: e.target.checked,
                quietHoursStart: settings.quietHoursStart ?? 1320,
                quietHoursEnd: settings.quietHoursEnd ?? 420,
              })
            }
            className="h-4 w-4 accent-[#14110F] rounded cursor-pointer"
          />
        </label>

        {settings.quietHoursEnabled ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <label className="block text-[11.5px] font-bold text-[#6F675E]">
              Start time
              <input
                type="time"
                value={minutesToTimeString(settings.quietHoursStart, '22:00')}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    quietHoursStart: timeStringToMinutes(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-[10px] border border-[#E7E0D5] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#14110F]"
              />
            </label>
            <label className="block text-[11.5px] font-bold text-[#6F675E]">
              End time
              <input
                type="time"
                value={minutesToTimeString(settings.quietHoursEnd, '07:00')}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    quietHoursEnd: timeStringToMinutes(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-[10px] border border-[#E7E0D5] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#14110F]"
              />
            </label>
            <label className="block text-[11.5px] font-bold text-[#6F675E]">
              Timezone
              <input
                type="text"
                value={settings.timezone}
                onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                placeholder="Asia/Kolkata"
                className="mt-1 w-full rounded-[10px] border border-[#E7E0D5] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#14110F]"
              />
            </label>
          </div>
        ) : null}
      </div>

      <div className="flex justify-end">
        <AuthButton variant="primary" size="sm" disabled={saving} onClick={() => void handleSave()}>
          <Save className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
          {saving ? 'Saving…' : 'Save Preferences'}
        </AuthButton>
      </div>
    </section>
  );
}

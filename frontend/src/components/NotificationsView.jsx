import React from 'react';
import { ArrowLeft, Download, Trash2 } from 'lucide-react';
import { formatNotificationTimestamp } from '../utils/formatters.js';

function getNotificationStyle(alert) {
  const status = String(alert?.status || '').toUpperCase();
  const msg = String(alert?.message || '').toUpperCase();

  if (status.includes('WET') || alert?.severity === 'critical' || status === 'ALERT' || status === 'ALERT ACTIVE') {
    return {
      borderColor: 'border-l-red-500',
      badgeText: 'WET',
      badgeClass: 'border-red-500/40 bg-red-500/15 text-red-400',
      textClass: 'text-red-200',
    };
  }
  if (status.includes('DAMP') || alert?.severity === 'warning' || status === 'MODERATE') {
    return {
      borderColor: 'border-l-yellow-400',
      badgeText: 'DAMP',
      badgeClass: 'border-yellow-400/40 bg-yellow-400/15 text-yellow-300',
      textClass: 'text-yellow-100',
    };
  }
  if (status.includes('DRY') || msg.includes('RETURNED WITHIN SAFE')) {
    return {
      borderColor: 'border-l-white',
      badgeText: 'DRY',
      badgeClass: 'border-white/30 bg-white/10 text-white',
      textClass: 'text-white',
    };
  }
  return {
    borderColor: 'border-l-[#8BAE66]',
    badgeText: null,
    badgeClass: '',
    textClass: 'text-gray-100',
  };
}

export default function NotificationsView({
  alerts,
  onBack,
  onClearAll,
  onExportCsv,
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8BAE66] transition hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </button>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Notifications
        </h1>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F392D] bg-[#222921] px-3.5 py-2 text-xs font-medium text-gray-200 transition hover:border-[#8BAE66]/60 hover:text-white"
          >
            <Download className="h-3.5 w-3.5 text-[#8BAE66]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onClearAll}
            disabled={alerts.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F392D] bg-[#222921] px-3.5 py-2 text-xs font-medium text-gray-200 transition hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All
          </button>
        </div>
      </div>

      <div className="mt-8 space-y-5">
        {alerts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2F392D] bg-[#222921] p-10 text-center text-sm text-gray-400">
            No notifications logged yet. Connect the USB sensor or run a simulator test from the Dashboard.
          </div>
        ) : (
          alerts.map((alert) => {
            const style = getNotificationStyle(alert);

            return (
              <div key={alert.id}>
                <p className="mb-1.5 text-xs text-gray-400">
                  {formatNotificationTimestamp(alert.createdAt)}
                </p>
                <div
                  className={`flex items-center justify-between gap-3 rounded-xl border border-[#2F392D] border-l-4 ${style.borderColor} bg-[#222921] px-5 py-4 text-sm ${style.textClass}`}
                >
                  <span>{alert.message}</span>
                  {style.badgeText && (
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${style.badgeClass}`}
                    >
                      {style.badgeText}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

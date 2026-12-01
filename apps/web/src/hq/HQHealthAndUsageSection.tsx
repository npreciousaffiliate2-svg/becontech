import React, { useState } from 'react';
import { Card, Badge, Table } from '@campusone/ui';
import { Activity, Plug, CheckCircle2, XCircle } from 'lucide-react';
import type { HQSchool, HQIntegrationEvent } from './hqApi.ts';

interface HQHealthAndUsageSectionProps {
  schools: HQSchool[];
  integrationEvents: HQIntegrationEvent[];
}

export const HQHealthAndUsageSection: React.FC<HQHealthAndUsageSectionProps> = ({
  schools,
  integrationEvents,
}) => {
  const [tab, setTab] = useState<'integrations' | 'usage'>('integrations');

  const statusPill = (ok?: boolean) =>
    ok ? (
      <Badge variant="success" size="sm">
        <CheckCircle2 size={11} className="inline mr-1" />
        Active
      </Badge>
    ) : (
      <Badge variant="neutral" size="sm">
        <XCircle size={11} className="inline mr-1" />
        Off
      </Badge>
    );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 border-b border-slate-200">
        {(
          [
            { id: 'integrations', label: 'Integrations & Webhook Health', icon: Plug },
            { id: 'usage', label: 'Quotas & Usage Metering', icon: Activity },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              tab === t.id
                ? 'border-[#0F7640] text-[#0F7640]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <t.icon size={13} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {tab === 'integrations' && (
        <div className="space-y-6">
          <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
              <h3 className="text-xs font-bold text-slate-800">Per-School Integration Readiness</h3>
            </div>
            <Table
              data={schools}
              keyExtractor={(s) => s.college_id}
              columns={[
                {
                  key: 'institution_name',
                  header: 'Institution',
                  render: (s) => <span className="font-semibold text-slate-900">{s.institution_name}</span>,
                },
                {
                  key: 'paystack',
                  header: 'Paystack',
                  render: (s) => statusPill(s.integrations_status?.paystack),
                },
                {
                  key: 'useoneid',
                  header: 'UseOneID KYC',
                  render: (s) => statusPill(s.integrations_status?.useoneid),
                },
                {
                  key: 'email',
                  header: 'Email (Resend)',
                  render: (s) => statusPill(s.integrations_status?.email),
                },
                {
                  key: 'sms',
                  header: 'SMS (Termii)',
                  render: (s) => statusPill(s.integrations_status?.sms),
                },
              ]}
            />
          </Card>

          <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
              <h3 className="text-xs font-bold text-slate-800">
                Recent Webhook &amp; Dispatch Events ({integrationEvents.length})
              </h3>
            </div>
            <Table
              data={integrationEvents}
              keyExtractor={(e) => e.id}
              columns={[
                {
                  key: 'created_at',
                  header: 'Timestamp',
                  render: (e) => <span className="text-xs text-slate-500">{e.created_at.replace('T', ' ').slice(0, 16)}</span>,
                },
                {
                  key: 'college_id',
                  header: 'School',
                  render: (e) => {
                    const sc = schools.find((s) => s.college_id === e.college_id);
                    return <span className="font-medium text-slate-800">{sc?.institution_name || e.college_id}</span>;
                  },
                },
                {
                  key: 'gateway_type',
                  header: 'Gateway',
                  render: (e) => <Badge variant="neutral" size="sm">{e.gateway_type}</Badge>,
                },
                {
                  key: 'event_type',
                  header: 'Event',
                  render: (e) => <span className="text-xs text-slate-700">{e.event_type}</span>,
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (e) => (
                    <Badge variant={e.status === 'SUCCESS' ? 'success' : 'danger'} size="sm">
                      {e.status}
                    </Badge>
                  ),
                },
                {
                  key: 'recipient_or_ref',
                  header: 'Reference / Error',
                  render: (e) => (
                    <span className="text-xs text-slate-500">
                      {e.error_message || e.recipient_or_ref || '—'}
                    </span>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      )}

      {tab === 'usage' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={schools}
            keyExtractor={(s) => s.college_id}
            columns={[
              {
                key: 'institution_name',
                header: 'Institution',
                render: (s) => <span className="font-semibold text-slate-900">{s.institution_name}</span>,
              },
              {
                key: 'quota',
                header: 'Student Quota Usage',
                render: (s) => {
                  const max = Math.max(1, Number(s.max_students || 500));
                  const pct = Math.min(100, Math.round((s.student_count / max) * 100));
                  return (
                    <div className="w-44 space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold text-slate-800">
                          {s.student_count} / {max.toLocaleString()}
                        </span>
                        <span className="text-slate-500">{pct}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-[4px] overflow-hidden">
                        <div
                          className={`h-full ${pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-[#0F7640]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                },
              },
              {
                key: 'user_count',
                header: 'Active Logins',
                render: (s) => <span className="font-medium text-slate-800">{s.user_count}</span>,
              },
              {
                key: 'receipt_count',
                header: 'Receipts Issued',
                render: (s) => <span className="text-slate-700">{s.receipt_count ?? 0}</span>,
              },
              {
                key: 'records_count',
                header: 'Data Collections',
                render: (s) => <span className="text-slate-700">{s.records_count ?? 0}</span>,
              },
              {
                key: 'health',
                header: 'Health',
                render: (s) => (
                  <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                    {s.is_active !== false ? 'Healthy' : 'Paused'}
                  </Badge>
                ),
              },
            ]}
          />
        </Card>
      )}
    </div>
  );
};

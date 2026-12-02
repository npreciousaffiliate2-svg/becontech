import React, { useMemo, useState } from 'react';
import { Card, Badge, Select, Table, Tabs } from '@campusone/ui';
import {
  Activity,
  Plug,
  CheckCircle2,
  XCircle,
  LayoutGrid,
  List,
  Search,
  ShieldCheck,
  Gauge,
} from 'lucide-react';
import type { HQSchool, HQIntegrationEvent } from './hqApi.ts';
import { formatSubdomain } from './hqDomain.ts';

interface HQHealthAndUsageSectionProps {
  schools: HQSchool[];
  integrationEvents: HQIntegrationEvent[];
}

export const HQHealthAndUsageSection: React.FC<HQHealthAndUsageSectionProps> = ({
  schools,
  integrationEvents,
}) => {
  const [tab, setTab] = useState<'integrations' | 'usage'>('integrations');

  // Integrations Readiness view & filters
  const [readinessView, setReadinessView] = useState<'table' | 'cards'>('table');
  const [readinessSearch, setReadinessSearch] = useState('');
  const [paystackFilter, setPaystackFilter] = useState('ALL');
  const [useoneidFilter, setUseoneidFilter] = useState('ALL');
  const [messagingFilter, setMessagingFilter] = useState('ALL');

  // Webhook / Dispatch events filters
  const [eventSearch, setEventSearch] = useState('');
  const [eventGatewayFilter, setEventGatewayFilter] = useState('ALL');
  const [eventStatusFilter, setEventStatusFilter] = useState('ALL');
  const [eventSchoolFilter, setEventSchoolFilter] = useState('ALL');

  // Quotas & Usage view & filters
  const [usageView, setUsageView] = useState<'table' | 'cards'>('table');
  const [usageSearch, setUsageSearch] = useState('');
  const [quotaBandFilter, setQuotaBandFilter] = useState('ALL');
  const [usageStatusFilter, setUsageStatusFilter] = useState('ALL');

  const kpis = useMemo(() => {
    const paystackLive = schools.filter((s) => s.integrations_status?.paystack).length;
    const useoneidLive = schools.filter((s) => s.integrations_status?.useoneid).length;
    const successEvents = integrationEvents.filter((e) => e.status === 'SUCCESS').length;
    const failedEvents = integrationEvents.length - successEvents;
    const peakPct = schools.reduce((maxPct, s) => {
      const cap = Math.max(1, Number(s.max_students || 500));
      const pct = Math.min(100, Math.round((s.student_count / cap) * 100));
      return Math.max(maxPct, pct);
    }, 0);
    return { paystackLive, useoneidLive, successEvents, failedEvents, peakPct };
  }, [schools, integrationEvents]);

  const filteredReadiness = useMemo(() => {
    const q = readinessSearch.trim().toLowerCase();
    return schools.filter((s) => {
      const st = s.integrations_status;
      if (paystackFilter === 'ACTIVE' && !st?.paystack) return false;
      if (paystackFilter === 'OFF' && st?.paystack) return false;
      if (useoneidFilter === 'ACTIVE' && !st?.useoneid) return false;
      if (useoneidFilter === 'OFF' && st?.useoneid) return false;
      if (messagingFilter === 'ANY_ACTIVE' && !(st?.email || st?.sms)) return false;
      if (messagingFilter === 'NONE' && (st?.email || st?.sms)) return false;
      if (!q) return true;
      return (
        s.institution_name.toLowerCase().includes(q) ||
        (s.subdomain || '').toLowerCase().includes(q)
      );
    });
  }, [schools, readinessSearch, paystackFilter, useoneidFilter, messagingFilter]);

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return integrationEvents.filter((e) => {
      if (eventGatewayFilter !== 'ALL' && e.gateway_type !== eventGatewayFilter) return false;
      if (eventStatusFilter !== 'ALL' && e.status !== eventStatusFilter) return false;
      if (eventSchoolFilter !== 'ALL' && e.college_id !== eventSchoolFilter) return false;
      if (!q) return true;
      return (
        (e.event_type || '').toLowerCase().includes(q) ||
        (e.gateway_type || '').toLowerCase().includes(q) ||
        (e.recipient_or_ref || '').toLowerCase().includes(q) ||
        (e.error_message || '').toLowerCase().includes(q)
      );
    });
  }, [integrationEvents, eventSearch, eventGatewayFilter, eventStatusFilter, eventSchoolFilter]);

  const filteredUsage = useMemo(() => {
    const q = usageSearch.trim().toLowerCase();
    return schools.filter((s) => {
      const max = Math.max(1, Number(s.max_students || 500));
      const pct = Math.min(100, Math.round((s.student_count / max) * 100));
      if (quotaBandFilter === 'HEALTHY' && pct >= 70) return false;
      if (quotaBandFilter === 'NEAR_LIMIT' && (pct < 70 || pct >= 90)) return false;
      if (quotaBandFilter === 'CRITICAL' && pct < 90) return false;
      if (usageStatusFilter === 'ACTIVE' && s.is_active === false) return false;
      if (usageStatusFilter === 'PAUSED' && s.is_active !== false) return false;
      if (!q) return true;
      return (
        s.institution_name.toLowerCase().includes(q) ||
        (s.subdomain || '').toLowerCase().includes(q)
      );
    });
  }, [schools, usageSearch, quotaBandFilter, usageStatusFilter]);

  const schoolOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Institutions' },
      ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
    ],
    [schools]
  );

  const gatewayOptions = useMemo(() => {
    const list = Array.from(new Set(integrationEvents.map((e) => e.gateway_type).filter(Boolean))).sort();
    return [
      { value: 'ALL', label: 'All Gateways' },
      ...list.map((g) => ({ value: g, label: g })),
    ];
  }, [integrationEvents]);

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
      {/* Live KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Paystack Connected
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {kpis.paystackLive} <span className="text-sm font-semibold text-slate-400">/ {schools.length}</span>
              </p>
              <p className="text-[11px] text-emerald-700 font-medium mt-1">Live fee payment gateways</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center">
              <Plug size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                UseOneID KYC Live
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {kpis.useoneidLive} <span className="text-sm font-semibold text-slate-400">/ {schools.length}</span>
              </p>
              <p className="text-[11px] text-blue-700 font-medium mt-1">1-click student verification</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-blue-50 text-blue-700 flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Webhook &amp; Dispatch Logs
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{integrationEvents.length}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                {kpis.successEvents} succeeded &bull; {kpis.failedEvents} failed
              </p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-slate-100 text-slate-700 flex items-center justify-center">
              <Activity size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Peak Student Quota
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.peakPct}%</p>
              <p className="text-[11px] text-slate-500 mt-1">Highest tenant capacity used</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-amber-50 text-amber-600 flex items-center justify-center">
              <Gauge size={18} />
            </div>
          </div>
        </Card>
      </div>

      {/* Segmented Toggle Tabs + View Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'integrations', label: 'Integrations & Webhook Health' },
            { id: 'usage', label: 'Quotas & Usage Metering' },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as 'integrations' | 'usage')}
        />

        <div className="inline-flex items-center p-1 bg-slate-100 rounded-[4px] border border-slate-200 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => (tab === 'integrations' ? setReadinessView('table') : setUsageView('table'))}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
              (tab === 'integrations' ? readinessView : usageView) === 'table'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <List size={13} />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() => (tab === 'integrations' ? setReadinessView('cards') : setUsageView('cards'))}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
              (tab === 'integrations' ? readinessView : usageView) === 'cards'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LayoutGrid size={13} />
            <span>Cards</span>
          </button>
        </div>
      </div>

      {/* ─── TAB 1: INTEGRATIONS & WEBHOOK HEALTH ─── */}
      {tab === 'integrations' && (
        <div className="space-y-6">
          {readinessView === 'table' ? (
            <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                <h3 className="text-xs font-bold text-slate-800">
                  Per-School Integration Readiness ({filteredReadiness.length})
                </h3>
              </div>
              <Table
                data={filteredReadiness}
                keyExtractor={(s) => s.college_id}
                searchValue={readinessSearch}
                onSearchChange={setReadinessSearch}
                searchPlaceholder="Search institution..."
                toolbarFilters={
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-40">
                      <Select
                        value={paystackFilter}
                        onChange={setPaystackFilter}
                        options={[
                          { value: 'ALL', label: 'Paystack: All' },
                          { value: 'ACTIVE', label: 'Paystack: Active' },
                          { value: 'OFF', label: 'Paystack: Off' },
                        ]}
                      />
                    </div>
                    <div className="w-40">
                      <Select
                        value={useoneidFilter}
                        onChange={setUseoneidFilter}
                        options={[
                          { value: 'ALL', label: 'UseOneID: All' },
                          { value: 'ACTIVE', label: 'UseOneID: Active' },
                          { value: 'OFF', label: 'UseOneID: Off' },
                        ]}
                      />
                    </div>
                    <div className="w-44">
                      <Select
                        value={messagingFilter}
                        onChange={setMessagingFilter}
                        options={[
                          { value: 'ALL', label: 'Email / SMS: All' },
                          { value: 'ANY_ACTIVE', label: 'Messaging Configured' },
                          { value: 'NONE', label: 'No Messaging Yet' },
                        ]}
                      />
                    </div>
                  </div>
                }
                columns={[
                  {
                    key: 'institution_name',
                    header: 'Institution',
                    render: (s) => (
                      <div>
                        <span className="font-semibold text-slate-900 block">{s.institution_name}</span>
                        <span className="text-[11px] text-slate-400">{formatSubdomain(s.subdomain)}</span>
                      </div>
                    ),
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
          ) : (
            <div className="space-y-4">
              <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-full sm:w-40">
                      <Select
                        value={paystackFilter}
                        onChange={setPaystackFilter}
                        options={[
                          { value: 'ALL', label: 'Paystack: All' },
                          { value: 'ACTIVE', label: 'Paystack: Active' },
                          { value: 'OFF', label: 'Paystack: Off' },
                        ]}
                      />
                    </div>
                    <div className="w-full sm:w-40">
                      <Select
                        value={useoneidFilter}
                        onChange={setUseoneidFilter}
                        options={[
                          { value: 'ALL', label: 'UseOneID: All' },
                          { value: 'ACTIVE', label: 'UseOneID: Active' },
                          { value: 'OFF', label: 'UseOneID: Off' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={readinessSearch}
                      onChange={(e) => setReadinessSearch(e.target.value)}
                      placeholder="Search institution..."
                      className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                    />
                  </div>
                </div>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredReadiness.map((s) => {
                  const st = s.integrations_status;
                  const activeCount = [st?.paystack, st?.useoneid, st?.email, st?.sms].filter(Boolean).length;
                  return (
                    <Card key={s.college_id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 truncate">{s.institution_name}</h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">{activeCount} of 4 integrations active</p>
                          </div>
                          <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                            {s.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                          <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-700">Paystack</span>
                            {statusPill(st?.paystack)}
                          </div>
                          <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-700">UseOneID</span>
                            {statusPill(st?.useoneid)}
                          </div>
                          <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-700">Email</span>
                            {statusPill(st?.email)}
                          </div>
                          <div className="p-2.5 rounded-[4px] bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-700">SMS</span>
                            {statusPill(st?.sms)}
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* Webhook & Dispatch Events Table with Comprehensive Filters */}
          <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
              <h3 className="text-xs font-bold text-slate-800">
                Recent Webhook &amp; Dispatch Events ({filteredEvents.length})
              </h3>
            </div>
            <Table
              data={filteredEvents}
              keyExtractor={(e) => e.id}
              searchValue={eventSearch}
              onSearchChange={setEventSearch}
              searchPlaceholder="Search event type, reference, error message..."
              toolbarFilters={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-44">
                    <Select value={eventSchoolFilter} onChange={setEventSchoolFilter} options={schoolOptions} />
                  </div>
                  <div className="w-36">
                    <Select value={eventGatewayFilter} onChange={setEventGatewayFilter} options={gatewayOptions} />
                  </div>
                  <div className="w-36">
                    <Select
                      value={eventStatusFilter}
                      onChange={setEventStatusFilter}
                      options={[
                        { value: 'ALL', label: 'All Statuses' },
                        { value: 'SUCCESS', label: 'Succeeded' },
                        { value: 'FAILED', label: 'Failed' },
                      ]}
                    />
                  </div>
                </div>
              }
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

      {/* ─── TAB 2: QUOTAS & USAGE METERING ─── */}
      {tab === 'usage' && (
        <>
          {usageView === 'table' ? (
            <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
              <Table
                data={filteredUsage}
                keyExtractor={(s) => s.college_id}
                searchValue={usageSearch}
                onSearchChange={setUsageSearch}
                searchPlaceholder="Search institution..."
                toolbarFilters={
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-44">
                      <Select
                        value={quotaBandFilter}
                        onChange={setQuotaBandFilter}
                        options={[
                          { value: 'ALL', label: 'All Quota Levels' },
                          { value: 'HEALTHY', label: 'Healthy (< 70%)' },
                          { value: 'NEAR_LIMIT', label: 'Near Limit (70–89%)' },
                          { value: 'CRITICAL', label: 'Critical (90%+)' },
                        ]}
                      />
                    </div>
                    <div className="w-40">
                      <Select
                        value={usageStatusFilter}
                        onChange={setUsageStatusFilter}
                        options={[
                          { value: 'ALL', label: 'All Statuses' },
                          { value: 'ACTIVE', label: 'Active Schools' },
                          { value: 'PAUSED', label: 'Paused Schools' },
                        ]}
                      />
                    </div>
                  </div>
                }
                columns={[
                  {
                    key: 'institution_name',
                    header: 'Institution',
                    render: (s) => (
                      <div>
                        <span className="font-semibold text-slate-900 block">{s.institution_name}</span>
                        <span className="text-[11px] text-slate-400">{formatSubdomain(s.subdomain)}</span>
                      </div>
                    ),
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
          ) : (
            <div className="space-y-4">
              <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-full sm:w-44">
                      <Select
                        value={quotaBandFilter}
                        onChange={setQuotaBandFilter}
                        options={[
                          { value: 'ALL', label: 'All Quota Levels' },
                          { value: 'HEALTHY', label: 'Healthy (< 70%)' },
                          { value: 'NEAR_LIMIT', label: 'Near Limit (70–89%)' },
                          { value: 'CRITICAL', label: 'Critical (90%+)' },
                        ]}
                      />
                    </div>
                    <div className="w-full sm:w-40">
                      <Select
                        value={usageStatusFilter}
                        onChange={setUsageStatusFilter}
                        options={[
                          { value: 'ALL', label: 'All Statuses' },
                          { value: 'ACTIVE', label: 'Active Schools' },
                          { value: 'PAUSED', label: 'Paused Schools' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={usageSearch}
                      onChange={(e) => setUsageSearch(e.target.value)}
                      placeholder="Search institution..."
                      className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                    />
                  </div>
                </div>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredUsage.map((s) => {
                  const max = Math.max(1, Number(s.max_students || 500));
                  const pct = Math.min(100, Math.round((s.student_count / max) * 100));
                  return (
                    <Card key={s.college_id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 truncate">{s.institution_name}</h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">{formatSubdomain(s.subdomain)}</p>
                          </div>
                          <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                            {s.is_active !== false ? 'Healthy' : 'Paused'}
                          </Badge>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-500">Student Quota</span>
                            <span className="font-semibold text-slate-900">
                              {s.student_count} / {max.toLocaleString()} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-100 rounded-[4px] overflow-hidden">
                            <div
                              className={`h-full ${pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-[#0F7640]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
                          <div className="p-2 bg-slate-50 rounded-[4px]">
                            <p className="text-[10px] uppercase font-semibold text-slate-400">Logins</p>
                            <p className="text-sm font-bold text-slate-900 mt-0.5">{s.user_count}</p>
                          </div>
                          <div className="p-2 bg-slate-50 rounded-[4px]">
                            <p className="text-[10px] uppercase font-semibold text-slate-400">Receipts</p>
                            <p className="text-sm font-bold text-slate-900 mt-0.5">{s.receipt_count ?? 0}</p>
                          </div>
                          <div className="p-2 bg-slate-50 rounded-[4px]">
                            <p className="text-[10px] uppercase font-semibold text-slate-400">Records</p>
                            <p className="text-sm font-bold text-slate-900 mt-0.5">{s.records_count ?? 0}</p>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

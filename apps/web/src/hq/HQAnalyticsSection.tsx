import React, { useMemo, useState } from 'react';
import { Badge, Button, Card, DatePicker, Modal, Select, Table, Tabs } from '@campusone/ui';
import { formatNaira, getInstitutionProfile } from '@campusone/contracts';
import {
  Activity,
  CreditCard,
  Download,
  Eye,
  Filter,
  Globe,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { exportToCsv } from '../utils/documentExport.ts';
import type {
  HQAudit,
  HQIntegrationEvent,
  HQInvoice,
  HQSchool,
  HQSnapshot,
  HQTicket,
  HQUser,
} from './hqApi.ts';

interface HQAnalyticsSectionProps {
  snapshot: HQSnapshot;
  onInspectSchool: (school: HQSchool) => void;
  onOpenDrawer: (school: HQSchool) => void;
}

type AnalyticsTab = 'overview' | 'schools' | 'revenue' | 'operations';
type TimeWindow = 'ALL' | '7D' | '30D' | '90D' | 'CUSTOM';
type DrillSubTab = 'invoices' | 'users' | 'tickets' | 'events' | 'audits';

function isWithinDateRange(
  isoDate: string | null | undefined,
  windowKey: TimeWindow,
  customFrom: string,
  customTo: string
): boolean {
  if (windowKey === 'ALL') return true;
  if (!isoDate) return false;
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return false;

  const now = Date.now();
  if (windowKey === '7D') return ts >= now - 7 * 86400_000;
  if (windowKey === '30D') return ts >= now - 30 * 86400_000;
  if (windowKey === '90D') return ts >= now - 90 * 86400_000;

  if (customFrom) {
    const fromTs = new Date(`${customFrom}T00:00:00`).getTime();
    if (Number.isFinite(fromTs) && ts < fromTs) return false;
  }
  if (customTo) {
    const toTs = new Date(`${customTo}T23:59:59.999`).getTime();
    if (Number.isFinite(toTs) && ts > toTs) return false;
  }
  return true;
}

function pct(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export const HQAnalyticsSection: React.FC<HQAnalyticsSectionProps> = ({
  snapshot,
  onInspectSchool,
  onOpenDrawer,
}) => {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');
  const [schoolScope, setSchoolScope] = useState<string>('ALL');
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  // School table sub-filters
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolTypeFilter, setSchoolTypeFilter] = useState('ALL');
  const [schoolStatusFilter, setSchoolStatusFilter] = useState('ALL');

  // Revenue invoice sub-filters
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('ALL');
  const [invoiceSearch, setInvoiceSearch] = useState('');

  // Operations event sub-filters
  const [eventGatewayFilter, setEventGatewayFilter] = useState('ALL');
  const [eventStatusFilter, setEventStatusFilter] = useState('ALL');

  // Granular School Drill-Down Modal
  const [drillSchool, setDrillSchool] = useState<HQSchool | null>(null);
  const [drillTab, setDrillTab] = useState<DrillSubTab>('invoices');

  const schools = snapshot.schools || [];
  const plans = snapshot.plans || [];
  const subscriptions = snapshot.subscriptions || [];
  const allInvoices = snapshot.invoices || [];
  const allUsers = snapshot.users || [];
  const allTickets = snapshot.tickets || [];
  const allAudits = snapshot.audits || [];
  const allEvents = snapshot.integrationEvents || [];
  const allLeads = snapshot.leads || [];

  const planById = useMemo(() => {
    const map = new Map<string, (typeof plans)[number]>();
    plans.forEach((p) => map.set(p.id, p));
    return map;
  }, [plans]);

  const subByCollege = useMemo(() => {
    const map = new Map<string, (typeof subscriptions)[number]>();
    subscriptions.forEach((s) => map.set(s.college_id, s));
    return map;
  }, [subscriptions]);

  const schoolNameMap = useMemo(() => {
    const map = new Map<string, string>();
    schools.forEach((s) => map.set(s.college_id, s.institution_name));
    return map;
  }, [schools]);

  // Scoped datasets (respecting global Institution Scope + Date Window)
  const scopedSchools = useMemo(
    () => (schoolScope === 'ALL' ? schools : schools.filter((s) => s.college_id === schoolScope)),
    [schools, schoolScope]
  );

  const scopedInvoices = useMemo(
    () =>
      allInvoices.filter(
        (inv) =>
          (schoolScope === 'ALL' || inv.college_id === schoolScope) &&
          isWithinDateRange(inv.created_at || inv.due_date, timeWindow, dateFrom, dateTo)
      ),
    [allInvoices, schoolScope, timeWindow, dateFrom, dateTo]
  );

  const scopedUsers = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          (schoolScope === 'ALL' || u.college_id === schoolScope) &&
          isWithinDateRange(u.created_at, timeWindow, dateFrom, dateTo)
      ),
    [allUsers, schoolScope, timeWindow, dateFrom, dateTo]
  );

  const scopedTickets = useMemo(
    () =>
      allTickets.filter(
        (t) =>
          (schoolScope === 'ALL' || (t.college_id || 'bethsaida') === schoolScope) &&
          isWithinDateRange(t.created_at, timeWindow, dateFrom, dateTo)
      ),
    [allTickets, schoolScope, timeWindow, dateFrom, dateTo]
  );

  const scopedAudits = useMemo(
    () =>
      allAudits.filter(
        (a) =>
          (schoolScope === 'ALL' || a.college_id === schoolScope) &&
          isWithinDateRange(a.timestamp, timeWindow, dateFrom, dateTo)
      ),
    [allAudits, schoolScope, timeWindow, dateFrom, dateTo]
  );

  const scopedEvents = useMemo(
    () =>
      allEvents.filter(
        (e) =>
          (schoolScope === 'ALL' || e.college_id === schoolScope) &&
          isWithinDateRange(e.created_at, timeWindow, dateFrom, dateTo)
      ),
    [allEvents, schoolScope, timeWindow, dateFrom, dateTo]
  );

  const scopedLeads = useMemo(
    () =>
      allLeads.filter((l) => isWithinDateRange(l.created_at, timeWindow, dateFrom, dateTo)),
    [allLeads, timeWindow, dateFrom, dateTo]
  );

  // Top KPI Aggregates
  const kpis = useMemo(() => {
    const saasCollectedKobo = scopedInvoices
      .filter((i) => i.status === 'PAID')
      .reduce((acc, i) => acc + Number(i.amount_kobo || 0), 0);
    const saasPendingKobo = scopedInvoices
      .filter((i) => i.status === 'ISSUED' || i.status === 'OVERDUE')
      .reduce((acc, i) => acc + Number(i.amount_kobo || 0), 0);
    const schoolGmvKobo = scopedSchools.reduce((acc, s) => acc + Number(s.revenue_kobo || 0), 0);
    const totalReceipts = scopedSchools.reduce((acc, s) => acc + Number(s.receipt_count || 0), 0);
    const totalStudents = scopedSchools.reduce((acc, s) => acc + Number(s.student_count || 0), 0);
    const totalPortalUsers = scopedSchools.reduce((acc, s) => acc + Number(s.user_count || 0), 0);
    const activeSchools = scopedSchools.filter((s) => s.is_active).length;
    const paystackConnected = scopedSchools.filter((s) => s.integrations_status?.paystack).length;

    const totalEvents = scopedEvents.length;
    const successEvents = scopedEvents.filter((e) => e.status === 'SUCCESS').length;
    const eventSuccessRate = totalEvents > 0 ? pct(successEvents, totalEvents) : 100;

    const openTickets = scopedTickets.filter(
      (t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED'
    ).length;
    const urgentOpenTickets = scopedTickets.filter(
      (t) =>
        t.status !== 'RESOLVED' &&
        t.status !== 'CLOSED' &&
        (t.priority === 'URGENT' || t.priority === 'HIGH')
    ).length;

    return {
      saasCollectedKobo,
      saasPendingKobo,
      schoolGmvKobo,
      totalReceipts,
      totalStudents,
      totalPortalUsers,
      activeSchools,
      totalSchools: scopedSchools.length,
      paystackConnected,
      totalEvents,
      successEvents,
      eventSuccessRate,
      openTickets,
      urgentOpenTickets,
    };
  }, [scopedInvoices, scopedSchools, scopedEvents, scopedTickets]);

  // Overview Breakdown Datasets
  const schoolsByType = useMemo(() => {
    const counts = new Map<string, number>();
    scopedSchools.forEach((s) => {
      const label = getInstitutionProfile(s.institution_type)?.label || s.institution_type || 'Other';
      counts.set(label, (counts.get(label) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([label, count]) => ({ label, count, share: pct(count, scopedSchools.length) }))
      .sort((a, b) => b.count - a.count);
  }, [scopedSchools]);

  const onboardingFunnel = useMemo(() => {
    const stages: { key: string; label: string; color: string }[] = [
      { key: 'NEW', label: 'New Inquiries', color: 'bg-slate-600' },
      { key: 'DEMO_SCHEDULED', label: 'Demo Scheduled', color: 'bg-indigo-600' },
      { key: 'TRIAL', label: 'Active Trial', color: 'bg-amber-500' },
      { key: 'CONVERTED', label: 'Converted to School', color: 'bg-emerald-600' },
      { key: 'LOST', label: 'Closed / Lost', color: 'bg-rose-500' },
    ];
    return stages.map((st) => {
      const count = scopedLeads.filter((l) => l.stage === st.key).length;
      return { ...st, count, share: pct(count, scopedLeads.length) };
    });
  }, [scopedLeads]);

  const adoptionStats = useMemo(() => {
    const total = scopedSchools.length;
    const items = [
      {
        label: 'Paystack Payments Connected',
        count: scopedSchools.filter((s) => s.integrations_status?.paystack).length,
      },
      {
        label: 'Resend Email Configured',
        count: scopedSchools.filter((s) => s.integrations_status?.email).length,
      },
      {
        label: 'Termii SMS Configured',
        count: scopedSchools.filter((s) => s.integrations_status?.sms).length,
      },
      {
        label: 'UseOneID KYC Enabled',
        count: scopedSchools.filter((s) => s.integrations_status?.useoneid).length,
      },
      {
        label: 'Custom Domain Verified',
        count: scopedSchools.filter((s) => Boolean(s.custom_domain && s.dns_verified)).length,
      },
    ];
    return items.map((item) => ({ ...item, share: pct(item.count, total) }));
  }, [scopedSchools]);

  const roleDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    scopedUsers.forEach((u) => {
      const role = (u.role || 'UNKNOWN').toUpperCase();
      counts.set(role, (counts.get(role) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([role, count]) => ({ role, count, share: pct(count, scopedUsers.length) }))
      .sort((a, b) => b.count - a.count);
  }, [scopedUsers]);

  // School-by-School Drill-Down Rows
  const schoolRows = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    return scopedSchools
      .map((s) => {
        const sub = subByCollege.get(s.college_id);
        const plan = sub?.plan_id ? planById.get(sub.plan_id) : undefined;
        const cap = Number(s.max_students || plan?.max_students || 0);
        const utilization = cap > 0 ? Math.min(100, pct(s.student_count, cap)) : 0;
        const connectedCount = [
          s.integrations_status?.paystack,
          s.integrations_status?.email,
          s.integrations_status?.sms,
          s.integrations_status?.useoneid,
        ].filter(Boolean).length;
        return {
          ...s,
          planName: plan?.name || 'Unassigned',
          subStatus: sub?.status || 'NONE',
          billingCycle: sub?.billing_cycle || '-',
          cap,
          utilization,
          connectedCount,
        };
      })
      .filter((row) => {
        if (schoolTypeFilter !== 'ALL' && row.institution_type !== schoolTypeFilter) return false;
        if (schoolStatusFilter === 'ACTIVE' && !row.is_active) return false;
        if (schoolStatusFilter === 'SUSPENDED' && row.is_active) return false;
        if (!q) return true;
        return (
          row.institution_name.toLowerCase().includes(q) ||
          row.college_id.toLowerCase().includes(q) ||
          row.planName.toLowerCase().includes(q) ||
          (row.custom_domain || '').toLowerCase().includes(q)
        );
      });
  }, [scopedSchools, subByCollege, planById, schoolSearch, schoolTypeFilter, schoolStatusFilter]);

  // Revenue by Plan Breakdown
  const planRevenueRows = useMemo(() => {
    return plans.map((plan) => {
      const subs = subscriptions.filter(
        (s) => s.plan_id === plan.id && (schoolScope === 'ALL' || s.college_id === schoolScope)
      );
      const collegeIds = new Set(subs.map((s) => s.college_id));
      const collectedKobo = scopedInvoices
        .filter((inv) => collegeIds.has(inv.college_id) && inv.status === 'PAID')
        .reduce((acc, inv) => acc + Number(inv.amount_kobo || 0), 0);
      const pendingKobo = scopedInvoices
        .filter(
          (inv) =>
            collegeIds.has(inv.college_id) &&
            (inv.status === 'ISSUED' || inv.status === 'OVERDUE')
        )
        .reduce((acc, inv) => acc + Number(inv.amount_kobo || 0), 0);
      return {
        id: plan.id,
        name: plan.name,
        code: plan.code,
        billingCycle: plan.billing_cycle,
        priceKobo: plan.price_kobo,
        schoolCount: subs.length,
        collectedKobo,
        pendingKobo,
      };
    });
  }, [plans, subscriptions, schoolScope, scopedInvoices]);

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    return scopedInvoices.filter((inv) => {
      if (invoiceStatusFilter !== 'ALL' && inv.status !== invoiceStatusFilter) return false;
      if (!q) return true;
      const schoolLabel = (schoolNameMap.get(inv.college_id) || inv.college_id).toLowerCase();
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.description.toLowerCase().includes(q) ||
        schoolLabel.includes(q) ||
        (inv.payment_reference || '').toLowerCase().includes(q)
      );
    });
  }, [scopedInvoices, invoiceStatusFilter, invoiceSearch, schoolNameMap]);

  // Operations: Integration Gateway Breakdown & Filtered Events
  const gatewayBreakdown = useMemo(() => {
    const map = new Map<string, { gateway: string; total: number; success: number; failed: number }>();
    scopedEvents.forEach((ev) => {
      const key = (ev.gateway_type || 'OTHER').toUpperCase();
      const curr = map.get(key) || { gateway: key, total: 0, success: 0, failed: 0 };
      curr.total += 1;
      if (ev.status === 'SUCCESS') curr.success += 1;
      else curr.failed += 1;
      map.set(key, curr);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [scopedEvents]);

  const filteredEvents = useMemo(() => {
    return scopedEvents.filter((ev) => {
      if (eventGatewayFilter !== 'ALL' && (ev.gateway_type || '').toUpperCase() !== eventGatewayFilter)
        return false;
      if (eventStatusFilter !== 'ALL' && ev.status !== eventStatusFilter) return false;
      return true;
    });
  }, [scopedEvents, eventGatewayFilter, eventStatusFilter]);

  const auditActionBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    scopedAudits.forEach((a) => {
      const key = a.action || 'UNKNOWN';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([action, count]) => ({ action, count, share: pct(count, scopedAudits.length) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [scopedAudits]);

  // Drill-down modal records for the selected school
  const drillData = useMemo(() => {
    if (!drillSchool) return null;
    const cid = drillSchool.college_id;
    const invoices: HQInvoice[] = allInvoices.filter((i) => i.college_id === cid);
    const users: HQUser[] = allUsers.filter((u) => u.college_id === cid);
    const tickets: HQTicket[] = allTickets.filter((t) => (t.college_id || 'bethsaida') === cid);
    const events: HQIntegrationEvent[] = allEvents.filter((e) => e.college_id === cid);
    const audits: HQAudit[] = allAudits.filter((a) => a.college_id === cid);
    const sub = subByCollege.get(cid);
    const plan = sub?.plan_id ? planById.get(sub.plan_id) : undefined;
    return { invoices, users, tickets, events, audits, sub, plan };
  }, [drillSchool, allInvoices, allUsers, allTickets, allEvents, allAudits, subByCollege, planById]);

  const handleExportActiveTab = () => {
    const stamp = new Date().toISOString().split('T')[0];
    if (activeTab === 'schools' || activeTab === 'overview') {
      exportToCsv({
        filename: `OneCampusOS_HQ_School_Analytics_${stamp}.csv`,
        columns: [
          { key: 'college_id', header: 'College ID' },
          { key: 'institution_name', header: 'Institution Name' },
          {
            key: 'institution_type',
            header: 'Type',
            format: (v) => getInstitutionProfile(String(v || ''))?.label || String(v || ''),
          },
          { key: 'is_active', header: 'Status', format: (v) => (v ? 'ACTIVE' : 'SUSPENDED') },
          { key: 'planName', header: 'Plan' },
          { key: 'subStatus', header: 'Subscription Status' },
          { key: 'student_count', header: 'Active Students' },
          { key: 'cap', header: 'Student Cap', format: (v) => (Number(v) > 0 ? Number(v) : 'Unlimited') },
          { key: 'utilization', header: 'Capacity Utilization (%)' },
          { key: 'user_count', header: 'Portal Users' },
          {
            key: 'revenue_kobo',
            header: 'School Fee Volume (NGN)',
            format: (v) => (Number(v || 0) / 100).toFixed(2),
          },
          { key: 'receipt_count', header: 'Verified Receipts', format: (v) => Number(v || 0) },
          { key: 'connectedCount', header: 'Connected Gateways' },
          { key: 'custom_domain', header: 'Custom Domain', format: (v) => v || '-' },
          { key: 'open_ticket_count', header: 'Open Tickets' },
        ],
        data: schoolRows,
      });
      return;
    }
    if (activeTab === 'revenue') {
      exportToCsv({
        filename: `OneCampusOS_HQ_SaaS_Invoices_${stamp}.csv`,
        columns: [
          { key: 'invoice_number', header: 'Invoice #' },
          {
            key: 'college_id',
            header: 'Institution',
            format: (v) => schoolNameMap.get(String(v || '')) || String(v || ''),
          },
          { key: 'description', header: 'Description' },
          {
            key: 'amount_kobo',
            header: 'Amount (NGN)',
            format: (v) => (Number(v || 0) / 100).toFixed(2),
          },
          { key: 'status', header: 'Status' },
          { key: 'due_date', header: 'Due Date' },
          { key: 'paid_at', header: 'Paid At', format: (v) => v || '-' },
          { key: 'payment_reference', header: 'Reference', format: (v) => v || '-' },
        ],
        data: filteredInvoices,
      });
      return;
    }
    exportToCsv({
      filename: `OneCampusOS_HQ_Integration_Events_${stamp}.csv`,
      columns: [
        { key: 'created_at', header: 'Timestamp' },
        {
          key: 'college_id',
          header: 'Institution',
          format: (v) => schoolNameMap.get(String(v || '')) || String(v || ''),
        },
        { key: 'gateway_type', header: 'Gateway' },
        { key: 'event_type', header: 'Event' },
        { key: 'status', header: 'Status' },
        { key: 'recipient_or_ref', header: 'Recipient / Ref', format: (v) => v || '-' },
        { key: 'error_message', header: 'Error', format: (v) => v || '-' },
      ],
      data: filteredEvents,
    });
  };

  const schoolOptions = useMemo(
    () => [
      { value: 'ALL', label: `All Institutions (${schools.length})` },
      ...schools.map((s) => ({ value: s.college_id, label: `${s.institution_name} (${s.college_id})` })),
    ],
    [schools]
  );

  const uniqueInstitutionTypes = useMemo(() => {
    const set = new Set(schools.map((s) => s.institution_type).filter(Boolean));
    return [
      { value: 'ALL', label: 'All School Types' },
      ...Array.from(set).map((t) => ({
        value: t,
        label: getInstitutionProfile(t)?.label || t,
      })),
    ];
  }, [schools]);

  const hasScopeFilters =
    schoolScope !== 'ALL' || timeWindow !== 'ALL' || Boolean(dateFrom) || Boolean(dateTo);

  return (
    <div className="space-y-6">
      {/* Page Header & Global Scope Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Platform Analytics &amp; Drill-Down
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live multi-tenant telemetry across revenue, institutions, users, gateways, and audit events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportActiveTab}>
            <Download size={14} />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {/* Global Slice Bar (Institution + Date Window) */}
      <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-end gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 lg:pb-2 shrink-0">
            <Filter size={14} className="text-[#6D28D9]" />
            <span>Analytics Scope:</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Institution
              </label>
              <Select
                value={schoolScope}
                onChange={setSchoolScope}
                options={schoolOptions}
                searchable
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Time Window
              </label>
              <Select
                value={timeWindow}
                onChange={(v) => setTimeWindow(v as TimeWindow)}
                options={[
                  { value: 'ALL', label: 'All Time' },
                  { value: '7D', label: 'Last 7 Days' },
                  { value: '30D', label: 'Last 30 Days' },
                  { value: '90D', label: 'Last 90 Days' },
                  { value: 'CUSTOM', label: 'Custom Date Range' },
                ]}
              />
            </div>

            {timeWindow === 'CUSTOM' && (
              <>
                <DatePicker
                  label="From Date"
                  value={dateFrom}
                  onChange={setDateFrom}
                  placeholder="Start date"
                />
                <DatePicker
                  label="To Date"
                  value={dateTo}
                  onChange={setDateTo}
                  placeholder="End date"
                />
              </>
            )}
          </div>

          {hasScopeFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSchoolScope('ALL');
                setTimeWindow('ALL');
                setDateFrom('');
                setDateTo('');
              }}
              className="self-start lg:self-end"
            >
              <X size={14} />
              <span>Reset Scope</span>
            </Button>
          )}
        </div>
      </Card>

      {/* Top 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                SaaS Revenue Collected
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1 truncate">
                {formatNaira(kpis.saasCollectedKobo)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                <span className="font-semibold text-amber-700">
                  {formatNaira(kpis.saasPendingKobo)}
                </span>{' '}
                pending / issued
              </p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-violet-50 text-[#6D28D9] flex items-center justify-center shrink-0">
              <CreditCard size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                School Fee Volume (GMV)
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1 truncate">
                {formatNaira(kpis.schoolGmvKobo)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                <span className="font-semibold text-emerald-700">
                  {kpis.totalReceipts.toLocaleString()} receipts
                </span>{' '}
                · {kpis.paystackConnected}/{kpis.totalSchools} Paystack live
              </p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <TrendingUp size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Platform Population
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {kpis.totalStudents.toLocaleString()}{' '}
                <span className="text-xs font-semibold text-slate-500">students</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                <span className="font-semibold text-slate-800">
                  {kpis.totalPortalUsers.toLocaleString()} users
                </span>{' '}
                across {kpis.activeSchools}/{kpis.totalSchools} active schools
              </p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Users size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Gateway Reliability &amp; Support
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {kpis.eventSuccessRate}%
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {kpis.totalEvents} events ·{' '}
                <span
                  className={
                    kpis.urgentOpenTickets > 0
                      ? 'font-semibold text-rose-600'
                      : 'font-semibold text-slate-700'
                  }
                >
                  {kpis.openTickets} open tickets
                </span>
              </p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Activity size={18} />
            </div>
          </div>
        </Card>
      </div>

      {/* Section Tabs */}
      <Tabs
        tabs={[
          { id: 'overview', label: 'Platform Overview' },
          { id: 'schools', label: `School Drill-Down (${schoolRows.length})` },
          { id: 'revenue', label: `Revenue & Plans (${scopedInvoices.length})` },
          { id: 'operations', label: `Gateways & Activity (${scopedEvents.length + scopedAudits.length})` },
        ]}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as AnalyticsTab)}
      />

      {/* TAB 1: PLATFORM OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Institutions by Type */}
          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Institutions by Category</h2>
                <p className="text-xs text-slate-500">
                  Distribution of provisioned schools across institution types
                </p>
              </div>
              <Badge variant="neutral" size="sm">
                {scopedSchools.length} schools
              </Badge>
            </div>
            {schoolsByType.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No institutions in the selected scope.
              </p>
            ) : (
              <div className="space-y-3">
                {schoolsByType.map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{row.label}</span>
                      <span className="text-slate-600">
                        {row.count} ({row.share}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                      <div
                        className="h-full bg-[#6D28D9] rounded-[4px] transition-all duration-300"
                        style={{ width: `${Math.max(4, row.share)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Gateway & Feature Adoption */}
          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Gateway &amp; Feature Adoption</h2>
                <p className="text-xs text-slate-500">
                  Live percentage of schools with connected payment, comms, and identity tools
                </p>
              </div>
              <Globe size={16} className="text-[#6D28D9]" />
            </div>
            <div className="space-y-3">
              {adoptionStats.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{item.label}</span>
                    <span className="font-semibold text-slate-700">
                      {item.count}/{scopedSchools.length} ({item.share}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-[4px] transition-all duration-300"
                      style={{ width: `${item.count > 0 ? Math.max(4, item.share) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Onboarding Funnel */}
          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Onboarding Pipeline Funnel</h2>
                <p className="text-xs text-slate-500">
                  Lead progression from first inquiry to live tenant conversion
                </p>
              </div>
              <Badge variant="primary" size="sm">
                {scopedLeads.length} leads
              </Badge>
            </div>
            {scopedLeads.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No onboarding leads recorded in this time window.
              </p>
            ) : (
              <div className="space-y-3">
                {onboardingFunnel.map((stage) => (
                  <div key={stage.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{stage.label}</span>
                      <span className="text-slate-600">
                        {stage.count} ({stage.share}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                      <div
                        className={`h-full ${stage.color} rounded-[4px] transition-all duration-300`}
                        style={{ width: `${stage.count > 0 ? Math.max(4, stage.share) : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Portal Users by Role */}
          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Portal Accounts by Role</h2>
                <p className="text-xs text-slate-500">
                  Breakdown of registered portal accounts across all scoped institutions
                </p>
              </div>
              <Badge variant="neutral" size="sm">
                {scopedUsers.length} accounts
              </Badge>
            </div>
            {roleDistribution.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No user accounts recorded in this scope.
              </p>
            ) : (
              <div className="space-y-3">
                {roleDistribution.map((row) => (
                  <div key={row.role} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{row.role}</span>
                      <span className="text-slate-600">
                        {row.count} ({row.share}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-[4px] transition-all duration-300"
                        style={{ width: `${Math.max(4, row.share)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: SCHOOL-BY-SCHOOL DRILL-DOWN */}
      {activeTab === 'schools' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={schoolRows}
            keyExtractor={(row) => row.college_id}
            searchValue={schoolSearch}
            onSearchChange={setSchoolSearch}
            searchPlaceholder="Search institution name, slug, plan, or domain..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-48">
                  <Select
                    value={schoolTypeFilter}
                    onChange={setSchoolTypeFilter}
                    options={uniqueInstitutionTypes}
                  />
                </div>
                <div className="w-40">
                  <Select
                    value={schoolStatusFilter}
                    onChange={setSchoolStatusFilter}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'ACTIVE', label: 'Active Only' },
                      { value: 'SUSPENDED', label: 'Suspended Only' },
                    ]}
                  />
                </div>
              </div>
            }
            columns={[
              {
                key: 'institution_name',
                header: 'Institution',
                render: (row) => (
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{row.institution_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {row.college_id} · {getInstitutionProfile(row.institution_type)?.label || row.institution_type}
                    </p>
                  </div>
                ),
              },
              {
                key: 'planName',
                header: 'Plan & Status',
                render: (row) => (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-800">{row.planName}</p>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={row.is_active ? 'success' : 'danger'} size="sm">
                        {row.is_active ? 'ACTIVE' : 'SUSPENDED'}
                      </Badge>
                      {row.subStatus !== 'NONE' && (
                        <Badge variant="neutral" size="sm">
                          {row.subStatus}
                        </Badge>
                      )}
                    </div>
                  </div>
                ),
              },
              {
                key: 'student_count',
                header: 'Students / Cap',
                render: (row) => (
                  <div className="w-32 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">
                        {row.student_count.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {row.cap > 0 ? `/ ${row.cap.toLocaleString()}` : 'Unlimited'}
                      </span>
                    </div>
                    {row.cap > 0 && (
                      <div className="h-1.5 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                        <div
                          className={`h-full rounded-[4px] ${
                            row.utilization >= 90
                              ? 'bg-rose-600'
                              : row.utilization >= 70
                              ? 'bg-amber-500'
                              : 'bg-[#6D28D9]'
                          }`}
                          style={{ width: `${row.utilization}%` }}
                        />
                      </div>
                    )}
                  </div>
                ),
              },
              {
                key: 'user_count',
                header: 'Users',
                render: (row) => (
                  <span className="font-semibold text-slate-800">
                    {row.user_count.toLocaleString()}
                  </span>
                ),
              },
              {
                key: 'revenue_kobo',
                header: 'Fee Volume (GMV)',
                render: (row) => (
                  <div>
                    <p className="font-semibold text-slate-900">
                      {formatNaira(row.revenue_kobo || 0)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {(row.receipt_count || 0).toLocaleString()} receipts
                    </p>
                  </div>
                ),
              },
              {
                key: 'connectedCount',
                header: 'Gateways',
                render: (row) => (
                  <Badge variant={row.connectedCount > 0 ? 'success' : 'neutral'} size="sm">
                    {row.connectedCount}/4 connected
                  </Badge>
                ),
              },
              {
                key: 'open_ticket_count',
                header: 'Open Tickets',
                render: (row) => (
                  <Badge variant={row.open_ticket_count > 0 ? 'warning' : 'neutral'} size="sm">
                    {row.open_ticket_count}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Drill Down',
                render: (row) => (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="primary"
                      size="sm"
                      className="bg-[#6D28D9] hover:bg-[#5B21B6]"
                      onClick={() => {
                        setDrillSchool(row);
                        setDrillTab('invoices');
                      }}
                    >
                      <Eye size={13} />
                      <span>Drill Down</span>
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => onOpenDrawer(row)}>
                      Profile
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* TAB 3: REVENUE & PLANS */}
      {activeTab === 'revenue' && (
        <div className="space-y-6">
          <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Revenue Breakdown by Plan Tier</h2>
                <p className="text-xs text-slate-500">
                  Live subscriptions, collected SaaS fees, and open invoice balances per plan
                </p>
              </div>
              <Badge variant="neutral" size="sm">
                {planRevenueRows.length} plans
              </Badge>
            </div>
            <Table
              data={planRevenueRows}
              keyExtractor={(p) => p.id}
              columns={[
                {
                  key: 'name',
                  header: 'Plan Tier',
                  render: (p) => (
                    <div>
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-[11px] text-slate-500">{p.code}</p>
                    </div>
                  ),
                },
                {
                  key: 'billingCycle',
                  header: 'Cycle',
                  render: (p) => <Badge variant="neutral" size="sm">{p.billingCycle}</Badge>,
                },
                {
                  key: 'priceKobo',
                  header: 'List Price',
                  render: (p) => (
                    <span className="font-medium text-slate-800">{formatNaira(p.priceKobo)}</span>
                  ),
                },
                {
                  key: 'schoolCount',
                  header: 'Subscribed Schools',
                  render: (p) => <span className="font-semibold text-slate-900">{p.schoolCount}</span>,
                },
                {
                  key: 'collectedKobo',
                  header: 'Collected Revenue',
                  render: (p) => (
                    <span className="font-bold text-emerald-700">
                      {formatNaira(p.collectedKobo)}
                    </span>
                  ),
                },
                {
                  key: 'pendingKobo',
                  header: 'Pending / Overdue',
                  render: (p) => (
                    <span className="font-semibold text-amber-700">
                      {formatNaira(p.pendingKobo)}
                    </span>
                  ),
                },
              ]}
            />
          </Card>

          <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Granular SaaS Invoice Ledger</h2>
              <p className="text-xs text-slate-500">
                Every subscription invoice issued across scoped institutions
              </p>
            </div>
            <Table
              data={filteredInvoices}
              keyExtractor={(inv) => inv.id}
              searchValue={invoiceSearch}
              onSearchChange={setInvoiceSearch}
              searchPlaceholder="Search invoice #, institution, description, or reference..."
              toolbarFilters={
                <div className="w-44">
                  <Select
                    value={invoiceStatusFilter}
                    onChange={setInvoiceStatusFilter}
                    options={[
                      { value: 'ALL', label: 'All Invoice Statuses' },
                      { value: 'PAID', label: 'Paid' },
                      { value: 'ISSUED', label: 'Issued (Unpaid)' },
                      { value: 'OVERDUE', label: 'Overdue' },
                      { value: 'DRAFT', label: 'Draft' },
                      { value: 'VOID', label: 'Void' },
                    ]}
                  />
                </div>
              }
              columns={[
                {
                  key: 'invoice_number',
                  header: 'Invoice #',
                  render: (inv) => (
                    <span className="font-semibold text-slate-900">{inv.invoice_number}</span>
                  ),
                },
                {
                  key: 'college_id',
                  header: 'Institution',
                  render: (inv) => (
                    <span className="text-slate-700">
                      {schoolNameMap.get(inv.college_id) || inv.college_id}
                    </span>
                  ),
                },
                {
                  key: 'description',
                  header: 'Description',
                  render: (inv) => <span className="text-slate-700">{inv.description}</span>,
                },
                {
                  key: 'amount_kobo',
                  header: 'Amount',
                  render: (inv) => (
                    <span className="font-bold text-slate-900">
                      {formatNaira(inv.amount_kobo || 0)}
                    </span>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (inv) => (
                    <Badge
                      variant={
                        inv.status === 'PAID'
                          ? 'success'
                          : inv.status === 'OVERDUE'
                          ? 'danger'
                          : inv.status === 'ISSUED'
                          ? 'warning'
                          : 'neutral'
                      }
                      size="sm"
                    >
                      {inv.status}
                    </Badge>
                  ),
                },
                {
                  key: 'due_date',
                  header: 'Due / Paid Date',
                  render: (inv) => (
                    <span className="text-xs text-slate-600">
                      {inv.paid_at
                        ? `Paid ${new Date(inv.paid_at).toLocaleDateString()}`
                        : `Due ${inv.due_date}`}
                    </span>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      )}

      {/* TAB 4: GATEWAYS, SUPPORT & AUDIT ACTIVITY */}
      {activeTab === 'operations' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Gateway Health Breakdown */}
            <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Integration Delivery by Gateway</h2>
                  <p className="text-xs text-slate-500">
                    Live success vs failure volume across Paystack, Resend, Termii, and UseOneID
                  </p>
                </div>
                <ShieldCheck size={16} className="text-[#6D28D9]" />
              </div>
              {gatewayBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No integration events recorded in this scope.
                </p>
              ) : (
                <div className="space-y-3">
                  {gatewayBreakdown.map((g) => {
                    const rate = pct(g.success, g.total);
                    return (
                      <div key={g.gateway} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">{g.gateway}</span>
                          <span className="text-slate-600">
                            {g.success} ok · {g.failed} failed ({rate}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                          <div
                            className={`h-full rounded-[4px] ${
                              rate >= 95 ? 'bg-emerald-600' : rate >= 80 ? 'bg-amber-500' : 'bg-rose-600'
                            }`}
                            style={{ width: `${Math.max(4, rate)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Top Audit Actions */}
            <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Top System Audit Actions</h2>
                  <p className="text-xs text-slate-500">
                    Most frequent administrative and security events recorded
                  </p>
                </div>
                <Badge variant="neutral" size="sm">
                  {scopedAudits.length} events
                </Badge>
              </div>
              {auditActionBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No audit events recorded in this scope.
                </p>
              ) : (
                <div className="space-y-3">
                  {auditActionBreakdown.map((a) => (
                    <div key={a.action} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 truncate">{a.action}</span>
                        <span className="text-slate-600">
                          {a.count} ({a.share}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                        <div
                          className="h-full bg-[#6D28D9] rounded-[4px]"
                          style={{ width: `${Math.max(4, a.share)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Granular Integration Events Table */}
          <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Granular Gateway Event Log</h2>
              <p className="text-xs text-slate-500">
                Individual webhook, email, SMS, and payment verification events
              </p>
            </div>
            <Table
              data={filteredEvents}
              keyExtractor={(ev) => ev.id}
              toolbarFilters={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-40">
                    <Select
                      value={eventGatewayFilter}
                      onChange={setEventGatewayFilter}
                      options={[
                        { value: 'ALL', label: 'All Gateways' },
                        { value: 'PAYSTACK', label: 'Paystack' },
                        { value: 'RESEND', label: 'Resend Email' },
                        { value: 'TERMII', label: 'Termii SMS' },
                        { value: 'USEONEID', label: 'UseOneID' },
                      ]}
                    />
                  </div>
                  <div className="w-36">
                    <Select
                      value={eventStatusFilter}
                      onChange={setEventStatusFilter}
                      options={[
                        { value: 'ALL', label: 'All Statuses' },
                        { value: 'SUCCESS', label: 'Success' },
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
                  render: (ev) => (
                    <span className="text-xs text-slate-600">
                      {new Date(ev.created_at).toLocaleString()}
                    </span>
                  ),
                },
                {
                  key: 'college_id',
                  header: 'Institution',
                  render: (ev) => (
                    <span className="font-medium text-slate-800">
                      {schoolNameMap.get(ev.college_id) || ev.college_id}
                    </span>
                  ),
                },
                {
                  key: 'gateway_type',
                  header: 'Gateway',
                  render: (ev) => <Badge variant="neutral" size="sm">{ev.gateway_type}</Badge>,
                },
                {
                  key: 'event_type',
                  header: 'Event',
                  render: (ev) => <span className="text-slate-700">{ev.event_type}</span>,
                },
                {
                  key: 'status',
                  header: 'Result',
                  render: (ev) => (
                    <Badge variant={ev.status === 'SUCCESS' ? 'success' : 'danger'} size="sm">
                      {ev.status}
                    </Badge>
                  ),
                },
                {
                  key: 'error_message',
                  header: 'Reference / Detail',
                  render: (ev) => (
                    <span className="text-xs text-slate-600 truncate max-w-[260px] block">
                      {ev.error_message || ev.recipient_or_ref || '-'}
                    </span>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      )}

      {/* GRANULAR SCHOOL DRILL-DOWN MODAL */}
      <Modal
        isOpen={Boolean(drillSchool)}
        onClose={() => setDrillSchool(null)}
        title={
          drillSchool
            ? `${drillSchool.institution_name} — Granular Drill-Down`
            : 'School Drill-Down'
        }
        description={
          drillSchool
            ? `Live bare-minimum records for ${drillSchool.college_id} (${
                drillData?.plan?.name || 'No Plan'
              })`
            : undefined
        }
        size="xl"
        footer={
          drillSchool ? (
            <div className="flex items-center justify-between w-full gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const target = drillSchool;
                  setDrillSchool(null);
                  onInspectSchool(target);
                }}
              >
                Edit School Config
              </Button>
              <Button variant="primary" size="sm" onClick={() => setDrillSchool(null)}>
                Close
              </Button>
            </div>
          ) : undefined
        }
      >
        {drillSchool && drillData && (
          <div className="space-y-4">
            {/* Mini KPI Strip for the selected school */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-[4px] border border-slate-200 bg-slate-50">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Students</p>
                <p className="text-lg font-bold text-slate-900 mt-0.5">
                  {drillSchool.student_count.toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-[4px] border border-slate-200 bg-slate-50">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Portal Users</p>
                <p className="text-lg font-bold text-slate-900 mt-0.5">
                  {drillData.users.length.toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-[4px] border border-slate-200 bg-slate-50">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Fee Volume</p>
                <p className="text-lg font-bold text-emerald-700 mt-0.5">
                  {formatNaira(drillSchool.revenue_kobo || 0)}
                </p>
              </div>
              <div className="p-3 rounded-[4px] border border-slate-200 bg-slate-50">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Open Tickets</p>
                <p className="text-lg font-bold text-slate-900 mt-0.5">
                  {drillSchool.open_ticket_count}
                </p>
              </div>
            </div>

            <Tabs
              tabs={[
                { id: 'invoices', label: `Invoices (${drillData.invoices.length})` },
                { id: 'users', label: `Users (${drillData.users.length})` },
                { id: 'tickets', label: `Tickets (${drillData.tickets.length})` },
                { id: 'events', label: `Gateway Logs (${drillData.events.length})` },
                { id: 'audits', label: `Audit Trail (${drillData.audits.length})` },
              ]}
              activeTab={drillTab}
              onChange={(id) => setDrillTab(id as DrillSubTab)}
            />

            {drillTab === 'invoices' && (
              <Table
                data={drillData.invoices}
                keyExtractor={(i) => i.id}
                columns={[
                  {
                    key: 'invoice_number',
                    header: 'Invoice #',
                    render: (i) => <span className="font-semibold text-slate-900">{i.invoice_number}</span>,
                  },
                  {
                    key: 'description',
                    header: 'Description',
                    render: (i) => <span className="text-slate-700">{i.description}</span>,
                  },
                  {
                    key: 'amount_kobo',
                    header: 'Amount',
                    render: (i) => <span className="font-semibold">{formatNaira(i.amount_kobo || 0)}</span>,
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (i) => (
                      <Badge
                        variant={
                          i.status === 'PAID'
                            ? 'success'
                            : i.status === 'OVERDUE'
                            ? 'danger'
                            : 'warning'
                        }
                        size="sm"
                      >
                        {i.status}
                      </Badge>
                    ),
                  },
                ]}
              />
            )}

            {drillTab === 'users' && (
              <Table
                data={drillData.users}
                keyExtractor={(u) => u.id}
                columns={[
                  {
                    key: 'full_name',
                    header: 'Name',
                    render: (u) => <span className="font-semibold text-slate-900">{u.full_name}</span>,
                  },
                  {
                    key: 'email',
                    header: 'Email',
                    render: (u) => <span className="text-slate-600">{u.email}</span>,
                  },
                  {
                    key: 'role',
                    header: 'Role',
                    render: (u) => <Badge variant="neutral" size="sm">{u.role}</Badge>,
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (u) => (
                      <Badge variant={u.status === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                        {u.status}
                      </Badge>
                    ),
                  },
                ]}
              />
            )}

            {drillTab === 'tickets' && (
              <Table
                data={drillData.tickets}
                keyExtractor={(t) => t.id}
                columns={[
                  {
                    key: 'ticket_number',
                    header: 'Ticket #',
                    render: (t) => <span className="font-semibold">{t.ticket_number}</span>,
                  },
                  {
                    key: 'subject',
                    header: 'Subject',
                    render: (t) => <span className="text-slate-800">{t.subject}</span>,
                  },
                  {
                    key: 'user_name',
                    header: 'Reporter',
                    render: (t) => <span className="text-slate-600">{t.user_name}</span>,
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (t) => (
                      <Badge
                        variant={t.status === 'RESOLVED' || t.status === 'CLOSED' ? 'success' : 'warning'}
                        size="sm"
                      >
                        {t.status}
                      </Badge>
                    ),
                  },
                ]}
              />
            )}

            {drillTab === 'events' && (
              <Table
                data={drillData.events}
                keyExtractor={(e) => e.id}
                columns={[
                  {
                    key: 'created_at',
                    header: 'Time',
                    render: (e) => (
                      <span className="text-xs text-slate-600">
                        {new Date(e.created_at).toLocaleString()}
                      </span>
                    ),
                  },
                  {
                    key: 'gateway_type',
                    header: 'Gateway',
                    render: (e) => <Badge variant="neutral" size="sm">{e.gateway_type}</Badge>,
                  },
                  {
                    key: 'event_type',
                    header: 'Event',
                    render: (e) => <span className="text-slate-700">{e.event_type}</span>,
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
                ]}
              />
            )}

            {drillTab === 'audits' && (
              <Table
                data={drillData.audits}
                keyExtractor={(a) => a.id}
                columns={[
                  {
                    key: 'timestamp',
                    header: 'Time',
                    render: (a) => (
                      <span className="text-xs text-slate-600">
                        {new Date(a.timestamp).toLocaleString()}
                      </span>
                    ),
                  },
                  {
                    key: 'action',
                    header: 'Action',
                    render: (a) => <span className="font-semibold text-slate-800">{a.action}</span>,
                  },
                  {
                    key: 'actor_role',
                    header: 'Actor Role',
                    render: (a) => <Badge variant="neutral" size="sm">{a.actor_role}</Badge>,
                  },
                  {
                    key: 'entity_type',
                    header: 'Entity',
                    render: (a) => (
                      <span className="text-xs text-slate-600">
                        {a.entity_type} ({a.entity_id})
                      </span>
                    ),
                  },
                ]}
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

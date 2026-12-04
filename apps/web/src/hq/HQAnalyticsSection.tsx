import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, DatePicker, Modal, Select, Table, Tabs } from '@campusone/ui';
import { formatNaira, getInstitutionProfile } from '@campusone/contracts';
import {
  Activity,
  ArrowUpRight,
  CreditCard,
  Download,
  Eye,
  Globe,
  Layers,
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
type TrendMetric = 'saas' | 'activity' | 'users';

const CHART_PALETTE = ['#6D28D9', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#6366F1'];

const ROLE_FRIENDLY_LABELS: Record<string, string> = {
  SADMIN: 'Super Admin',
  ICT: 'ICT Administrator',
  PROVOST: 'Provost / Principal',
  REGISTRAR: 'Registrar',
  BURSAR: 'Bursar / Finance',
  HOD: 'Head of Department',
  LECT: 'Lecturer / Faculty',
  ADMOFF: 'Admissions Officer',
  EXAMOFF: 'Exams Officer',
  CLINIC: 'Clinical Coordinator',
  LIB: 'Librarian',
  STU: 'Student',
  SPON: 'Parent / Sponsor',
};

function humanizeAuditAction(raw: string): string {
  const map: Record<string, string> = {
    SCHOOL_SETTINGS_UPDATED: 'School Settings Updated',
    USER_CONTACT_UPDATED: 'User Contact Updated',
    USER_AVATAR_UPDATED: 'User Avatar Updated',
    USER_LOGIN: 'User Sign-In',
    SCHOOL_PROVISIONED: 'School Provisioned',
    HQ_IMPERSONATE_USER: 'HQ Support Impersonation',
    IMPERSONATION_STARTED: 'Admin Impersonation Started',
    IMPERSONATION_ENDED: 'Admin Impersonation Ended',
    ADMISSION_CBT_COMPLETED: 'Entrance CBT Completed',
    PAYMENT_RECORDED: 'Student Payment Recorded',
  };
  if (map[raw]) return map[raw];
  return String(raw || 'System Action')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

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

  // Apple-style interactive chart states
  const [mounted, setMounted] = useState(false);
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('activity');
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const [hoveredAdoptionIdx, setHoveredAdoptionIdx] = useState<number | null>(null);
  const [hoveredRole, setHoveredRole] = useState<string | null>(null);
  const [hoveredAuditIdx, setHoveredAuditIdx] = useState<number | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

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

  // Scoped datasets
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
    () => allLeads.filter((l) => isWithinDateRange(l.created_at, timeWindow, dateFrom, dateTo)),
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

  // Stripe-style 12-Month Time Series built 100% from live timestamps (strictly separating Paid vs Unpaid)
  const monthlySeries = useMemo(() => {
    const now = new Date();
    const months: {
      key: string;
      label: string;
      fullLabel: string;
      saasPaidKobo: number;
      saasUnpaidKobo: number;
      activityCount: number;
      userCount: number;
    }[] = [];

    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        fullLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        saasPaidKobo: 0,
        saasUnpaidKobo: 0,
        activityCount: 0,
        userCount: 0,
      });
    }

    const byKey = new Map(months.map((m) => [m.key, m]));
    const bucketKey = (iso?: string | null) => {
      if (!iso) return null;
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return null;
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };

    scopedInvoices.forEach((inv) => {
      const amt = Number(inv.amount_kobo || 0);
      if (inv.status === 'PAID') {
        const k = bucketKey(inv.paid_at || inv.created_at);
        const bucket = k ? byKey.get(k) : undefined;
        if (bucket) bucket.saasPaidKobo += amt;
      } else if (inv.status === 'ISSUED' || inv.status === 'OVERDUE') {
        const k = bucketKey(inv.created_at || inv.due_date);
        const bucket = k ? byKey.get(k) : undefined;
        if (bucket) bucket.saasUnpaidKobo += amt;
      }
    });

    scopedAudits.forEach((a) => {
      const k = bucketKey(a.timestamp);
      const bucket = k ? byKey.get(k) : undefined;
      if (bucket) bucket.activityCount += 1;
    });

    scopedEvents.forEach((ev) => {
      const k = bucketKey(ev.created_at);
      const bucket = k ? byKey.get(k) : undefined;
      if (bucket) bucket.activityCount += 1;
    });

    scopedUsers.forEach((u) => {
      const k = bucketKey(u.created_at);
      const bucket = k ? byKey.get(k) : undefined;
      if (bucket) bucket.userCount += 1;
    });

    return months;
  }, [scopedInvoices, scopedAudits, scopedEvents, scopedUsers]);

  // Overview Breakdown Datasets
  const schoolsByType = useMemo(() => {
    const counts = new Map<string, number>();
    scopedSchools.forEach((s) => {
      const label = getInstitutionProfile(s.institution_type)?.label || s.institution_type || 'Other';
      counts.set(label, (counts.get(label) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([label, count], idx) => ({
        label,
        count,
        share: pct(count, scopedSchools.length),
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }))
      .sort((a, b) => b.count - a.count);
  }, [scopedSchools]);

  const onboardingFunnel = useMemo(() => {
    const stages: { key: string; label: string; color: string }[] = [
      { key: 'NEW', label: 'New Inquiries', color: '#64748B' },
      { key: 'DEMO_SCHEDULED', label: 'Demo Scheduled', color: '#4F46E5' },
      { key: 'TRIAL', label: 'Active Trial', color: '#D97706' },
      { key: 'CONVERTED', label: 'Converted', color: '#10B981' },
      { key: 'LOST', label: 'Closed / Lost', color: '#E11D48' },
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
        short: 'Paystack',
        label: 'Paystack Payments Connected',
        count: scopedSchools.filter((s) => s.integrations_status?.paystack).length,
        color: '#6D28D9',
      },
      {
        short: 'Resend',
        label: 'Resend Email Configured',
        count: scopedSchools.filter((s) => s.integrations_status?.email).length,
        color: '#0EA5E9',
      },
      {
        short: 'Termii',
        label: 'Termii SMS Configured',
        count: scopedSchools.filter((s) => s.integrations_status?.sms).length,
        color: '#F59E0B',
      },
      {
        short: 'UseOneID',
        label: 'UseOneID KYC Enabled',
        count: scopedSchools.filter((s) => s.integrations_status?.useoneid).length,
        color: '#10B981',
      },
      {
        short: 'Domain',
        label: 'Custom Domain Verified',
        count: scopedSchools.filter((s) => Boolean(s.custom_domain && s.dns_verified)).length,
        color: '#6366F1',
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
      .map(([role, count], idx) => ({
        role,
        label: ROLE_FRIENDLY_LABELS[role] || role,
        count,
        share: pct(count, scopedUsers.length),
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }))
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
      .map(([action, count], idx) => ({
        action,
        label: humanizeAuditAction(action),
        count,
        share: pct(count, scopedAudits.length),
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }))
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
      ...schools.map((s) => ({ value: s.college_id, label: `${s.institution_name}` })),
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

  // Stripe Hero Trend Chart geometry (Paid vs Unpaid dual-series on SaaS Revenue)
  const trendValues = useMemo(
    () =>
      monthlySeries.map((m) =>
        trendMetric === 'saas'
          ? m.saasPaidKobo
          : trendMetric === 'users'
          ? m.userCount
          : m.activityCount
      ),
    [monthlySeries, trendMetric]
  );

  const unpaidTrendValues = useMemo(
    () => monthlySeries.map((m) => m.saasUnpaidKobo),
    [monthlySeries]
  );

  const trendMax = useMemo(
    () =>
      trendMetric === 'saas'
        ? Math.max(1, ...trendValues, ...unpaidTrendValues)
        : Math.max(1, ...trendValues),
    [trendMetric, trendValues, unpaidTrendValues]
  );
  const trendTotal = useMemo(() => trendValues.reduce((a, b) => a + b, 0), [trendValues]);
  const unpaidTrendTotal = useMemo(
    () => unpaidTrendValues.reduce((a, b) => a + b, 0),
    [unpaidTrendValues]
  );

  const chartW = 1200;
  const chartH = 220;
  const padX = chartW / 24;
  const padTop = 20;
  const padBottom = 10;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padTop - padBottom;

  const trendPoints = useMemo(() => {
    return trendValues.map((val, idx) => {
      const x = padX + (idx / Math.max(1, trendValues.length - 1)) * plotW;
      const y = padTop + plotH - (val / trendMax) * plotH;
      return { x, y, val };
    });
  }, [trendValues, trendMax, plotW, plotH]);

  const unpaidTrendPoints = useMemo(() => {
    return unpaidTrendValues.map((val, idx) => {
      const x = padX + (idx / Math.max(1, unpaidTrendValues.length - 1)) * plotW;
      const y = padTop + plotH - (val / trendMax) * plotH;
      return { x, y, val };
    });
  }, [unpaidTrendValues, trendMax, plotW, plotH]);

  const linePath = useMemo(() => {
    if (trendPoints.length === 0) return '';
    return trendPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  }, [trendPoints]);

  const areaPath = useMemo(() => {
    if (trendPoints.length === 0) return '';
    const last = trendPoints[trendPoints.length - 1];
    const first = trendPoints[0];
    return `${linePath} L ${last.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${first.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;
  }, [linePath, trendPoints, plotH]);

  const unpaidLinePath = useMemo(() => {
    if (unpaidTrendPoints.length === 0) return '';
    return unpaidTrendPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  }, [unpaidTrendPoints]);

  const unpaidAreaPath = useMemo(() => {
    if (unpaidTrendPoints.length === 0) return '';
    const last = unpaidTrendPoints[unpaidTrendPoints.length - 1];
    const first = unpaidTrendPoints[0];
    return `${unpaidLinePath} L ${last.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${first.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;
  }, [unpaidLinePath, unpaidTrendPoints, plotH]);

  const activeTrendPoint = hoveredTrendIdx !== null ? monthlySeries[hoveredTrendIdx] : null;
  const activeTrendValue =
    hoveredTrendIdx !== null ? trendValues[hoveredTrendIdx] : trendTotal;
  const activeUnpaidValue =
    hoveredTrendIdx !== null ? unpaidTrendValues[hoveredTrendIdx] : unpaidTrendTotal;

  const formatTrendValue = (v: number) =>
    trendMetric === 'saas' ? formatNaira(v) : v.toLocaleString();

  const formatYAxisTick = (v: number) => {
    if (trendMetric === 'saas') {
      const naira = v / 100;
      if (naira >= 1_000_000) return `₦${(naira / 1_000_000).toFixed(1)}M`;
      if (naira >= 1_000) return `₦${Math.round(naira / 1_000)}k`;
      return `₦${Math.round(naira)}`;
    }
    return Math.round(v).toLocaleString();
  };

  // Apple Donut Ring geometry
  const donutRadius = 62;
  const donutCirc = 2 * Math.PI * donutRadius;
  const donutSlices = useMemo(() => {
    const total = schoolsByType.reduce((acc, s) => acc + s.count, 0);
    let offset = 0;
    return schoolsByType.map((s) => {
      const frac = total > 0 ? s.count / total : 0;
      const length = frac * donutCirc;
      const gap = schoolsByType.length > 1 ? 3 : 0;
      const dash = Math.max(0, length - gap);
      const slice = { ...s, dash, offset };
      offset += length;
      return slice;
    });
  }, [schoolsByType, donutCirc]);

  const activeCategorySlice = hoveredCategory
    ? donutSlices.find((s) => s.label === hoveredCategory) || null
    : null;

  return (
    <div className="space-y-8 pb-6">
      {/* Compact Stripe-Style Header + Inline Scope Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Platform Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Real-time multi-tenant telemetry across revenue, institutions, users, gateways, and audit trails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-52">
            <Select
              value={schoolScope}
              onChange={setSchoolScope}
              options={schoolOptions}
              searchable
            />
          </div>

          {/* Apple-style Segmented Time Window Pills */}
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-[4px] border border-slate-200/80">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: '7D', label: '7D' },
                { id: '30D', label: '30D' },
                { id: '90D', label: '90D' },
                { id: 'CUSTOM', label: 'Custom' },
              ] as { id: TimeWindow; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeWindow(opt.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-all cursor-pointer ${
                  timeWindow === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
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
            >
              <X size={13} />
              <span>Reset</span>
            </Button>
          )}

          <Button variant="secondary" size="sm" onClick={handleExportActiveTab}>
            <Download size={14} />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {/* Custom Date Range Drawer Row (only shown when Custom is selected) */}
      {timeWindow === 'CUSTOM' && (
        <div className="flex flex-wrap items-end gap-3 p-4 bg-white border border-slate-200 rounded-[4px] shadow-sm">
          <div className="w-48">
            <DatePicker label="From Date" value={dateFrom} onChange={setDateFrom} placeholder="Start date" />
          </div>
          <div className="w-48">
            <DatePicker label="To Date" value={dateTo} onChange={setDateTo} placeholder="End date" />
          </div>
        </div>
      )}

      {/* Top 4 Breathable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm hover:border-violet-200 transition-colors">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                SaaS Revenue Collected
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-2 tracking-tight font-tabular truncate">
                {formatNaira(kpis.saasCollectedKobo)}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                <span className="font-semibold text-amber-700 font-tabular">
                  {formatNaira(kpis.saasPendingKobo)}
                </span>{' '}
                pending / issued
              </p>
            </div>
            <div className="w-10 h-10 rounded-[4px] bg-violet-50 text-[#6D28D9] flex items-center justify-center shrink-0">
              <CreditCard size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm hover:border-emerald-200 transition-colors">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                School Fee Volume (GMV)
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-2 tracking-tight font-tabular truncate">
                {formatNaira(kpis.schoolGmvKobo)}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                <span className="font-semibold text-emerald-700">
                  {kpis.totalReceipts.toLocaleString()} receipts
                </span>{' '}
                &middot; {kpis.paystackConnected}/{kpis.totalSchools} Paystack live
              </p>
            </div>
            <div className="w-10 h-10 rounded-[4px] bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <TrendingUp size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm hover:border-blue-200 transition-colors">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Platform Population
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-2 tracking-tight font-tabular">
                {kpis.totalStudents.toLocaleString()}{' '}
                <span className="text-xs font-semibold text-slate-400">students</span>
              </p>
              <p className="text-xs text-slate-500 mt-2">
                <span className="font-semibold text-slate-800">
                  {kpis.totalPortalUsers.toLocaleString()} users
                </span>{' '}
                across {kpis.activeSchools}/{kpis.totalSchools} active schools
              </p>
            </div>
            <div className="w-10 h-10 rounded-[4px] bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Users size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm hover:border-amber-200 transition-colors">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Gateway Reliability &amp; Support
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-2 tracking-tight font-tabular">
                {kpis.eventSuccessRate}%
              </p>
              <p className="text-xs text-slate-500 mt-2">
                {kpis.totalEvents} events &middot;{' '}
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
            <div className="w-10 h-10 rounded-[4px] bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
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

      {/* TAB 1: PLATFORM OVERVIEW (STRIPE + APPLE INTERACTIVE CHARTS) */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* HERO STRIPE-STYLE INTERACTIVE AREA CHART */}
          <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm">
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {activeTrendPoint ? activeTrendPoint.fullLabel : 'Trailing 12 Months'}
                  </p>
                  <div className="flex flex-wrap items-baseline gap-3 mt-1.5">
                    <span className="text-3xl font-extrabold text-slate-900 tracking-tight font-tabular">
                      {formatTrendValue(activeTrendValue)}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {trendMetric === 'saas'
                        ? activeTrendPoint
                          ? 'paid revenue collected this month'
                          : 'total paid revenue collected'
                        : trendMetric === 'users'
                        ? activeTrendPoint
                          ? 'new portal accounts'
                          : 'total portal accounts created'
                        : activeTrendPoint
                        ? 'recorded platform events'
                        : 'total platform & audit events'}
                    </span>
                  </div>

                  {/* Structured Paid vs. Unpaid Legend & Breakdown Bar (SaaS Revenue mode) */}
                  {trendMetric === 'saas' && (
                    <div className="flex flex-wrap items-center gap-3 mt-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-emerald-50 border border-emerald-200/80 text-emerald-900 font-semibold">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600 shrink-0" />
                        Paid Revenue: <strong className="font-tabular">{formatNaira(activeTrendValue)}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-amber-50 border border-amber-200/80 text-amber-900 font-semibold">
                        <span className="w-2.5 h-2.5 rounded-[2px] border border-dashed border-amber-600 bg-amber-400/50 shrink-0" />
                        Unpaid / Pending: <strong className="font-tabular">{formatNaira(activeUnpaidValue)}</strong>
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        Collection Rate:{' '}
                        <strong className="text-slate-800">
                          {pct(activeTrendValue, activeTrendValue + activeUnpaidValue)}%
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Metric Switcher Pills */}
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-[4px] border border-slate-200/80 self-start">
                  {(
                    [
                      { id: 'activity', label: 'Platform Activity' },
                      { id: 'saas', label: 'SaaS Revenue' },
                      { id: 'users', label: 'Account Growth' },
                    ] as { id: TrendMetric; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setTrendMetric(m.id);
                        setHoveredTrendIdx(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[4px] transition-all cursor-pointer ${
                        trendMetric === m.id
                          ? 'bg-white text-[#6D28D9] shadow-sm'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Full-Bleed Edge-to-Edge Stripe Area Chart with Y-Axis Scale & Dual Paid/Unpaid Series */}
              <div className="w-full overflow-x-auto pt-2">
                <div className="min-w-[560px] flex gap-3">
                  {/* Clean Y-Axis Scale Column */}
                  <div className="w-12 sm:w-14 shrink-0 h-56 flex flex-col justify-between py-2 text-right text-[10px] font-semibold text-slate-400 select-none">
                    {[1, 0.75, 0.5, 0.25, 0].map((t) => (
                      <span key={t}>{formatYAxisTick(trendMax * t)}</span>
                    ))}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div
                      className="relative w-full h-56 select-none"
                      onMouseLeave={() => setHoveredTrendIdx(null)}
                    >
                      {/* Stretched Full-Width SVG Plot (edge-to-edge aligned with Jan–Dec) */}
                      <svg
                        viewBox={`0 0 ${chartW} ${chartH}`}
                        preserveAspectRatio="none"
                        className="w-full h-full block"
                      >
                        <defs>
                          <linearGradient id="hqStripeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#6D28D9" stopOpacity="0.22" />
                            <stop offset="100%" stopColor="#6D28D9" stopOpacity="0.01" />
                          </linearGradient>
                          <linearGradient id="hqPaidAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#059669" stopOpacity="0.24" />
                            <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
                          </linearGradient>
                          <linearGradient id="hqUnpaidAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#D97706" stopOpacity="0.16" />
                            <stop offset="100%" stopColor="#D97706" stopOpacity="0.01" />
                          </linearGradient>
                        </defs>

                        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                          const y = padTop + plotH * (1 - t);
                          return (
                            <line
                              key={t}
                              x1={0}
                              x2={chartW}
                              y1={y}
                              y2={y}
                              stroke="#E2E8F0"
                              strokeWidth="1"
                              vectorEffect="non-scaling-stroke"
                              strokeDasharray={t === 0 ? undefined : '3 3'}
                            />
                          );
                        })}

                        {/* Secondary Series: Unpaid / Pending Invoices (SaaS Revenue mode only) */}
                        {trendMetric === 'saas' && (
                          <>
                            <path
                              d={unpaidAreaPath}
                              fill="url(#hqUnpaidAreaGrad)"
                              className="transition-all duration-500"
                              style={{ opacity: mounted ? 1 : 0 }}
                            />
                            <path
                              d={unpaidLinePath}
                              fill="none"
                              stroke="#D97706"
                              strokeWidth="2.2"
                              strokeDasharray="6 4"
                              vectorEffect="non-scaling-stroke"
                              strokeLinejoin="round"
                              strokeLinecap="round"
                              className="transition-all duration-500"
                            />
                          </>
                        )}

                        {/* Primary Series: Paid Revenue (Emerald) or Activity/Users (Violet) */}
                        <path
                          d={areaPath}
                          fill={trendMetric === 'saas' ? 'url(#hqPaidAreaGrad)' : 'url(#hqStripeAreaGrad)'}
                          className="transition-all duration-500"
                          style={{ opacity: mounted ? 1 : 0 }}
                        />

                        <path
                          d={linePath}
                          fill="none"
                          stroke={trendMetric === 'saas' ? '#059669' : '#6D28D9'}
                          strokeWidth="2.5"
                          vectorEffect="non-scaling-stroke"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          className="transition-all duration-500"
                        />
                      </svg>

                      {/* Crisp Non-Distorted HTML Hover Crosshair, Active Node(s) & Structured Tooltip */}
                      {hoveredTrendIdx !== null && trendPoints[hoveredTrendIdx] && (() => {
                        const pt = trendPoints[hoveredTrendIdx];
                        const unpaidPt = unpaidTrendPoints[hoveredTrendIdx];
                        const leftPct = (pt.x / chartW) * 100;
                        const topPct = (pt.y / chartH) * 100;
                        const unpaidTopPct = unpaidPt ? (unpaidPt.y / chartH) * 100 : 100;
                        return (
                          <>
                            <div
                              className="absolute top-3 bottom-3 w-px border-l border-dashed border-slate-400 pointer-events-none"
                              style={{ left: `${leftPct}%` }}
                            />
                            {trendMetric === 'saas' && unpaidPt && (
                              <div
                                className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full bg-amber-500 border-2 border-white shadow-sm pointer-events-none"
                                style={{ left: `${leftPct}%`, top: `${unpaidTopPct}%` }}
                              />
                            )}
                            <div
                              className={`absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full border-2 border-white shadow-sm pointer-events-none ${
                                trendMetric === 'saas' ? 'bg-emerald-600' : 'bg-[#6D28D9]'
                              }`}
                              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                            />
                            <div
                              className="absolute z-10 -translate-x-1/2 -top-2 px-3 py-1.5 rounded-[4px] bg-slate-900 text-white text-[11px] font-semibold shadow-md whitespace-nowrap pointer-events-none space-y-0.5"
                              style={{
                                left: `${Math.min(86, Math.max(14, leftPct))}%`,
                              }}
                            >
                              <div className="text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                                {monthlySeries[hoveredTrendIdx].fullLabel}
                              </div>
                              {trendMetric === 'saas' ? (
                                <div className="flex items-center gap-3">
                                  <span className="text-emerald-300">
                                    Paid: {formatNaira(pt.val)}
                                  </span>
                                  <span className="text-amber-300">
                                    Unpaid: {formatNaira(unpaidPt?.val || 0)}
                                  </span>
                                </div>
                              ) : (
                                <div>{formatTrendValue(pt.val)}</div>
                              )}
                            </div>
                          </>
                        );
                      })()}

                      {/* Invisible Full-Height Interactive Hover Hit Zones */}
                      <div className="absolute inset-0 flex">
                        {monthlySeries.map((m, idx) => (
                          <div
                            key={m.key}
                            className="flex-1 h-full cursor-crosshair"
                            onMouseEnter={() => setHoveredTrendIdx(idx)}
                          />
                        ))}
                      </div>
                    </div>

                    {/* X-Axis Month Labels (100% Aligned with the 12 Hit Zones) */}
                    <div className="grid grid-cols-12 mt-3">
                      {monthlySeries.map((m, idx) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setHoveredTrendIdx(idx)}
                          onMouseEnter={() => setHoveredTrendIdx(idx)}
                          onMouseLeave={() => setHoveredTrendIdx(null)}
                          className={`text-[11px] font-medium text-center transition-colors cursor-pointer ${
                            hoveredTrendIdx === idx
                              ? trendMetric === 'saas'
                                ? 'text-emerald-700 font-bold'
                                : 'text-[#6D28D9] font-bold'
                              : 'text-slate-400 hover:text-slate-700'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* 2-COLUMN INTERACTIVE VISUALS: APPLE DONUT + STRIPE VERTICAL BAR CHART */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* APPLE-STYLE INTERACTIVE DONUT: Institutions by Category */}
            <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="flex flex-col justify-between h-full space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Institutions by Category</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Hover a ring segment or category to inspect distribution
                    </p>
                  </div>
                  <Badge variant="neutral" size="sm">
                    {scopedSchools.length} total
                  </Badge>
                </div>

                {schoolsByType.length === 0 ? (
                  <div className="py-14 text-center text-xs text-slate-400">
                    No institutions in the selected scope.
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center gap-8 pt-4 pb-3 my-auto">
                    {/* Interactive Donut Ring */}
                    <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                        <circle
                          cx="80"
                          cy="80"
                          r={donutRadius}
                          fill="none"
                          stroke="#F1F5F9"
                          strokeWidth="18"
                        />
                        {donutSlices.map((slice) => {
                          const isActive = hoveredCategory === slice.label;
                          const isDimmed = hoveredCategory !== null && !isActive;
                          return (
                            <circle
                              key={slice.label}
                              cx="80"
                              cy="80"
                              r={donutRadius}
                              fill="none"
                              stroke={slice.color}
                              strokeWidth={isActive ? 22 : 18}
                              strokeDasharray={`${mounted ? slice.dash : 0} ${donutCirc}`}
                              strokeDashoffset={-slice.offset}
                              strokeLinecap="butt"
                              opacity={isDimmed ? 0.28 : 1}
                              className="transition-all duration-300 cursor-pointer"
                              onMouseEnter={() => setHoveredCategory(slice.label)}
                              onMouseLeave={() => setHoveredCategory(null)}
                            />
                          );
                        })}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                        <span className="text-2xl font-extrabold text-slate-900 font-tabular leading-none">
                          {activeCategorySlice ? `${activeCategorySlice.share}%` : scopedSchools.length}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 mt-1 line-clamp-2">
                          {activeCategorySlice ? activeCategorySlice.label : 'Institutions'}
                        </span>
                      </div>
                    </div>

                    {/* Interactive Legend Rows */}
                    <div className="flex-1 w-full space-y-3">
                      {donutSlices.map((slice) => {
                        const isActive = hoveredCategory === slice.label;
                        return (
                          <div
                            key={slice.label}
                            onMouseEnter={() => setHoveredCategory(slice.label)}
                            onMouseLeave={() => setHoveredCategory(null)}
                            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-[4px] border transition-all cursor-pointer ${
                              isActive
                                ? 'bg-violet-50/70 border-violet-200 shadow-xs'
                                : 'bg-slate-50/60 border-transparent hover:border-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                                style={{ backgroundColor: slice.color }}
                              />
                              <span className="text-xs font-semibold text-slate-800 truncate">
                                {slice.label}
                              </span>
                            </div>
                            <div className="text-xs font-tabular shrink-0">
                              <span className="font-bold text-slate-900">{slice.count}</span>
                              <span className="text-slate-400 ml-1.5">({slice.share}%)</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </Card>

            {/* STRIPE-STYLE VERTICAL COLUMN CHART: Gateway & Feature Adoption */}
            <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="flex flex-col justify-between h-full space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Gateway &amp; Feature Adoption</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {hoveredAdoptionIdx !== null
                        ? `${adoptionStats[hoveredAdoptionIdx].label}: ${adoptionStats[hoveredAdoptionIdx].count} of ${scopedSchools.length} schools (${adoptionStats[hoveredAdoptionIdx].share}%)`
                        : 'Hover any column to inspect connected school coverage'}
                    </p>
                  </div>
                  <div className="w-8 h-8 rounded-[4px] bg-violet-50 text-[#6D28D9] flex items-center justify-center shrink-0">
                    <Globe size={15} />
                  </div>
                </div>

                <div className="pt-2">
                  <div className="relative h-48 flex items-end justify-between gap-3 sm:gap-5 px-2 pb-1 border-b border-slate-200">
                    <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-100 pointer-events-none" />
                    <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100 pointer-events-none" />

                    {adoptionStats.map((item, idx) => {
                      const isHovered = hoveredAdoptionIdx === idx;
                      const isDimmed = hoveredAdoptionIdx !== null && !isHovered;
                      const barHeightPct = mounted ? Math.max(item.count > 0 ? 12 : 4, item.share) : 0;
                      return (
                        <div
                          key={item.short}
                          onMouseEnter={() => setHoveredAdoptionIdx(idx)}
                          onMouseLeave={() => setHoveredAdoptionIdx(null)}
                          className="flex-1 h-full flex flex-col items-center justify-end gap-2 cursor-pointer group"
                        >
                          <span
                            className={`text-[11px] font-bold font-tabular transition-all ${
                              isHovered ? 'text-slate-900 scale-105' : 'text-slate-500'
                            }`}
                          >
                            {item.share}%
                          </span>
                          <div className="w-full max-w-[44px] flex-1 flex items-end">
                            <div
                              className="w-full rounded-t-[4px] transition-all duration-300"
                              style={{
                                height: `${barHeightPct}%`,
                                backgroundColor: item.count > 0 ? item.color : '#E2E8F0',
                                opacity: isDimmed ? 0.35 : 1,
                                transform: isHovered ? 'translateY(-2px)' : 'none',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:gap-5 px-2 mt-3">
                    {adoptionStats.map((item, idx) => (
                      <div
                        key={item.short}
                        onMouseEnter={() => setHoveredAdoptionIdx(idx)}
                        onMouseLeave={() => setHoveredAdoptionIdx(null)}
                        className="flex-1 text-center cursor-pointer"
                      >
                        <p
                          className={`text-xs font-semibold truncate ${
                            hoveredAdoptionIdx === idx ? 'text-[#6D28D9]' : 'text-slate-700'
                          }`}
                        >
                          {item.short}
                        </p>
                        <p className="text-[11px] text-slate-400 font-tabular">
                          {item.count}/{scopedSchools.length}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* 2-COLUMN SECONDARY VISUALS: ONBOARDING FUNNEL + ROLE DISTRIBUTION */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ONBOARDING PIPELINE FUNNEL */}
            <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Onboarding Pipeline Funnel</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Lead progression from first inquiry to live school tenant
                    </p>
                  </div>
                  <Badge variant="primary" size="sm">
                    {scopedLeads.length} leads
                  </Badge>
                </div>

                {scopedLeads.length === 0 ? (
                  <div className="py-12 px-6 text-center bg-slate-50/70 border border-dashed border-slate-200 rounded-[4px] space-y-2.5">
                    <div className="w-10 h-10 mx-auto rounded-[4px] bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                      <Layers size={18} />
                    </div>
                    <p className="text-xs font-semibold text-slate-700">No onboarding leads yet</p>
                    <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed">
                      As prospective schools request demos or trials, conversion stages will populate here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 pt-1">
                    {onboardingFunnel.map((stage) => (
                      <div key={stage.key} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">{stage.label}</span>
                          <span className="text-slate-500 font-tabular">
                            <strong className="text-slate-900">{stage.count}</strong> ({stage.share}%)
                          </span>
                        </div>
                        <div className="h-3 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                          <div
                            className="h-full rounded-[4px] transition-all duration-500"
                            style={{
                              width: `${stage.count > 0 ? Math.max(6, stage.share) : 0}%`,
                              backgroundColor: stage.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {/* STRIPE-STYLE PROPORTION BAR: Portal Accounts by Role */}
            <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Portal Accounts by Role</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Active role composition across all scoped institutions
                    </p>
                  </div>
                  <Badge variant="neutral" size="sm">
                    {scopedUsers.length} accounts
                  </Badge>
                </div>

                {roleDistribution.length === 0 ? (
                  <div className="py-12 px-6 text-center bg-slate-50/70 border border-dashed border-slate-200 rounded-[4px]">
                    <p className="text-xs text-slate-500">No portal user accounts recorded in this scope.</p>
                  </div>
                ) : (
                  <div className="space-y-6 pt-1">
                    {/* Segmented Multi-Color Bar */}
                    <div className="h-3.5 w-full bg-slate-100 rounded-[4px] overflow-hidden flex gap-0.5">
                      {roleDistribution.map((r) => {
                        const isDimmed = hoveredRole !== null && hoveredRole !== r.role;
                        return (
                          <div
                            key={r.role}
                            onMouseEnter={() => setHoveredRole(r.role)}
                            onMouseLeave={() => setHoveredRole(null)}
                            className="h-full transition-all duration-300 cursor-pointer first:rounded-l-[4px] last:rounded-r-[4px]"
                            style={{
                              width: `${Math.max(4, r.share)}%`,
                              backgroundColor: r.color,
                              opacity: isDimmed ? 0.3 : 1,
                            }}
                            title={`${r.label}: ${r.count} (${r.share}%)`}
                          />
                        );
                      })}
                    </div>

                    {/* Breathable Role Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {roleDistribution.map((r) => {
                        const isActive = hoveredRole === r.role;
                        return (
                          <div
                            key={r.role}
                            onMouseEnter={() => setHoveredRole(r.role)}
                            onMouseLeave={() => setHoveredRole(null)}
                            className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-[4px] border transition-all cursor-pointer ${
                              isActive
                                ? 'bg-violet-50/70 border-violet-200 shadow-xs'
                                : 'bg-slate-50/70 border-slate-200/70 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                                style={{ backgroundColor: r.color }}
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">{r.label}</p>
                                <p className="text-[10px] text-slate-400">{r.role}</p>
                              </div>
                            </div>
                            <div className="text-right font-tabular shrink-0">
                              <p className="text-xs font-bold text-slate-900">{r.count}</p>
                              <p className="text-[10px] text-slate-500">{r.share}%</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>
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
                      {row.college_id} &middot;{' '}
                      {getInstitutionProfile(row.institution_type)?.label || row.institution_type}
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
                    <div className="flex items-center justify-between text-xs font-tabular">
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
                  <span className="font-semibold text-slate-800 font-tabular">
                    {row.user_count.toLocaleString()}
                  </span>
                ),
              },
              {
                key: 'revenue_kobo',
                header: 'Fee Volume (GMV)',
                render: (row) => (
                  <div className="font-tabular">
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
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Revenue Breakdown by Plan Tier</h2>
                <p className="text-xs text-slate-500 mt-0.5">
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
                    <span className="font-medium text-slate-800 font-tabular">{formatNaira(p.priceKobo)}</span>
                  ),
                },
                {
                  key: 'schoolCount',
                  header: 'Subscribed Schools',
                  render: (p) => <span className="font-semibold text-slate-900 font-tabular">{p.schoolCount}</span>,
                },
                {
                  key: 'collectedKobo',
                  header: 'Collected Revenue',
                  render: (p) => (
                    <span className="font-bold text-emerald-700 font-tabular">
                      {formatNaira(p.collectedKobo)}
                    </span>
                  ),
                },
                {
                  key: 'pendingKobo',
                  header: 'Pending / Overdue',
                  render: (p) => (
                    <span className="font-semibold text-amber-700 font-tabular">
                      {formatNaira(p.pendingKobo)}
                    </span>
                  ),
                },
              ]}
            />
          </Card>

          <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Granular SaaS Invoice Ledger</h2>
              <p className="text-xs text-slate-500 mt-0.5">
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
                    <span className="font-bold text-slate-900 font-tabular">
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
            <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Integration Delivery by Gateway</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Live success vs failure volume across Paystack, Resend, Termii, and UseOneID
                    </p>
                  </div>
                  <div className="w-8 h-8 rounded-[4px] bg-violet-50 text-[#6D28D9] flex items-center justify-center shrink-0">
                    <ShieldCheck size={15} />
                  </div>
                </div>
                {gatewayBreakdown.length === 0 ? (
                  <div className="py-12 px-6 text-center bg-slate-50/70 border border-dashed border-slate-200 rounded-[4px] space-y-2.5">
                    <div className="w-10 h-10 mx-auto rounded-[4px] bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                      <Activity size={18} />
                    </div>
                    <p className="text-xs font-semibold text-slate-700">No gateway events yet</p>
                    <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed">
                      Webhook verifications, emails, and SMS deliveries will chart here in real time.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 pt-1">
                    {gatewayBreakdown.map((g) => {
                      const rate = pct(g.success, g.total);
                      return (
                        <div key={g.gateway} className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">{g.gateway}</span>
                            <span className="text-slate-600 font-tabular">
                              <strong className="text-emerald-700">{g.success} ok</strong> &middot;{' '}
                              <span className={g.failed > 0 ? 'text-rose-600 font-semibold' : ''}>
                                {g.failed} failed
                              </span>{' '}
                              ({rate}%)
                            </span>
                          </div>
                          <div className="h-3 w-full bg-slate-100 rounded-[4px] overflow-hidden">
                            <div
                              className={`h-full rounded-[4px] transition-all duration-300 ${
                                rate >= 95 ? 'bg-emerald-600' : rate >= 80 ? 'bg-amber-500' : 'bg-rose-600'
                              }`}
                              style={{ width: `${Math.max(5, rate)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>

            {/* Interactive Breathable Audit Actions Chart */}
            <Card className="p-4 sm:p-5 border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Top System Audit Actions</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Most frequent administrative and security events recorded
                    </p>
                  </div>
                  <Badge variant="neutral" size="sm">
                    {scopedAudits.length} events
                  </Badge>
                </div>
                {auditActionBreakdown.length === 0 ? (
                  <div className="py-12 px-6 text-center bg-slate-50/70 border border-dashed border-slate-200 rounded-[4px]">
                    <p className="text-xs text-slate-500">No audit events recorded in this scope.</p>
                  </div>
                ) : (
                  <div className="space-y-3.5 pt-1">
                    {auditActionBreakdown.map((a, idx) => {
                      const isHovered = hoveredAuditIdx === idx;
                      const isDimmed = hoveredAuditIdx !== null && !isHovered;
                      return (
                        <div
                          key={a.action}
                          onMouseEnter={() => setHoveredAuditIdx(idx)}
                          onMouseLeave={() => setHoveredAuditIdx(null)}
                          className={`p-3.5 rounded-[4px] border transition-all cursor-pointer space-y-2 ${
                            isHovered
                              ? 'bg-violet-50/70 border-violet-200 shadow-xs'
                              : 'bg-slate-50/50 border-slate-200/60 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="font-semibold text-slate-900 truncate">{a.label}</span>
                            <span className="text-slate-600 font-tabular shrink-0">
                              <strong className="text-slate-900">{a.count}</strong>{' '}
                              <span className="text-slate-400">({a.share}%)</span>
                            </span>
                          </div>
                          <div className="h-2.5 w-full bg-white rounded-[4px] overflow-hidden border border-slate-200/60">
                            <div
                              className="h-full rounded-[4px] transition-all duration-300"
                              style={{
                                width: `${Math.max(6, a.share)}%`,
                                backgroundColor: a.color,
                                opacity: isDimmed ? 0.35 : 1,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Granular Integration Events Table */}
          <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Granular Gateway Event Log</h2>
              <p className="text-xs text-slate-500 mt-0.5">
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
                <span>Edit School Config</span>
                <ArrowUpRight size={13} />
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-[4px] border border-slate-200 bg-slate-50">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Students</p>
                <p className="text-lg font-bold text-slate-900 mt-0.5 font-tabular">
                  {drillSchool.student_count.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 rounded-[4px] border border-slate-200 bg-slate-50">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Portal Users</p>
                <p className="text-lg font-bold text-slate-900 mt-0.5 font-tabular">
                  {drillData.users.length.toLocaleString()}
                </p>
              </div>
              <div className="p-3.5 rounded-[4px] border border-slate-200 bg-slate-50">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Fee Volume</p>
                <p className="text-lg font-bold text-emerald-700 mt-0.5 font-tabular">
                  {formatNaira(drillSchool.revenue_kobo || 0)}
                </p>
              </div>
              <div className="p-3.5 rounded-[4px] border border-slate-200 bg-slate-50">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Open Tickets</p>
                <p className="text-lg font-bold text-slate-900 mt-0.5 font-tabular">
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
                    render: (i) => <span className="font-semibold font-tabular">{formatNaira(i.amount_kobo || 0)}</span>,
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
                    render: (a) => (
                      <span className="font-semibold text-slate-800">{humanizeAuditAction(a.action)}</span>
                    ),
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

import React from 'react';
import { Card, Button, Badge } from '@campusone/ui';
import { formatNaira, getInstitutionProfile } from '@campusone/contracts';
import {
  Building2,
  Users,
  ShieldCheck,
  CreditCard,
  LifeBuoy,
  TrendingUp,
  ExternalLink,
  PauseCircle,
  CheckCircle2,
  Eye,
  ArrowRight,
} from 'lucide-react';
import type { HQSnapshot, HQSchool } from './hqApi.ts';
import { formatSubdomain } from './hqDomain.ts';

interface HQOverviewSectionProps {
  snapshot: HQSnapshot;
  togglingId: string | null;
  getSchoolUrl: (s: HQSchool) => string;
  getSchoolLogo: (s: HQSchool) => string;
  onViewDrawer: (s: HQSchool) => void;
  onToggleSchool: (s: HQSchool) => void;
  onNavigate: (route: 'schools' | 'pipeline' | 'billing' | 'domains' | 'health' | 'broadcasts' | 'audit') => void;
}

const DONUT_COLORS = ['#0F7640', '#1D4ED8', '#D97706', '#7C3AED', '#0E7490'];

export const HQOverviewSection: React.FC<HQOverviewSectionProps> = ({
  snapshot,
  togglingId,
  getSchoolUrl,
  getSchoolLogo,
  onViewDrawer,
  onToggleSchool,
  onNavigate,
}) => {
  const { summary, schools, audits, subscriptions = [], plans = [], leads = [] } = snapshot;

  // Apple-style mount animation trigger (respects prefers-reduced-motion)
  const [chartsAnimated, setChartsAnimated] = React.useState(false);
  const [hoveredBucket, setHoveredBucket] = React.useState<string | null>(null);
  const [hoveredSchoolId, setHoveredSchoolId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setChartsAnimated(true);
      return;
    }
    const raf = window.requestAnimationFrame(() => setChartsAnimated(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const typeBuckets = React.useMemo(() => {
    const map = new Map<string, { count: number; students: number; accounts: number; revenueKobo: number }>();
    for (const s of schools) {
      const label = getInstitutionProfile(s.institution_type).label;
      const cur = map.get(label) || { count: 0, students: 0, accounts: 0, revenueKobo: 0 };
      cur.count += 1;
      cur.students += Number(s.student_count || 0);
      cur.accounts += Number(s.user_count || 0);
      cur.revenueKobo += Number(s.revenue_kobo || 0);
      map.set(label, cur);
    }
    return Array.from(map.entries()).map(([label, stats], idx) => ({
      label,
      ...stats,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
    }));
  }, [schools]);

  const totalForDonut = Math.max(1, schools.length);
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;
  const donutSegments = typeBuckets.map((b) => {
    const fraction = b.count / totalForDonut;
    const length = fraction * donutCircumference;
    const seg = { ...b, pct: Math.round(fraction * 100), length, offset: runningOffset };
    runningOffset += length;
    return seg;
  });

  const activeDonutSeg = hoveredBucket
    ? donutSegments.find((seg) => seg.label === hoveredBucket) || null
    : null;

  const maxBarValue = Math.max(
    10,
    ...schools.map((s) => Math.max(s.student_count, s.user_count))
  );

  const intCounts = {
    paystack: schools.filter((s) => s.integrations_status?.paystack).length,
    useoneid: schools.filter((s) => s.integrations_status?.useoneid).length,
    email: schools.filter((s) => s.integrations_status?.email).length,
    sms: schools.filter((s) => s.integrations_status?.sms).length,
  };

  const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE').length;
  const trialSubs = subscriptions.filter((s) => s.status === 'TRIAL').length;
  const pastDueSubs = subscriptions.filter((s) => s.status === 'PAST_DUE' || s.status === 'SUSPENDED').length;
  const activeLeads = leads.filter((l) => l.stage !== 'CONVERTED' && l.stage !== 'LOST').length;

  return (
    <div className="space-y-6">
      {/* ─── ROW 1: 6 EXECUTIVE KPI CARDS ─── */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Institutions</span>
              <Building2 size={16} className="text-[#0F7640]" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900">{summary.totalSchools}</p>
            <span className="text-[11px] text-emerald-700 font-medium block">{summary.activeSchools} active</span>
          </div>
        </Card>

        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Total Students</span>
              <Users size={16} className="text-[#0F7640]" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900">{summary.totalStudents.toLocaleString()}</p>
            <span className="text-[11px] text-slate-500 block">Across all schools</span>
          </div>
        </Card>

        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Portal Accounts</span>
              <ShieldCheck size={16} className="text-[#0F7640]" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900">{summary.totalUsers.toLocaleString()}</p>
            <span className="text-[11px] text-slate-500 block">Admins, staff &amp; students</span>
          </div>
        </Card>

        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">School Fee Volume</span>
              <CreditCard size={16} className="text-[#0F7640]" />
            </div>
            <p className="text-xl font-extrabold text-slate-900 truncate">{formatNaira(summary.totalRevenueKobo)}</p>
            <span className="text-[11px] text-slate-500 block">Verified receipts</span>
          </div>
        </Card>

        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">SaaS Collected</span>
              <TrendingUp size={16} className="text-[#1D4ED8]" />
            </div>
            <p className="text-xl font-extrabold text-slate-900 truncate">
              {formatNaira(summary.saasCollectedKobo || 0)}
            </p>
            <span className="text-[11px] text-slate-500 block">
              Pending: {formatNaira(summary.saasPendingKobo || 0)}
            </span>
          </div>
        </Card>

        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Open Tickets</span>
              <LifeBuoy size={16} className="text-amber-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900">{summary.openTickets}</p>
            <span className="text-[11px] text-slate-500 block">
              {activeLeads} active {activeLeads === 1 ? 'lead' : 'leads'}
            </span>
          </div>
        </Card>
      </div>

      {/* ─── ROW 2: CHARTS & PLATFORM HEALTH ANALYTICS ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Adoption &amp; Enrollment by Institution</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Live comparison of enrolled students vs. active portal accounts per school
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#0F7640] inline-block" />
                  Students
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1D4ED8] inline-block" />
                  Portal Accounts
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {schools.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No institutions provisioned yet.</p>
              ) : (
                schools.slice(0, 6).map((s, idx) => {
                  const stuPct = Math.max(s.student_count > 0 ? 4 : 0, Math.round((s.student_count / maxBarValue) * 100));
                  const usrPct = Math.max(s.user_count > 0 ? 4 : 0, Math.round((s.user_count / maxBarValue) * 100));
                  const quotaMax = Math.max(1, Number(s.max_students || 500));
                  const quotaPct = Math.min(100, Math.round((s.student_count / quotaMax) * 100));
                  const isHovered = hoveredSchoolId === s.college_id;
                  return (
                    <div
                      key={s.college_id}
                      onMouseEnter={() => setHoveredSchoolId(s.college_id)}
                      onMouseLeave={() => setHoveredSchoolId(null)}
                      onClick={() => onViewDrawer(s)}
                      className={`p-2.5 -mx-2.5 rounded-[4px] space-y-1.5 cursor-pointer transition-colors duration-200 ${
                        isHovered ? 'bg-slate-50' : 'bg-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2 h-2 rounded-[2px] shrink-0 transition-transform duration-200"
                            style={{
                              backgroundColor: s.primary_color || '#0F7640',
                              transform: isHovered ? 'scale(1.3)' : 'scale(1)',
                            }}
                          />
                          <span className="font-semibold text-slate-800 truncate">{s.institution_name}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {s.student_count} students &bull; {s.user_count} accounts &bull; {quotaPct}% quota
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="w-full h-2.5 bg-slate-100 rounded-[4px] overflow-hidden">
                          <div
                            className="h-full bg-[#0F7640] rounded-[4px]"
                            style={{
                              width: chartsAnimated ? `${stuPct}%` : '0%',
                              transition: `width 780ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 70}ms`,
                            }}
                          />
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-[4px] overflow-hidden">
                          <div
                            className="h-full bg-[#1D4ED8] rounded-[4px]"
                            style={{
                              width: chartsAnimated ? `${usrPct}%` : '0%',
                              transition: `width 880ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 70 + 80}ms`,
                            }}
                          />
                        </div>
                      </div>
                      {isHovered && (
                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 border-t border-slate-200/70">
                          <span>
                            Fee Volume: <strong className="text-slate-900">{formatNaira(s.revenue_kobo)}</strong>
                          </span>
                          <span>
                            Quota: <strong className="text-slate-900">{s.student_count} / {quotaMax.toLocaleString()}</strong>
                          </span>
                          <span className="text-[#0F7640] font-semibold">Click to inspect &rarr;</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {[
                { label: 'Paystack Live', val: intCounts.paystack },
                { label: 'UseOneID KYC', val: intCounts.useoneid },
                { label: 'Resend Email', val: intCounts.email },
                { label: 'Termii SMS', val: intCounts.sms },
              ].map((item) => (
                <div key={item.label} className="p-3 bg-slate-50 border border-slate-200/80 rounded-[4px]">
                  <span className="text-[11px] text-slate-500 block">{item.label}</span>
                  <span className="text-sm font-bold text-slate-900 mt-0.5 block">
                    {item.val} <span className="text-[11px] font-normal text-slate-400">/ {schools.length}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-5">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Institution Mix &amp; Subscriptions</h2>
              <p className="text-xs text-slate-500 mt-0.5">Breakdown by education tier and commercial plan state</p>
            </div>

            <div className="py-2 flex flex-col sm:flex-row items-center gap-6">
              <div className="relative w-36 h-36 shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90 overflow-visible">
                  <circle cx="60" cy="60" r={donutRadius} fill="none" stroke="#F1F5F9" strokeWidth="14" />
                  {donutSegments.map((seg, idx) => {
                    const isActive = hoveredBucket === seg.label;
                    const isDimmed = hoveredBucket !== null && !isActive;
                    const drawnLength = chartsAnimated ? seg.length : 0;
                    return (
                      <circle
                        key={seg.label}
                        cx="60"
                        cy="60"
                        r={donutRadius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={isActive ? 17 : 14}
                        strokeDasharray={`${drawnLength} ${donutCircumference - drawnLength}`}
                        strokeDashoffset={-seg.offset}
                        opacity={isDimmed ? 0.32 : 1}
                        className="cursor-pointer"
                        style={{
                          transition: `stroke-dasharray 820ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 90}ms, stroke-width 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out`,
                        }}
                        onMouseEnter={() => setHoveredBucket(seg.label)}
                        onMouseLeave={() => setHoveredBucket(null)}
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-3 text-center">
                  <span className="text-xl font-extrabold text-slate-900 leading-none transition-all duration-200">
                    {activeDonutSeg ? activeDonutSeg.count : schools.length}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase mt-1 truncate max-w-[78px]">
                    {activeDonutSeg ? `${activeDonutSeg.pct}% Share` : 'Schools'}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 text-xs">
                {donutSegments.map((b) => {
                  const isActive = hoveredBucket === b.label;
                  return (
                    <div
                      key={b.label}
                      onMouseEnter={() => setHoveredBucket(b.label)}
                      onMouseLeave={() => setHoveredBucket(null)}
                      className={`px-2.5 py-1.5 rounded-[4px] flex items-center justify-between gap-2 cursor-pointer transition-colors duration-200 ${
                        isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 text-slate-700 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0 transition-transform duration-200"
                          style={{
                            backgroundColor: b.color,
                            transform: isActive ? 'scale(1.25)' : 'scale(1)',
                          }}
                        />
                        <span className={`truncate ${isActive ? 'font-semibold text-slate-900' : ''}`}>
                          {b.label}
                        </span>
                      </span>
                      <span className="font-bold text-slate-900 shrink-0">
                        {b.count} ({b.pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Interactive Hover Stats Readout */}
            <div
              className={`px-3 py-2.5 rounded-[4px] border text-xs transition-all duration-200 ${
                activeDonutSeg
                  ? 'bg-slate-900 border-slate-800 text-white'
                  : 'bg-slate-50 border-slate-200/80 text-slate-500'
              }`}
            >
              {activeDonutSeg ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold truncate">{activeDonutSeg.label}</span>
                  <span className="text-[11px] text-slate-200">
                    {activeDonutSeg.students} students &bull; {activeDonutSeg.accounts} logins &bull;{' '}
                    <strong>{formatNaira(activeDonutSeg.revenueKobo)}</strong>
                  </span>
                </div>
              ) : (
                <span className="text-[11px]">
                  Hover any chart slice or institution row to inspect live enrollment and revenue stats.
                </span>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">Subscription Status</span>
                <Button size="sm" variant="secondary" rightIcon={<ArrowRight size={12} />} onClick={() => onNavigate('billing')}>
                  Billing
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-[4px] bg-emerald-50 border border-emerald-200/80">
                  <span className="text-base font-extrabold text-emerald-800 block">{activeSubs}</span>
                  <span className="text-[10px] font-semibold text-emerald-700 uppercase">Active</span>
                </div>
                <div className="p-3 rounded-[4px] bg-amber-50 border border-amber-200/80">
                  <span className="text-base font-extrabold text-amber-800 block">{trialSubs}</span>
                  <span className="text-[10px] font-semibold text-amber-700 uppercase">Trial</span>
                </div>
                <div className="p-3 rounded-[4px] bg-rose-50 border border-rose-200/80">
                  <span className="text-base font-extrabold text-rose-800 block">{pastDueSubs}</span>
                  <span className="text-[10px] font-semibold text-rose-700 uppercase">Past Due</span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* ─── ROW 3: PROVISIONED INSTITUTIONS + RECENT PLATFORM ACTIVITY ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Provisioned Institutions</h2>
            <Button size="sm" variant="secondary" rightIcon={<ArrowRight size={12} />} onClick={() => onNavigate('schools')}>
              View Directory
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schools.map((s) => {
              const logo = getSchoolLogo(s);
              const sub = subscriptions.find((x) => x.college_id === s.college_id);
              const plan = plans.find((p) => p.id === sub?.plan_id);
              return (
                <Card key={s.college_id} className="border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="space-y-4">
                    <div className="flex items-start gap-3">
                      {logo ? (
                        <img
                          src={logo}
                          alt={s.institution_name}
                          className="w-11 h-11 rounded-[4px] object-contain bg-white border border-slate-200 p-1 shrink-0"
                        />
                      ) : (
                        <div
                          className="w-11 h-11 rounded-[4px] text-white font-extrabold text-xs flex items-center justify-center shrink-0"
                          style={{ backgroundColor: s.primary_color || '#0F7640' }}
                        >
                          {(s.institution_acronym || s.college_id).slice(0, 4).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{s.institution_name}</h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="primary" size="sm">{getInstitutionProfile(s.institution_type).label}</Badge>
                          <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                            {s.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                          </Badge>
                          {plan && <Badge variant="neutral" size="sm">{plan.name}</Badge>}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200/80 rounded-[4px] text-xs">
                      <div>
                        <span className="text-[11px] text-slate-500 block">Students / Logins</span>
                        <span className="font-bold text-slate-900 mt-0.5 block">{s.student_count} &bull; {s.user_count}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Fee Volume</span>
                        <span className="font-bold text-slate-900 mt-0.5 block">{formatNaira(s.revenue_kobo)}</span>
                      </div>
                      <div className="col-span-2 pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate">{s.custom_domain || formatSubdomain(s.subdomain)}</span>
                        <span className="shrink-0 font-medium text-slate-600">
                          {s.integrations_status?.paystack ? 'Paystack Active' : 'No Gateway'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<ExternalLink size={12} />}
                          onClick={() => window.open(getSchoolUrl(s), '_blank', 'noopener,noreferrer')}
                        >
                          Open Portal
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Eye size={12} />}
                          onClick={() => onViewDrawer(s)}
                        >
                          Details
                        </Button>
                      </div>
                      {s.college_id !== 'bethsaida' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={togglingId === s.college_id}
                          leftIcon={s.is_active !== false ? <PauseCircle size={12} /> : <CheckCircle2 size={12} />}
                          onClick={() => onToggleSchool(s)}
                        >
                          {s.is_active !== false ? 'Pause' : 'Activate'}
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Right (4 cols): Recent Cross-School Activity Feed (No decorative icon) */}
        <Card className="lg:col-span-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Recent Platform Activity</h2>
              <Button size="sm" variant="secondary" onClick={() => onNavigate('audit')}>
                Full Log
              </Button>
            </div>

            <div className="divide-y divide-slate-100">
              {audits.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No platform activity logged yet.</p>
              ) : (
                audits.slice(0, 7).map((a) => (
                  <div key={a.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 truncate">{a.action.replace(/_/g, ' ')}</span>
                      <Badge variant="neutral" size="sm">{(a.college_id || 'bethsaida').toUpperCase()}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate">{a.actor_id} ({a.actor_role})</span>
                      <span className="shrink-0">{String(a.timestamp || '').replace('T', ' ').slice(5, 16)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2.5">
              <Button size="sm" variant="secondary" onClick={() => onNavigate('pipeline')}>
                Pipeline ({activeLeads})
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onNavigate('health')}>
                Health &amp; Usage
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

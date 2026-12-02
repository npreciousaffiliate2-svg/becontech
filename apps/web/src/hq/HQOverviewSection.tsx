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
  Activity,
  Sliders,
  ArrowRight,
} from 'lucide-react';
import type {
  HQSnapshot,
  HQSchool,
} from './hqApi.ts';

interface HQOverviewSectionProps {
  snapshot: HQSnapshot;
  togglingId: string | null;
  getSchoolUrl: (s: HQSchool) => string;
  getSchoolLogo: (s: HQSchool) => string;
  onInspectSchool: (s: HQSchool) => void;
  onToggleSchool: (s: HQSchool) => void;
  onNavigate: (route: 'schools' | 'pipeline' | 'billing' | 'domains' | 'health' | 'broadcasts' | 'audit') => void;
}

const DONUT_COLORS = ['#0F7640', '#1D4ED8', '#D97706', '#7C3AED', '#0E7490'];

export const HQOverviewSection: React.FC<HQOverviewSectionProps> = ({
  snapshot,
  togglingId,
  getSchoolUrl,
  getSchoolLogo,
  onInspectSchool,
  onToggleSchool,
  onNavigate,
}) => {
  const { summary, schools, audits, subscriptions = [], plans = [], leads = [] } = snapshot;

  // 1. Institution Type distribution for Donut Chart
  const typeBuckets = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const s of schools) {
      const label = getInstitutionProfile(s.institution_type).label;
      map.set(label, (map.get(label) || 0) + 1);
    }
    return Array.from(map.entries()).map(([label, count], idx) => ({
      label,
      count,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
    }));
  }, [schools]);

  // 2. Donut SVG math
  const totalForDonut = Math.max(1, schools.length);
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;
  const donutSegments = typeBuckets.map((b) => {
    const fraction = b.count / totalForDonut;
    const length = fraction * donutCircumference;
    const seg = { ...b, length, offset: runningOffset };
    runningOffset += length;
    return seg;
  });

  // 3. Bar chart scale for Students & Portal Accounts per school
  const maxBarValue = Math.max(
    10,
    ...schools.map((s) => Math.max(s.student_count, s.user_count))
  );

  // 4. Integration adoption counts
  const intCounts = {
    paystack: schools.filter((s) => s.integrations_status?.paystack).length,
    useoneid: schools.filter((s) => s.integrations_status?.useoneid).length,
    email: schools.filter((s) => s.integrations_status?.email).length,
    sms: schools.filter((s) => s.integrations_status?.sms).length,
  };

  // 5. Subscription status summary
  const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE').length;
  const trialSubs = subscriptions.filter((s) => s.status === 'TRIAL').length;
  const pastDueSubs = subscriptions.filter((s) => s.status === 'PAST_DUE' || s.status === 'SUSPENDED').length;
  const activeLeads = leads.filter((l) => l.stage !== 'CONVERTED' && l.stage !== 'LOST').length;

  return (
    <div className="space-y-6">
      {/* ─── ROW 1: 6 EXECUTIVE KPI CARDS ─── */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Institutions</span>
            <Building2 size={16} className="text-[#0F7640]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1.5">{summary.totalSchools}</p>
          <span className="text-[11px] text-emerald-700 font-medium">{summary.activeSchools} active</span>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Total Students</span>
            <Users size={16} className="text-[#0F7640]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1.5">{summary.totalStudents.toLocaleString()}</p>
          <span className="text-[11px] text-slate-500">Across all schools</span>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Portal Accounts</span>
            <ShieldCheck size={16} className="text-[#0F7640]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1.5">{summary.totalUsers.toLocaleString()}</p>
          <span className="text-[11px] text-slate-500">Admins, staff &amp; students</span>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">School Fee Volume</span>
            <CreditCard size={16} className="text-[#0F7640]" />
          </div>
          <p className="text-xl font-extrabold text-slate-900 mt-1.5 truncate">{formatNaira(summary.totalRevenueKobo)}</p>
          <span className="text-[11px] text-slate-500">Verified receipts</span>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">SaaS Collected</span>
            <TrendingUp size={16} className="text-[#1D4ED8]" />
          </div>
          <p className="text-xl font-extrabold text-slate-900 mt-1.5 truncate">
            {formatNaira(summary.saasCollectedKobo || 0)}
          </p>
          <span className="text-[11px] text-slate-500">
            Pending: {formatNaira(summary.saasPendingKobo || 0)}
          </span>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Open Tickets</span>
            <LifeBuoy size={16} className="text-amber-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1.5">{summary.openTickets}</p>
          <span className="text-[11px] text-slate-500">
            {activeLeads} active {activeLeads === 1 ? 'lead' : 'leads'}
          </span>
        </Card>
      </div>

      {/* ─── ROW 2: CHARTS & PLATFORM HEALTH ANALYTICS ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left (7 cols): Grouped Bar Chart — Students & Portal Accounts by Institution */}
        <Card className="lg:col-span-7 p-5 border border-slate-200 rounded-[4px] shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Adoption &amp; Enrollment by Institution</h2>
              <p className="text-xs text-slate-500">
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

          <div className="pt-5 space-y-4">
            {schools.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No institutions provisioned yet.</p>
            ) : (
              schools.slice(0, 6).map((s) => {
                const stuPct = Math.max(s.student_count > 0 ? 4 : 0, Math.round((s.student_count / maxBarValue) * 100));
                const usrPct = Math.max(s.user_count > 0 ? 4 : 0, Math.round((s.user_count / maxBarValue) * 100));
                const quotaMax = Math.max(1, Number(s.max_students || 500));
                const quotaPct = Math.min(100, Math.round((s.student_count / quotaMax) * 100));
                return (
                  <div key={s.college_id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: s.primary_color || '#0F7640' }}
                        />
                        <span className="font-semibold text-slate-800 truncate">{s.institution_name}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {s.student_count} students &bull; {s.user_count} accounts &bull; {quotaPct}% quota
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="w-full h-2.5 bg-slate-100 rounded-[4px] overflow-hidden">
                        <div
                          className="h-full bg-[#0F7640] rounded-[4px] transition-all duration-300"
                          style={{ width: `${stuPct}%` }}
                        />
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-[4px] overflow-hidden">
                        <div
                          className="h-full bg-[#1D4ED8] rounded-[4px] transition-all duration-300"
                          style={{ width: `${usrPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Integration Adoption Mini-Bar */}
          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { label: 'Paystack Live', val: intCounts.paystack },
              { label: 'UseOneID KYC', val: intCounts.useoneid },
              { label: 'Resend Email', val: intCounts.email },
              { label: 'Termii SMS', val: intCounts.sms },
            ].map((item) => (
              <div key={item.label} className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-[4px]">
                <span className="text-[11px] text-slate-500 block">{item.label}</span>
                <span className="text-sm font-bold text-slate-900">
                  {item.val} <span className="text-[11px] font-normal text-slate-400">/ {schools.length}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Right (5 cols): Donut Chart — Institution Mix & Subscription Health */}
        <Card className="lg:col-span-5 p-5 border border-slate-200 rounded-[4px] shadow-sm flex flex-col justify-between">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Institution Mix &amp; Subscriptions</h2>
            <p className="text-xs text-slate-500">Breakdown by education tier and commercial plan state</p>
          </div>

          <div className="py-5 flex flex-col sm:flex-row items-center gap-6">
            {/* SVG Donut Chart */}
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle cx="60" cy="60" r={donutRadius} fill="none" stroke="#F1F5F9" strokeWidth="14" />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.label}
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="14"
                    strokeDasharray={`${seg.length} ${donutCircumference - seg.length}`}
                    strokeDashoffset={-seg.offset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-extrabold text-slate-900 leading-none">{schools.length}</span>
                <span className="text-[10px] font-semibold text-slate-400 uppercase mt-0.5">Schools</span>
              </div>
            </div>

            {/* Legend */}
            <div className="flex-1 w-full space-y-2.5 text-xs">
              {typeBuckets.map((b) => (
                <div key={b.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-slate-700 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-[2px] shrink-0" style={{ backgroundColor: b.color }} />
                    <span className="truncate">{b.label}</span>
                  </span>
                  <span className="font-bold text-slate-900 shrink-0">
                    {b.count} ({Math.round((b.count / totalForDonut) * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Subscription Status Strip */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Subscription Status</span>
              <button
                type="button"
                onClick={() => onNavigate('billing')}
                className="text-[11px] font-semibold text-[#0F7640] hover:underline inline-flex items-center gap-1"
              >
                Manage Billing <ArrowRight size={11} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-[4px] bg-emerald-50 border border-emerald-200/80">
                <span className="text-base font-extrabold text-emerald-800 block">{activeSubs}</span>
                <span className="text-[10px] font-semibold text-emerald-700 uppercase">Active</span>
              </div>
              <div className="p-2.5 rounded-[4px] bg-amber-50 border border-amber-200/80">
                <span className="text-base font-extrabold text-amber-800 block">{trialSubs}</span>
                <span className="text-[10px] font-semibold text-amber-700 uppercase">Trial</span>
              </div>
              <div className="p-2.5 rounded-[4px] bg-rose-50 border border-rose-200/80">
                <span className="text-base font-extrabold text-rose-800 block">{pastDueSubs}</span>
                <span className="text-[10px] font-semibold text-rose-700 uppercase">Past Due</span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* ─── ROW 3: PROVISIONED INSTITUTIONS + RECENT PLATFORM ACTIVITY ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left (8 cols): Provisioned Institutions */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Provisioned Institutions</h2>
            <button
              type="button"
              onClick={() => onNavigate('schools')}
              className="text-xs font-semibold text-[#0F7640] hover:underline inline-flex items-center gap-1"
            >
              View Directory <ArrowRight size={12} />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schools.map((s) => {
              const logo = getSchoolLogo(s);
              const sub = subscriptions.find((x) => x.college_id === s.college_id);
              const plan = plans.find((p) => p.id === sub?.plan_id);
              return (
                <Card key={s.college_id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm flex flex-col justify-between gap-4">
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
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{s.institution_name}</h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <Badge variant="primary" size="sm">{getInstitutionProfile(s.institution_type).label}</Badge>
                        <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                          {s.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                        </Badge>
                        {plan && <Badge variant="neutral" size="sm">{plan.name}</Badge>}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 border border-slate-200/80 rounded-[4px] text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Students / Logins</span>
                      <span className="font-bold text-slate-900">{s.student_count} &bull; {s.user_count}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Fee Volume</span>
                      <span className="font-bold text-slate-900">{formatNaira(s.revenue_kobo)}</span>
                    </div>
                    <div className="col-span-2 pt-1.5 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">{s.custom_domain || `${s.subdomain}.onecampusos.com`}</span>
                      <span className="shrink-0 font-medium text-slate-600">
                        {s.integrations_status?.paystack ? 'Paystack OK' : 'No Gateway'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <a
                        href={getSchoolUrl(s)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-[#0F7640] hover:underline inline-flex items-center gap-1"
                      >
                        <ExternalLink size={12} /> Open Portal
                      </a>
                      <button
                        type="button"
                        onClick={() => onInspectSchool(s)}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
                      >
                        <Sliders size={12} /> Inspect
                      </button>
                    </div>
                    {s.college_id !== 'bethsaida' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={togglingId === s.college_id}
                        onClick={() => onToggleSchool(s)}
                      >
                        {s.is_active !== false ? (
                          <><PauseCircle size={13} /> Pause</>
                        ) : (
                          <><CheckCircle2 size={13} /> Activate</>
                        )}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Right (4 cols): Recent Cross-School Activity Feed */}
        <Card className="lg:col-span-4 p-5 border border-slate-200 rounded-[4px] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Activity size={15} className="text-[#0F7640]" />
                <h2 className="text-sm font-bold text-slate-900">Recent Platform Activity</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="text-[11px] font-semibold text-[#0F7640] hover:underline"
              >
                Full Log
              </button>
            </div>

            <div className="divide-y divide-slate-100 mt-1">
              {audits.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No platform activity logged yet.</p>
              ) : (
                audits.slice(0, 7).map((a) => (
                  <div key={a.id} className="py-2.5 text-xs space-y-0.5">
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
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 grid grid-cols-2 gap-2">
            <Button size="sm" variant="secondary" onClick={() => onNavigate('pipeline')}>
              Pipeline ({activeLeads})
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('health')}>
              Health &amp; Usage
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};

import React, { useEffect } from 'react';
import { Button, Badge } from '@campusone/ui';
import { formatNaira, getInstitutionProfile } from '@campusone/contracts';
import { X, ExternalLink, Sliders, PauseCircle, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import type {
  HQSchool,
  HQPlan,
  HQSubscription,
  HQUser,
  HQAudit,
} from './hqApi.ts';
import { ALL_PLATFORM_MODULES } from './HQDomainsAndFeaturesSection.tsx';
import { formatSubdomain } from './hqDomain.ts';

interface HQSchoolDrawerProps {
  school: HQSchool | null;
  subscription?: HQSubscription;
  plan?: HQPlan;
  users: HQUser[];
  audits: HQAudit[];
  togglingId: string | null;
  canDelete?: boolean;
  schoolUrl: string;
  schoolLogo: string;
  onClose: () => void;
  onEdit: (school: HQSchool) => void;
  onToggleStatus: (school: HQSchool) => void;
  onDeleteSchool?: (school: HQSchool) => void;
}

export const HQSchoolDrawer: React.FC<HQSchoolDrawerProps> = ({
  school,
  subscription,
  plan,
  users,
  audits,
  togglingId,
  canDelete,
  schoolUrl,
  schoolLogo,
  onClose,
  onEdit,
  onToggleStatus,
  onDeleteSchool,
}) => {
  useEffect(() => {
    if (!school) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [school, onClose]);

  if (!school) return null;

  const schoolUsers = users.filter((u) => String(u.college_id || 'bethsaida') === school.college_id);
  const schoolAudits = audits.filter((a) => String(a.college_id || 'bethsaida') === school.college_id);
  const enabledMods =
    Array.isArray(school.enabled_modules) && school.enabled_modules.length > 0
      ? school.enabled_modules
      : ALL_PLATFORM_MODULES.map((m) => m.id);
  const maxStu = Math.max(1, Number(school.max_students || 500));
  const quotaPct = Math.min(100, Math.round((school.student_count / maxStu) * 100));
  const intStatus = school.integrations_status || {
    paystack: false,
    useoneid: false,
    email: false,
    sms: false,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white h-full shadow-lg border-l border-slate-200 flex flex-col font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {schoolLogo ? (
              <img
                src={schoolLogo}
                alt={school.institution_name}
                className="w-11 h-11 rounded-[4px] object-contain bg-white border border-slate-200 p-1 shrink-0"
              />
            ) : (
              <div
                className="w-11 h-11 rounded-[4px] text-white font-extrabold text-xs flex items-center justify-center shrink-0"
                style={{ backgroundColor: school.primary_color || '#0F7640' }}
              >
                {(school.institution_acronym || school.college_id).slice(0, 4).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">{school.institution_name}</h2>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <Badge variant="primary" size="sm">
                  {getInstitutionProfile(school.institution_type).label}
                </Badge>
                <Badge variant={school.is_active !== false ? 'success' : 'warning'} size="sm">
                  {school.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                </Badge>
                {plan && <Badge variant="neutral" size="sm">{plan.name}</Badge>}
              </div>
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Close drawer">
            <X size={16} />
          </Button>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-xs">
          {/* Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
              <span className="text-[11px] text-slate-500 block">Students</span>
              <span className="text-base font-extrabold text-slate-900 mt-0.5 block">{school.student_count}</span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
              <span className="text-[11px] text-slate-500 block">Portal Logins</span>
              <span className="text-base font-extrabold text-slate-900 mt-0.5 block">{school.user_count}</span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
              <span className="text-[11px] text-slate-500 block">Fee Volume</span>
              <span className="text-sm font-extrabold text-slate-900 mt-0.5 block truncate">
                {formatNaira(school.revenue_kobo)}
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
              <span className="text-[11px] text-slate-500 block">Open Tickets</span>
              <span className="text-base font-extrabold text-slate-900 mt-0.5 block">{school.open_ticket_count}</span>
            </div>
          </div>

          {/* Identity & Domain Details */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Identity, Domain &amp; Branding
            </h3>
            <div className="p-4 border border-slate-200 rounded-[4px] bg-white grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <span className="text-[11px] text-slate-400 block">School Slug</span>
                <span className="font-semibold text-slate-900">{school.college_id}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Default Subdomain</span>
                <span className="font-semibold text-slate-900">{formatSubdomain(school.subdomain)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Custom Domain</span>
                <span className="font-semibold text-slate-900">
                  {school.custom_domain || 'Not configured'}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Active Session</span>
                <span className="font-semibold text-slate-900">
                  {school.active_session} ({school.active_semester})
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Official Email</span>
                <span className="font-medium text-slate-700">{school.official_email || '—'}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Official Phone</span>
                <span className="font-medium text-slate-700">{school.official_phone || '—'}</span>
              </div>
              <div className="sm:col-span-2 flex items-center gap-4 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded-[4px] border border-slate-200"
                    style={{ backgroundColor: school.primary_color || '#0F7640' }}
                  />
                  <span className="text-slate-600">Primary: <strong>{school.primary_color || '#0F7640'}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded-[4px] border border-slate-200"
                    style={{ backgroundColor: school.sidebar_color || '#093322' }}
                  />
                  <span className="text-slate-600">Sidebar: <strong>{school.sidebar_color || '#093322'}</strong></span>
                </div>
              </div>
            </div>
          </div>

          {/* Subscription & Quota */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Subscription &amp; Student Quota
            </h3>
            <div className="p-4 border border-slate-200 rounded-[4px] bg-white space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-900 block">{plan?.name || 'No Plan Assigned'}</span>
                  <span className="text-[11px] text-slate-500">
                    {subscription
                      ? `${formatNaira(subscription.amount_kobo)} / ${subscription.billing_cycle} • Renews ${subscription.current_period_end?.slice(0, 10)}`
                      : 'Assign a plan under Subscriptions & Billing'}
                  </span>
                </div>
                {subscription && (
                  <Badge variant={subscription.status === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                    {subscription.status}
                  </Badge>
                )}
              </div>
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-600 font-medium">Student Capacity</span>
                  <span className="font-bold text-slate-900">
                    {school.student_count} / {maxStu.toLocaleString()} ({quotaPct}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-[4px] overflow-hidden">
                  <div className="h-full bg-[#0F7640] rounded-[4px]" style={{ width: `${quotaPct}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Integrations Status */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Integrations Status
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'Paystack', ok: intStatus.paystack },
                { label: 'UseOneID KYC', ok: intStatus.useoneid },
                { label: 'Resend Email', ok: intStatus.email },
                { label: 'Termii SMS', ok: intStatus.sms },
              ].map((g) => (
                <div
                  key={g.label}
                  className="p-3 border border-slate-200 rounded-[4px] flex items-center justify-between bg-white"
                >
                  <span className="font-medium text-slate-800">{g.label}</span>
                  {g.ok ? (
                    <Badge variant="success" size="sm">
                      <CheckCircle2 size={11} className="inline mr-1" />
                      Active
                    </Badge>
                  ) : (
                    <Badge variant="neutral" size="sm">
                      <XCircle size={11} className="inline mr-1" />
                      Off
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Enabled Modules */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Enabled Modules ({enabledMods.length} / {ALL_PLATFORM_MODULES.length})
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {ALL_PLATFORM_MODULES.filter((m) => enabledMods.includes(m.id)).map((m) => (
                <Badge key={m.id} variant="neutral" size="sm">
                  {m.label}
                </Badge>
              ))}
            </div>
          </div>

          {/* School Accounts */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Portal Accounts ({schoolUsers.length})
            </h3>
            {schoolUsers.length === 0 ? (
              <p className="text-slate-400">No portal accounts created yet.</p>
            ) : (
              <div className="border border-slate-200 rounded-[4px] divide-y divide-slate-100">
                {schoolUsers.slice(0, 8).map((u) => (
                  <div key={u.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 block truncate">{u.full_name}</span>
                      <span className="text-[11px] text-slate-500 block truncate">{u.email}</span>
                    </div>
                    <Badge variant="primary" size="sm">{u.role}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Audits for this school */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Recent Activity ({schoolAudits.length})
            </h3>
            {schoolAudits.length === 0 ? (
              <p className="text-slate-400">No audit events recorded for this institution yet.</p>
            ) : (
              <div className="border border-slate-200 rounded-[4px] divide-y divide-slate-100">
                {schoolAudits.slice(0, 6).map((a) => (
                  <div key={a.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800 block truncate">
                        {a.action.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[11px] text-slate-400 block truncate">
                        {a.actor_id} ({a.actor_role})
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {String(a.timestamp || '').replace('T', ' ').slice(5, 16)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              className="bg-[#0F7640] hover:bg-[#093322]"
              leftIcon={<ExternalLink size={13} />}
              onClick={() => window.open(schoolUrl, '_blank', 'noopener,noreferrer')}
            >
              Open
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Sliders size={13} />}
              onClick={() => onEdit(school)}
            >
              Edit
            </Button>
          </div>
          {school.college_id !== 'bethsaida' && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={togglingId === school.college_id}
                leftIcon={school.is_active !== false ? <PauseCircle size={13} /> : <CheckCircle2 size={13} />}
                onClick={() => onToggleStatus(school)}
              >
                {school.is_active !== false ? 'Pause' : 'Activate'}
              </Button>
              {canDelete && onDeleteSchool && (
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<Trash2 size={13} />}
                  onClick={() => onDeleteSchool(school)}
                >
                  Delete
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

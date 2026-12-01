import React, { useEffect, useState } from 'react';
import { Card, Button, Badge, Modal, Input, Select, useToast } from '@campusone/ui';
import {
  Building2,
  Plus,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  PauseCircle,
  Globe,
  ShieldCheck,
  KeyRound,
  Users,
  LifeBuoy,
  ArrowRightLeft,
} from 'lucide-react';
import { INSTITUTION_PROFILES, getInstitutionProfile, type InstitutionType } from '@campusone/contracts';
import { supabase } from '../../lib/supabase.ts';
import { useApp } from '../../context/AppContext.tsx';

interface TenantRow {
  college_id: string;
  institution_name: string;
  institution_acronym: string;
  institution_type: string;
  subdomain: string;
  custom_domain: string | null;
  primary_color: string;
  sidebar_color: string;
  active_session: string;
  active_semester: string;
  is_active: boolean;
  official_email?: string | null;
  official_phone?: string | null;
  updated_at?: string;
  student_count?: number;
  user_count?: number;
  open_ticket_count?: number;
}

interface PlatformSummary {
  totalSchools: number;
  activeSchools: number;
  totalStudents: number;
  totalUsers: number;
  openTickets: number;
}

const INSTITUTION_TYPE_OPTIONS = [
  { value: 'HEALTH_COLLEGE', label: 'College of Health Technology (4.00 CGPA + Clinicals)' },
  { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic (ND/HND + SIWES)' },
  { value: 'UNIVERSITY', label: 'University (5.00 CGPA, 100L–500L)' },
  { value: 'SECONDARY_SCHOOL', label: 'Private Primary / Secondary School (Termly % Report Card)' },
];

const COLOR_PRESETS = [
  { label: 'Health Emerald', primary: '#0F7640', sidebar: '#093322' },
  { label: 'Royal Navy', primary: '#1D4ED8', sidebar: '#0F2557' },
  { label: 'Burgundy Crest', primary: '#9F1239', sidebar: '#4C0519' },
  { label: 'Academic Indigo', primary: '#4338CA', sidebar: '#1E1B4B' },
  { label: 'Slate Charcoal', primary: '#0F172A', sidebar: '#020617' },
];

function slugify(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

const TENANTS_FUNCTION_URL = `${(
  (import.meta as any).env?.VITE_SUPABASE_URL || 'https://fkurdkmokuvifgzrdlvm.supabase.co'
).replace(/\/$/, '')}/functions/v1/admin-tenants`;

const SUPABASE_ANON_KEY =
  (import.meta as any).env?.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrdXJka21va3V2aWZnenJkbHZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU5ODg5MDgsImV4cCI6MjA5MTU2NDkwOH0.pQ5v32g_c2cE2f0m0v5n6l5_p6eK8T1x6b3a9Y5r4I0';

interface SchoolTenantsTabProps {
  onEnterSchool?: (collegeId: string) => void;
}

export const SchoolTenantsTab: React.FC<SchoolTenantsTabProps> = ({ onEnterSchool }) => {
  const { showToast } = useToast();
  const { activeCollegeId, switchTenant } = useApp();
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [summary, setSummary] = useState<PlatformSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showOnboardModal, setShowOnboardModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    institutionName: '',
    institutionAcronym: '',
    institutionType: 'POLYTECHNIC' as InstitutionType,
    slug: '',
    customDomain: '',
    primaryColor: '#1D4ED8',
    sidebarColor: '#0F2557',
    activeSession: '2026/2027',
    officialEmail: '',
    officialPhone: '',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });

  const getToken = async () => {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || '';
  };

  const fetchTenantsDirectFromSupabase = async () => {
    const [tenantsRes, studentsRes, profilesRes, ticketsRes] = await Promise.all([
      supabase
        .from('tenant_settings')
        .select('college_id,institution_name,institution_acronym,institution_type,subdomain,custom_domain,primary_color,sidebar_color,active_session,active_semester,is_active,logo_url,official_email,official_phone,updated_at')
        .order('updated_at', { ascending: false }),
      supabase.from('students').select('college_id'),
      supabase.from('profiles').select('college_id,status'),
      supabase.from('support_tickets').select('college_id,status'),
    ]);
    if (tenantsRes.error) throw new Error(tenantsRes.error.message);

    const rows = (tenantsRes.data || []) as TenantRow[];
    const students = studentsRes.data || [];
    const profiles = profilesRes.data || [];
    const tickets = ticketsRes.data || [];

    const enriched = rows.map((t) => ({
      ...t,
      student_count: students.filter((s: any) => (s.college_id || 'bethsaida') === t.college_id).length,
      user_count: profiles.filter((p: any) => (p.college_id || 'bethsaida') === t.college_id && p.status !== 'EXITED').length,
      open_ticket_count: tickets.filter(
        (tk: any) => (tk.college_id || 'bethsaida') === t.college_id && tk.status !== 'RESOLVED' && tk.status !== 'CLOSED'
      ).length,
    }));

    setTenants(enriched);
    setSummary({
      totalSchools: enriched.length,
      activeSchools: enriched.filter((t) => t.is_active !== false).length,
      totalStudents: students.length,
      totalUsers: profiles.filter((p: any) => p.status !== 'EXITED').length,
      openTickets: tickets.filter((tk: any) => tk.status !== 'RESOLVED' && tk.status !== 'CLOSED').length,
    });
  };

  const fetchTenants = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const res = await fetch(TENANTS_FUNCTION_URL, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          Accept: 'application/json',
        },
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json?.error?.message || 'Could not load onboarded schools.');
        }
        setTenants(json.data || []);
        if (json.summary) setSummary(json.summary);
      } else {
        // Local Vite dev or non-JSON edge response: fall back cleanly to direct SADMIN Supabase query
        await fetchTenantsDirectFromSupabase();
      }
    } catch (err: any) {
      try {
        await fetchTenantsDirectFromSupabase();
      } catch (fallbackErr: any) {
        setErrorMsg(fallbackErr?.message || err?.message || 'Failed to load onboarded schools.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchTenants();
  }, []);

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.institutionName.trim() || !form.slug.trim()) {
      showToast({ type: 'warning', title: 'Missing School Details', message: 'Institution name and subdomain slug are required.' });
      return;
    }
    if (!form.adminName.trim() || !form.adminEmail.trim() || form.adminPassword.length < 8) {
      showToast({ type: 'warning', title: 'Admin Credentials Required', message: 'Enter initial School Admin name, email, and password (8+ chars).' });
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      const res = await fetch(TENANTS_FUNCTION_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(form),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Could not reach the tenant provisioning service. Please retry in a moment.');
      }
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || 'Onboarding failed.');
      }
      showToast({
        type: json.warning ? 'warning' : 'success',
        title: json.warning ? 'School Onboarded with Notice' : 'School Onboarded',
        message: json.warning
          ? `${form.institutionName} created. Note: ${json.warning}`
          : `${form.institutionName} onboarded and School Admin login provisioned.`,
      });
      setShowOnboardModal(false);
      setForm({
        institutionName: '',
        institutionAcronym: '',
        institutionType: 'POLYTECHNIC',
        slug: '',
        customDomain: '',
        primaryColor: '#1D4ED8',
        sidebarColor: '#0F2557',
        activeSession: '2026/2027',
        officialEmail: '',
        officialPhone: '',
        adminName: '',
        adminEmail: '',
        adminPassword: '',
      });
      await fetchTenants();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Onboarding Failed', message: err?.message || 'Could not onboard school.' });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (tenant: TenantRow) => {
    if (tenant.college_id === 'bethsaida') {
      showToast({ type: 'warning', title: 'Protected Tenant', message: 'The primary flagship tenant cannot be paused.' });
      return;
    }
    setTogglingId(tenant.college_id);
    try {
      const token = await getToken();
      const res = await fetch(TENANTS_FUNCTION_URL, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          collegeId: tenant.college_id,
          isActive: !tenant.is_active,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json?.error?.message || 'Status update failed.');
        }
      } else {
        const { error: patchErr } = await supabase
          .from('tenant_settings')
          .update({ is_active: !tenant.is_active, updated_at: new Date().toISOString() })
          .eq('college_id', tenant.college_id);
        if (patchErr) throw new Error(patchErr.message);
      }
      showToast({
        type: 'success',
        title: 'Tenant Status Updated',
        message: `${tenant.institution_name} is now ${!tenant.is_active ? 'Active' : 'Paused'}.`,
      });
      await fetchTenants();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update tenant status.' });
    } finally {
      setTogglingId(null);
    }
  };

  const selectedProfile = INSTITUTION_PROFILES[form.institutionType];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Onboarded Schools (Multi-Tenant SaaS)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            One deployment powers every closed school — Health Colleges, Polytechnics, Universities, and Private Schools — with isolated data and custom branding.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void fetchTenants()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => setShowOnboardModal(true)}>
            <Plus size={15} />
            <span>Onboard New School</span>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-[4px] bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between">
          <span>{errorMsg}</span>
          <Button variant="ghost" size="sm" onClick={() => void fetchTenants()}>
            Retry
          </Button>
        </div>
      )}

      {/* Global CampusOne Vendor Overview (SADMIN-only live cross-school telemetry) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Onboarded Schools</span>
            <Building2 size={15} className="text-[#0F7640]" />
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {loading ? '—' : summary?.totalSchools ?? tenants.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {loading ? 'Loading...' : `${summary?.activeSchools ?? tenants.length} active institutions`}
          </p>
        </Card>
        <Card className="p-3.5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Platform Students</span>
            <Users size={15} className="text-[#0F7640]" />
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {loading ? '—' : (summary?.totalStudents ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Across all active schools</p>
        </Card>
        <Card className="p-3.5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Active Portal Accounts</span>
            <ShieldCheck size={15} className="text-[#0F7640]" />
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {loading ? '—' : (summary?.totalUsers ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Staff, admins &amp; students</p>
        </Card>
        <Card className="p-3.5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Open Support Tickets</span>
            <LifeBuoy size={15} className="text-amber-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {loading ? '—' : summary?.openTickets ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Pending across all schools</p>
        </Card>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 rounded-[4px] bg-slate-100 animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tenants.map((t) => {
            const prof = getInstitutionProfile(t.institution_type);
            const previewUrl = `${window.location.origin}/?school=${encodeURIComponent(t.subdomain || t.college_id)}`;
            return (
              <Card key={t.college_id} className="p-4 border border-slate-200 rounded-[4px] shadow-sm flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-[4px] flex items-center justify-center text-white font-bold text-xs shrink-0"
                      style={{ backgroundColor: t.primary_color || '#0F7640' }}
                    >
                      {(t.institution_acronym || t.college_id).slice(0, 4).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{t.institution_name}</h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <Badge variant="primary">{prof.label}</Badge>
                        <Badge variant={t.is_active !== false ? 'success' : 'warning'}>
                          {t.is_active !== false ? 'Active' : 'Paused'}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-[4px] border border-slate-100">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Slug / Subdomain</span>
                    <span className="font-semibold text-slate-800">{t.subdomain || t.college_id}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Grading &amp; Period</span>
                    <span className="font-semibold text-slate-800">
                      {prof.periodLabel} • {t.active_session || '2026/2027'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Students / Accounts</span>
                    <span className="font-semibold text-slate-800">
                      {t.student_count ?? 0} students • {t.user_count ?? 0} logins
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Open Support Tickets</span>
                    <span className="font-semibold text-slate-800">{t.open_ticket_count ?? 0} open</span>
                  </div>
                  <div className="col-span-2 flex items-center gap-1.5 pt-1 border-t border-slate-200/70">
                    <Globe size={13} className="text-slate-400 shrink-0" />
                    <span className="truncate">
                      {t.custom_domain ? `https://${t.custom_domain}` : `Preview: ?school=${t.subdomain || t.college_id}`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <Button
                      variant={!onEnterSchool && activeCollegeId === t.college_id ? 'secondary' : 'primary'}
                      size="sm"
                      disabled={!onEnterSchool && activeCollegeId === t.college_id}
                      onClick={() => {
                        if (onEnterSchool) {
                          onEnterSchool(t.college_id);
                        } else {
                          switchTenant(t.college_id);
                          showToast({
                            type: 'success',
                            title: 'Switched Active School',
                            message: `Now viewing ${t.institution_name} in CampusOne Support Mode.`,
                          });
                        }
                      }}
                    >
                      <ArrowRightLeft size={13} />
                      <span>
                        {onEnterSchool
                          ? 'Open School Workspace'
                          : activeCollegeId === t.college_id
                          ? 'Active Workspace'
                          : 'Enter Support Mode'}
                      </span>
                    </Button>
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                      title="Open in new tab"
                    >
                      <ExternalLink size={13} />
                    </a>
                  </div>
                  {t.college_id !== 'bethsaida' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={togglingId === t.college_id}
                      onClick={() => void toggleActive(t)}
                    >
                      {t.is_active !== false ? <PauseCircle size={13} /> : <CheckCircle2 size={13} />}
                      <span>{t.is_active !== false ? 'Pause' : 'Activate'}</span>
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={showOnboardModal}
        onClose={() => setShowOnboardModal(false)}
        title="Onboard New School Tenant"
        size="lg"
      >
        <form onSubmit={handleOnboard} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Institution Full Name"
              placeholder="e.g., Grace Polytechnic Ibadan"
              value={form.institutionName}
              onChange={(e) => {
                const name = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  institutionName: name,
                  slug: prev.slug ? prev.slug : slugify(name),
                }));
              }}
              required
            />
            <Input
              label="Short Acronym"
              placeholder="e.g., GPI or KCA"
              value={form.institutionAcronym}
              onChange={(e) => setForm((prev) => ({ ...prev, institutionAcronym: e.target.value.toUpperCase() }))}
              required
            />
          </div>

          <Select
            label="Institution Type"
            value={form.institutionType}
            onChange={(val) => setForm((prev) => ({ ...prev, institutionType: val as InstitutionType }))}
            options={INSTITUTION_TYPE_OPTIONS}
          />

          <div className="p-3 rounded-[4px] bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
            <span><strong>Head Title:</strong> {selectedProfile.headTitle}</span>
            <span><strong>ID Label:</strong> {selectedProfile.studentIdLabel}</span>
            <span><strong>Results:</strong> {selectedProfile.resultsLabel}</span>
            <span>
              <strong>Practical Module:</strong>{' '}
              {selectedProfile.showClinicalPostings ? selectedProfile.clinicalModuleLabel : 'Hidden (Not Applicable)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="School Slug / Subdomain"
              placeholder="grace-poly"
              value={form.slug}
              onChange={(e) => setForm((prev) => ({ ...prev, slug: slugify(e.target.value) }))}
              required
            />
            <Input
              label="Custom Domain (Optional)"
              placeholder="portal.gracepoly.edu.ng"
              value={form.customDomain}
              onChange={(e) => setForm((prev) => ({ ...prev, customDomain: e.target.value.trim().toLowerCase() }))}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">School Brand Theme</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((preset) => {
                const active = form.primaryColor === preset.primary;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        primaryColor: preset.primary,
                        sidebarColor: preset.sidebar,
                      }))
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-[2px] border border-white/40"
                      style={{ backgroundColor: preset.primary }}
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
              <ShieldCheck size={14} className="text-emerald-600" />
              <span>Initial School Administrator Account ({selectedProfile.headTitle})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Admin Full Name"
                placeholder="Dr. Samuel Ogunleye"
                value={form.adminName}
                onChange={(e) => setForm((prev) => ({ ...prev, adminName: e.target.value }))}
                required
              />
              <Input
                label="Admin Login Email"
                type="email"
                placeholder="rector@gracepoly.edu.ng"
                value={form.adminEmail}
                onChange={(e) => setForm((prev) => ({ ...prev, adminEmail: e.target.value }))}
                required
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Temporary Login Password (min 8 chars)"
                  type="text"
                  placeholder="Enter or generate password"
                  value={form.adminPassword}
                  onChange={(e) => setForm((prev) => ({ ...prev, adminPassword: e.target.value }))}
                  required
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    adminPassword: `Sch@${Math.random().toString(36).slice(2, 8).toUpperCase()}9`,
                  }))
                }
              >
                <KeyRound size={14} />
                <span>Generate</span>
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" onClick={() => setShowOnboardModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              <Building2 size={14} />
              <span>{submitting ? 'Provisioning School...' : 'Onboard School & Create Admin'}</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

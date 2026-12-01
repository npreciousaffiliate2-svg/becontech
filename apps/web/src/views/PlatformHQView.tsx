import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Card, Button, Badge, Input, Select } from '@campusone/ui';
import {
  LayoutDashboard,
  Building2,
  Users,
  LifeBuoy,
  FileCheck,
  ShieldCheck,
  LogOut,
  ArrowRight,
  RefreshCw,
  Menu,
  X,
  Search,
  CreditCard,
} from 'lucide-react';
import { formatNaira } from '@campusone/contracts';
import { useApp } from '../context/AppContext.tsx';
import { supabase } from '../lib/supabase.ts';
import { SchoolTenantsTab } from '../components/admin/SchoolTenantsTab.tsx';

type HQSection = 'overview' | 'schools' | 'users' | 'support' | 'audit';

interface CrossSchoolTicket {
  id: string;
  ticket_number: string;
  college_id: string;
  user_name: string;
  user_role: string;
  subject: string;
  priority: string;
  status: string;
  created_at: string;
}

interface CrossSchoolUser {
  id: string;
  college_id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  created_at: string;
}

interface CrossSchoolAudit {
  id: string;
  college_id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  timestamp: string;
}

interface TenantBrief {
  college_id: string;
  institution_name: string;
  institution_acronym: string;
  institution_type: string;
  primary_color: string;
  is_active: boolean;
}

/**
 * CampusOne HQ — Full Shopify-Style Platform Owner Dashboard (/hq)
 * Strictly restricted to authenticatedRole === 'SADMIN'.
 * Allows CampusOne owners to view & manage everything across all institutions
 * while each school independently manages its own workspace.
 */
export const PlatformHQView: React.FC = () => {
  const { authReady, isAuthenticated, isSuperAdmin, persona, signOut, switchTenant } = useApp();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState<HQSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<TenantBrief[]>([]);
  const [users, setUsers] = useState<CrossSchoolUser[]>([]);
  const [tickets, setTickets] = useState<CrossSchoolTicket[]>([]);
  const [audits, setAudits] = useState<CrossSchoolAudit[]>([]);
  const [totalStudentsCount, setTotalStudentsCount] = useState(0);
  const [totalRevenueKobo, setTotalRevenueKobo] = useState(0);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userSchoolFilter, setUserSchoolFilter] = useState('ALL');
  const [auditSchoolFilter, setAuditSchoolFilter] = useState('ALL');

  useEffect(() => {
    document.title = 'CampusOne HQ — Platform Owner Dashboard';
  }, []);

  const loadPlatformData = async () => {
    setLoading(true);
    try {
      const [tenRes, stuRes, profRes, tickRes, audRes, recRes] = await Promise.all([
        supabase
          .from('tenant_settings')
          .select('college_id, institution_name, institution_acronym, institution_type, primary_color, is_active')
          .order('updated_at', { ascending: false }),
        supabase.from('students').select('id, college_id'),
        supabase
          .from('profiles')
          .select('id, college_id, email, full_name, role, status, created_at')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('support_tickets')
          .select('id, ticket_number, college_id, user_name, user_role, subject, priority, status, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('audit_logs')
          .select('id, college_id, actor_id, actor_role, action, entity_type, entity_id, timestamp')
          .order('timestamp', { ascending: false })
          .limit(80),
        supabase.from('official_receipts').select('amount_kobo'),
      ]);

      if (Array.isArray(tenRes.data)) setTenants(tenRes.data as TenantBrief[]);
      if (Array.isArray(stuRes.data)) setTotalStudentsCount(stuRes.data.length);
      if (Array.isArray(profRes.data)) setUsers(profRes.data as CrossSchoolUser[]);
      if (Array.isArray(tickRes.data)) setTickets(tickRes.data as CrossSchoolTicket[]);
      if (Array.isArray(audRes.data)) setAudits(audRes.data as CrossSchoolAudit[]);
      if (Array.isArray(recRes.data)) {
        const sum = recRes.data.reduce((acc: number, r: any) => acc + Number(r?.amount_kobo || 0), 0);
        setTotalRevenueKobo(sum);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && isSuperAdmin) {
      void loadPlatformData();
    }
  }, [isAuthenticated, isSuperAdmin]);

  const schoolFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Institutions' },
      ...tenants.map((t) => ({ value: t.college_id, label: t.institution_name })),
    ],
    [tenants]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userSchoolFilter !== 'ALL' && (u.college_id || 'bethsaida') !== userSchoolFilter) return false;
      if (!q) return true;
      return (
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userSchoolFilter]);

  const filteredAudits = useMemo(() => {
    return audits.filter(
      (a) => auditSchoolFilter === 'ALL' || (a.college_id || 'bethsaida') === auditSchoolFilter
    );
  }, [audits, auditSchoolFilter]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 font-sans">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="h-14 rounded-[4px] bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-[4px] bg-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-[4px] bg-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isSuperAdmin) {
    return <Navigate to="/" replace />;
  }

  const handleEnterSchool = (collegeId: string, destination = '/') => {
    switchTenant(collegeId);
    navigate(destination);
  };

  const handleSignOut = () => {
    signOut().finally(() => navigate('/login'));
  };

  const navItems: { id: HQSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Platform Overview', icon: <LayoutDashboard size={17} /> },
    { id: 'schools', label: 'Institutions', icon: <Building2 size={17} />, badge: tenants.length },
    { id: 'users', label: 'All Users & Admins', icon: <Users size={17} />, badge: users.length },
    {
      id: 'support',
      label: 'Support Queue',
      icon: <LifeBuoy size={17} />,
      badge: tickets.filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED').length,
    },
    { id: 'audit', label: 'Global Audit Trail', icon: <FileCheck size={17} /> },
  ];

  const openTicketCount = tickets.filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED').length;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ─── CAMPUSONE HQ EXECUTIVE SIDEBAR ─── */}
      <aside
        style={{ background: 'linear-gradient(180deg, #0F172A 0%, #020617 100%)' }}
        className={`fixed inset-y-0 left-0 z-50 w-64 text-white flex flex-col justify-between border-r border-slate-800 transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Header */}
          <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[4px] bg-[#0F7640] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <span className="text-sm font-extrabold tracking-wider uppercase text-white block leading-none">
                  CampusOne HQ
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5 truncate">
                  Platform Control Plane
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-slate-400 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
            <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Global Management
            </p>
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-[4px] text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={active ? 'text-emerald-400' : 'text-slate-400'}>{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-white/10 text-[10px] font-bold text-slate-200">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Quick Jump Into Any School */}
            <div className="pt-5">
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                School Workspaces
              </p>
              <div className="space-y-1">
                {tenants.map((t) => (
                  <button
                    key={t.college_id}
                    type="button"
                    onClick={() => handleEnterSchool(t.college_id, '/')}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-5 h-5 rounded-[4px] flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                        style={{ backgroundColor: t.primary_color || '#0F7640' }}
                      >
                        {(t.institution_acronym || t.college_id).slice(0, 3).toUpperCase()}
                      </span>
                      <span className="truncate font-medium">{t.institution_name}</span>
                    </span>
                    <ArrowRight size={12} className="text-slate-500 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </nav>
        </div>

        {/* Footer Profile + Sign Out */}
        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="px-2 py-1.5 rounded-[4px] bg-white/[0.05]">
            <p className="text-xs font-semibold text-white truncate">{persona.fullName}</p>
            <p className="text-[11px] text-slate-400 truncate">{persona.email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-[4px] bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* ─── MAIN WORKSPACE AREA ─── */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Topbar */}
        <header className="h-14 bg-white border-b border-slate-200 sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-[4px] text-slate-600 hover:bg-slate-100"
            >
              <Menu size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-slate-900 truncate">
                {navItems.find((n) => n.id === activeSection)?.label || 'Platform Overview'}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                CampusOne Multi-Institution Control Plane
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void loadPlatformData()} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button variant="primary" size="sm" onClick={() => setActiveSection('schools')}>
              <Building2 size={14} />
              <span>Manage Schools</span>
            </Button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* ─── TAB 1: PLATFORM OVERVIEW ─── */}
          {activeSection === 'overview' && (
            <>
              {/* Executive Cross-School KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Institutions</span>
                    <Building2 size={15} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {loading ? '—' : tenants.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {tenants.filter((t) => t.is_active !== false).length} active
                  </p>
                </Card>

                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Total Students</span>
                    <Users size={15} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {loading ? '—' : totalStudentsCount.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Across all schools</p>
                </Card>

                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Portal Accounts</span>
                    <ShieldCheck size={15} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {loading ? '—' : users.filter((u) => u.status !== 'EXITED').length.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Staff, admins &amp; students</p>
                </Card>

                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Receipts Processed</span>
                    <CreditCard size={15} className="text-[#0F7640]" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1 truncate">
                    {loading ? '—' : formatNaira(totalRevenueKobo)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Verified fee volume</p>
                </Card>

                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm col-span-2 lg:col-span-1">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Open Tickets</span>
                    <LifeBuoy size={15} className="text-amber-600" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {loading ? '—' : openTicketCount}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Cross-school queue</p>
                </Card>
              </div>

              {/* Institutions Grid + Onboarding */}
              <SchoolTenantsTab onEnterSchool={(cid) => handleEnterSchool(cid, '/')} />

              {/* Recent Platform Activity */}
              <Card className="p-4 sm:p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Recent Platform Activity</h3>
                    <p className="text-xs text-slate-500">Latest real-time events across all onboarded schools.</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setActiveSection('audit')}>
                    View All
                  </Button>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-[4px] overflow-hidden">
                  {audits.slice(0, 6).map((a) => (
                    <div key={a.id} className="px-3.5 py-2.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-1.5 py-0.5 rounded-[4px] bg-slate-100 text-slate-700 text-[10px] font-bold uppercase shrink-0">
                          {a.college_id || 'bethsaida'}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">{a.action}</span>
                        <span className="text-slate-500 truncate hidden md:inline">({a.entity_id})</span>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {a.actor_id} • {String(a.timestamp || '').replace('T', ' ').slice(0, 16)}
                      </span>
                    </div>
                  ))}
                  {!loading && audits.length === 0 && (
                    <div className="p-5 text-center text-xs text-slate-500">No audit events recorded yet.</div>
                  )}
                </div>
              </Card>
            </>
          )}

          {/* ─── TAB 2: INSTITUTIONS (SCHOOLS) ─── */}
          {activeSection === 'schools' && (
            <SchoolTenantsTab onEnterSchool={(cid) => handleEnterSchool(cid, '/')} />
          )}

          {/* ─── TAB 3: ALL USERS & ADMINS ACROSS INSTITUTIONS ─── */}
          {activeSection === 'users' && (
            <Card className="p-4 sm:p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">All Platform Users &amp; School Admins</h2>
                  <p className="text-xs text-slate-500">
                    Unified directory across every onboarded school. Click any school to manage or provision accounts inside its workspace.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="w-full sm:w-56">
                    <Input
                      placeholder="Search name, email, role..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      leftIcon={<Search size={14} />}
                    />
                  </div>
                  <div className="w-full sm:w-52">
                    <Select
                      value={userSchoolFilter}
                      onChange={setUserSchoolFilter}
                      options={schoolFilterOptions}
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-[4px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="px-3.5 py-2.5">Institution</th>
                      <th className="px-3.5 py-2.5">Full Name</th>
                      <th className="px-3.5 py-2.5">Email</th>
                      <th className="px-3.5 py-2.5">Role</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredUsers.map((u) => {
                      const t = tenants.find((x) => x.college_id === (u.college_id || 'bethsaida'));
                      return (
                        <tr key={u.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5 font-semibold text-slate-700">
                            {t?.institution_acronym || (u.college_id || 'bethsaida').toUpperCase()}
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900">{u.full_name}</td>
                          <td className="px-3.5 py-2.5 text-slate-600">{u.email}</td>
                          <td className="px-3.5 py-2.5">
                            <Badge variant={u.role === 'SADMIN' ? 'primary' : 'neutral'}>{u.role}</Badge>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge variant={u.status === 'EXITED' || u.status === 'SUSPENDED' ? 'danger' : 'success'}>
                              {u.status || 'ACTIVE'}
                            </Badge>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEnterSchool(u.college_id || 'bethsaida', '/settings/users')}
                            >
                              Manage
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                    {!loading && filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          No matching user accounts found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* ─── TAB 4: CROSS-SCHOOL SUPPORT QUEUE ─── */}
          {activeSection === 'support' && (
            <Card className="p-4 sm:p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Cross-School Support Queue</h2>
                <p className="text-xs text-slate-500">
                  Every ticket raised across all onboarded institutions. Open any ticket directly inside that school&apos;s Help Desk.
                </p>
              </div>
              {tickets.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-[4px] border border-slate-200">
                  No support tickets recorded across onboarded institutions yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-[4px] overflow-hidden">
                  {tickets.map((tk) => (
                    <div
                      key={tk.id}
                      className="p-3.5 bg-white hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded-[4px] bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                            {tk.college_id || 'bethsaida'}
                          </span>
                          <Badge
                            variant={
                              tk.status === 'RESOLVED' || tk.status === 'CLOSED'
                                ? 'success'
                                : tk.priority === 'URGENT' || tk.priority === 'HIGH'
                                ? 'danger'
                                : 'warning'
                            }
                          >
                            {tk.status}
                          </Badge>
                          <span className="text-xs font-semibold text-slate-900 truncate">{tk.subject}</span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {tk.ticket_number} • {tk.user_name} ({tk.user_role})
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleEnterSchool(tk.college_id || 'bethsaida', '/support')}
                      >
                        <span>Open in School</span>
                        <ArrowRight size={13} />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* ─── TAB 5: GLOBAL AUDIT TRAIL ─── */}
          {activeSection === 'audit' && (
            <Card className="p-4 sm:p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Global Platform Audit Trail</h2>
                  <p className="text-xs text-slate-500">
                    Immutable activity stream across every school on CampusOne.
                  </p>
                </div>
                <div className="w-full sm:w-56">
                  <Select
                    value={auditSchoolFilter}
                    onChange={setAuditSchoolFilter}
                    options={schoolFilterOptions}
                  />
                </div>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-[4px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="px-3.5 py-2.5">Timestamp</th>
                      <th className="px-3.5 py-2.5">Institution</th>
                      <th className="px-3.5 py-2.5">Actor</th>
                      <th className="px-3.5 py-2.5">Action</th>
                      <th className="px-3.5 py-2.5">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredAudits.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2 text-slate-500 whitespace-nowrap">
                          {String(a.timestamp || '').replace('T', ' ').slice(0, 19)}
                        </td>
                        <td className="px-3.5 py-2 font-semibold uppercase text-slate-700">
                          {a.college_id || 'bethsaida'}
                        </td>
                        <td className="px-3.5 py-2 text-slate-700">
                          {a.actor_id} <span className="text-slate-400">({a.actor_role})</span>
                        </td>
                        <td className="px-3.5 py-2 font-semibold text-slate-900">{a.action}</td>
                        <td className="px-3.5 py-2 text-slate-600">{a.entity_id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
};

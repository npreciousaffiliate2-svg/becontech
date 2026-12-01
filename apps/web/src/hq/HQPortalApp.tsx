import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Button,
  Badge,
  Table,
  Modal,
  Input,
  Select,
  ToastProvider,
  useToast,
} from '@campusone/ui';
import {
  LayoutDashboard,
  Building2,
  Users,
  LifeBuoy,
  FileCheck,
  ShieldCheck,
  LogOut,
  Plus,
  RefreshCw,
  ExternalLink,
  PauseCircle,
  CheckCircle2,
  Globe,
  KeyRound,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Eye,
  EyeOff,
  LockKeyhole,
} from 'lucide-react';
import {
  INSTITUTION_PROFILES,
  getInstitutionProfile,
  formatNaira,
  type InstitutionType,
} from '@campusone/contracts';
import { hqSupabase as supabase } from './hqSupabase.ts';
const SCHOOL_PORTAL_BASE_URL = (typeof window !== 'undefined' ? window.location.origin : 'https://becontech.vercel.app');
import {
  fetchHQSnapshot,
  provisionNewSchool,
  updateSchoolStatus,
  type HQSnapshot,
  type HQSchool,
} from './hqApi.ts';

type HQRoute = 'overview' | 'schools' | 'users' | 'support' | 'audit';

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

const HQShell: React.FC = () => {
  const { showToast } = useToast();

  // Auth & Snapshot state
  const [authChecking, setAuthChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [snapshot, setSnapshot] = useState<HQSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);

  // Layout & Nav state (matches apps/web Sidebar + Topbar)
  const [activeRoute, setActiveRoute] = useState<HQRoute>('overview');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Provision Modal state
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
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
    campusAddress: '',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });

  // Table Filters
  const [userSearch, setUserSearch] = useState('');
  const [userSchoolFilter, setUserSchoolFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSchoolFilter, setAuditSchoolFilter] = useState('ALL');

  const loadSnapshot = async () => {
    setLoadingData(true);
    try {
      const data = await fetchHQSnapshot();
      setSnapshot(data);
      setSignedIn(true);
    } catch (err: any) {
      await supabase.auth.signOut();
      setSignedIn(false);
      setSnapshot(null);
      showToast({
        type: 'danger',
        title: 'Platform Owner Access Required',
        message: err?.message || 'Only verified CampusOne Platform Owners can sign in here.',
      });
    } finally {
      setLoadingData(false);
      setAuthChecking(false);
    }
  };

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data?.session?.access_token) {
          void loadSnapshot();
        } else {
          setAuthChecking(false);
        }
      })
      .catch(() => setAuthChecking(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) throw new Error(error.message);
      await loadSnapshot();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Sign-In Refused',
        message: err?.message || 'Invalid credentials.',
      });
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSignedIn(false);
    setSnapshot(null);
    setLoginPassword('');
  };

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.institutionName.trim() || !form.slug.trim()) {
      showToast({ type: 'warning', title: 'Missing Details', message: 'Institution name and slug are required.' });
      return;
    }
    if (!form.adminName.trim() || !form.adminEmail.trim() || form.adminPassword.length < 8) {
      showToast({
        type: 'warning',
        title: 'School Super Admin Required',
        message: 'Provide the initial School Super Admin name, email, and password (min 8 chars).',
      });
      return;
    }
    setProvisioning(true);
    try {
      const result = await provisionNewSchool(form);
      showToast({
        type: result.warning ? 'warning' : 'success',
        title: result.warning ? 'School Provisioned with Notice' : 'School Provisioned Successfully',
        message: result.warning
          ? `${form.institutionName} created. ${result.warning}`
          : `${form.institutionName} is live with its own independent School Super Admin.`,
      });
      setShowProvisionModal(false);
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
        campusAddress: '',
        adminName: '',
        adminEmail: '',
        adminPassword: '',
      });
      await loadSnapshot();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Provisioning Failed', message: err?.message || 'Could not provision school.' });
    } finally {
      setProvisioning(false);
    }
  };

  const handleToggleSchool = async (school: HQSchool) => {
    if (school.college_id === 'bethsaida') {
      showToast({ type: 'warning', title: 'Protected Tenant', message: 'Flagship institution cannot be paused.' });
      return;
    }
    setTogglingId(school.college_id);
    try {
      await updateSchoolStatus(school.college_id, !school.is_active);
      showToast({
        type: 'success',
        title: 'Institution Updated',
        message: `${school.institution_name} is now ${!school.is_active ? 'Active' : 'Paused'}.`,
      });
      await loadSnapshot();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update institution.' });
    } finally {
      setTogglingId(null);
    }
  };

  const schools = snapshot?.schools || [];
  const users = snapshot?.users || [];
  const tickets = snapshot?.tickets || [];
  const audits = snapshot?.audits || [];
  const summary = snapshot?.summary;
  const owner = snapshot?.owner;

  const schoolFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Institutions' },
      ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
    ],
    [schools]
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
    const q = auditSearch.trim().toLowerCase();
    return audits.filter((a) => {
      if (auditSchoolFilter !== 'ALL' && (a.college_id || 'bethsaida') !== auditSchoolFilter) return false;
      if (!q) return true;
      return (
        (a.action || '').toLowerCase().includes(q) ||
        (a.actor_id || '').toLowerCase().includes(q) ||
        (a.entity_id || '').toLowerCase().includes(q)
      );
    });
  }, [audits, auditSearch, auditSchoolFilter]);

  // ─── SKELETON ON INITIAL AUTH CHECK ───
  if (authChecking) {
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

  // ─── PRIVATE CAMPUSONE HQ LOGIN (Identical split-screen AuthFrame UI) ───
  if (!signedIn || !snapshot) {
    return (
      <div className="min-h-screen w-full flex bg-white font-sans">
        <div
          style={{ background: 'linear-gradient(180deg, #093322 0%, #052015 100%)' }}
          className="hidden lg:flex w-1/2 relative items-center justify-center p-12 overflow-hidden select-none"
        >
          <div className="max-w-md flex flex-col justify-between h-full py-8 text-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[4px] bg-white flex items-center justify-center text-[#0F7640] shadow-md shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xl font-extrabold tracking-wider uppercase block leading-none">
                  CampusOne HQ
                </span>
                <span className="text-[11px] text-emerald-200 block mt-1">
                  Private Platform Control Plane — Checker Web Services
                </span>
              </div>
            </div>

            <div className="space-y-4 my-auto">
              <h2 className="text-3xl font-extrabold tracking-tight leading-tight">
                360° Multi-Institution Control Plane.
              </h2>
              <p className="text-sm text-emerald-100/85 leading-relaxed">
                Provision isolated school instances for Health Colleges, Polytechnics, Universities, and Private Schools — while every school runs independently with zero awareness of other institutions.
              </p>
              <div className="space-y-3 pt-2 text-xs text-emerald-100/80">
                <div className="flex items-center gap-2.5">
                  <LockKeyhole className="w-4 h-4 text-[#13A348] shrink-0" />
                  <span>Restricted strictly to verified Platform Owners.</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-[#FEC10A] shrink-0" />
                  <span>1-click school provisioning with isolated School Super Admins.</span>
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 pt-4 text-xs text-emerald-100/60">
              Internal Vendor Console • Not accessible to client institutions
            </div>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Sign in to CampusOne HQ
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Platform Owner credentials required. School accounts are not permitted.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="Platform Owner Email"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="checkerwebofficial@gmail.com"
                required
              />

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="w-full h-9 px-3 pr-9 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640] focus:border-[#0F7640]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                isLoading={loginLoading}
                className="w-full h-10 text-sm bg-[#0F7640] hover:bg-[#093322]"
              >
                Sign In to Control Plane
              </Button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const navItems: { id: HQRoute; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={18} /> },
    { id: 'schools', label: 'Institutions', icon: <Building2 size={18} />, badge: schools.length },
    { id: 'users', label: 'School Admins & Users', icon: <Users size={18} />, badge: users.length },
    { id: 'support', label: 'Support Escalations', icon: <LifeBuoy size={18} />, badge: summary?.openTickets || 0 },
    { id: 'audit', label: 'Global Audit Trail', icon: <FileCheck size={18} /> },
  ];

  const selectedProfile = INSTITUTION_PROFILES[form.institutionType];

  const getSchoolUrl = (s: HQSchool) =>
    s.custom_domain
      ? `https://${s.custom_domain}`
      : `${SCHOOL_PORTAL_BASE_URL.replace(/\/$/, '')}/?school=${encodeURIComponent(s.subdomain || s.college_id)}`;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* ─── IDENTICAL VELVET FOREST GREEN SIDEBAR (apps/web UI) ─── */}
      <aside
        style={{
          width: isCollapsed ? '68px' : '260px',
          background: 'linear-gradient(180deg, #093322 0%, #052015 100%)',
        }}
        className={`fixed inset-y-0 left-0 z-40 flex flex-col justify-between text-white transition-all duration-200 select-none border-r border-white/10 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Header */}
          <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between">
            {!isCollapsed ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-[4px] bg-white text-[#0F7640] flex items-center justify-center shrink-0 shadow-sm">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-sm font-extrabold tracking-wider uppercase text-white block leading-tight">
                    CampusOne HQ
                  </span>
                  <span className="text-[10px] text-emerald-200/80 block truncate">
                    Control Plane
                  </span>
                </div>
              </div>
            ) : (
              <div className="w-8 h-8 mx-auto rounded-[4px] bg-white text-[#0F7640] flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              className="lg:hidden text-emerald-200 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
            {!isCollapsed && (
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200/60">
                Platform Operations
              </p>
            )}
            {navItems.map((item) => {
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveRoute(item.id);
                    setIsMobileOpen(false);
                  }}
                  title={item.label}
                  className={`w-full flex items-center ${
                    isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                  } py-2.5 rounded-[4px] text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/[0.12] text-white'
                      : 'text-emerald-100/80 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className={active ? 'text-white' : 'text-emerald-200/80'}>{item.icon}</span>
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!isCollapsed && item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-white/15 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Collapse & Sign Out */}
        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => setIsCollapsed((v) => !v)}
            className="hidden lg:flex w-full items-center justify-center gap-2 px-2.5 py-2 rounded-[4px] bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-emerald-100 cursor-pointer"
          >
            {isCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
            {!isCollapsed && <span>Collapse Sidebar</span>}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-2.5 py-2 rounded-[4px] bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white cursor-pointer"
          >
            <LogOut size={14} />
            {!isCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* ─── MAIN CONTENT SHELL (Identical Topbar + Padding to apps/web) ─── */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          isCollapsed ? 'lg:pl-[68px]' : 'lg:pl-[260px]'
        }`}
      >
        <header className="h-14 bg-white border-b border-slate-200 sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-[4px] text-slate-600 hover:bg-slate-100"
            >
              <Menu size={18} />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-semibold text-slate-900">CampusOne HQ</span>
              <span>/</span>
              <span className="font-medium text-[#0F7640]">
                {navItems.find((n) => n.id === activeRoute)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button variant="secondary" size="sm" onClick={() => void loadSnapshot()} disabled={loadingData}>
              <RefreshCw size={13} className={loadingData ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322]"
              onClick={() => setShowProvisionModal(true)}
            >
              <Plus size={14} />
              <span>Provision School</span>
            </Button>
            <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="text-right">
                <p className="text-xs font-bold text-slate-900 leading-tight">{owner?.full_name}</p>
                <p className="text-[11px] text-slate-500 leading-tight">{owner?.email}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* ─── OVERVIEW ─── */}
          {activeRoute === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Institutions</span>
                    <Building2 size={15} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{summary?.totalSchools ?? 0}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{summary?.activeSchools ?? 0} active</p>
                </Card>
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Total Students</span>
                    <Users size={15} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {(summary?.totalStudents ?? 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Across all schools</p>
                </Card>
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Portal Accounts</span>
                    <ShieldCheck size={15} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {(summary?.totalUsers ?? 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Admins, staff &amp; students</p>
                </Card>
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Fee Volume</span>
                    <CreditCard size={15} className="text-[#0F7640]" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1 truncate">
                    {formatNaira(summary?.totalRevenueKobo ?? 0)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Verified receipts</p>
                </Card>
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm col-span-2 lg:col-span-1">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Open Tickets</span>
                    <LifeBuoy size={15} className="text-amber-600" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{summary?.openTickets ?? 0}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Pending across schools</p>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {schools.map((s) => {
                  const prof = getInstitutionProfile(s.institution_type);
                  return (
                    <Card key={s.college_id} className="p-4 border border-slate-200 rounded-[4px] shadow-sm flex flex-col justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div
                          className="w-10 h-10 rounded-[4px] flex items-center justify-center text-white font-bold text-xs shrink-0"
                          style={{ backgroundColor: s.primary_color || '#0F7640' }}
                        >
                          {(s.institution_acronym || s.college_id).slice(0, 4).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">{s.institution_name}</h3>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <Badge variant="primary" size="sm">{prof.label}</Badge>
                            <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                              {s.is_active !== false ? 'Active' : 'Paused'}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-[4px] border border-slate-100">
                        <div>
                          <span className="text-[11px] text-slate-400 block">Students / Logins</span>
                          <span className="font-semibold text-slate-800">{s.student_count} • {s.user_count}</span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-400 block">Fee Volume</span>
                          <span className="font-semibold text-slate-800">{formatNaira(s.revenue_kobo)}</span>
                        </div>
                        <div className="col-span-2 flex items-center gap-1.5 pt-1 border-t border-slate-200/70 text-slate-600">
                          <Globe size={12} className="shrink-0 text-slate-400" />
                          <span className="truncate">{s.custom_domain || `?school=${s.subdomain || s.college_id}`}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <a
                          href={getSchoolUrl(s)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F7640] hover:underline"
                        >
                          <ExternalLink size={13} />
                          <span>Open School Portal</span>
                        </a>
                        {s.college_id !== 'bethsaida' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={togglingId === s.college_id}
                            onClick={() => void handleToggleSchool(s)}
                          >
                            {s.is_active !== false ? <PauseCircle size={13} /> : <CheckCircle2 size={13} />}
                            <span>{s.is_active !== false ? 'Pause' : 'Activate'}</span>
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </>
          )}

          {/* ─── INSTITUTIONS TABLE ─── */}
          {activeRoute === 'schools' && (
            <Card>
              <Table
                data={schools}
                keyExtractor={(s) => s.college_id}
                columns={[
                  {
                    key: 'institution_name',
                    header: 'Institution',
                    render: (s) => (
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: s.primary_color || '#0F7640' }}
                        >
                          {(s.institution_acronym || s.college_id).slice(0, 4).toUpperCase()}
                        </span>
                        <div>
                          <p className="font-bold text-slate-900">{s.institution_name}</p>
                          <p className="text-[11px] text-slate-500">{s.custom_domain || `${s.subdomain}.campusone.ng`}</p>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'institution_type',
                    header: 'Type',
                    render: (s) => <Badge variant="primary" size="sm">{getInstitutionProfile(s.institution_type).label}</Badge>,
                  },
                  {
                    key: 'student_count',
                    header: 'Students / Logins',
                    render: (s) => <span className="font-semibold text-slate-800">{s.student_count} / {s.user_count}</span>,
                  },
                  {
                    key: 'revenue_kobo',
                    header: 'Fee Volume',
                    render: (s) => <span className="font-semibold text-slate-800">{formatNaira(s.revenue_kobo)}</span>,
                  },
                  {
                    key: 'is_active',
                    header: 'Status',
                    render: (s) => (
                      <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                        {s.is_active !== false ? 'Active' : 'Paused'}
                      </Badge>
                    ),
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    render: (s) => (
                      <div className="flex items-center gap-2">
                        <a
                          href={getSchoolUrl(s)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-[#0F7640] hover:underline inline-flex items-center gap-1"
                        >
                          <ExternalLink size={12} /> Open
                        </a>
                        {s.college_id !== 'bethsaida' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={togglingId === s.college_id}
                            onClick={() => void handleToggleSchool(s)}
                          >
                            {s.is_active !== false ? 'Pause' : 'Activate'}
                          </Button>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            </Card>
          )}

          {/* ─── ALL USERS & SCHOOL ADMINS ─── */}
          {activeRoute === 'users' && (
            <Card>
              <Table
                data={filteredUsers}
                keyExtractor={(u) => u.id}
                searchValue={userSearch}
                onSearchChange={setUserSearch}
                searchPlaceholder="Search user name, email, role..."
                toolbarFilters={
                  <div className="w-52">
                    <Select value={userSchoolFilter} onChange={setUserSchoolFilter} options={schoolFilterOptions} />
                  </div>
                }
                columns={[
                  {
                    key: 'college_id',
                    header: 'Institution',
                    render: (u) => <Badge variant="neutral" size="sm">{(u.college_id || 'bethsaida').toUpperCase()}</Badge>,
                  },
                  {
                    key: 'full_name',
                    header: 'Full Name',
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
                    render: (u) => <Badge variant={u.role === 'SADMIN' ? 'primary' : 'neutral'} size="sm">{u.role}</Badge>,
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (u) => (
                      <Badge variant={u.status === 'EXITED' || u.status === 'SUSPENDED' ? 'danger' : 'success'} size="sm">
                        {u.status || 'ACTIVE'}
                      </Badge>
                    ),
                  },
                ]}
              />
            </Card>
          )}

          {/* ─── SUPPORT ESCALATIONS ─── */}
          {activeRoute === 'support' && (
            <Card>
              {tickets.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No support tickets recorded across onboarded institutions yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {tickets.map((tk) => (
                    <div key={tk.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="neutral" size="sm">{(tk.college_id || 'bethsaida').toUpperCase()}</Badge>
                          <Badge
                            variant={
                              tk.status === 'RESOLVED' || tk.status === 'CLOSED'
                                ? 'success'
                                : tk.priority === 'URGENT' || tk.priority === 'HIGH'
                                ? 'danger'
                                : 'warning'
                            }
                            size="sm"
                          >
                            {tk.status}
                          </Badge>
                          <span className="text-xs font-semibold text-slate-900">{tk.subject}</span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {tk.ticket_number} • {tk.user_name} ({tk.user_role})
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* ─── GLOBAL AUDIT TRAIL ─── */}
          {activeRoute === 'audit' && (
            <Card>
              <Table
                data={filteredAudits}
                keyExtractor={(a) => a.id}
                searchValue={auditSearch}
                onSearchChange={setAuditSearch}
                searchPlaceholder="Search actor, operation, target..."
                toolbarFilters={
                  <div className="w-52">
                    <Select value={auditSchoolFilter} onChange={setAuditSchoolFilter} options={schoolFilterOptions} />
                  </div>
                }
                columns={[
                  {
                    key: 'timestamp',
                    header: 'Timestamp',
                    render: (a) => (
                      <span className="text-slate-500 whitespace-nowrap">
                        {String(a.timestamp || '').replace('T', ' ').slice(0, 19)}
                      </span>
                    ),
                  },
                  {
                    key: 'college_id',
                    header: 'Institution',
                    render: (a) => <Badge variant="neutral" size="sm">{(a.college_id || 'bethsaida').toUpperCase()}</Badge>,
                  },
                  {
                    key: 'actor_id',
                    header: 'Actor',
                    render: (a) => (
                      <span className="text-slate-700">
                        {a.actor_id} <span className="text-slate-400">({a.actor_role})</span>
                      </span>
                    ),
                  },
                  {
                    key: 'action',
                    header: 'Operation',
                    render: (a) => <span className="font-semibold text-slate-900">{a.action}</span>,
                  },
                  {
                    key: 'entity_id',
                    header: 'Target',
                    render: (a) => <span className="text-slate-600">{a.entity_id}</span>,
                  },
                ]}
              />
            </Card>
          )}
        </main>
      </div>

      {/* ─── PROVISION NEW INDEPENDENT SCHOOL MODAL ─── */}
      <Modal
        isOpen={showProvisionModal}
        onClose={() => setShowProvisionModal(false)}
        title="Provision Independent School Instance"
        size="lg"
      >
        <form onSubmit={handleProvision} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Institution Full Name"
              placeholder="e.g., Grace Polytechnic Ibadan"
              value={form.institutionName}
              onChange={(e) => {
                const name = e.target.value;
                setForm((prev) => ({ ...prev, institutionName: name, slug: prev.slug ? prev.slug : slugify(name) }));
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
            <span><strong>Grading:</strong> {selectedProfile.resultsLabel}</span>
            <span>
              <strong>Practical Module:</strong>{' '}
              {selectedProfile.showClinicalPostings ? selectedProfile.clinicalModuleLabel : 'Hidden'}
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
                    onClick={() => setForm((prev) => ({ ...prev, primaryColor: preset.primary, sidebarColor: preset.sidebar }))}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-[2px] border border-white/40" style={{ backgroundColor: preset.primary }} />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
              <ShieldCheck size={14} className="text-[#0F7640]" />
              <span>School Super Admin Account (Isolated to this school only)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="School Super Admin Name"
                placeholder="Dr. Samuel Ogunleye"
                value={form.adminName}
                onChange={(e) => setForm((prev) => ({ ...prev, adminName: e.target.value }))}
                required
              />
              <Input
                label="School Super Admin Email"
                type="email"
                placeholder="admin@gracepoly.edu.ng"
                value={form.adminEmail}
                onChange={(e) => setForm((prev) => ({ ...prev, adminEmail: e.target.value }))}
                required
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Initial Password (min 8 chars)"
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
            <Button type="button" variant="secondary" onClick={() => setShowProvisionModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="bg-[#0F7640] hover:bg-[#093322]" disabled={provisioning}>
              <Building2 size={14} />
              <span>{provisioning ? 'Provisioning School...' : 'Provision School & Create Admin'}</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const HQPortalApp: React.FC = () => (
  <ToastProvider>
    <HQShell />
  </ToastProvider>
);

export default HQPortalApp;

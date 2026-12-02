import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  ChevronDown,
  Menu,
  X,
  Eye,
  EyeOff,
  LockKeyhole,
  Settings,
  UserPlus,
  Upload,
  User,
  Megaphone,
  Activity,
  Rocket,
  Download,
} from 'lucide-react';
import {
  INSTITUTION_PROFILES,
  getInstitutionProfile,
  formatNaira,
  type InstitutionType,
} from '@campusone/contracts';
import { hqSupabase as supabase } from './hqSupabase.ts';
import { optimizeImage } from '../utils/imageOptimizer.ts';
import {
  fetchHQSnapshot,
  provisionNewSchool,
  updateSchoolStatus,
  updateHQProfile,
  addHQTeamMember,
  toggleHQTeamMember,
  updateLeadStage,
  type HQSnapshot,
  type HQSchool,
  type HQTeamRole,
  type HQLead,
} from './hqApi.ts';
import { HQBillingSection } from './HQBillingSection.tsx';
import { HQDomainsAndFeaturesSection } from './HQDomainsAndFeaturesSection.tsx';
import { HQSchoolInspectorModal } from './HQSchoolInspectorModal.tsx';
import { HQAnnouncementsSection } from './HQAnnouncementsSection.tsx';
import { HQHealthAndUsageSection } from './HQHealthAndUsageSection.tsx';
import { HQOnboardingPipelineSection } from './HQOnboardingPipelineSection.tsx';

const SCHOOL_PORTAL_BASE_URL =
  typeof window !== 'undefined' ? window.location.origin : 'https://onecampusos.vercel.app';

type HQRoute =
  | 'overview'
  | 'schools'
  | 'pipeline'
  | 'billing'
  | 'domains'
  | 'health'
  | 'broadcasts'
  | 'users'
  | 'support'
  | 'audit'
  | 'team'
  | 'profile';

const INSTITUTION_TYPE_OPTIONS = [
  { value: 'HEALTH_COLLEGE', label: 'College of Health Technology (4.00 CGPA + Clinicals)' },
  { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic (ND/HND + SIWES)' },
  { value: 'UNIVERSITY', label: 'University (5.00 CGPA, 100L–500L)' },
  { value: 'SECONDARY_SCHOOL', label: 'Private Primary / Secondary School (Termly % Report Card)' },
];

function slugify(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function getInitials(name?: string | null): string {
  const parts = String(name || 'HQ').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const HQShell: React.FC = () => {
  const { showToast } = useToast();

  // Auth & Snapshot state
  const [authChecking, setAuthChecking] = useState(true);
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = 'OneCampusOS HQ — Control Plane';
    }
  }, []);
  const [signedIn, setSignedIn] = useState(false);
  const [snapshot, setSnapshot] = useState<HQSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);

  // Layout & Nav state (exact parity with apps/web Sidebar + Topbar)
  const [activeRoute, setActiveRoute] = useState<HQRoute>('overview');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Provision School Modal state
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

  // HQ Profile & Company Branding form state
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    avatarUrl: '',
    companyName: 'OneCampusOS HQ',
    companyLogoUrl: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileTab, setProfileTab] = useState<'details' | 'branding' | 'security'>('details');
  const [newHqPassword, setNewHqPassword] = useState('');
  const [confirmHqPassword, setConfirmHqPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const companyLogoInputRef = useRef<HTMLInputElement>(null);

  const handleUpdateHqPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newHqPassword.length < 8) {
      showToast({ type: 'warning', title: 'Password Too Short', message: 'Password must be at least 8 characters.' });
      return;
    }
    if (newHqPassword !== confirmHqPassword) {
      showToast({ type: 'warning', title: 'Passwords Do Not Match', message: 'Confirm password must match the new password.' });
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newHqPassword });
      if (error) throw error;
      setNewHqPassword('');
      setConfirmHqPassword('');
      showToast({ type: 'success', title: 'Password Updated', message: 'Your password has been changed.' });
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update password.' });
    } finally {
      setSavingPassword(false);
    }
  };

  // HQ Team Modal state
  const [showAddTeamModal, setShowAddTeamModal] = useState(false);
  const [inspectSchool, setInspectSchool] = useState<HQSchool | null>(null);
  const [convertingLeadId, setConvertingLeadId] = useState<string | null>(null);
  const [addingTeam, setAddingTeam] = useState(false);
  const [teamForm, setTeamForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'SUPPORT' as HQTeamRole,
  });

  // Table Filters
  const [userSearch, setUserSearch] = useState('');
  const [userSchoolFilter, setUserSchoolFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSchoolFilter, setAuditSchoolFilter] = useState('ALL');

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const loadSnapshot = async () => {
    setLoadingData(true);
    try {
      const data = await fetchHQSnapshot();
      setSnapshot(data);
      setSignedIn(true);
      if (data.owner) {
        setProfileForm({
          fullName: data.owner.full_name || '',
          phone: data.owner.phone || '',
          avatarUrl: data.owner.avatar_url || '',
          companyName: data.owner.company_name || 'OneCampusOS HQ',
          companyLogoUrl: data.owner.company_logo_url || '',
        });
      }
    } catch (err: any) {
      await supabase.auth.signOut();
      setSignedIn(false);
      setSnapshot(null);
      showToast({
        type: 'danger',
        title: 'Platform Owner Access Required',
        message: err?.message || 'Only verified OneCampusOS Platform Owners can sign in here.',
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
    setProfileMenuOpen(false);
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
      if (convertingLeadId) {
        try {
          await updateLeadStage(convertingLeadId, 'CONVERTED', result.data?.college_id || form.slug);
        } catch {}
        setConvertingLeadId(null);
      }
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

  const handleImageUpload = async (
    file: File | undefined,
    target: 'avatarUrl' | 'companyLogoUrl'
  ) => {
    if (!file) return;
    try {
      const optimized = await optimizeImage(file, { maxWidth: 400, maxHeight: 400, quality: 0.85 });
      setProfileForm((prev) => ({ ...prev, [target]: optimized.dataUrl }));
    } catch {
      showToast({ type: 'danger', title: 'Image Error', message: 'Could not process the selected image.' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateHQProfile({
        fullName: profileForm.fullName,
        phone: profileForm.phone,
        avatarUrl: profileForm.avatarUrl || null,
        companyName: profileForm.companyName,
        companyLogoUrl: profileForm.companyLogoUrl || null,
      });
      showToast({
        type: 'success',
        title: 'HQ Profile & Branding Saved',
        message: 'Your profile details and company logo have been updated.',
      });
      await loadSnapshot();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not save profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamForm.fullName.trim() || !teamForm.email.trim() || teamForm.password.length < 8) {
      showToast({ type: 'warning', title: 'Missing Details', message: 'Enter name, email, and password (8+ chars).' });
      return;
    }
    setAddingTeam(true);
    try {
      await addHQTeamMember(teamForm);
      showToast({
        type: 'success',
        title: 'Team Member Added',
        message: `${teamForm.fullName} can now sign in to OneCampusOS HQ.`,
      });
      setShowAddTeamModal(false);
      setTeamForm({ fullName: '', email: '', password: '', role: 'SUPPORT' });
      await loadSnapshot();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Failed', message: err?.message || 'Could not add team member.' });
    } finally {
      setAddingTeam(false);
    }
  };

  const schools = snapshot?.schools || [];
  const users = snapshot?.users || [];
  const tickets = snapshot?.tickets || [];
  const audits = snapshot?.audits || [];
  const team = snapshot?.team || [];
  const summary = snapshot?.summary;
  const owner = snapshot?.owner;

  const companyName = owner?.company_name || 'OneCampusOS HQ';
  const companyLogoUrl = owner?.company_logo_url || '';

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
        <div className="w-full space-y-4">
          <div className="h-14 rounded-[4px] bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-24 rounded-[4px] bg-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-[4px] bg-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  // ─── ONECAMPUSOS HQ LOGIN ───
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
                  OneCampusOS
                </span>
                <span className="text-[11px] text-emerald-200 block mt-1">
                  School Management Platform
                </span>
              </div>
            </div>

            <div className="space-y-4 my-auto">
              <h2 className="text-3xl font-extrabold tracking-tight leading-tight">
                Manage all your institutions in one place.
              </h2>
              <p className="text-sm text-emerald-100/85 leading-relaxed">
                Launch and manage dedicated portals for colleges, polytechnics, universities, and private schools from a unified dashboard.
              </p>
              <div className="space-y-3 pt-2 text-xs text-emerald-100/80">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-[#13A348] shrink-0" />
                  <span>Fast school onboarding with custom branding and domains.</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#FEC10A] shrink-0" />
                  <span>Independent workspaces for students, staff, and administrators.</span>
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 pt-4 text-xs text-emerald-100/60">
              &copy; {new Date().getFullYear()} OneCampusOS
            </div>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Sign in to OneCampusOS
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Enter your email and password to continue.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="Email"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@onecampusos.com"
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
                Sign In
              </Button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const navGroups: {
    group: string;
    items: { id: HQRoute; label: string; icon: React.ReactNode; badge?: number }[];
  }[] = [
    {
      group: 'General',
      items: [
        { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={19} /> },
        { id: 'schools', label: 'Institutions', icon: <Building2 size={19} />, badge: schools.length },
        { id: 'pipeline', label: 'Onboarding Pipeline', icon: <Rocket size={19} />, badge: (snapshot?.leads || []).filter((l) => l.stage !== 'CONVERTED' && l.stage !== 'LOST').length },
        { id: 'billing', label: 'Subscriptions & Billing', icon: <CreditCard size={19} /> },
        { id: 'domains', label: 'Domains & Features', icon: <Globe size={19} /> },
      ],
    },
    {
      group: 'Operations & Support',
      items: [
        { id: 'health', label: 'Health & Usage', icon: <Activity size={19} /> },
        { id: 'broadcasts', label: 'Broadcasts', icon: <Megaphone size={19} /> },
        { id: 'users', label: 'School Admins & Users', icon: <Users size={19} />, badge: users.length },
        { id: 'support', label: 'Support Escalations', icon: <LifeBuoy size={19} />, badge: summary?.openTickets || 0 },
        { id: 'audit', label: 'Global Audit Trail', icon: <FileCheck size={19} /> },
      ],
    },
    {
      group: 'HQ Administration',
      items: [
        { id: 'team', label: 'HQ Team & Access', icon: <UserPlus size={19} />, badge: team.length },
        { id: 'profile', label: 'Profile & Company', icon: <Settings size={19} /> },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const selectedProfile = INSTITUTION_PROFILES[form.institutionType];

  const getSchoolUrl = (s: HQSchool) =>
    s.custom_domain
      ? `https://${s.custom_domain}`
      : `${SCHOOL_PORTAL_BASE_URL.replace(/\/$/, '')}/?school=${encodeURIComponent(s.subdomain || s.college_id)}`;

  const getSchoolLogo = (s: HQSchool) =>
    (s as any).logo_url || (s.college_id === 'bethsaida' ? '/BeonTech-Logo.png' : '');

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* ─── IDENTICAL VELVET FOREST GREEN SIDEBAR (Exact apps/web font size & rhythm) ─── */}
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
          {/* Brand Header (Uses Company Logo & Name from Profile Settings) */}
          <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between">
            {!isCollapsed ? (
              <div className="flex items-center gap-2.5 min-w-0">
                {companyLogoUrl ? (
                  <img
                    src={companyLogoUrl}
                    alt={companyName}
                    className="w-8 h-8 rounded-[4px] bg-white object-contain p-0.5 shrink-0 shadow-sm"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-[4px] bg-white text-[#0F7640] flex items-center justify-center shrink-0 shadow-sm">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <span className="text-sm font-extrabold tracking-wider uppercase text-white block leading-tight truncate">
                    {companyName}
                  </span>
                  <span className="text-[11px] text-emerald-200/80 block truncate">
                    Control Plane
                  </span>
                </div>
              </div>
            ) : companyLogoUrl ? (
              <img
                src={companyLogoUrl}
                alt={companyName}
                className="w-8 h-8 mx-auto rounded-[4px] bg-white object-contain p-0.5"
              />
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

          {/* Navigation Groups (Exact text-[13px] matching apps/web Sidebar.tsx) */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {navGroups.map((grp) => (
              <div key={grp.group} className="space-y-1">
                {!isCollapsed && (
                  <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-emerald-200/55">
                    {grp.group}
                  </p>
                )}
                {grp.items.map((item) => {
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
                      } py-2.5 rounded-[4px] text-[13px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/[0.12] text-white font-semibold'
                          : 'text-emerald-100/80 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className={active ? 'text-white' : 'text-emerald-200/80'}>{item.icon}</span>
                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!isCollapsed && item.badge !== undefined && item.badge > 0 && (
                        <span className="px-1.5 py-0.5 rounded-[4px] bg-white/15 text-[11px] font-bold text-white">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Footer Collapse & Sign Out */}
        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => setIsCollapsed((v) => !v)}
            className="hidden lg:flex w-full items-center justify-center gap-2 px-3 py-2 rounded-[4px] bg-white/[0.06] hover:bg-white/[0.12] text-[13px] font-medium text-emerald-100 cursor-pointer"
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            {!isCollapsed && <span>Collapse</span>}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-[4px] bg-white/[0.08] hover:bg-white/[0.15] text-[13px] font-semibold text-white cursor-pointer"
          >
            <LogOut size={15} />
            {!isCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* ─── FULL-WIDTH MAIN CONTENT SHELL (Exact apps/web width & Topbar profile dropdown) ─── */}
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
            <div className="flex items-center gap-2 text-[13px] text-slate-500 truncate">
              <span className="font-semibold text-slate-900">{companyName}</span>
              <span>/</span>
              <span className="font-semibold text-[#0F7640]">
                {allNavItems.find((n) => n.id === activeRoute)?.label}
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

            {/* Top-Right Profile Avatar & Dropdown (Matching apps/web Topbar.tsx) */}
            <div className="relative pl-2 border-l border-slate-200" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 p-1 pr-2 rounded-[4px] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {owner?.avatar_url ? (
                  <img
                    src={owner.avatar_url}
                    alt={owner.full_name}
                    className="w-8 h-8 rounded-[4px] object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-[4px] bg-[#0F7640] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(owner?.full_name)}
                  </div>
                )}
                <div className="hidden sm:block text-left min-w-0">
                  <p className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[140px]">
                    {owner?.full_name || 'Platform Owner'}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-tight truncate max-w-[140px]">
                    {owner?.role === 'OWNER' ? 'Platform Owner' : 'HQ Support'}
                  </p>
                </div>
                <ChevronDown size={14} className="text-slate-400 hidden sm:block" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-[4px] border border-slate-200 bg-white shadow-md z-50 py-1 text-xs">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="font-bold text-slate-900 truncate">{owner?.full_name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{owner?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoute('profile');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                  >
                    <User size={14} className="text-slate-400" />
                    <span>Profile &amp; Company Logo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoute('team');
                      setProfileMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium cursor-pointer"
                  >
                    <UserPlus size={14} className="text-slate-400" />
                    <span>HQ Team &amp; Access</span>
                  </button>
                  <div className="border-t border-slate-100 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full text-left px-3 py-2 hover:bg-red-50 flex items-center gap-2 text-red-600 font-semibold cursor-pointer"
                    >
                      <LogOut size={14} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Full-Width Dashboard Canvas (No max-w-7xl squeeze — exact match to apps/web AppLayout) */}
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* ─── OVERVIEW ─── */}
          {activeRoute === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Institutions</span>
                    <Building2 size={16} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1.5">{summary?.totalSchools ?? 0}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{summary?.activeSchools ?? 0} active</p>
                </Card>
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Total Students</span>
                    <Users size={16} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1.5">
                    {(summary?.totalStudents ?? 0).toLocaleString()}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">Across all schools</p>
                </Card>
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Portal Accounts</span>
                    <ShieldCheck size={16} className="text-[#0F7640]" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1.5">
                    {(summary?.totalUsers ?? 0).toLocaleString()}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">Admins, staff &amp; students</p>
                </Card>
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Fee Volume</span>
                    <CreditCard size={16} className="text-[#0F7640]" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1.5 truncate">
                    {formatNaira(summary?.totalRevenueKobo ?? 0)}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">Verified receipts</p>
                </Card>
                <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm col-span-2 lg:col-span-1">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Open Tickets</span>
                    <LifeBuoy size={16} className="text-amber-600" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-1.5">{summary?.openTickets ?? 0}</p>
                  <p className="text-xs text-slate-500 mt-0.5">Pending across schools</p>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {schools.map((s) => {
                  const prof = getInstitutionProfile(s.institution_type);
                  const logo = getSchoolLogo(s);
                  return (
                    <Card key={s.college_id} className="p-4 border border-slate-200 rounded-[4px] shadow-sm flex flex-col justify-between gap-4">
                      <div className="flex items-start gap-3">
                        {logo ? (
                          <img
                            src={logo}
                            alt={s.institution_name}
                            className="w-10 h-10 rounded-[4px] object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                          />
                        ) : (
                          <div
                            className="w-10 h-10 rounded-[4px] flex items-center justify-center text-white font-bold text-xs shrink-0"
                            style={{ backgroundColor: s.primary_color || '#0F7640' }}
                          >
                            {(s.institution_acronym || s.college_id).slice(0, 4).toUpperCase()}
                          </div>
                        )}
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

                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-[4px] border border-slate-100">
                        <div>
                          <span className="text-[11px] text-slate-400 block">Students / Logins</span>
                          <span className="font-semibold text-slate-800">{s.student_count} • {s.user_count}</span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-400 block">Fee Volume</span>
                          <span className="font-semibold text-slate-800">{formatNaira(s.revenue_kobo)}</span>
                        </div>
                        <div className="col-span-2 flex items-center gap-1.5 pt-1.5 border-t border-slate-200/70 text-slate-600">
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
                    render: (s) => {
                      const logo = getSchoolLogo(s);
                      return (
                        <div className="flex items-center gap-2.5">
                          {logo ? (
                            <img
                              src={logo}
                              alt={s.institution_name}
                              className="w-8 h-8 rounded-[4px] object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                            />
                          ) : (
                            <span
                              className="w-8 h-8 rounded-[4px] flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                              style={{ backgroundColor: s.primary_color || '#0F7640' }}
                            >
                              {(s.institution_acronym || s.college_id).slice(0, 4).toUpperCase()}
                            </span>
                          )}
                          <div>
                            <p className="font-bold text-slate-900">{s.institution_name}</p>
                            <p className="text-[11px] text-slate-500">{s.custom_domain || `${s.subdomain}.onecampusos.com`}</p>
                          </div>
                        </div>
                      );
                    },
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
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setInspectSchool(s)}
                        >
                          Inspect
                        </Button>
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

          {/* ─── ONBOARDING PIPELINE & LAUNCH READINESS ─── */}
          {activeRoute === 'pipeline' && (
            <HQOnboardingPipelineSection
              schools={schools}
              leads={snapshot?.leads || []}
              onRefresh={loadSnapshot}
              onConvertLead={(lead: HQLead) => {
                const words = lead.school_name.trim().split(/\s+/);
                const acronym = words.map((w) => w[0] || '').join('').slice(0, 4).toUpperCase();
                setConvertingLeadId(lead.id);
                setForm((prev) => ({
                  ...prev,
                  institutionName: lead.school_name,
                  institutionAcronym: acronym || 'SCH',
                  institutionType: (lead.institution_type as InstitutionType) || 'UNIVERSITY',
                  slug: slugify(lead.school_name),
                  adminName: lead.contact_name,
                  adminEmail: lead.contact_email,
                }));
                setShowProvisionModal(true);
              }}
            />
          )}

          {/* ─── SUBSCRIPTIONS, PLANS & BILLING ─── */}
          {activeRoute === 'billing' && (
            <HQBillingSection
              schools={schools}
              plans={snapshot?.plans || []}
              subscriptions={snapshot?.subscriptions || []}
              invoices={snapshot?.invoices || []}
              billingGateway={snapshot?.billingGateway}
              onRefresh={loadSnapshot}
            />
          )}

          {/* ─── CUSTOM DOMAINS & MODULE ENTITLEMENTS ─── */}
          {activeRoute === 'domains' && (
            <HQDomainsAndFeaturesSection
              schools={schools}
              onRefresh={loadSnapshot}
            />
          )}

          {/* ─── SYSTEM HEALTH, INTEGRATIONS & USAGE ─── */}
          {activeRoute === 'health' && (
            <HQHealthAndUsageSection
              schools={schools}
              integrationEvents={snapshot?.integrationEvents || []}
            />
          )}

          {/* ─── PLATFORM BROADCASTS (HQ -> SCHOOLS) ─── */}
          {activeRoute === 'broadcasts' && (
            <HQAnnouncementsSection
              schools={schools}
              announcements={snapshot?.announcements || []}
              onRefresh={loadSnapshot}
            />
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
                  <div className="flex items-center gap-2">
                    <div className="w-52">
                      <Select value={auditSchoolFilter} onChange={setAuditSchoolFilter} options={schoolFilterOptions} />
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Download size={13} />}
                      onClick={() => {
                        const header = 'Timestamp,Institution,Actor,Role,Action,EntityType,EntityId';
                        const rows = filteredAudits.map((a) =>
                          [
                            a.timestamp,
                            a.college_id || 'bethsaida',
                            a.actor_id,
                            a.actor_role,
                            a.action,
                            a.entity_type,
                            a.entity_id,
                          ]
                            .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
                            .join(',')
                        );
                        const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = url;
                        link.download = `OneCampusOS_Compliance_Audit_${new Date().toISOString().slice(0, 10)}.csv`;
                        link.click();
                        URL.revokeObjectURL(url);
                      }}
                    >
                      Export Compliance CSV
                    </Button>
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

          {/* ─── HQ TEAM & ACCESS ─── */}
          {activeRoute === 'team' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">HQ Team &amp; Access Control</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add platform owners and support engineers who can access OneCampusOS HQ.
                  </p>
                </div>
                {owner?.role === 'OWNER' && (
                  <Button
                    variant="primary"
                    size="sm"
                    className="bg-[#0F7640] hover:bg-[#093322]"
                    onClick={() => setShowAddTeamModal(true)}
                  >
                    <UserPlus size={14} />
                    <span>Add Team Member</span>
                  </Button>
                )}
              </div>

              <Card>
                <Table
                  data={team}
                  keyExtractor={(m) => m.id}
                  columns={[
                    {
                      key: 'full_name',
                      header: 'Team Member',
                      render: (m) => (
                        <div className="flex items-center gap-2.5">
                          {m.avatar_url ? (
                            <img src={m.avatar_url} alt={m.full_name} className="w-8 h-8 rounded-[4px] object-cover" />
                          ) : (
                            <div className="w-8 h-8 rounded-[4px] bg-slate-800 text-white flex items-center justify-center text-xs font-bold">
                              {getInitials(m.full_name)}
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-slate-900">{m.full_name}</p>
                            <p className="text-[11px] text-slate-500">{m.email}</p>
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: 'role',
                      header: 'HQ Role',
                      render: (m) => (
                        <Badge variant={m.role === 'OWNER' ? 'primary' : 'neutral'} size="sm">
                          {m.role === 'OWNER' ? 'Platform Owner' : 'Support Engineer'}
                        </Badge>
                      ),
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (m) => (
                        <Badge variant={m.status === 'ACTIVE' ? 'success' : 'danger'} size="sm">
                          {m.status}
                        </Badge>
                      ),
                    },
                    {
                      key: 'actions',
                      header: 'Actions',
                      render: (m) =>
                        m.id !== owner?.id && owner?.role === 'OWNER' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={async () => {
                              try {
                                await toggleHQTeamMember(m.id, m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE');
                                showToast({ type: 'success', title: 'Updated', message: `${m.full_name} status updated.` });
                                await loadSnapshot();
                              } catch (err: any) {
                                showToast({ type: 'danger', title: 'Failed', message: err?.message || 'Error updating member.' });
                              }
                            }}
                          >
                            {m.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">Current Session</span>
                        ),
                    },
                  ]}
                />
              </Card>
            </div>
          )}

          {/* ─── MY PROFILE (Matching My Profile & Account Layout) ─── */}
          {activeRoute === 'profile' && (
            <div className="space-y-6">
              <div className="border-b border-slate-200 pb-4">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">My Profile</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage your personal details, company logo, and password.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column: Avatar & Summary Card */}
                <div>
                  <Card className="p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm text-center">
                    <div className="w-28 h-28 mx-auto rounded-[4px] overflow-hidden border-2 border-slate-200 bg-slate-100 flex items-center justify-center shadow-sm">
                      {profileForm.avatarUrl ? (
                        <img
                          src={profileForm.avatarUrl}
                          alt={profileForm.fullName || 'Profile Avatar'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#0F7640] text-white flex items-center justify-center font-bold text-2xl">
                          {getInitials(profileForm.fullName)}
                        </div>
                      )}
                    </div>

                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => void handleImageUpload(e.target.files?.[0], 'avatarUrl')}
                    />

                    <div className="flex items-center justify-center gap-2 mt-4">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => avatarInputRef.current?.click()}
                      >
                        <Upload size={13} />
                        <span>Change Photo</span>
                      </Button>
                      {profileForm.avatarUrl && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setProfileForm((p) => ({ ...p, avatarUrl: '' }))}
                          className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1.5">PNG, JPG, or WebP (Max 2MB)</p>

                    <div className="mt-5 pt-4 border-t border-slate-100 text-left space-y-2.5 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Full Name</span>
                        <span className="font-bold text-slate-900">{profileForm.fullName || owner?.full_name || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Role</span>
                        <Badge variant="success" size="sm" className="mt-0.5">
                          {owner?.role || 'OWNER'}
                        </Badge>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Email</span>
                        <span className="font-medium text-slate-700">{owner?.email || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Company</span>
                        <span className="font-medium text-slate-700">{profileForm.companyName || 'OneCampusOS'}</span>
                      </div>
                    </div>
                  </Card>
                </div>

                {/* Right Column: Tabbed Settings */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="flex items-center gap-1 border-b border-slate-200">
                    {(
                      [
                        { id: 'details', label: 'Personal Details' },
                        { id: 'branding', label: 'Company Branding' },
                        { id: 'security', label: 'Security' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setProfileTab(t.id)}
                        className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                          profileTab === t.id
                            ? 'border-[#0F7640] text-[#0F7640]'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {profileTab === 'details' && (
                    <Card className="p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm">
                      <form onSubmit={handleSaveProfile} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <Input
                            label="Full Name"
                            value={profileForm.fullName}
                            onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                            required
                          />
                          <Input label="Email Address" value={owner?.email || ''} disabled />
                        </div>
                        <Input
                          label="Phone Number"
                          placeholder="+234 800 000 0000"
                          value={profileForm.phone}
                          onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                        />
                        <div className="pt-3 border-t border-slate-100 flex justify-end">
                          <Button
                            type="submit"
                            variant="primary"
                            className="bg-[#0F7640] hover:bg-[#093322]"
                            isLoading={savingProfile}
                          >
                            Save Changes
                          </Button>
                        </div>
                      </form>
                    </Card>
                  )}

                  {profileTab === 'branding' && (
                    <Card className="p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm">
                      <form onSubmit={handleSaveProfile} className="space-y-4">
                        <div className="flex items-center gap-4">
                          {profileForm.companyLogoUrl ? (
                            <img
                              src={profileForm.companyLogoUrl}
                              alt="Company Logo"
                              className="w-16 h-16 rounded-[4px] object-contain bg-white border border-slate-200 p-1"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-[4px] bg-slate-100 border border-slate-200 text-slate-400 flex items-center justify-center">
                              <Building2 size={24} />
                            </div>
                          )}
                          <div className="space-y-1.5">
                            <input
                              ref={companyLogoInputRef}
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => void handleImageUpload(e.target.files?.[0], 'companyLogoUrl')}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => companyLogoInputRef.current?.click()}
                            >
                              <Upload size={13} />
                              <span>Upload Logo</span>
                            </Button>
                            <p className="text-[11px] text-slate-400">Displayed in the top-left sidebar.</p>
                          </div>
                        </div>

                        <Input
                          label="Company Name"
                          placeholder="OneCampusOS"
                          value={profileForm.companyName}
                          onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })}
                          required
                        />

                        <div className="pt-3 border-t border-slate-100 flex justify-end">
                          <Button
                            type="submit"
                            variant="primary"
                            className="bg-[#0F7640] hover:bg-[#093322]"
                            isLoading={savingProfile}
                          >
                            Save Changes
                          </Button>
                        </div>
                      </form>
                    </Card>
                  )}

                  {profileTab === 'security' && (
                    <Card className="p-5 bg-white border border-slate-200 rounded-[4px] shadow-sm">
                      <form onSubmit={handleUpdateHqPassword} className="space-y-4">
                        <Input
                          label="New Password"
                          type="password"
                          placeholder="Minimum 8 characters"
                          value={newHqPassword}
                          onChange={(e) => setNewHqPassword(e.target.value)}
                          required
                        />
                        <Input
                          label="Confirm New Password"
                          type="password"
                          placeholder="Re-enter new password"
                          value={confirmHqPassword}
                          onChange={(e) => setConfirmHqPassword(e.target.value)}
                          required
                        />
                        <div className="pt-3 border-t border-slate-100 flex justify-end">
                          <Button
                            type="submit"
                            variant="primary"
                            className="bg-[#0F7640] hover:bg-[#093322]"
                            isLoading={savingPassword}
                          >
                            Update Password
                          </Button>
                        </div>
                      </form>
                    </Card>
                  )}
                </div>
              </div>
            </div>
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

          {/* Free Custom Brand Color Pickers (Applies across the school's entire portal & dashboard) */}
          <div className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                Custom School Brand Colors
              </span>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span
                  className="px-2 py-0.5 rounded-[4px] text-white font-semibold"
                  style={{ backgroundColor: form.primaryColor }}
                >
                  Primary Button
                </span>
                <span
                  className="px-2 py-0.5 rounded-[4px] text-white font-semibold"
                  style={{ backgroundColor: form.sidebarColor }}
                >
                  Sidebar
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">Primary Brand Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.primaryColor}
                    onChange={(e) => setForm((prev) => ({ ...prev, primaryColor: e.target.value }))}
                    className="w-10 h-9 p-0.5 bg-white border border-slate-300 rounded-[4px] cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={form.primaryColor}
                    onChange={(e) => setForm((prev) => ({ ...prev, primaryColor: e.target.value }))}
                    placeholder="#1D4ED8"
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">Sidebar / Hero Dark Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.sidebarColor}
                    onChange={(e) => setForm((prev) => ({ ...prev, sidebarColor: e.target.value }))}
                    className="w-10 h-9 p-0.5 bg-white border border-slate-300 rounded-[4px] cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={form.sidebarColor}
                    onChange={(e) => setForm((prev) => ({ ...prev, sidebarColor: e.target.value }))}
                    placeholder="#0F2557"
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              School Super Admin Account (Isolated to this school only)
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

      {/* ─── 360° SCHOOL INSPECTOR MODAL ─── */}
      <HQSchoolInspectorModal
        school={inspectSchool}
        onClose={() => setInspectSchool(null)}
        onRefresh={loadSnapshot}
      />

      {/* ─── ADD HQ TEAM MEMBER MODAL ─── */}
      <Modal
        isOpen={showAddTeamModal}
        onClose={() => setShowAddTeamModal(false)}
        title="Add OneCampusOS HQ Team Member"
        size="md"
      >
        <form onSubmit={handleAddTeam} className="space-y-4">
          <Input
            label="Full Name"
            placeholder="e.g., Chisom Okafor"
            value={teamForm.fullName}
            onChange={(e) => setTeamForm({ ...teamForm, fullName: e.target.value })}
            required
          />
          <Input
            label="Email Address"
            type="email"
            placeholder="support@yourdomain.com"
            value={teamForm.email}
            onChange={(e) => setTeamForm({ ...teamForm, email: e.target.value })}
            required
          />
          <Select
            label="HQ Role"
            value={teamForm.role}
            onChange={(val) => setTeamForm({ ...teamForm, role: val as HQTeamRole })}
            options={[
              { value: 'OWNER', label: 'Platform Owner (Full HQ, Team & Billing Control)' },
              { value: 'BILLING', label: 'Billing Manager (Subscriptions, Plans & Invoices)' },
              { value: 'ONBOARDING', label: 'Onboarding Specialist (Leads, Provisioning & Domains)' },
              { value: 'SUPPORT', label: 'Technical Support (Escalations, Health & Broadcasts)' },
              { value: 'ANALYST', label: 'Read-Only Analyst (Overview, Usage & Audit Export)' },
            ]}
          />
          <Input
            label="Initial Password (min 8 chars)"
            type="text"
            placeholder="Enter temporary password"
            value={teamForm.password}
            onChange={(e) => setTeamForm({ ...teamForm, password: e.target.value })}
            required
          />
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" onClick={() => setShowAddTeamModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="bg-[#0F7640] hover:bg-[#093322]" disabled={addingTeam}>
              {addingTeam ? 'Adding...' : 'Add Team Member'}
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

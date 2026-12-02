import React, { useState } from 'react';
import { Button, Card, Input, Select, Badge, Tabs, ToastProvider, useToast } from '@campusone/ui';
import {
  ShieldCheck,
  Building2,
  CreditCard,
  GraduationCap,
  Globe,
  CheckCircle2,
  ArrowRight,
  Users,
  BookOpen,
  FileCheck,
  Mail,
  Lock,
  Activity,
  Calendar,
  Home,
  MessageSquare,
  BarChart3,
  KeyRound,
  Play,
  ExternalLink,
  Check,
  Server,
} from 'lucide-react';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../hq/hqSupabase.ts';

const TENANT_INTEGRATIONS_URL = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/tenant-integrations`;

function slugify(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

const WORKFLOW_TABS = {
  admissions: {
    badge: 'ADMISSIONS & SCREENING',
    title: 'From online application to matriculation in one unified flow',
    description: 'Candidates apply online, verify identity with 1-Click UseOneID KYC, write entrance CBT exams, and receive branded admission offers automatically.',
    summary: 'Zero paper files',
    steps: [
      { num: '01', title: 'Online Application', desc: 'Prospective students apply on your school domain with O-Level & bio-data.' },
      { num: '02', title: '1-Click KYC Check', desc: 'Verified candidate identity via UseOneID with instant auto-fill.' },
      { num: '03', title: 'Entrance CBT', desc: 'Timed screening assessment graded automatically with merit ranking.' },
      { num: '04', title: 'Admission Offer', desc: 'Registrar admits candidates and dispatches branded offer emails.' },
    ],
  },
  bursary: {
    badge: 'BURSARY & FEE SETTLEMENT',
    title: 'Direct school settlement with automated receipts and ledgers',
    description: 'Configure unlimited custom fee items, control installments per fee, and collect payments directly into your own Paystack, Flutterwave, or Remita account.',
    summary: 'Direct settlement',
    steps: [
      { num: '01', title: 'Dynamic Fee Catalog', desc: 'Define tuition, acceptance, hostel, or lab fees with installment rules.' },
      { num: '02', title: 'Student Checkout', desc: 'Students pay online using only the gateways your bursary enables.' },
      { num: '03', title: 'Server Verification', desc: 'Edge function verifies every transaction directly with the gateway.' },
      { num: '04', title: 'Ledger & Receipt', desc: 'Student ledger updates and official receipt is issued immediately.' },
    ],
  },
  academics: {
    badge: 'ACADEMICS & SIS',
    title: 'Deterministic CGPA, transcripts, attendance, and clinicals',
    description: 'Adapts automatically to 4.00 CGPA Health Tech, ND/HND Polytechnic, 5.00 University, or Termly Secondary School grading structures.',
    summary: 'Accreditation ready',
    steps: [
      { num: '01', title: 'Course Registration', desc: 'Students register semester courses mapped to their department & level.' },
      { num: '02', title: 'Attendance & LMS', desc: 'Lecturers publish materials, track attendance, and host CBT tests.' },
      { num: '03', title: 'Result Approval', desc: 'HOD & Academic Board review and publish verified semester grades.' },
      { num: '04', title: 'Broadsheets', desc: 'Generate print-ready transcripts, GPA broadsheets, and postings.' },
    ],
  },
  identity: {
    badge: 'TRUST & ISOLATION',
    title: 'Your own domain, brand identity, and isolated tenant vault',
    description: 'Every institution operates in a sealed workspace with custom domain SSL, custom brand colors, and branded transactional emails via your own Resend key.',
    summary: 'Strict RLS isolation',
    steps: [
      { num: '01', title: 'Instant Subdomain', desc: 'Launch immediately on yourname.onecampusos.useoneid.com with HTTPS.' },
      { num: '02', title: 'Custom Domain', desc: 'Connect portal.yourschool.edu.ng with automatic Vercel SSL setup.' },
      { num: '03', title: 'Branded Emails', desc: 'Password resets, offers, and receipts carry your logo and colors.' },
      { num: '04', title: 'Audit Compliance', desc: 'Every login, grade edit, and payment is logged with actor identity.' },
    ],
  },
} as const;

const ARCHITECTURE_PILLARS = [
  {
    id: 'domains',
    method: 'DNS',
    path: 'portal.yourschool.edu.ng',
    title: 'Dedicated Custom Domains & Auto SSL',
    summary: 'Attach your institution’s own domain in seconds with automatic Vercel SSL provisioning and live DNS verification.',
    points: [
      'Wildcard HTTPS subdomains active immediately on provisioning',
      'Automatic Vercel custom domain registration & SSL issuance',
      'Zero shared cookies or cross-school session leakage',
    ],
  },
  {
    id: 'payments',
    method: 'PAY',
    path: 'integration_settings / paystack',
    title: 'Direct Per-School Payment Settlement',
    summary: 'Funds never pass through a pooled account. Each school configures its own Paystack, Flutterwave, or Remita keys.',
    points: [
      'Server-side payment verification scoped strictly to college_id',
      'Per-fee installment policies and instant receipt generation',
      'Separate Test/Sandbox and Live Production modes per school',
    ],
  },
  {
    id: 'emails',
    method: 'MAIL',
    path: 'tenant-integrations / send-school-email',
    title: 'Branded Transactional Email Engine',
    summary: 'Every password reset, application receipt, and admission offer carries your school’s logo, color, and Resend sender.',
    points: [
      '8 institutional email templates tailored automatically per school',
      'Per-school Resend API key & verified sender domain isolation',
      'Live delivery telemetry logged to your audit & health dashboard',
    ],
  },
  {
    id: 'rls',
    method: 'RLS',
    path: 'public.* WHERE college_id = tenant()',
    title: 'PostgreSQL Row-Level Tenant Isolation',
    summary: 'Database policies enforce strict tenant boundaries at the SQL engine layer across all student, staff, and financial tables.',
    points: [
      'No cross-school table reads or credential sharing possible',
      'Role-based permissions for Provost, Registrar, Bursar, HOD & Staff',
      'Full clean tenant offboarding with zero orphaned auth or DB records',
    ],
  },
] as const;

const LandingContent: React.FC = () => {
  const { showToast } = useToast();
  const [workflowTab, setWorkflowTab] = useState<keyof typeof WORKFLOW_TABS>('admissions');
  const [archId, setArchId] = useState<string>('domains');
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoStep, setDemoStep] = useState(3);
  const [onboardTab, setOnboardTab] = useState<'self' | 'assisted'>('self');

  // Self-serve instant onboarding state
  const [selfLoading, setSelfLoading] = useState(false);
  const [provisionedSchool, setProvisionedSchool] = useState<{
    institutionName: string;
    subdomain: string;
    adminEmail: string;
    portalUrl: string;
  } | null>(null);
  const [selfForm, setSelfForm] = useState({
    institutionName: '',
    institutionAcronym: '',
    institutionType: 'HEALTH_COLLEGE',
    slug: '',
    primaryColor: '#0F7640',
    adminName: '',
    adminEmail: '',
    contactPhone: '',
    adminPassword: '',
  });

  // Assisted lead form state
  const [leadLoading, setLeadLoading] = useState(false);
  const [leadSubmitted, setLeadSubmitted] = useState(false);
  const [leadForm, setLeadForm] = useState({
    schoolName: '',
    institutionType: 'HEALTH_COLLEGE',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    estimatedStudents: '500',
  });

  const currentRootHost =
    typeof window !== 'undefined'
      ? (window.location.hostname || 'onecampusos.useoneid.com').replace(/^www\./, '')
      : 'onecampusos.useoneid.com';
  const isLocal = currentRootHost === 'localhost' || currentRootHost === '127.0.0.1' || currentRootHost.endsWith('.vercel.app');
  const displayRootDomain = isLocal ? 'onecampusos.useoneid.com' : currentRootHost;
  const hqUrl = isLocal ? `${window.location.origin}/?hq=1` : `https://hq.${displayRootDomain}`;

  const runHeroDemo = () => {
    setDemoRunning(true);
    setDemoStep(0);
    setTimeout(() => setDemoStep(1), 380);
    setTimeout(() => setDemoStep(2), 820);
    setTimeout(() => {
      setDemoStep(3);
      setDemoRunning(false);
    }, 1300);
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelfOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfForm.institutionName.trim() || !selfForm.slug.trim()) {
      showToast({ type: 'warning', title: 'Missing School Details', message: 'Enter your institution name and desired subdomain.' });
      return;
    }
    if (!selfForm.adminName.trim() || !selfForm.adminEmail.trim() || selfForm.adminPassword.length < 8) {
      showToast({ type: 'warning', title: 'Admin Account Required', message: 'Enter admin name, valid email, and password (min 8 chars).' });
      return;
    }
    setSelfLoading(true);
    try {
      const res = await fetch(`${TENANT_INTEGRATIONS_URL}?action=self-onboard-school`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ action: 'self-onboard-school', ...selfForm }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || 'Could not provision school workspace.');
      }
      const sub = json.data.subdomain;
      const portalUrl = isLocal
        ? `${window.location.origin}/login?school=${encodeURIComponent(sub)}`
        : `https://${sub}.${displayRootDomain}/login`;
      setProvisionedSchool({
        institutionName: json.data.institutionName,
        subdomain: sub,
        adminEmail: json.data.adminEmail,
        portalUrl,
      });
      showToast({
        type: 'success',
        title: 'School Portal Live',
        message: `${json.data.institutionName} has been provisioned with a 14-day free trial.`,
      });
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Provisioning Failed', message: err?.message || 'Please check your details and try again.' });
    } finally {
      setSelfLoading(false);
    }
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadForm.schoolName.trim() || !leadForm.contactName.trim() || !leadForm.contactEmail.trim()) {
      showToast({ type: 'warning', title: 'Missing Details', message: 'Enter institution name, contact name, and email.' });
      return;
    }
    setLeadLoading(true);
    try {
      const res = await fetch(`${TENANT_INTEGRATIONS_URL}?action=submit-lead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({
          action: 'submit-lead',
          schoolName: leadForm.schoolName.trim(),
          institutionType: leadForm.institutionType,
          contactName: leadForm.contactName.trim(),
          contactEmail: leadForm.contactEmail.trim().toLowerCase(),
          contactPhone: leadForm.contactPhone.trim(),
          estimatedStudents: Number(leadForm.estimatedStudents) || 500,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || 'Could not submit onboarding inquiry.');
      }
      setLeadSubmitted(true);
      showToast({ type: 'success', title: 'Request Received', message: 'Our onboarding team will contact you shortly.' });
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Submission Failed', message: err?.message || 'Please try again.' });
    } finally {
      setLeadLoading(false);
    }
  };

  const activeWorkflow = WORKFLOW_TABS[workflowTab];
  const activeArch = ARCHITECTURE_PILLARS.find((a) => a.id === archId) || ARCHITECTURE_PILLARS[0];

  const bentoModules = [
    {
      icon: <GraduationCap size={18} />,
      title: 'Admissions & Screening',
      desc: 'Online application forms, document uploads, entrance CBT grading, and merit admission lists.',
      bullets: ['Custom O-Level requirements', 'Automated application numbers', 'Branded offer letters'],
    },
    {
      icon: <CreditCard size={18} />,
      title: 'Bursary & Direct Fees',
      desc: 'Unlimited custom fee items with per-fee installment rules and direct school settlement.',
      bullets: ['Paystack, Flutterwave & Remita', 'Instant verified receipts', 'Real-time student ledgers'],
    },
    {
      icon: <Users size={18} />,
      title: 'Student Information (SIS)',
      desc: 'Centralized student records from matriculation and course registration to alumni transcripts.',
      bullets: ['Digital student dossiers', 'Level & session promotion', 'Sponsor / parent visibility'],
    },
    {
      icon: <BookOpen size={18} />,
      title: 'LMS & Computer-Based Tests',
      desc: 'Publish lecture materials, run timed CBT assessments, and auto-score objective exams.',
      bullets: ['Question banks per course', 'Anti-tamper timer & scoring', 'Instant result sync'],
    },
    {
      icon: <Activity size={18} />,
      title: 'Academics & CGPA Engine',
      desc: 'Deterministic 4.00 / 5.00 CGPA or termly percentage computation with Senate broadsheets.',
      bullets: ['CA + Exam score workflows', 'HOD & Board approvals', 'Transcript generation'],
    },
    {
      icon: <ShieldCheck size={18} />,
      title: 'UseOneID 1-Click KYC',
      desc: 'Verify applicants and students in 5 seconds with reusable sovereign digital identity.',
      bullets: ['1-Click form auto-fill', 'Per-school Client ID & Webhook', 'Tamper-proof Trust Seal'],
    },
    {
      icon: <Calendar size={18} />,
      title: 'Attendance & Timetable',
      desc: 'Structured lecture schedules, clinical/SIWES rosters, and attendance compliance tracking.',
      bullets: ['Departmental timetables', 'Clinical & SIWES postings', 'Attendance eligibility rules'],
    },
    {
      icon: <Home size={18} />,
      title: 'Hostels, Staff & Payroll',
      desc: 'Manage campus accommodation allocations, staff records, roles, and payroll summaries.',
      bullets: ['Bedspace allocation', 'Granular RBAC permissions', 'Staff directory & HR'],
    },
    {
      icon: <MessageSquare size={18} />,
      title: 'Communications & Reports',
      desc: 'Send branded school emails, SMS alerts, circulars, and export institutional reports.',
      bullets: ['8 branded email templates', 'Per-school Resend & Termii', 'CSV & print-ready exports'],
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-950 font-sans antialiased">
      {/* ─── STICKY HEADER (useoneid.com rhythm) ─── */}
      <header className="sticky top-0 z-50 h-[72px] bg-white/95 backdrop-blur-md border-b border-neutral-200/90 px-4 sm:px-8">
        <div className="max-w-[1280px] mx-auto h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[4px] bg-[#0F7640] text-white flex items-center justify-center shrink-0">
              <ShieldCheck size={19} />
            </div>
            <div>
              <span className="text-sm font-extrabold tracking-tight text-slate-950 block leading-none">
                OneCampusOS
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Institutional Operating System
              </span>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-700">
            <button type="button" onClick={() => scrollTo('how-it-works')} className="hover:text-slate-950 transition-colors cursor-pointer">
              How It Works
            </button>
            <button type="button" onClick={() => scrollTo('products')} className="hover:text-slate-950 transition-colors cursor-pointer">
              Modules
            </button>
            <button type="button" onClick={() => scrollTo('institutions')} className="hover:text-slate-950 transition-colors cursor-pointer">
              Institutions
            </button>
            <button type="button" onClick={() => scrollTo('architecture')} className="hover:text-slate-950 transition-colors cursor-pointer">
              Isolation
            </button>
            <button type="button" onClick={() => scrollTo('pricing')} className="hover:text-slate-950 transition-colors cursor-pointer">
              Pricing
            </button>
          </nav>

          <div className="flex items-center gap-3">
            <a
              href={hqUrl}
              className="text-xs font-bold text-neutral-700 hover:text-neutral-950 px-2.5 py-2 transition-colors"
            >
              HQ Sign In
            </a>
            <button
              type="button"
              onClick={() => {
                setOnboardTab('self');
                scrollTo('onboard');
              }}
              className="px-4 py-2 text-xs font-bold rounded-[4px] bg-neutral-900 hover:bg-neutral-800 text-white transition-colors cursor-pointer"
            >
              Launch School Free
            </button>
          </div>
        </div>
      </header>

      {/* ─── SECTION 0: HERO (useoneid.com 12-col split) ─── */}
      <section className="bg-white pt-14 pb-16 sm:pt-20 sm:pb-24 px-4 sm:px-8 border-b border-slate-200/80">
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column */}
          <div className="lg:col-span-7 flex flex-col items-start gap-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-emerald-50 border border-[#0F7640]/25 text-xs font-semibold text-[#093322]">
              <span className="px-1.5 py-0.5 rounded-[4px] bg-[#0F7640] text-white text-[10px] font-bold uppercase">
                NEW
              </span>
              <span>Instant Self-Serve School Provisioning &amp; Custom Domains</span>
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-[58px] font-extrabold tracking-[-0.035em] leading-[1.06] text-slate-950">
              One institutional platform.{' '}
              <span className="text-[#0F7640]">Every school isolated.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              Launch a complete, white-labeled campus portal in under 60 seconds — with online admissions, direct school fee settlement, CBT exams, SIS records, UseOneID KYC, and branded emails on your own domain.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setOnboardTab('self');
                  scrollTo('onboard');
                }}
                className="h-12 px-7 text-sm font-bold rounded-[4px] bg-[#0F7640] hover:bg-[#0C6335] text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Launch your school free</span>
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setOnboardTab('assisted');
                  scrollTo('onboard');
                }}
                className="h-12 px-6 text-sm font-bold rounded-[4px] bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 transition-colors cursor-pointer"
              >
                Request assisted demo
              </button>
            </div>

            <p className="text-xs text-slate-500">
              14-day free trial &middot; Zero setup fees &middot; Automatic HTTPS subdomain &middot; Bring your own custom domain
            </p>

            {/* 4-Column Stat Strip */}
            <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-slate-200 mt-1">
              <div>
                <p className="text-2xl font-extrabold text-slate-950 tracking-tight">&lt; 60s</p>
                <p className="text-xs text-slate-500 mt-0.5">School provisioning</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-950 tracking-tight">12</p>
                <p className="text-xs text-slate-500 mt-0.5">Integrated modules</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-[#0F7640] tracking-tight">100%</p>
                <p className="text-xs text-slate-500 mt-0.5">Tenant RLS isolation</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-950 tracking-tight">NDPA</p>
                <p className="text-xs text-slate-500 mt-0.5">Compliance ready</p>
              </div>
            </div>
          </div>

          {/* Right Column: Elevated Interactive Showcase Card */}
          <div className="lg:col-span-5">
            <div className="rounded-[4px] border border-slate-200 shadow-lg bg-white overflow-hidden">
              {/* Top Branded Preview Header */}
              <div
                style={{ background: 'linear-gradient(135deg, #093322 0%, #0F7640 100%)' }}
                className="p-5 text-white space-y-4"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="px-2.5 py-1 rounded-[4px] bg-white/15 border border-white/20">
                    Provision Once &middot; Scale Everywhere
                  </span>
                  <span className="px-2.5 py-1 rounded-[4px] bg-emerald-400/20 border border-emerald-300/30 text-emerald-100">
                    HTTPS Active
                  </span>
                </div>

                <div className="p-3.5 rounded-[4px] bg-white text-slate-900 flex items-center justify-between gap-3 shadow-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-[4px] bg-[#0F7640] text-white flex items-center justify-center font-bold text-xs shrink-0">
                      GCHT
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">Grace College of Health Tech</p>
                      <p className="text-[11px] text-slate-500 truncate">grace-college.{displayRootDomain}</p>
                    </div>
                  </div>
                  <Badge variant="success" size="sm">Live</Badge>
                </div>
              </div>

              {/* Middle Interactive Pipeline */}
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Live Provisioning Pipeline
                  </span>
                  <button
                    type="button"
                    onClick={runHeroDemo}
                    disabled={demoRunning}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-[#0F7640]/30 bg-emerald-50 text-[#0F7640] text-[11px] font-bold hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    <Play size={11} />
                    <span>{demoRunning ? 'Running...' : 'Run Preview'}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {[
                    { idx: 1, title: 'Isolated Tenant & Subdomain SSL', meta: '320ms' },
                    { idx: 2, title: '12 Campus Modules & Bursary Vault', meta: '640ms' },
                    { idx: 3, title: 'School Super Admin & Branded Email', meta: '1.1s' },
                  ].map((s) => {
                    const done = demoStep >= s.idx;
                    return (
                      <div
                        key={s.idx}
                        className={`p-3 rounded-[4px] border flex items-center justify-between gap-3 transition-all duration-300 ${
                          done ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CheckCircle2
                            size={15}
                            className={done ? 'text-[#0F7640] shrink-0' : 'text-slate-300 shrink-0'}
                          />
                          <span className="text-xs font-semibold text-slate-800 truncate">{s.title}</span>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 shrink-0">{s.meta}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Card Footer */}
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-medium">Powered by OneCampusOS</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  <Lock size={11} className="text-[#0F7640]" />
                  AES-256 &amp; RLS Isolated
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 1: HOW IT WORKS (4-tab segmented switcher + 4-step flow) ─── */}
      <section id="how-it-works" className="bg-slate-50/70 py-20 px-4 sm:px-8 border-b border-slate-200/80">
        <div className="max-w-[1240px] mx-auto space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <p className="text-xs font-bold tracking-wider uppercase text-[#0F7640]">How OneCampusOS Works</p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
                Built around real institutional workflows
              </h2>
            </div>

            <div className="inline-flex flex-wrap items-center p-1 bg-white border border-slate-200 rounded-[4px] gap-1 self-start lg:self-auto">
              {(
                [
                  { id: 'admissions', label: 'Admissions & CBT' },
                  { id: 'bursary', label: 'Bursary & Fees' },
                  { id: 'academics', label: 'Academics & SIS' },
                  { id: 'identity', label: 'Domains & Trust' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setWorkflowTab(t.id)}
                  className={`px-3.5 py-2 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                    workflowTab === t.id
                      ? 'bg-[#0F7640] text-white'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-[4px] p-6 sm:p-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-block px-2.5 py-0.5 rounded-[4px] bg-emerald-50 border border-[#0F7640]/20 text-[10px] font-bold uppercase tracking-wider text-[#0F7640]">
                  {activeWorkflow.badge}
                </span>
                <h3 className="text-xl font-extrabold text-slate-950">{activeWorkflow.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{activeWorkflow.description}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#0F7640] shrink-0">
                <CheckCircle2 size={14} />
                {activeWorkflow.summary}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {activeWorkflow.steps.map((st) => (
                <div
                  key={st.num}
                  className="p-4 rounded-[4px] border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] bg-[#0F7640] text-white text-xs font-extrabold">
                      {st.num}
                    </span>
                    <h4 className="text-sm font-bold text-slate-950">{st.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{st.desc}</p>
                  </div>
                  <div className="w-full h-1 bg-emerald-100 rounded-[4px] overflow-hidden">
                    <div className="h-full bg-[#0F7640] w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 2: UNIFIED PRODUCT SUITE (3x3 Hairline Bento Grid) ─── */}
      <section id="products" className="bg-white py-20 px-4 sm:px-8 border-b border-slate-200/80">
        <div className="max-w-[1240px] mx-auto space-y-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wider uppercase text-[#0F7640]">Unified Product Suite</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
              One cohesive operating system, zero disconnected tools
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Every module shares one database schema, one permission engine, and one consistent design language across students, staff, and leadership.
            </p>
          </div>

          <div className="rounded-[4px] border border-slate-200 bg-white overflow-hidden grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px md:bg-slate-200">
            {bentoModules.map((mod) => (
              <div key={mod.title} className="bg-white p-6 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="w-9 h-9 rounded-[4px] bg-emerald-50 border border-emerald-200/80 text-[#0F7640] flex items-center justify-center">
                    {mod.icon}
                  </div>
                  <h3 className="text-base font-bold text-slate-950">{mod.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{mod.desc}</p>
                </div>
                <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
                  {mod.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-2">
                      <Check size={13} className="text-[#0F7640] shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SECTION 3: INSTITUTIONS WE SERVE ─── */}
      <section id="institutions" className="bg-slate-50/70 py-20 px-4 sm:px-8 border-b border-slate-200/80">
        <div className="max-w-[1240px] mx-auto space-y-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wider uppercase text-[#0F7640]">Institutions We Serve</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
              Purpose-built for every academic structure
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Grading scales, academic titles, and practical modules adapt automatically the moment a school is provisioned.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                eyebrow: '4.00 CGPA & CLINICALS',
                title: 'Colleges of Health Technology',
                desc: 'Harmattan & Rain semesters, Clinical Postings, Provost workflows, and professional council compliance.',
                icon: <Activity size={20} />,
              },
              {
                eyebrow: 'ND / HND & SIWES',
                title: 'Polytechnics & Monotechnics',
                desc: 'ND 1 to HND 2 progression, SIWES industrial placement tracking, Rector controls, and NBTE grading.',
                icon: <Building2 size={20} />,
              },
              {
                eyebrow: '5.00 CGPA & FACULTIES',
                title: 'Universities',
                desc: '100L–500L multi-faculty structure, Senate-ready broadsheets, Vice-Chancellor reporting, and bursary.',
                icon: <GraduationCap size={20} />,
              },
              {
                eyebrow: '3-TERM REPORT CARDS',
                title: 'Private Primary & Secondary',
                desc: 'Primary 1 to SS 3 classes, termly percentage report cards, Principal dashboards, and parent fee tracking.',
                icon: <BookOpen size={20} />,
              },
            ].map((inst) => (
              <div
                key={inst.title}
                className="bg-white border border-slate-200 rounded-[4px] p-6 space-y-3"
              >
                <div className="w-10 h-10 rounded-[4px] bg-emerald-50 border border-emerald-200/70 text-[#0F7640] flex items-center justify-center">
                  {inst.icon}
                </div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#0F7640] pt-1">
                  {inst.eyebrow}
                </p>
                <h3 className="text-base font-bold text-slate-950">{inst.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{inst.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SECTION 4: DARK ISOLATION & ARCHITECTURE SECTION (useoneid.com #0C0D12 break) ─── */}
      <section
        id="architecture"
        style={{
          backgroundColor: '#0C0D12',
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
        className="py-20 lg:py-24 px-4 sm:px-8 text-white"
      >
        <div className="max-w-[1240px] mx-auto space-y-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wider uppercase text-[#1EA06E]">
              Multi-Tenant Isolation Architecture
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-white mt-2">
              Strict separation for domains, payments, emails, and data
            </h2>
            <p className="text-sm sm:text-base text-slate-400 mt-2">
              Every institution runs as an independent workspace. Click any layer below to inspect how isolation is enforced.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              {ARCHITECTURE_PILLARS.map((item) => {
                const active = item.id === activeArch.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setArchId(item.id)}
                    className={`w-full text-left p-4 rounded-[4px] border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1EA06E] bg-[#1EA06E]/10'
                        : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold uppercase ${
                          active ? 'bg-[#1EA06E] text-white' : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {item.method}
                      </span>
                      <span className="text-xs font-semibold text-slate-300 truncate">{item.path}</span>
                    </div>
                    <p className="text-sm font-bold text-white mt-2">{item.title}</p>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 rounded-[4px] border border-white/15 bg-[#11131B] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-white/[0.02]">
                <div className="flex items-center gap-2">
                  <Server size={14} className="text-[#1EA06E]" />
                  <span className="text-xs font-bold text-white">{activeArch.title}</span>
                </div>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#1EA06E]/15 text-[#1EA06E] text-[11px] font-bold">
                  Verified Active
                </span>
              </div>
              <div className="p-6 space-y-5">
                <p className="text-sm text-slate-300 leading-relaxed">{activeArch.summary}</p>
                <div className="space-y-3">
                  {activeArch.points.map((pt) => (
                    <div
                      key={pt}
                      className="p-3.5 rounded-[4px] bg-white/[0.03] border border-white/10 flex items-start gap-3 text-xs text-slate-200"
                    >
                      <CheckCircle2 size={15} className="text-[#1EA06E] shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 5: ENTERPRISE TRUST & INFRASTRUCTURE (2-tier divided card) ─── */}
      <section className="bg-white py-20 px-4 sm:px-8 border-b border-slate-200/80">
        <div className="max-w-[1280px] mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold tracking-wider uppercase text-[#0F7640]">Enterprise Infrastructure</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
              Built for speed, reliability, and institutional governance
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Edge-cached school portals, strict database security, and immutable audit trails designed for high-traffic admission seasons.
            </p>
          </div>

          <div className="border border-neutral-200 rounded-[4px] bg-white overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-neutral-200">
              {[
                { icon: <ShieldCheck size={18} />, title: 'Row-Level Security', desc: 'PostgreSQL RLS enforces strict tenant isolation across every single query.' },
                { icon: <Mail size={18} />, title: 'Branded Email Engine', desc: 'Password resets, offers, and receipts carry each school’s own logo and Resend sender.' },
                { icon: <BarChart3 size={18} />, title: 'Deterministic Grading', desc: 'Exact kobo financial math and frozen CGPA vectors with zero floating-point drift.' },
                { icon: <FileCheck size={18} />, title: 'Compliance Audits', desc: 'Every login, payment, and configuration edit is recorded with actor and timestamp.' },
              ].map((p) => (
                <div key={p.title} className="p-6 space-y-3">
                  <div className="w-9 h-9 rounded-[4px] bg-emerald-50 border border-emerald-200/80 text-[#0F7640] flex items-center justify-center">
                    {p.icon}
                  </div>
                  <h3 className="text-sm font-bold text-slate-950">{p.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{p.desc}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-neutral-200 bg-neutral-50/70 grid grid-cols-2 lg:grid-cols-4 divide-x divide-neutral-200 text-center py-6">
              <div className="px-4">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#0F7640]">&lt; 1.2s</p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">Portal Load Speed</p>
              </div>
              <div className="px-4">
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-950">99.9%</p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">Uptime Architecture</p>
              </div>
              <div className="px-4">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#0F7640]">100%</p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">Direct Fee Settlement</p>
              </div>
              <div className="px-4">
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-950">0</p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">Cross-Tenant Leaks</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 6: PRICING (useoneid.com #FAFAFA grid) ─── */}
      <section id="pricing" className="bg-[#FAFAFA] py-20 lg:py-24 px-4 sm:px-8 border-b border-slate-200/80">
        <div className="max-w-[1280px] mx-auto space-y-10">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold tracking-wider uppercase text-[#0F7640]">Transparent Pricing</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
              Simple termly plans that grow with your enrollment
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Start with a 14-day free trial. Upgrade anytime and settle subscription invoices directly inside your School Admin dashboard.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {[
              {
                name: 'Starter School',
                price: '₦150,000',
                cycle: 'per term / semester',
                desc: 'Core admissions, student records, attendance, and bursary for growing schools.',
                popular: false,
                features: ['Up to 500 students', 'Up to 40 staff accounts', 'Instant HTTPS subdomain', 'Direct Paystack & Flutterwave', 'Branded email templates'],
              },
              {
                name: 'Growth Institution',
                price: '₦350,000',
                cycle: 'per term / semester',
                desc: 'Full academic & financial suite with LMS/CBT, Staff Payroll, Timetable, and Custom Domain.',
                popular: true,
                features: ['Up to 2,500 students', 'Up to 150 staff accounts', 'Custom Domain + Auto SSL', 'Full LMS, CBT & Exams suite', 'Priority onboarding support'],
              },
              {
                name: 'Enterprise Campus',
                price: '₦750,000',
                cycle: 'per term / semester',
                desc: 'Multi-faculty institutional OS with Hostels, Clinical/SIWES Postings, UseOneID KYC, and SLA.',
                popular: false,
                features: ['Up to 15,000 students', 'Up to 1,000 staff accounts', 'Custom Domain + Auto SSL', 'Hostels, Clinicals & UseOneID KYC', 'Dedicated SLA & migration team'],
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`bg-white rounded-[4px] p-6 sm:p-7 flex flex-col justify-between gap-6 ${
                  plan.popular
                    ? 'border-2 border-neutral-950 shadow-xl'
                    : 'border border-neutral-200 shadow-xs'
                }`}
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-1 rounded-[4px] text-[10px] font-bold uppercase tracking-wider ${plan.popular ? 'bg-neutral-950 text-white' : 'bg-slate-100 text-slate-700'}`}>
                      {plan.name}
                    </span>
                    {plan.popular && (
                      <span className="px-2.5 py-1 rounded-[4px] bg-emerald-50 border border-emerald-200 text-[10px] font-bold uppercase tracking-wider text-[#0F7640]">
                        Most Popular
                      </span>
                    )}
                  </div>

                  <div>
                    <p className="text-3xl font-extrabold text-slate-950 tracking-tight">{plan.price}</p>
                    <p className="text-xs text-slate-500 mt-1">{plan.cycle}</p>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{plan.desc}</p>

                  <ul className="space-y-2.5 pt-4 border-t border-slate-100 text-xs text-slate-700">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-[#0F7640] shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOnboardTab(plan.name === 'Enterprise Campus' ? 'assisted' : 'self');
                    scrollTo('onboard');
                  }}
                  className={`w-full h-11 rounded-[4px] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    plan.popular
                      ? 'bg-neutral-950 hover:bg-neutral-800 text-white'
                      : 'bg-white hover:bg-slate-50 border border-slate-300 text-slate-900'
                  }`}
                >
                  <span>{plan.name === 'Enterprise Campus' ? 'Talk to Onboarding' : `Start ${plan.name}`}</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SECTION 7: DUAL ONBOARDING (Self-Serve Instant Launch OR Assisted Lead Request) ─── */}
      <section id="onboard" className="bg-white py-20 lg:py-24 px-4 sm:px-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="text-center space-y-2">
            <p className="text-xs font-bold tracking-wider uppercase text-[#0F7640]">Get Started</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950">
              Launch instantly or let our team onboard you
            </h2>
            <p className="text-sm text-slate-600">
              Create your isolated school workspace right now on a 14-day free trial, or submit a request for white-glove migration.
            </p>
          </div>

          <div className="flex justify-center">
            <Tabs
              tabs={[
                { id: 'self', label: 'Launch School Now (Self-Serve)' },
                { id: 'assisted', label: 'Request Assisted Onboarding' },
              ]}
              activeTab={onboardTab}
              onChange={(id) => setOnboardTab(id as 'self' | 'assisted')}
            />
          </div>

          {onboardTab === 'self' ? (
            <Card className="p-6 sm:p-8 border border-slate-200 rounded-[4px] shadow-sm">
              {provisionedSchool ? (
                <div className="space-y-5 text-center py-4">
                  <div className="w-12 h-12 mx-auto rounded-[4px] bg-emerald-50 border border-emerald-200 text-[#0F7640] flex items-center justify-center">
                    <CheckCircle2 size={24} />
                  </div>
                  <div className="space-y-1.5">
                    <Badge variant="success" size="sm">14-Day Free Trial Active</Badge>
                    <h3 className="text-xl font-extrabold text-slate-950">
                      {provisionedSchool.institutionName} is live
                    </h3>
                    <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                      Your isolated school portal and School Super Admin account (<strong>{provisionedSchool.adminEmail}</strong>) are ready.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 text-xs text-slate-700 font-semibold">
                    {provisionedSchool.portalUrl}
                  </div>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <Button
                      variant="primary"
                      className="bg-[#0F7640] hover:bg-[#093322]"
                      rightIcon={<ExternalLink size={14} />}
                      onClick={() => window.open(provisionedSchool.portalUrl, '_self')}
                    >
                      Open School Portal
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSelfOnboard} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Institution Full Name"
                      placeholder="e.g., Grace Polytechnic Ibadan"
                      value={selfForm.institutionName}
                      onChange={(e) => {
                        const name = e.target.value;
                        setSelfForm((prev) => ({
                          ...prev,
                          institutionName: name,
                          slug: prev.slug ? prev.slug : slugify(name),
                        }));
                      }}
                      required
                    />
                    <Input
                      label="Short Acronym"
                      placeholder="e.g., GPI"
                      value={selfForm.institutionAcronym}
                      onChange={(e) => setSelfForm({ ...selfForm, institutionAcronym: e.target.value.toUpperCase() })}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Select
                      label="Institution Type"
                      value={selfForm.institutionType}
                      onChange={(v) => setSelfForm({ ...selfForm, institutionType: v })}
                      options={[
                        { value: 'HEALTH_COLLEGE', label: 'College of Health Technology' },
                        { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic' },
                        { value: 'UNIVERSITY', label: 'University' },
                        { value: 'SECONDARY_SCHOOL', label: 'Private Primary / Secondary School' },
                      ]}
                    />
                    <Input
                      label={`Portal Subdomain (.${displayRootDomain})`}
                      placeholder="grace-poly"
                      value={selfForm.slug}
                      onChange={(e) => setSelfForm({ ...selfForm, slug: slugify(e.target.value) })}
                      required
                    />
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      School Super Admin Account
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Administrator Full Name"
                        placeholder="Dr. Samuel Ogunleye"
                        value={selfForm.adminName}
                        onChange={(e) => setSelfForm({ ...selfForm, adminName: e.target.value })}
                        required
                      />
                      <Input
                        label="Administrator Email"
                        type="email"
                        placeholder="admin@gracepoly.edu.ng"
                        value={selfForm.adminEmail}
                        onChange={(e) => setSelfForm({ ...selfForm, adminEmail: e.target.value })}
                        required
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Phone Number"
                        placeholder="+234 800 000 0000"
                        value={selfForm.contactPhone}
                        onChange={(e) => setSelfForm({ ...selfForm, contactPhone: e.target.value })}
                      />
                      <Input
                        label="Portal Password (min 8 chars)"
                        type="password"
                        placeholder="Create a secure password"
                        value={selfForm.adminPassword}
                        onChange={(e) => setSelfForm({ ...selfForm, adminPassword: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500 inline-flex items-center gap-1.5">
                      <KeyRound size={12} className="text-[#0F7640]" />
                      Isolated tenant provisioned immediately
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      className="bg-[#0F7640] hover:bg-[#093322]"
                      rightIcon={<ArrowRight size={14} />}
                      isLoading={selfLoading}
                    >
                      Create School
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          ) : (
            <Card className="p-6 sm:p-8 border border-slate-200 rounded-[4px] shadow-sm">
              {leadSubmitted ? (
                <div className="p-5 rounded-[4px] bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 size={18} className="text-[#0F7640]" />
                    <span>Onboarding Request Received</span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    Thank you, <strong>{leadForm.contactName}</strong>. Your inquiry for <strong>{leadForm.schoolName}</strong> has been logged in our onboarding pipeline. Our team will reach out to <strong>{leadForm.contactEmail}</strong>.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleLeadSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Institution Name"
                      placeholder="e.g., Grace College of Health Tech"
                      value={leadForm.schoolName}
                      onChange={(e) => setLeadForm({ ...leadForm, schoolName: e.target.value })}
                      required
                    />
                    <Select
                      label="Institution Type"
                      value={leadForm.institutionType}
                      onChange={(v) => setLeadForm({ ...leadForm, institutionType: v })}
                      options={[
                        { value: 'HEALTH_COLLEGE', label: 'College of Health Technology' },
                        { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic' },
                        { value: 'UNIVERSITY', label: 'University' },
                        { value: 'SECONDARY_SCHOOL', label: 'Private Primary / Secondary School' },
                      ]}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Contact Person Name"
                      placeholder="Dr. Samuel Ogunleye"
                      value={leadForm.contactName}
                      onChange={(e) => setLeadForm({ ...leadForm, contactName: e.target.value })}
                      required
                    />
                    <Input
                      label="Official Email"
                      type="email"
                      placeholder="registrar@institution.edu.ng"
                      value={leadForm.contactEmail}
                      onChange={(e) => setLeadForm({ ...leadForm, contactEmail: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Phone Number"
                      placeholder="+234 800 000 0000"
                      value={leadForm.contactPhone}
                      onChange={(e) => setLeadForm({ ...leadForm, contactPhone: e.target.value })}
                    />
                    <Input
                      label="Estimated Students"
                      type="number"
                      value={leadForm.estimatedStudents}
                      onChange={(e) => setLeadForm({ ...leadForm, estimatedStudents: e.target.value })}
                    />
                  </div>
                  <div className="pt-2 flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      className="bg-[#0F7640] hover:bg-[#093322]"
                      rightIcon={<ArrowRight size={14} />}
                      isLoading={leadLoading}
                    >
                      Submit Request
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          )}
        </div>
      </section>

      {/* ─── SECTION 8: FINAL DARK CTA BANNER (useoneid.com gradient) ─── */}
      <section
        style={{
          background: 'linear-gradient(180deg, #0B0D14 0%, #0E2219 55%, #0A120E 100%)',
        }}
        className="py-24 px-4 sm:px-8 text-center text-white border-t border-emerald-950"
      >
        <div className="max-w-3xl mx-auto space-y-6">
          <p className="text-xs font-bold tracking-wider uppercase text-[#1EA06E]">
            Deploy in Minutes &middot; Built for Institutional Scale
          </p>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-tight">
            Ready to modernize your campus?
          </h2>
          <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            Provision your isolated school portal in under a minute or schedule an assisted migration with our onboarding engineers.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setOnboardTab('self');
                scrollTo('onboard');
              }}
              className="h-12 px-8 rounded-[4px] bg-[#1EA06E] hover:bg-[#167853] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>Launch school free</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => {
                setOnboardTab('assisted');
                scrollTo('onboard');
              }}
              className="h-12 px-7 rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Talk to onboarding
            </button>
          </div>
        </div>
      </section>

      {/* ─── FOOTER (useoneid.com #091A13 deep forest) ─── */}
      <footer className="bg-[#091A13] text-slate-300 pt-16 pb-10 px-4 sm:px-8 border-t border-emerald-950">
        <div className="max-w-[1280px] mx-auto space-y-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-2.5 text-white">
                <div className="w-8 h-8 rounded-[4px] bg-white text-[#0F7640] flex items-center justify-center">
                  <ShieldCheck size={17} />
                </div>
                <span className="text-base font-extrabold tracking-tight">OneCampusOS</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                The multi-tenant institutional operating system for colleges, polytechnics, universities, and private schools — with strict tenant isolation, direct fee settlement, and branded portals.
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] bg-white/5 border border-white/10 text-[11px] font-semibold text-emerald-200">
                <Lock size={12} className="text-[#1EA06E]" />
                <span>PostgreSQL RLS &amp; AES-256 Encrypted</span>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Platform</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Admissions &amp; CBT</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Bursary &amp; Fees</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Academics &amp; SIS</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">UseOneID KYC</button></li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Institutions</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button type="button" onClick={() => scrollTo('institutions')} className="hover:text-white cursor-pointer">Health Colleges</button></li>
                <li><button type="button" onClick={() => scrollTo('institutions')} className="hover:text-white cursor-pointer">Polytechnics</button></li>
                <li><button type="button" onClick={() => scrollTo('institutions')} className="hover:text-white cursor-pointer">Universities</button></li>
                <li><button type="button" onClick={() => scrollTo('institutions')} className="hover:text-white cursor-pointer">Private Schools</button></li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Architecture</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button type="button" onClick={() => scrollTo('architecture')} className="hover:text-white cursor-pointer">Custom Domains</button></li>
                <li><button type="button" onClick={() => scrollTo('architecture')} className="hover:text-white cursor-pointer">Direct Payments</button></li>
                <li><button type="button" onClick={() => scrollTo('architecture')} className="hover:text-white cursor-pointer">Branded Emails</button></li>
                <li><button type="button" onClick={() => scrollTo('architecture')} className="hover:text-white cursor-pointer">Tenant Isolation</button></li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Company</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button type="button" onClick={() => scrollTo('pricing')} className="hover:text-white cursor-pointer">Pricing</button></li>
                <li><button type="button" onClick={() => { setOnboardTab('self'); scrollTo('onboard'); }} className="hover:text-white cursor-pointer">Self-Onboard</button></li>
                <li><button type="button" onClick={() => { setOnboardTab('assisted'); scrollTo('onboard'); }} className="hover:text-white cursor-pointer">Request Demo</button></li>
                <li><a href={hqUrl} className="hover:text-white text-emerald-300 font-semibold">HQ Control Plane</a></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <p>&copy; {new Date().getFullYear()} OneCampusOS. All rights reserved.</p>
            <p>NDPA &middot; GDPR &middot; Multi-Tenant Institutional Cloud</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export const OneCampusLandingPage: React.FC = () => (
  <ToastProvider>
    <LandingContent />
  </ToastProvider>
);

export default OneCampusLandingPage;

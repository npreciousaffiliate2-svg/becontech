import React, { useEffect, useRef, useState } from 'react';
import { Button, Card, Input, Select, Badge, Tabs, ToastProvider, useToast } from '@campusone/ui';
import { formatNaira } from '@campusone/contracts';
import {
  Building2,
  CreditCard,
  GraduationCap,
  CheckCircle2,
  ArrowRight,
  Users,
  BookOpen,
  FileCheck,
  Mail,
  Activity,
  Calendar,
  Home,
  MessageSquare,
  BarChart3,
  Play,
  ExternalLink,
  Check,
  ChevronDown,
  Award,
  Sparkles,
  Clock,
  Wallet,
} from 'lucide-react';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../hq/hqSupabase.ts';
import { applyBrowserBranding } from '../utils/headBranding.ts';

const TENANT_INTEGRATIONS_URL = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/tenant-integrations`;

interface PublicPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_kobo: number;
  billing_cycle: 'MONTHLY' | 'TERMLY' | 'ANNUAL';
  max_students: number;
  max_staff: number;
  custom_domain_allowed: boolean;
}

function slugify(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** Distinct OneCampusOS Geometric Mark (Inventive Violet-Purple & Warm Gold) */
const OneCampusLogoMark: React.FC<{ size?: number; inverted?: boolean }> = ({
  size = 36,
  inverted = false,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="shrink-0"
    aria-hidden="true"
  >
    <rect width="40" height="40" rx="4" fill={inverted ? '#FFFFFF' : '#6D28D9'} />
    <path d="M20 9L8 15.2L20 21.4L32 15.2L20 9Z" fill={inverted ? '#6D28D9' : '#FFFFFF'} />
    <path
      d="M12.5 19.8V26.2C12.5 27.6 15.9 29.8 20 29.8C24.1 29.8 27.5 27.6 27.5 26.2V19.8L20 23.7L12.5 19.8Z"
      fill={inverted ? '#8B5CF6' : '#DDD6FE'}
    />
    <circle cx="31" cy="24.5" r="2.2" fill="#F59E0B" />
    <path d="M31 15.7V22.5" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Sample School Crest Logo for the Hero Preview Card */
const SampleSchoolCrest: React.FC = () => (
  <svg
    width="38"
    height="38"
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="shrink-0 rounded-[4px]"
    aria-hidden="true"
  >
    <rect width="40" height="40" rx="4" fill="#F5F3FF" stroke="#DDD6FE" />
    <path
      d="M20 7L30 11.5V20.5C30 26.5 25.8 31.2 20 33C14.2 31.2 10 26.5 10 20.5V11.5L20 7Z"
      fill="#6D28D9"
    />
    <path
      d="M15.5 19.5L18.5 22.5L25 16"
      stroke="#F59E0B"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const WORKFLOW_TABS = {
  admissions: {
    badge: 'ADMISSIONS & ENROLLMENT',
    title: 'Turn more prospective applicants into enrolled students',
    description:
      'Stop chasing paper forms and lost bank tellers. Let applicants apply online from their phone, take entrance CBT exams, and receive their official admission letter automatically.',
    summary: 'Zero paper bottlenecks',
    steps: [
      { num: '01', title: 'Online Application', desc: 'Students apply on your school website and upload O-Level results in minutes.' },
      { num: '02', title: 'Instant Screening', desc: 'Automatically verify candidate records and shortlist qualified applicants.' },
      { num: '03', title: 'Entrance CBT', desc: 'Run timed screening exams that grade themselves with zero manual marking.' },
      { num: '04', title: 'Admission Letter', desc: 'Admit candidates in one click and send branded admission offers immediately.' },
    ],
  },
  bursary: {
    badge: 'SCHOOL FEES & BURSARY',
    title: 'Collect school fees faster with zero cash leakages',
    description:
      'Every naira paid by students and parents goes straight into your school’s own bank account. Track who has paid, who is owing, and issue instant verified receipts.',
    summary: 'Paid straight to your school',
    steps: [
      { num: '01', title: 'Set Your Fees', desc: 'Create tuition, acceptance, hostel, or lab fees and allow installments if you wish.' },
      { num: '02', title: 'Easy Online Payment', desc: 'Students and parents pay smoothly by card or bank transfer from anywhere.' },
      { num: '03', title: 'Instant Receipts', desc: 'Official school receipts are generated and emailed automatically — no fake tellers.' },
      { num: '04', title: 'Clear Debtors List', desc: 'Your Bursar sees total collections and outstanding balances in real time.' },
    ],
  },
  academics: {
    badge: 'RESULTS & STUDENT RECORDS',
    title: 'Publish error-free results, transcripts, and report cards',
    description:
      'Whether your school uses 4.00 CGPA, 5.00 CGPA, ND/HND, or termly percentages, lecturers enter scores once and OneCampusOS calculates every GPA and broadsheet automatically.',
    summary: 'Zero calculation errors',
    steps: [
      { num: '01', title: 'Course Registration', desc: 'Students register their courses online at the start of every term or semester.' },
      { num: '02', title: 'Score Entry & CBT', desc: 'Lecturers record continuous assessment, exam scores, and attendance easily.' },
      { num: '03', title: 'Approval Workflow', desc: 'HODs and Academic Heads review and approve results before students see them.' },
      { num: '04', title: 'Instant Transcripts', desc: 'Print official transcripts, broadsheets, and report cards in seconds.' },
    ],
  },
  branding: {
    badge: 'YOUR SCHOOL BRAND',
    title: 'Your school’s name, logo, colors, and web address everywhere',
    description:
      'Students, parents, and staff experience a portal that looks and feels 100% like your own institution — from the login screen to every receipt and official email.',
    summary: '100% your school identity',
    steps: [
      { num: '01', title: 'Your Web Address', desc: 'Go live today on your own address or connect your school’s custom domain.' },
      { num: '02', title: 'Your Brand Colors', desc: 'Upload your school crest and match your institution’s official colors.' },
      { num: '03', title: 'Branded School Emails', desc: 'Admission offers, receipts, and notices arrive carrying your school’s header.' },
      { num: '04', title: 'Staff Accountability', desc: 'Know exactly which staff member posted a payment or updated a student record.' },
    ],
  },
} as const;

const OWNER_OUTCOMES = [
  {
    id: 'fees',
    tag: 'REVENUE',
    label: 'Stop tuition leakages',
    title: 'Every payment accounted for, straight to your school bank account',
    summary:
      'Replace handwritten receipts and unverified bank transfer screenshots with automatic fee verification. Your Bursar and Proprietor can check exact daily collections at any time.',
    points: [
      'Payments settle directly into your school’s own Paystack, Flutterwave, or Remita account',
      'Instant digital receipts with unique reference numbers prevent forged tellers',
      'One-click debtors list shows exactly who has paid in full or in installments',
    ],
  },
  {
    id: 'growth',
    tag: 'ENROLLMENT',
    label: 'Grow student intake',
    title: 'Make applying to your school effortless from any mobile phone',
    summary:
      'Prospective students shouldn’t have to travel across states just to buy a form. Let them apply online, check their admission status, and pay acceptance fees in minutes.',
    points: [
      'Clean online admission portal branded with your school’s name and crest',
      'Built-in entrance CBT screening exams with instant scoring',
      'Automatic admission offer emails that convert admitted candidates faster',
    ],
  },
  {
    id: 'control',
    tag: 'OVERSIGHT',
    label: 'Full leadership visibility',
    title: 'See admissions, fee collections, attendance, and staff activity in one glance',
    summary:
      'No more waiting days for Excel sheets from different departments. Provosts, Rectors, Principals, and Proprietors get live institutional summaries on desktop or phone.',
    points: [
      'Separate dashboards tailored for Provost/Principal, Registrar, Bursar, HODs, Lecturers & Students',
      'Complete activity history showing who made every financial or grade change',
      'Works smoothly on mobile phones, tablets, and office desktops',
    ],
  },
  {
    id: 'brand',
    tag: 'PRESTIGE',
    label: 'Elevate your school’s image',
    title: 'Give parents and students a modern portal that builds instant trust',
    summary:
      'When parents and accreditors visit your custom school domain, see your crest, and receive professionally branded receipts and report cards, your institution stands out immediately.',
    points: [
      'Use your own custom school web address (e.g. portal.yourschool.edu.ng)',
      'Every receipt, admission letter, and email carries your school’s official branding',
      'Launch in minutes without hiring an expensive in-house IT team',
    ],
  },
] as const;

const LandingContent: React.FC = () => {
  const { showToast } = useToast();
  const [openMenu, setOpenMenu] = useState<'features' | 'schools' | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const [workflowTab, setWorkflowTab] = useState<keyof typeof WORKFLOW_TABS>('admissions');
  const [outcomeId, setOutcomeId] = useState<string>('fees');
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoStep, setDemoStep] = useState(3);
  const [onboardTab, setOnboardTab] = useState<'self' | 'assisted'>('self');

  // Live dynamic pricing plans fetched from Supabase saas_plans (synced with HQ Billing)
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);

  useEffect(() => {
    applyBrowserBranding({
      title: 'OneCampusOS — All-in-One School Portal',
      faviconUrl: '/onecampus-favicon.svg',
      themeColor: '#6D28D9',
    });
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${TENANT_INTEGRATIONS_URL}?action=public-plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ action: 'public-plans' }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (active && json?.success && Array.isArray(json.data)) {
          setPlans(json.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPlans(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
    primaryColor: '#6D28D9',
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

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const currentRootHost =
    typeof window !== 'undefined'
      ? (window.location.hostname || 'onecampusos.useoneid.com').replace(/^www\./, '')
      : 'onecampusos.useoneid.com';
  const isLocal =
    currentRootHost === 'localhost' ||
    currentRootHost === '127.0.0.1' ||
    currentRootHost.endsWith('.vercel.app');
  const displayRootDomain = isLocal ? 'onecampusos.useoneid.com' : currentRootHost;

  const runHeroDemo = () => {
    setDemoRunning(true);
    setDemoStep(0);
    setTimeout(() => setDemoStep(1), 360);
    setTimeout(() => setDemoStep(2), 780);
    setTimeout(() => {
      setDemoStep(3);
      setDemoRunning(false);
    }, 1250);
  };

  const scrollTo = (id: string) => {
    setOpenMenu(null);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSelfOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfForm.institutionName.trim() || !selfForm.slug.trim()) {
      showToast({
        type: 'warning',
        title: 'Missing School Details',
        message: 'Enter your institution name and desired web address.',
      });
      return;
    }
    if (!selfForm.adminName.trim() || !selfForm.adminEmail.trim() || selfForm.adminPassword.length < 8) {
      showToast({
        type: 'warning',
        title: 'Admin Account Required',
        message: 'Enter administrator name, valid email, and password (min 8 chars).',
      });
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
        throw new Error(json?.error?.message || 'Could not create your school portal.');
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
        title: 'Your School Portal Is Live',
        message: `${json.data.institutionName} is ready with a 14-day free trial.`,
      });
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Setup Failed',
        message: err?.message || 'Please check your details and try again.',
      });
    } finally {
      setSelfLoading(false);
    }
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadForm.schoolName.trim() || !leadForm.contactName.trim() || !leadForm.contactEmail.trim()) {
      showToast({
        type: 'warning',
        title: 'Missing Details',
        message: 'Enter institution name, your name, and email address.',
      });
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
        throw new Error(json?.error?.message || 'Could not submit your request.');
      }
      setLeadSubmitted(true);
      showToast({
        type: 'success',
        title: 'Request Received',
        message: 'Our onboarding specialist will contact you shortly.',
      });
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Submission Failed', message: err?.message || 'Please try again.' });
    } finally {
      setLeadLoading(false);
    }
  };

  const activeWorkflow = WORKFLOW_TABS[workflowTab];
  const activeOutcome = OWNER_OUTCOMES.find((o) => o.id === outcomeId) || OWNER_OUTCOMES[0];

  const cycleLabel = (cycle: string) => {
    if (cycle === 'MONTHLY') return 'per month';
    if (cycle === 'ANNUAL') return 'per year';
    return 'per term / semester';
  };

  const bentoModules = [
    {
      icon: <GraduationCap size={18} />,
      title: 'Online Admissions & CBT',
      desc: 'Accept applications online, screen candidates with timed CBT exams, and issue instant admission offers.',
      bullets: ['Mobile-friendly application forms', 'Automated merit shortlisting', 'Branded admission letters'],
    },
    {
      icon: <CreditCard size={18} />,
      title: 'School Fees & Bursary',
      desc: 'Collect tuition, acceptance, and hostel fees directly into your school account with zero leakages.',
      bullets: ['Flexible installment options', 'Instant verified digital receipts', 'Real-time debtors & revenue view'],
    },
    {
      icon: <Users size={18} />,
      title: 'Student Records & Profiles',
      desc: 'Keep every student’s academic history, documents, guardian details, and clearances organized in one place.',
      bullets: ['Complete digital student files', 'Easy level & class promotion', 'Parent & sponsor visibility'],
    },
    {
      icon: <BookOpen size={18} />,
      title: 'E-Learning & Online Exams',
      desc: 'Share lecture notes, run quizzes and CBT tests, and give students a modern learning experience.',
      bullets: ['Course materials library', 'Auto-graded CBT assessments', 'Instant student score updates'],
    },
    {
      icon: <BarChart3 size={18} />,
      title: 'Results, CGPA & Report Cards',
      desc: 'Eliminate manual result sheets. Compute 4.00/5.00 CGPA or termly percentages with approval controls.',
      bullets: ['Lecturer score entry & HOD review', 'Print-ready broadsheets', 'Official student transcripts'],
    },
    {
      icon: <Award size={18} />,
      title: 'Fast Student Verification',
      desc: 'Verify candidate and student identities in seconds to stop impersonation during admissions and exams.',
      bullets: ['1-click form auto-fill', 'Verified student profiles', 'Tamper-proof digital records'],
    },
    {
      icon: <Calendar size={18} />,
      title: 'Attendance & Timetables',
      desc: 'Organize class schedules, track student attendance, and manage clinical or SIWES placements smoothly.',
      bullets: ['Departmental lecture schedules', 'Clinical & SIWES postings', 'Attendance tracking reports'],
    },
    {
      icon: <Home size={18} />,
      title: 'Hostels, Staff & Payroll',
      desc: 'Assign hostel rooms fairly, manage staff roles, and keep payroll summaries organized every month.',
      bullets: ['Hostel bedspace management', 'Clear staff role permissions', 'Staff directory & payroll'],
    },
    {
      icon: <MessageSquare size={18} />,
      title: 'Branded School Emails & SMS',
      desc: 'Send official circulars, payment receipts, and notices carrying your school’s own logo and sender name.',
      bullets: ['8 ready-made school email templates', 'Bulk notices to students & staff', 'Exportable management reports'],
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-950 font-sans antialiased">
      {/* ─── STICKY HEADER WITH DROPDOWNS (Inventive Purple brand, wider 1400px, ZERO HQ links) ─── */}
      <header
        ref={navRef}
        className="sticky top-0 z-50 h-[72px] bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-5 sm:px-8 lg:px-10"
      >
        <div className="max-w-[1400px] mx-auto h-full flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <OneCampusLogoMark size={36} />
            <div>
              <span className="text-sm font-extrabold tracking-tight text-slate-950 block leading-none">
                OneCampusOS
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                All-in-One School Portal
              </span>
            </div>
          </button>

          {/* Center Nav with Dropdowns */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-700">
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'features' ? null : 'features'))}
                className="inline-flex items-center gap-1 py-2 hover:text-[#6D28D9] transition-colors cursor-pointer"
              >
                <span>Features</span>
                <ChevronDown
                  size={14}
                  className={`transition-transform ${openMenu === 'features' ? 'rotate-180 text-[#6D28D9]' : ''}`}
                />
              </button>
              {openMenu === 'features' && (
                <div className="absolute left-0 mt-2 w-[560px] rounded-[4px] bg-white border border-slate-200 shadow-lg p-3 grid grid-cols-2 gap-1.5 z-50">
                  {[
                    {
                      title: 'Online Admissions & CBT',
                      desc: 'Fill your intake faster without paper forms or manual exam marking.',
                      action: () => { setWorkflowTab('admissions'); scrollTo('how-it-works'); },
                    },
                    {
                      title: 'School Fees & Bank Transfers',
                      desc: 'Collect fees via Paystack or bank transfer receipts with zero leakage.',
                      action: () => { setWorkflowTab('bursary'); scrollTo('how-it-works'); },
                    },
                    {
                      title: 'Results, CGPA & Report Cards',
                      desc: 'Publish error-free broadsheets and transcripts in minutes, not weeks.',
                      action: () => { setWorkflowTab('academics'); scrollTo('how-it-works'); },
                    },
                    {
                      title: 'Student Records & Profiles',
                      desc: 'Access any student’s academic history, documents, and clearance in seconds.',
                      action: () => scrollTo('products'),
                    },
                    {
                      title: 'E-Learning & Online Exams',
                      desc: 'Share lecture notes and run auto-graded CBT tests from any device.',
                      action: () => scrollTo('products'),
                    },
                    {
                      title: 'Attendance & Timetables',
                      desc: 'Track class attendance and prevent lecture hall or schedule clashes.',
                      action: () => scrollTo('products'),
                    },
                    {
                      title: 'Hostels, Staff & Payroll',
                      desc: 'Assign rooms fairly and keep staff permissions and payroll organized.',
                      action: () => scrollTo('products'),
                    },
                    {
                      title: 'Custom Domain & Branded Emails',
                      desc: 'Build parent trust with your school’s own logo, web address, and emails.',
                      action: () => { setWorkflowTab('branding'); scrollTo('how-it-works'); },
                    },
                  ].map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={item.action}
                      className="w-full text-left px-3 py-2.5 rounded-[4px] hover:bg-violet-50/80 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-bold text-slate-900">{item.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{item.desc}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'schools' ? null : 'schools'))}
                className="inline-flex items-center gap-1 py-2 hover:text-[#6D28D9] transition-colors cursor-pointer"
              >
                <span>Schools</span>
                <ChevronDown
                  size={14}
                  className={`transition-transform ${openMenu === 'schools' ? 'rotate-180 text-[#6D28D9]' : ''}`}
                />
              </button>
              {openMenu === 'schools' && (
                <div className="absolute left-0 mt-2 w-80 rounded-[4px] bg-white border border-slate-200 shadow-lg p-2 space-y-1 z-50">
                  {[
                    {
                      title: 'Colleges of Health Tech',
                      desc: 'Streamline admissions, clinical postings, and council-ready 4.00 CGPA records.',
                    },
                    {
                      title: 'Polytechnics & Monotechnics',
                      desc: 'Simplify ND/HND progression, SIWES tracking, and installment fee collection.',
                    },
                    {
                      title: 'Universities',
                      desc: 'Coordinate faculties, Senate broadsheets, and multi-department tuition effortlessly.',
                    },
                    {
                      title: 'Primary & Secondary Schools',
                      desc: 'Delight parents with instant termly report cards, fee receipts, and school notices.',
                    },
                  ].map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => scrollTo('institutions')}
                      className="w-full text-left px-3 py-2.5 rounded-[4px] hover:bg-violet-50/80 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-bold text-slate-900">{item.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{item.desc}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => scrollTo('why-owners')}
              className="hover:text-[#6D28D9] transition-colors cursor-pointer"
            >
              Why OneCampusOS
            </button>
            <button
              type="button"
              onClick={() => scrollTo('pricing')}
              className="hover:text-[#6D28D9] transition-colors cursor-pointer"
            >
              Pricing
            </button>
          </nav>

          {/* Right CTAs */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setOnboardTab('assisted');
                scrollTo('onboard');
              }}
              className="hidden sm:inline-block text-xs font-bold text-slate-700 hover:text-[#6D28D9] px-2.5 py-2 transition-colors cursor-pointer"
            >
              Book a Demo
            </button>
            <button
              type="button"
              onClick={() => {
                setOnboardTab('self');
                scrollTo('onboard');
              }}
              className="px-4 py-2 text-xs font-bold rounded-[4px] bg-slate-950 hover:bg-[#6D28D9] text-white transition-colors cursor-pointer"
            >
              Start Free Trial
            </button>
          </div>
        </div>
      </header>

      {/* ─── SECTION 0: HERO (Wider 1400px container, Inventive Purple brand) ─── */}
      <section className="bg-white pt-14 pb-16 sm:pt-20 sm:pb-24 px-5 sm:px-8 lg:px-10 border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-7 flex flex-col items-start gap-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-violet-50 border border-[#6D28D9]/20 text-xs font-semibold text-[#5B21B6]">
              <span className="px-1.5 py-0.5 rounded-[4px] bg-[#6D28D9] text-white text-[10px] font-bold uppercase">
                14-DAY FREE TRIAL
              </span>
              <span>Go live with your school’s own branded portal in minutes</span>
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-[60px] font-extrabold tracking-[-0.035em] leading-[1.06] text-slate-950">
              Run your entire school from{' '}
              <span className="text-[#6D28D9]">one calm, reliable portal.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Stop losing school fees to paper receipts, WhatsApp confusion, and manual result sheets. Collect tuition directly into your bank account, admit students online, and publish results with zero stress — all under your own school name and logo.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setOnboardTab('self');
                  scrollTo('onboard');
                }}
                className="h-12 px-7 text-sm font-bold rounded-[4px] bg-[#6D28D9] hover:bg-[#5B21B6] text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Start your free trial</span>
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
                Book an onboarding call
              </button>
            </div>

            <p className="text-xs text-slate-500">
              No setup fee &middot; Ready in under 2 minutes &middot; Your own school logo, colors &amp; website address
            </p>

            {/* 4-Column Stat Strip */}
            <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-slate-200 mt-1">
              <div>
                <p className="text-2xl font-extrabold text-slate-950 tracking-tight">2 mins</p>
                <p className="text-xs text-slate-500 mt-0.5">To launch your portal</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-950 tracking-tight">12-in-1</p>
                <p className="text-xs text-slate-500 mt-0.5">School modules included</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-[#6D28D9] tracking-tight">100%</p>
                <p className="text-xs text-slate-500 mt-0.5">Fees paid to your bank</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-950 tracking-tight">Zero</p>
                <p className="text-xs text-slate-500 mt-0.5">Paper receipt leakages</p>
              </div>
            </div>
          </div>

          {/* Right Column: Elevated Interactive School Portal Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-[4px] border border-slate-200 shadow-lg bg-white overflow-hidden">
              <div className="relative overflow-hidden text-white">
                <img
                  src="/portal-hero.jpg"
                  alt="Modern institutional campus portal preview"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div
                  style={{
                    background: 'linear-gradient(135deg, rgba(13,10,26,0.88) 0%, rgba(76,29,149,0.82) 55%, rgba(109,40,217,0.78) 100%)',
                  }}
                  className="relative p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="px-2.5 py-1 rounded-[4px] bg-white/15 backdrop-blur-sm border border-white/20">
                      Your Brand &middot; Your Web Address
                    </span>
                    <span className="px-2.5 py-1 rounded-[4px] bg-amber-400/20 backdrop-blur-sm border border-amber-300/30 text-amber-200">
                      Live Portal
                    </span>
                  </div>

                  <div className="p-3.5 rounded-[4px] bg-white text-slate-900 flex items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <SampleSchoolCrest />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">Grace College of Health Tech</p>
                        <p className="text-[11px] text-slate-500 truncate">portal.gracecollege.edu.ng</p>
                      </div>
                    </div>
                    <Badge variant="success" size="sm">Active</Badge>
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    What Launches For Your School
                  </span>
                  <button
                    type="button"
                    onClick={runHeroDemo}
                    disabled={demoRunning}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-[#6D28D9]/25 bg-violet-50 text-[#6D28D9] text-[11px] font-bold hover:bg-violet-100 transition-colors cursor-pointer"
                  >
                    <Play size={11} />
                    <span>{demoRunning ? 'Previewing...' : 'Replay'}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {[
                    { idx: 1, title: 'Admissions Portal & Entrance CBT', meta: 'Ready' },
                    { idx: 2, title: 'Online Fee Collection & Receipts', meta: 'Ready' },
                    { idx: 3, title: 'Results, Attendance & Branded Emails', meta: 'Ready' },
                  ].map((s) => {
                    const done = demoStep >= s.idx;
                    return (
                      <div
                        key={s.idx}
                        className={`p-3 rounded-[4px] border flex items-center justify-between gap-3 transition-all duration-300 ${
                          done ? 'bg-violet-50/70 border-violet-200' : 'bg-slate-50 border-slate-200 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CheckCircle2
                            size={15}
                            className={done ? 'text-[#6D28D9] shrink-0' : 'text-slate-300 shrink-0'}
                          />
                          <span className="text-xs font-semibold text-slate-800 truncate">{s.title}</span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#6D28D9] shrink-0">{s.meta}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-medium">Dedicated School Portal</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  <Sparkles size={11} className="text-[#D97706]" />
                  No IT Team Required
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 1: HOW IT WORKS (Single-line non-wrapping 4-tab bar!) ─── */}
      <section id="how-it-works" className="bg-slate-50/70 py-20 px-5 sm:px-8 lg:px-10 border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wider uppercase text-[#6D28D9]">How It Works</p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
                Designed for how schools actually operate
              </h2>
            </div>

            {/* Single-line horizontal tab switcher — zero wrapping! */}
            <div className="inline-flex items-center flex-nowrap overflow-x-auto max-w-full p-1 bg-white border border-slate-200 rounded-[4px] gap-1 shrink-0 self-start lg:self-auto">
              {(
                [
                  { id: 'admissions', label: 'Admissions' },
                  { id: 'bursary', label: 'Fees & Bursary' },
                  { id: 'academics', label: 'Results & SIS' },
                  { id: 'branding', label: 'Your Brand' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setWorkflowTab(t.id)}
                  className={`px-3.5 py-2 rounded-[4px] text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    workflowTab === t.id
                      ? 'bg-[#6D28D9] text-white'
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
                <span className="inline-block px-2.5 py-0.5 rounded-[4px] bg-violet-50 border border-[#6D28D9]/20 text-[10px] font-bold uppercase tracking-wider text-[#6D28D9]">
                  {activeWorkflow.badge}
                </span>
                <h3 className="text-xl font-extrabold text-slate-950">{activeWorkflow.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{activeWorkflow.description}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-violet-50 border border-violet-200 text-xs font-bold text-[#6D28D9] shrink-0">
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
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] bg-[#6D28D9] text-white text-xs font-extrabold">
                      {st.num}
                    </span>
                    <h4 className="text-sm font-bold text-slate-950">{st.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{st.desc}</p>
                  </div>
                  <div className="w-full h-1 bg-violet-100 rounded-[4px] overflow-hidden">
                    <div className="h-full bg-[#6D28D9] w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 2: COMPLETE SCHOOL SUITE (3x3 Hairline Bento Grid) ─── */}
      <section id="products" className="bg-white py-20 px-5 sm:px-8 lg:px-10 border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto space-y-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wider uppercase text-[#6D28D9]">Everything In One Place</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
              Replace spreadsheets, paper files, and scattered apps
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Give your administrators, bursar, lecturers, parents, and students one clean system that works together seamlessly.
            </p>
          </div>

          <div className="rounded-[4px] border border-slate-200 bg-white overflow-hidden grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px md:bg-slate-200">
            {bentoModules.map((mod) => (
              <div key={mod.title} className="bg-white p-6 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="w-9 h-9 rounded-[4px] bg-violet-50 border border-violet-200/80 text-[#6D28D9] flex items-center justify-center">
                    {mod.icon}
                  </div>
                  <h3 className="text-base font-bold text-slate-950">{mod.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{mod.desc}</p>
                </div>
                <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
                  {mod.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-2">
                      <Check size={13} className="text-[#6D28D9] shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SECTION 3: SCHOOLS WE SERVE ─── */}
      <section id="institutions" className="bg-slate-50/70 py-20 px-5 sm:px-8 lg:px-10 border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto space-y-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wider uppercase text-[#6D28D9]">Built For Your School Type</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
              Tailored automatically to your academic calendar &amp; grading
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Pick your institution type during setup and OneCampusOS configures your levels, terms, titles, and grading scale automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                eyebrow: '4.00 CGPA & CLINICALS',
                title: 'Colleges of Health Technology',
                desc: 'First & Second Semester semesters, Clinical Postings, Provost workflows, and accreditation-ready student records.',
                icon: <Activity size={20} />,
              },
              {
                eyebrow: 'ND / HND & SIWES',
                title: 'Polytechnics & Monotechnics',
                desc: 'ND 1 to HND 2 progression, SIWES industrial placement tracking, Rector controls, and departmental broadsheets.',
                icon: <Building2 size={20} />,
              },
              {
                eyebrow: '5.00 CGPA & FACULTIES',
                title: 'Universities',
                desc: '100L–500L faculties, Senate-ready result approvals, Vice-Chancellor overview, and campus-wide bursary.',
                icon: <GraduationCap size={20} />,
              },
              {
                eyebrow: '3-TERM REPORT CARDS',
                title: 'Primary & Secondary Schools',
                desc: 'Primary 1 to SS 3 classes, clean termly percentage report cards, Principal controls, and parent fee tracking.',
                icon: <BookOpen size={20} />,
              },
            ].map((inst) => (
              <div key={inst.title} className="bg-white border border-slate-200 rounded-[4px] p-6 space-y-3">
                <div className="w-10 h-10 rounded-[4px] bg-violet-50 border border-violet-200/70 text-[#6D28D9] flex items-center justify-center">
                  {inst.icon}
                </div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#6D28D9] pt-1">
                  {inst.eyebrow}
                </p>
                <h3 className="text-base font-bold text-slate-950">{inst.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{inst.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── SECTION 4: WHY SCHOOL OWNERS CHOOSE ONECAMPUSOS (Obsidian Violet Dark Break) ─── */}
      <section
        id="why-owners"
        style={{
          backgroundColor: '#0D0A1A',
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
        className="py-20 lg:py-24 px-5 sm:px-8 lg:px-10 text-white"
      >
        <div className="max-w-[1400px] mx-auto space-y-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wider uppercase text-[#A78BFA]">
              Built For School Owners &amp; Leaders
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-white mt-2">
              Real results you feel from the very first week
            </h2>
            <p className="text-sm sm:text-base text-slate-400 mt-2">
              Select an outcome below to see how OneCampusOS saves time, protects your revenue, and grows enrollment.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              {OWNER_OUTCOMES.map((item) => {
                const active = item.id === activeOutcome.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOutcomeId(item.id)}
                    className={`w-full text-left p-4 rounded-[4px] border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#8B5CF6] bg-[#8B5CF6]/15'
                        : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold uppercase ${
                          active ? 'bg-[#7C3AED] text-white' : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {item.tag}
                      </span>
                      <span className="text-xs font-semibold text-slate-300">{item.label}</span>
                    </div>
                    <p className="text-sm font-bold text-white mt-2">{item.title}</p>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-7 rounded-[4px] border border-white/15 bg-[#140F26] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-white/[0.02]">
                <span className="text-xs font-bold text-white">{activeOutcome.label}</span>
                <span className="px-2 py-0.5 rounded-[4px] bg-amber-400/15 text-amber-300 text-[11px] font-bold">
                  Included on All Plans
                </span>
              </div>
              <div className="p-6 space-y-5">
                <p className="text-sm text-slate-300 leading-relaxed">{activeOutcome.summary}</p>
                <div className="space-y-3">
                  {activeOutcome.points.map((pt) => (
                    <div
                      key={pt}
                      className="p-3.5 rounded-[4px] bg-white/[0.03] border border-white/10 flex items-start gap-3 text-xs text-slate-200"
                    >
                      <CheckCircle2 size={15} className="text-[#A78BFA] shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 5: PEACE OF MIND (2-tier divided card) ─── */}
      <section className="bg-white py-20 px-5 sm:px-8 lg:px-10 border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold tracking-wider uppercase text-[#6D28D9]">Peace Of Mind</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
              Dependable when admissions and exam seasons peak
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Your portal stays fast, private, and ready whether 50 or 15,000 students log in at once.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                img: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=900&q=80',
                tag: 'CAMPUS ADMISSIONS',
                title: 'Frictionless student onboarding',
                desc: 'Applicants apply from their phone, take CBT screening exams, and get admitted without queues.',
              },
              {
                img: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=900&q=80',
                tag: 'SCHOOL BURSARY',
                title: 'Transparent fee & bank transfer tracking',
                desc: 'Accept Paystack payments or direct bank transfer receipts with automatic reconciliation.',
              },
              {
                img: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=900&q=80',
                tag: 'STUDENT EXPERIENCE',
                title: 'A modern portal students love using',
                desc: 'Course registration, results, attendance, and official receipts — all under your school crest.',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-[4px] border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <div className="h-44 w-full bg-slate-100 overflow-hidden relative">
                  <img
                    src={card.img}
                    alt={card.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded-[4px] bg-[#0D0A1A]/85 text-[#DDD6FE] text-[10px] font-bold tracking-wider uppercase">
                    {card.tag}
                  </span>
                </div>
                <div className="p-5 space-y-1.5">
                  <h3 className="text-sm font-bold text-slate-950">{card.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="border border-slate-200 rounded-[4px] bg-white overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {[
                { icon: <Wallet size={18} />, title: 'Direct Bank Settlement', desc: 'Your tuition and fee collections go straight into your school’s own payment account.' },
                { icon: <Mail size={18} />, title: 'Official School Emails', desc: 'Receipts, offers, and password resets arrive carrying your own school name and logo.' },
                { icon: <Clock size={18} />, title: 'Fast Setup & Training', desc: 'Launch yourself in minutes or let our onboarding team migrate your records for you.' },
                { icon: <FileCheck size={18} />, title: 'Complete Accountability', desc: 'Every payment posted and grade updated is recorded so nothing ever disappears.' },
              ].map((p) => (
                <div key={p.title} className="p-6 space-y-3">
                  <div className="w-9 h-9 rounded-[4px] bg-violet-50 border border-violet-200/80 text-[#6D28D9] flex items-center justify-center">
                    {p.icon}
                  </div>
                  <h3 className="text-sm font-bold text-slate-950">{p.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{p.desc}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-slate-200 bg-slate-50/70 grid grid-cols-2 lg:grid-cols-4 divide-x divide-slate-200 text-center py-6">
              <div className="px-4">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#6D28D9]">14 Days</p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">Free Trial</p>
              </div>
              <div className="px-4">
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-950">99.9%</p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">Always Online</p>
              </div>
              <div className="px-4">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#6D28D9]">100%</p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">Your School Brand</p>
              </div>
              <div className="px-4">
                <p className="text-2xl sm:text-3xl font-extrabold text-slate-950">24/7</p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mt-1">Dedicated Support</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── SECTION 6: 100% LIVE DYNAMIC PRICING (Synced directly from HQ saas_plans!) ─── */}
      <section id="pricing" className="bg-[#FAFAFA] py-20 lg:py-24 px-5 sm:px-8 lg:px-10 border-b border-slate-200/80">
        <div className="max-w-[1400px] mx-auto space-y-10">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold tracking-wider uppercase text-[#6D28D9]">Transparent Pricing</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950 mt-2">
              Affordable plans built for every school size
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Try everything free for 14 days. No hidden charges — upgrade anytime as your student population grows.
            </p>
          </div>

          {loadingPlans ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-96 rounded-[4px] bg-slate-200/70 animate-pulse" />
              ))}
            </div>
          ) : plans.length === 0 ? (
            <Card className="p-8 text-center border border-slate-200 rounded-[4px] text-sm text-slate-600">
              Contact our onboarding team below for tailored institutional pricing.
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {plans.map((plan, idx) => {
                const isPopular = plans.length >= 3 ? idx === 1 : idx === 0;
                const isTopTier = idx === plans.length - 1 && plans.length >= 3;
                const features = [
                  `Up to ${Number(plan.max_students || 500).toLocaleString()} students`,
                  `Up to ${Number(plan.max_staff || 40).toLocaleString()} staff accounts`,
                  plan.custom_domain_allowed ? 'Your own custom school domain' : 'Instant school web address',
                  'Online fee collection & instant receipts',
                  'Branded school emails & announcements',
                ];
                return (
                  <div
                    key={plan.id}
                    className={`bg-white rounded-[4px] p-6 sm:p-7 flex flex-col justify-between gap-6 ${
                      isPopular
                        ? 'border-2 border-slate-950 shadow-xl'
                        : 'border border-slate-200 shadow-xs'
                    }`}
                  >
                    <div className="space-y-5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-[4px] text-[10px] font-bold uppercase tracking-wider ${
                            isPopular ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {plan.name}
                        </span>
                        {isPopular && (
                          <span className="px-2.5 py-1 rounded-[4px] bg-violet-50 border border-violet-200 text-[10px] font-bold uppercase tracking-wider text-[#6D28D9]">
                            Most Popular
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="text-3xl font-extrabold text-slate-950 tracking-tight">
                          {formatNaira(plan.price_kobo)}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">{cycleLabel(plan.billing_cycle)}</p>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {plan.description || 'Complete institutional portal tailored for your school.'}
                      </p>

                      <ul className="space-y-2.5 pt-4 border-t border-slate-100 text-xs text-slate-700">
                        {features.map((f) => (
                          <li key={f} className="flex items-center gap-2">
                            <CheckCircle2 size={14} className="text-[#6D28D9] shrink-0" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setOnboardTab(isTopTier ? 'assisted' : 'self');
                        scrollTo('onboard');
                      }}
                      className={`w-full h-11 rounded-[4px] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        isPopular
                          ? 'bg-slate-950 hover:bg-[#6D28D9] text-white'
                          : 'bg-white hover:bg-slate-50 border border-slate-300 text-slate-900'
                      }`}
                    >
                      <span>{isTopTier ? 'Talk to Our Team' : 'Start Free Trial'}</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ─── SECTION 7: DUAL ONBOARDING ─── */}
      <section id="onboard" className="bg-white py-20 lg:py-24 px-5 sm:px-8 lg:px-10">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="text-center space-y-2">
            <p className="text-xs font-bold tracking-wider uppercase text-[#6D28D9]">Get Started Today</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-slate-950">
              Launch your school portal now or let us set it up for you
            </h2>
            <p className="text-sm text-slate-600">
              Start your 14-day free trial immediately, or book a call and our onboarding team will handle everything for you.
            </p>
          </div>

          <div className="flex justify-center">
            <Tabs
              tabs={[
                { id: 'self', label: 'Create My School Portal Now' },
                { id: 'assisted', label: 'Have Your Team Onboard Us' },
              ]}
              activeTab={onboardTab}
              onChange={(id) => setOnboardTab(id as 'self' | 'assisted')}
            />
          </div>

          {onboardTab === 'self' ? (
            <Card className="p-6 sm:p-8 border border-slate-200 rounded-[4px] shadow-sm">
              {provisionedSchool ? (
                <div className="space-y-5 text-center py-4">
                  <div className="w-12 h-12 mx-auto rounded-[4px] bg-violet-50 border border-violet-200 text-[#6D28D9] flex items-center justify-center">
                    <CheckCircle2 size={24} />
                  </div>
                  <div className="space-y-1.5">
                    <Badge variant="success" size="sm">14-Day Free Trial Active</Badge>
                    <h3 className="text-xl font-extrabold text-slate-950">
                      {provisionedSchool.institutionName} is live
                    </h3>
                    <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                      Your school portal and administrator account (<strong>{provisionedSchool.adminEmail}</strong>) are ready. Sign in now to upload your logo and start adding programmes.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 text-xs text-slate-700 font-semibold">
                    {provisionedSchool.portalUrl}
                  </div>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <Button
                      variant="primary"
                      className="bg-[#6D28D9] hover:bg-[#5B21B6]"
                      rightIcon={<ExternalLink size={14} />}
                      onClick={() => window.open(provisionedSchool.portalUrl, '_self')}
                    >
                      Open My School Portal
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
                      label="School Type"
                      value={selfForm.institutionType}
                      onChange={(v) => setSelfForm({ ...selfForm, institutionType: v })}
                      options={[
                        { value: 'HEALTH_COLLEGE', label: 'College of Health Technology' },
                        { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic' },
                        { value: 'UNIVERSITY', label: 'University' },
                        { value: 'SECONDARY_SCHOOL', label: 'Primary / Secondary School' },
                      ]}
                    />

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        School Web Address
                      </label>
                      <div className="flex items-center h-9 bg-white border border-slate-300 rounded-[4px] overflow-hidden focus-within:ring-1 focus-within:ring-[#6D28D9] focus-within:border-[#6D28D9]">
                        <input
                          type="text"
                          required
                          placeholder="grace-poly"
                          value={selfForm.slug}
                          onChange={(e) => setSelfForm({ ...selfForm, slug: slugify(e.target.value) })}
                          className="flex-1 min-w-0 h-full px-3 text-xs text-slate-900 bg-transparent focus:outline-none"
                        />
                        <span className="h-full px-2.5 bg-slate-50 border-l border-slate-200 text-[11px] text-slate-500 flex items-center whitespace-nowrap shrink-0">
                          .{displayRootDomain}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Your School Admin Login
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        label="Your Full Name"
                        placeholder="Dr. Samuel Ogunleye"
                        value={selfForm.adminName}
                        onChange={(e) => setSelfForm({ ...selfForm, adminName: e.target.value })}
                        required
                      />
                      <Input
                        label="Official Email"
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
                        label="Create Password (min 8 chars)"
                        type="password"
                        placeholder="Enter a secure password"
                        value={selfForm.adminPassword}
                        onChange={(e) => setSelfForm({ ...selfForm, adminPassword: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500">
                      Free for 14 days &middot; Connect your own domain anytime
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      className="bg-[#6D28D9] hover:bg-[#5B21B6]"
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
                <div className="p-5 rounded-[4px] bg-violet-50 border border-violet-200 text-slate-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm text-[#6D28D9]">
                    <CheckCircle2 size={18} />
                    <span>Onboarding Request Received</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Thank you, <strong>{leadForm.contactName}</strong>. Our onboarding specialist has received your request for <strong>{leadForm.schoolName}</strong> and will reach out to <strong>{leadForm.contactEmail}</strong> shortly.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleLeadSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="School / Institution Name"
                      placeholder="e.g., Grace College of Health Tech"
                      value={leadForm.schoolName}
                      onChange={(e) => setLeadForm({ ...leadForm, schoolName: e.target.value })}
                      required
                    />
                    <Select
                      label="School Type"
                      value={leadForm.institutionType}
                      onChange={(v) => setLeadForm({ ...leadForm, institutionType: v })}
                      options={[
                        { value: 'HEALTH_COLLEGE', label: 'College of Health Technology' },
                        { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic' },
                        { value: 'UNIVERSITY', label: 'University' },
                        { value: 'SECONDARY_SCHOOL', label: 'Primary / Secondary School' },
                      ]}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Your Full Name"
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
                      label="Phone / WhatsApp Number"
                      placeholder="+234 800 000 0000"
                      value={leadForm.contactPhone}
                      onChange={(e) => setLeadForm({ ...leadForm, contactPhone: e.target.value })}
                    />
                    <Input
                      label="Estimated Number of Students"
                      type="number"
                      value={leadForm.estimatedStudents}
                      onChange={(e) => setLeadForm({ ...leadForm, estimatedStudents: e.target.value })}
                    />
                  </div>
                  <div className="pt-2 flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      className="bg-[#6D28D9] hover:bg-[#5B21B6]"
                      rightIcon={<ArrowRight size={14} />}
                      isLoading={leadLoading}
                    >
                      Book Onboarding
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          )}
        </div>
      </section>

      {/* ─── SECTION 8: FINAL DARK CTA BANNER (Obsidian Violet Gradient) ─── */}
      <section
        style={{
          background: 'linear-gradient(180deg, #0D0A1A 0%, #2E1065 55%, #110A22 100%)',
        }}
        className="py-24 px-5 sm:px-8 lg:px-10 text-center text-white border-t border-violet-950"
      >
        <div className="max-w-3xl mx-auto space-y-6">
          <p className="text-xs font-bold tracking-wider uppercase text-[#C4B5FD]">
            Launch In Minutes &middot; Built For Growing Schools
          </p>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-tight">
            Give your school the modern portal it deserves.
          </h2>
          <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            Start your 14-day free trial right now or book a quick walkthrough with our onboarding specialists.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setOnboardTab('self');
                scrollTo('onboard');
              }}
              className="h-12 px-8 rounded-[4px] bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>Start free trial</span>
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
              Book a demo
            </button>
          </div>
        </div>
      </section>

      {/* ─── FOOTER (Deep Obsidian Purple) ─── */}
      <footer className="bg-[#0A0714] text-slate-300 pt-16 pb-10 px-5 sm:px-8 lg:px-10 border-t border-violet-950/70">
        <div className="max-w-[1400px] mx-auto space-y-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-2.5 text-white">
                <OneCampusLogoMark size={32} inverted />
                <span className="text-base font-extrabold tracking-tight">OneCampusOS</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                The all-in-one school management platform helping colleges, polytechnics, universities, and private schools collect fees smoothly, grow enrollment, and run calm academic operations.
              </p>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Features</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Online Admissions &amp; CBT</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">School Fees &amp; Bank Transfers</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Results, CGPA &amp; Transcripts</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Student Records &amp; Profiles</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">E-Learning &amp; Online Exams</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Attendance &amp; Timetables</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Hostels, Staff &amp; Payroll</button></li>
                <li><button type="button" onClick={() => scrollTo('products')} className="hover:text-white cursor-pointer">Branded School Emails &amp; SMS</button></li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Schools</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button type="button" onClick={() => scrollTo('institutions')} className="hover:text-white cursor-pointer">Health Colleges</button></li>
                <li><button type="button" onClick={() => scrollTo('institutions')} className="hover:text-white cursor-pointer">Polytechnics</button></li>
                <li><button type="button" onClick={() => scrollTo('institutions')} className="hover:text-white cursor-pointer">Universities</button></li>
                <li><button type="button" onClick={() => scrollTo('institutions')} className="hover:text-white cursor-pointer">Primary &amp; Secondary</button></li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Why Us</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button type="button" onClick={() => scrollTo('why-owners')} className="hover:text-white cursor-pointer">Direct Fee Settlement</button></li>
                <li><button type="button" onClick={() => scrollTo('why-owners')} className="hover:text-white cursor-pointer">Custom School Domain</button></li>
                <li><button type="button" onClick={() => scrollTo('why-owners')} className="hover:text-white cursor-pointer">Branded School Emails</button></li>
                <li><button type="button" onClick={() => scrollTo('pricing')} className="hover:text-white cursor-pointer">Transparent Pricing</button></li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Get Started</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button type="button" onClick={() => { setOnboardTab('self'); scrollTo('onboard'); }} className="hover:text-white cursor-pointer">Start Free Trial</button></li>
                <li><button type="button" onClick={() => { setOnboardTab('assisted'); scrollTo('onboard'); }} className="hover:text-white cursor-pointer">Book a Demo</button></li>
                <li><button type="button" onClick={() => scrollTo('how-it-works')} className="hover:text-white cursor-pointer">How It Works</button></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <p>&copy; {new Date().getFullYear()} OneCampusOS. All rights reserved.</p>
            <p>Built for Modern Schools Across Africa</p>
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

import React, { useState } from 'react';
import { Button, Card, Input, Select, Badge, ToastProvider, useToast } from '@campusone/ui';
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
} from 'lucide-react';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../hq/hqSupabase.ts';

const TENANT_INTEGRATIONS_URL = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/tenant-integrations`;

const LandingContent: React.FC = () => {
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({
    schoolName: '',
    institutionType: 'HEALTH_COLLEGE',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    estimatedStudents: '500',
  });

  const currentHost =
    typeof window !== 'undefined' ? (window.location.hostname || 'onecampusos.useoneid.com').replace(/^www\./, '') : 'onecampusos.useoneid.com';
  const hqUrl = `https://hq.${currentHost}`;

  const handleRequestDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.schoolName.trim() || !form.contactName.trim() || !form.contactEmail.trim()) {
      showToast({ type: 'warning', title: 'Missing Details', message: 'Please enter institution name, contact name, and email.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`${TENANT_INTEGRATIONS_URL}?action=submit-lead`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          action: 'submit-lead',
          schoolName: form.schoolName.trim(),
          institutionType: form.institutionType,
          contactName: form.contactName.trim(),
          contactEmail: form.contactEmail.trim().toLowerCase(),
          contactPhone: form.contactPhone.trim(),
          estimatedStudents: Number(form.estimatedStudents) || 500,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || 'Could not submit onboarding request.');
      }
      setSubmitted(true);
      showToast({
        type: 'success',
        title: 'Request Received',
        message: 'Our onboarding team has received your institution inquiry.',
      });
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Submission Failed',
        message: err?.message || 'Please try again shortly.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const modules = [
    {
      icon: <GraduationCap size={18} />,
      title: 'Admissions & Entrance CBT',
      desc: 'Online applications, automated screening CBT, merit shortlisting, and one-click admission offers.',
    },
    {
      icon: <CreditCard size={18} />,
      title: 'Bursary & Direct School Payments',
      desc: 'Dynamic fee catalogs, installment policies, and instant receipts settled directly to each school’s Paystack, Flutterwave, or Remita.',
    },
    {
      icon: <Users size={18} />,
      title: 'Student Information System (SIS)',
      desc: 'Complete academic lifecycle from matriculation, course registration, and attendance to transcripts and graduation.',
    },
    {
      icon: <BookOpen size={18} />,
      title: 'LMS, Exams & Clinicals / SIWES',
      desc: 'Course materials, CBT assessments, deterministic 4.0/5.0 CGPA or termly grading, and clinical/industrial postings.',
    },
    {
      icon: <ShieldCheck size={18} />,
      title: 'UseOneID 1-Click KYC',
      desc: 'Verified student and applicant onboarding with instant 1-click identity reuse and tamper-proof credentials.',
    },
    {
      icon: <Globe size={18} />,
      title: 'Isolated Branded Portals & Domains',
      desc: 'Every school gets its own custom domain, brand colors, logo, transactional email sender, and isolated database tenant.',
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[4px] bg-[#0F7640] text-white flex items-center justify-center shadow-sm">
              <ShieldCheck size={18} />
            </div>
            <div>
              <span className="text-sm font-extrabold tracking-wider uppercase text-slate-900 block leading-none">
                OneCampusOS
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Multi-Tenant School Operating System
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <a href="#modules" className="hover:text-[#0F7640] transition-colors">Modules</a>
            <a href="#institutions" className="hover:text-[#0F7640] transition-colors">Institutions</a>
            <a href="#security" className="hover:text-[#0F7640] transition-colors">Isolation &amp; Security</a>
            <a href="#request-demo" className="hover:text-[#0F7640] transition-colors">Onboard School</a>
          </nav>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => window.open(hqUrl, '_self')}
            >
              HQ Login
            </Button>
            <Button
              size="sm"
              variant="primary"
              className="bg-[#0F7640] hover:bg-[#093322]"
              onClick={() => document.getElementById('request-demo')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Request Demo
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        style={{ background: 'linear-gradient(180deg, #093322 0%, #052015 100%)' }}
        className="text-white py-20 sm:py-28 px-4 sm:px-6"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-white/10 border border-white/15 text-xs font-semibold text-emerald-200">
              <Building2 size={13} />
              <span>Built for Colleges, Polytechnics, Universities &amp; Private Schools</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              One unified operating system for every modern institution.
            </h1>

            <p className="text-sm sm:text-base text-emerald-100/85 leading-relaxed max-w-2xl">
              Launch a fully isolated, white-labeled digital campus in minutes — complete with online admissions, bursary &amp; direct fee settlement, LMS/CBT exams, staff payroll, hostels, and branded transactional emails on your school&apos;s own domain.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                variant="primary"
                className="bg-[#13A348] hover:bg-[#0F7640] h-11 px-5 text-sm"
                rightIcon={<ArrowRight size={15} />}
                onClick={() => document.getElementById('request-demo')?.scrollIntoView({ behavior: 'smooth' })}
              >
                Onboard Your School
              </Button>
              <Button
                variant="secondary"
                className="h-11 px-5 text-sm bg-white/10 border-white/20 text-white hover:bg-white/20"
                onClick={() => document.getElementById('modules')?.scrollIntoView({ behavior: 'smooth' })}
              >
                Explore Modules
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="p-6 rounded-[4px] bg-white/5 border border-white/15 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Strict Per-School Isolation
              </p>
              <div className="space-y-3 text-xs text-emerald-50/90">
                {[
                  'Dedicated custom domain & automatic HTTPS SSL per school',
                  'Isolated payment gateways — tuition settles directly into each school’s account',
                  'Branded transactional emails sent from each school’s own Resend sender',
                  'Role-based access for Provost, Registrar, Bursar, HODs, Lecturers & Students',
                  'Zero cross-tenant data leakage with PostgreSQL Row-Level Security',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 size={15} className="text-[#13A348] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Institution Tiers */}
      <section id="institutions" className="py-16 px-4 sm:px-6 bg-slate-50 border-b border-slate-200">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="max-w-2xl">
            <Badge variant="success" size="sm">Adaptive Academic Engine</Badge>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-2">
              Tailored automatically to your institution type
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Every school portal adapts its academic terminology, grading scale, and practical modules to match local accreditation standards.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: 'Colleges of Health Tech', detail: '4.00 CGPA, Harmattan/Rain semesters, Clinical Postings & professional council compliance.' },
              { title: 'Polytechnics & Monotechnics', detail: 'ND 1–HND 2 progression, SIWES industrial placement tracking, and NBTE grading.' },
              { title: 'Universities', detail: '5.00 CGPA, 100L–500L faculties, senate-ready broadsheets, and multi-campus bursary.' },
              { title: 'Private Schools (K–12)', detail: 'Primary 1–SS 3, 3-term percentage report cards, parent/sponsor portals & fee tracking.' },
            ].map((tier) => (
              <Card key={tier.title} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">{tier.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{tier.detail}</p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Core Modules */}
      <section id="modules" className="py-16 px-4 sm:px-6 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="max-w-2xl">
            <Badge variant="primary" size="sm">12 Integrated Modules</Badge>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-2">
              Everything your campus needs in one system
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Enable all 12 modules or start with core Admissions, SIS, Academics, and Bursary and expand as you grow.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {modules.map((m) => (
              <Card key={m.title} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                <div className="space-y-3">
                  <div className="w-9 h-9 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center">
                    {m.icon}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{m.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{m.desc}</p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Security & Isolation Strip */}
      <section id="security" className="py-14 px-4 sm:px-6 bg-slate-50 border-b border-slate-200">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-5">
          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="space-y-2">
              <Lock size={18} className="text-[#0F7640]" />
              <h3 className="text-sm font-bold text-slate-900">Row-Level Tenant Isolation</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Every database query, payment verification, and user session is strictly scoped to a single school tenant.
              </p>
            </div>
          </Card>
          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="space-y-2">
              <Mail size={18} className="text-[#0F7640]" />
              <h3 className="text-sm font-bold text-slate-900">Per-School Branded Emails</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Admissions, fee receipts, password resets, and official notices carry each school&apos;s own logo, colors, and Resend sender identity.
              </p>
            </div>
          </Card>
          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="space-y-2">
              <FileCheck size={18} className="text-[#0F7640]" />
              <h3 className="text-sm font-bold text-slate-900">Immutable Audit Trail</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Every financial transaction, grade update, and policy change is logged with actor identity and timestamp.
              </p>
            </div>
          </Card>
        </div>
      </section>

      {/* Onboarding Lead Capture Form (Writes Directly to HQ Onboarding Pipeline) */}
      <section id="request-demo" className="py-20 px-4 sm:px-6 bg-white">
        <div className="max-w-3xl mx-auto">
          <Card className="p-6 sm:p-8 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="space-y-6">
              <div>
                <Badge variant="success" size="sm">Get Started</Badge>
                <h2 className="text-2xl font-extrabold text-slate-900 mt-2">
                  Launch your institution on OneCampusOS
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Submit your institution details below. Our onboarding team will provision your isolated school portal and schedule a walkthrough.
                </p>
              </div>

              {submitted ? (
                <div className="p-5 rounded-[4px] bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 size={18} className="text-[#0F7640]" />
                    <span>Onboarding Request Submitted</span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    Thank you, <strong>{form.contactName}</strong>. Your inquiry for <strong>{form.schoolName}</strong> is now in our onboarding queue. We will reach out to <strong>{form.contactEmail}</strong> shortly.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleRequestDemo} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Institution Name"
                      placeholder="e.g., Grace College of Health Tech"
                      value={form.schoolName}
                      onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                      required
                    />
                    <Select
                      label="Institution Type"
                      value={form.institutionType}
                      onChange={(v) => setForm({ ...form, institutionType: v })}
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
                      value={form.contactName}
                      onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                      required
                    />
                    <Input
                      label="Official Email"
                      type="email"
                      placeholder="registrar@institution.edu.ng"
                      value={form.contactEmail}
                      onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Phone Number"
                      placeholder="+234 800 000 0000"
                      value={form.contactPhone}
                      onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                    />
                    <Input
                      label="Estimated Students"
                      type="number"
                      value={form.estimatedStudents}
                      onChange={(e) => setForm({ ...form, estimatedStudents: e.target.value })}
                    />
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      className="bg-[#0F7640] hover:bg-[#093322]"
                      rightIcon={<ArrowRight size={14} />}
                      isLoading={submitting}
                    >
                      Submit Request
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-4 sm:px-6 bg-slate-900 text-slate-400 text-xs">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white font-bold">
            <ShieldCheck size={16} className="text-[#13A348]" />
            <span>OneCampusOS</span>
          </div>
          <p>&copy; {new Date().getFullYear()} OneCampusOS. All rights reserved.</p>
          <a href={hqUrl} className="text-emerald-400 hover:text-emerald-300 font-semibold">
            Platform HQ &rarr;
          </a>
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

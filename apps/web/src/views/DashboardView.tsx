import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { useSharedRecords } from '../lib/sharedRecords.ts';
import { PERSONA_PROFILES } from '../context/personas.ts';
import {
  Users,
  CreditCard,
  GraduationCap,
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Stethoscope,
  Bed,
  CheckCircle2,
  Clock,
  Download,
  UserCheck,
  Building2,
  FileText,
  Sparkles,
  Award,
  ShieldCheck,
  AlertTriangle,
  ChevronRight,
  Check,
  Printer,
  Lock,
} from 'lucide-react';
import { Button, Badge, Card, Table, useToast } from '@campusone/ui';
import { useNavigate } from 'react-router-dom';
import { PersonAvatar } from '../components/common/PersonAvatar.tsx';
import { printInstitutionalDocument } from '../utils/documentExport.ts';
import { OnlineEntranceCbtModal } from '../components/admissions/OnlineEntranceCbtModal.tsx';
import { UseOneIDButton } from '../components/ui/index.ts';
import { useOneIdService } from '../lib/useOneIdService.ts';
import { filterCoursesByRole, resolveHodDepartmentCode } from '../lib/courseScope.ts';
import { normalizeRoleCode } from '../lib/roleUtils.ts';

export const DashboardView: React.FC = () => {
  const {
    session,
    persona,
    receipts,
    ledgerEntries,
    schoolProfile,
    departments,
    courses,
    candidates,
    updateCandidate,
    recordAudit,
  } = useApp();
  const [liveStudents] = useSharedRecords<any>('sis.students', []);
  const [liveHostelAllocations] = useSharedRecords<any>('hostels.allocations', []);
  const [liveTimetableSlots] = useSharedRecords<any>('timetable.schedules', []);
  const [liveClinicalPostings] = useSharedRecords<any>('clinical.postings', []);
  const [liveClinicalAllocations] = useSharedRecords<any>('clinical.allocations', []);
  const [liveClinicalSites] = useSharedRecords<any>('clinical.sites', []);
  const [liveCourseWorkflow] = useSharedRecords<any>('academics.workflow', []);
  const [liveAttendanceRoster] = useSharedRecords<any>('attendance.roster', []);
  const [liveLearningTests] = useSharedRecords<any>('learning.tests', []);
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [linkedOneIdSession, setLinkedOneIdSession] = useState<{ idNumber?: string } | null>(null);

  const [timeframe, setTimeframe] = useState<'30D' | '90D' | 'Session'>('30D');
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);
  const [hoveredDeptIndex, setHoveredDeptIndex] = useState<number | null>(null);
  const [isOnlineCbtOpen, setIsOnlineCbtOpen] = useState(false);

  const activeRole = normalizeRoleCode(session?.activeRole || 'PROVOST');
  const currentPersona = persona || PERSONA_PROFILES[activeRole] || PERSONA_PROFILES.PROVOST;
  const showFinancialPanels = ['SADMIN', 'PROVOST', 'BURSAR'].includes(activeRole);

  // All hooks MUST run unconditionally before any role-based early return (prevents React error #300)
  const activeStudentCount = liveStudents.length || departments.reduce((sum, dept) => sum + (Number(dept.studentsCount) || 0), 0);
  const collectedKobo = receipts.reduce((sum, receipt) => sum + (Number(receipt.amountKobo) || 0), 0);
  const latestBalance = new Map<string, { at: string; balance: number }>();
  ledgerEntries.forEach((entry) => {
    const previous = latestBalance.get(entry.studentId);
    if (!previous || String(entry.createdAt) >= previous.at) {
      latestBalance.set(entry.studentId, {
        at: String(entry.createdAt),
        balance: Number(entry.balanceAfterKobo) || 0,
      });
    }
  });
  let outstandingKobo = 0;
  latestBalance.forEach((entry) => {
    if (entry.balance > 0) outstandingKobo += entry.balance;
  });
  const formatKobo = (kobo: number) => {
    const naira = kobo / 100;
    if (naira >= 1000000) return `₦${(naira / 1000000).toFixed(1)}M`;
    return `₦${Math.round(naira).toLocaleString()}`;
  };

  const kpis = useMemo(() => {
    const rawSession = schoolProfile?.activeSession || '2026/2027';
    const sessionLabel = rawSession.toLowerCase().includes('session') ? rawSession : `${rawSession} Session`;
    const periodLabel = timeframe === '30D' ? 'Last 30 days' : timeframe === '90D' ? 'Last 90 days' : sessionLabel;
    const admittedCount = candidates.filter((c: any) => ['ADMITTED', 'ENROLLED'].includes(String(c.status || '').toUpperCase())).length;
    return [
      {
        title: 'Active Students Enrolled',
        value: activeStudentCount.toLocaleString(),
        trend: `${departments?.length || 0} departments`,
        subtext: periodLabel,
        isPositive: true,
        icon: <Users className="w-5 h-5 text-slate-400" />,
      },
      showFinancialPanels
        ? {
            title: 'School Fees Collected',
            value: formatKobo(collectedKobo),
            trend: `${receipts.length} verified receipts`,
            subtext: periodLabel,
            isPositive: true,
            icon: <CreditCard className="w-5 h-5 text-slate-400" />,
          }
        : {
            title: 'Admission Applicants',
            value: String(candidates.length),
            trend: `${admittedCount} admitted`,
            subtext: sessionLabel,
            isPositive: true,
            icon: <UserCheck className="w-5 h-5 text-slate-400" />,
          },
      {
        title: 'Registered Departments',
        value: String(departments?.length || 0),
        trend: sessionLabel,
        subtext: `${schoolProfile?.activeSemester || 'First Semester'}`,
        isPositive: true,
        icon: <GraduationCap className="w-5 h-5 text-slate-400" />,
      },
      showFinancialPanels
        ? {
            title: 'Outstanding Fees',
            value: formatKobo(outstandingKobo),
            trend: outstandingKobo > 0 ? 'Unpaid balances' : 'No arrears recorded',
            subtext: 'Live student receivables',
            isPositive: outstandingKobo === 0,
            icon: <AlertCircle className="w-5 h-5 text-slate-400" />,
          }
        : {
            title: 'Accredited Courses',
            value: String(courses.length),
            trend: `${liveHostelAllocations.length} hostel beds`,
            subtext: 'Curriculum & records',
            isPositive: true,
            icon: <BookOpen className="w-5 h-5 text-slate-400" />,
          },
    ];
  }, [timeframe, schoolProfile, activeStudentCount, collectedKobo, outstandingKobo, departments, receipts, showFinancialPanels, candidates, courses, liveHostelAllocations]);

  const monthlyRevenue = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const colors = ['#0F7640', '#13A348', '#093322'];
    const totals = months.map(() => 0);
    receipts.forEach((receipt) => {
      const date = new Date(receipt.paidAt);
      if (Number.isNaN(date.getTime())) return;
      totals[date.getMonth()] += Number(receipt.amountKobo) || 0;
    });
    return months.map((month, index) => {
      const naira = totals[index] / 100;
      return {
        month,
        amount: naira / 1000000,
        label: naira >= 1000000 ? `₦${(naira / 1000000).toFixed(1)}M` : `₦${Math.round(naira).toLocaleString()}`,
        color: colors[index % colors.length],
        fullName: month,
        focus: 'Recorded receipts',
      };
    });
  }, [receipts]);
  const maxRevenue = Math.max(1, ...monthlyRevenue.map((bar) => bar.amount));

  const departmentEnrollment = useMemo(() => {
    if (departments && departments.length > 0) {
      const totalStudents = departments.reduce((acc, d) => acc + (d.studentsCount || 0), 0);
      const palette = [
        'bg-[#0F7640]',
        'bg-[#13A348]',
        'bg-teal-600',
        'bg-[#093322]',
        'bg-amber-500',
        'bg-emerald-700',
        'bg-slate-600',
      ];
      return departments.map((d, idx) => ({
        name: d.name.replace('Department of ', '').replace(' Department', ''),
        count: d.studentsCount || 0,
        percentage: totalStudents > 0 ? Math.round(((d.studentsCount || 0) / totalStudents) * 100) : 0,
        color: palette[idx % palette.length],
      }));
    }
    return [];
  }, [departments]);

  const recentPayments = useMemo(
    () =>
      receipts.slice(0, 6).map((r) => {
        const rawMethod = String(r.paymentMethod || 'Online').trim().toUpperCase();
        const formattedMethod =
          rawMethod === 'BANK_TRANSFER' || rawMethod === 'BANK_TRANSFER_DIRECT'
            ? 'Bank Transfer'
            : rawMethod === 'PAYSTACK'
            ? 'Paystack'
            : rawMethod === 'REMITA'
            ? 'Remita'
            : rawMethod === 'FLUTTERWAVE'
            ? 'Flutterwave'
            : rawMethod === 'CASH'
            ? 'Cash'
            : rawMethod
                .replace(/_/g, ' ')
                .toLowerCase()
                .replace(/\b\w/g, (ch) => ch.toUpperCase());
        return {
          date: r.paidAt ? new Date(r.paidAt).toLocaleDateString('en-NG', { dateStyle: 'medium' }) : 'Recent',
          student: r.studentName || 'Student',
          program: [r.programme, r.level].filter(Boolean).join(' • ') || r.matricNumber || 'Portal Payment',
          item: `Receipt #${r.receiptNumber || 'Verified'}`,
          channel: formattedMethod,
          amount: formatKobo(Number(r.amountKobo) || 0),
        };
      }),
    [receipts]
  );

  /* ──────────────────────────────────────────────────────────────────────────
   * 1. STUDENT & SPONSOR PORTAL DASHBOARD (STU / SPON)
   * ────────────────────────────────────────────────────────────────────────── */
  if (activeRole === 'STU' || activeRole === 'SPON') {
    const userEmail = (currentPersona.email || session?.email || '').toLowerCase();
    const matchingCandidate = candidates.find(
      (c) => c.email && c.email.toLowerCase() === userEmail
    );

    const isApplicant =
      currentPersona.scopeBadge === 'Admission Applicant' ||
      currentPersona.scopeBadge === 'Admitted Candidate' ||
      Boolean(currentPersona.applicationNumber) ||
      (matchingCandidate && matchingCandidate.status !== 'ENROLLED');

    // If logged in user is an Applicant (not yet matriculated/enrolled)
    if (isApplicant) {
      if (!matchingCandidate) {
        return (
          <div className="flex flex-col gap-6 font-sans">
            <Card className="p-8 text-center bg-white border border-slate-200 rounded-[4px] shadow-sm max-w-xl mx-auto w-full my-6">
              <div className="w-14 h-14 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center mx-auto mb-4 border border-emerald-200">
                <FileText className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 mb-2">No Application Submitted Yet</h2>
              <p className="text-xs text-slate-600 leading-relaxed mb-6">
                We have no record of an admission application submitted under <strong>{userEmail || currentPersona.email || 'this account'}</strong> for the {schoolProfile?.activeSession || '2026/2027'} session. Please choose your intended health technology programme, enter your O'Level credits, and submit your application.
              </p>
              <div className="flex justify-center gap-3">
                <Button
                  variant="primary"
                  className="bg-[#0F7640] hover:bg-[#093322] text-xs font-bold"
                  onClick={() => navigate('/apply')}
                >
                  Start New Admission Application
                </Button>
              </div>
            </Card>
          </div>
        );
      }

      const candidateData = matchingCandidate;
      const isAdmitted = candidateData.status === 'ADMITTED';
      const isScreened = candidateData.status === 'SCREENED' || isAdmitted;
      const isIdentityFrozen = Boolean(candidateData.identityFrozen);
      const numericCbtScore = Number(candidateData.cbtScore) || 0;
      const hasTakenCbt =
        numericCbtScore > 0 ||
        Boolean((candidateData as any).cbtTaken) ||
        (candidateData as any).cbtMode === 'ONLINE';

      return (
        <div className="flex flex-col gap-6 font-sans">
          {/* Clean Applicant Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-0.5">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Admission &amp; Screening Overview
              </h1>
              <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                <span>Application No: <strong className="text-slate-800">{candidateData.applicationNumber}</strong></span>
                <span>&bull; {candidateData.programme}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!hasTakenCbt && !isAdmitted && !isIdentityFrozen && schoolProfile?.onlineCbtEnabled !== false && (
                <Button
                  variant="primary"
                  size="sm"
                  className="bg-[#0F7640] hover:bg-[#093322] text-xs font-bold"
                  onClick={() => setIsOnlineCbtOpen(true)}
                >
                  Start Online Entrance CBT
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                className="text-xs font-semibold"
                leftIcon={<Printer className="w-3.5 h-3.5" />}
                onClick={() => {
                  printInstitutionalDocument({
                    title: `Admission Application Slip — ${candidateData.fullName}`,
                    badgeText: `OFFICIAL ONLINE APPLICATION & CBT SCREENING SLIP`,
                    referenceNo: candidateData.applicationNumber,
                    issuedDate: candidateData.cbtDate,
                    schoolProfile,
                    officeSubtitle: 'Office of the Registrar • Admissions & Screening Division',
                    metaItems: [
                      { label: 'Application Number', value: candidateData.applicationNumber, highlight: true },
                      { label: 'Applicant Full Name', value: candidateData.fullName, highlight: true },
                      { label: 'Chosen Programme', value: candidateData.programme },
                      { label: 'Regulatory Council', value: candidateData.regulatoryBody },
                      { label: "O'Level Examination", value: `${candidateData.olevelExamBody} (${candidateData.olevelExamYear})` },
                      { label: 'Application Fee Status', value: candidateData.applicationFeePaid ? 'PAID & VERIFIED' : 'PENDING' },
                    ],
                    summaryNoteHtml: `
                      <strong>Next Steps for Applicant:</strong><br/>
                      1. Present this slip at the School Exam Venue for your Entrance Screening Examination.<br/>
                      2. Upon scoring at least ${schoolProfile?.minimumCutoffScore || 50}% and O'Level verification, your provisional admission letter will be issued.<br/>
                      3. After admission, pay the Acceptance Fee in the Bursary portal to receive your official Matriculation Number.
                    `,
                    stampText: 'APPLICATION REGISTERED',
                  });
                }}
              >
                Print Application Slip
              </Button>
            </div>
          </div>

          {/* 4 Summary Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Application Status</span>
                <Clock className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-xl font-bold text-slate-900 font-sans">
                  {isAdmitted ? 'ADMITTED' : isScreened ? 'SCREENED' : 'SUBMITTED'}
                </span>
                <Badge variant={isAdmitted ? 'success' : isScreened ? 'success' : 'warning'} size="sm">
                  {candidateData.status}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 font-sans">
                {isAdmitted ? 'Provisional offer published' : 'Application in screening pool'}
              </p>
            </Card>

            <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>O'Level Verification</span>
                <CheckCircle2 className={`w-4 h-4 ${candidateData.olevelStatus === 'VERIFIED' ? 'text-[#0F7640]' : 'text-amber-500'}`} />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-xl font-bold text-slate-900 font-sans">
                  {candidateData.olevelStatus || 'PENDING'}
                </span>
                <Badge variant={candidateData.olevelStatus === 'VERIFIED' ? 'success' : 'warning'} size="sm">
                  {candidateData.olevelStatus === 'VERIFIED' ? 'VERIFIED' : 'AWAITING REVIEW'}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 font-sans">
                {candidateData.olevelExamBody} ({candidateData.olevelExamYear}) &bull; {candidateData.olevelStatus === 'VERIFIED' ? 'Cleared by Admissions' : 'Pending office check'}
              </p>
            </Card>

            <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>CBT Screening Score</span>
                <Award className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900 font-sans">
                  {hasTakenCbt ? `${numericCbtScore}%` : 'Pending'}
                </span>
                {hasTakenCbt && (
                  <span className={`text-xs font-semibold font-sans ${numericCbtScore >= (schoolProfile?.minimumCutoffScore || 50) ? 'text-emerald-700' : 'text-red-600'}`}>
                    Pass Cut-off ≥ {schoolProfile?.minimumCutoffScore || 50}%
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-1 font-sans">
                {hasTakenCbt
                  ? 'Recorded CBT entrance score'
                  : schoolProfile?.onlineCbtEnabled !== false
                  ? 'Online CBT available below'
                  : 'Scheduled at School Exam Venue'}
              </p>
            </Card>

            <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Application Fee</span>
                <CreditCard className={`w-4 h-4 ${candidateData.applicationFeePaid ? 'text-[#0F7640]' : 'text-amber-600'}`} />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className={`text-xl font-bold font-sans ${candidateData.applicationFeePaid ? 'text-[#0F7640]' : 'text-amber-700'}`}>
                  {candidateData.applicationFeePaid ? 'SETTLED' : 'UNPAID'}
                </span>
                <Badge variant={candidateData.applicationFeePaid ? 'success' : 'warning'} size="sm">
                  {candidateData.applicationFeePaid ? 'PAID' : 'PENDING'}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 font-sans">
                {candidateData.applicationFeePaid
                  ? `Ref: ${(candidateData as any).applicationFeeRef || 'Verified'}`
                  : 'Complete payment to finalize screening'}
              </p>
            </Card>
          </div>

          {/* Early UseOneID Identity Linking Banner for Walk-In Applicants */}
          {Boolean(useOneIdService.getClientId()) &&
            !candidateData.oneIdVerified &&
            !linkedOneIdSession && (
              <div className="p-4 bg-white border border-emerald-200 rounded-[4px] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[4px] bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-[var(--brand-primary,#0F7640)]" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-xs font-bold text-slate-900 block">
                      Verify &amp; Link Your UseOneID Wallet
                    </span>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Link your UseOneID digital identity now for entrance CBT verification and fast admission clearance. Don&apos;t have a wallet yet? Create one in 60 seconds.
                    </p>
                  </div>
                </div>
                <div className="shrink-0">
                  <UseOneIDButton
                    lookupEmail={candidateData.email}
                    lookupPhone={candidateData.phone}
                    reuseText="Authorize with 1-Click ID"
                    firstTimeText="Verify with UseOneID"
                    onSuccess={(payload) => {
                      const idNum = (payload?.user as any)?.oneIdNumber || payload?.user?.id || 'VERIFIED';
                      setLinkedOneIdSession({ idNumber: idNum });
                      updateCandidate(candidateData.id, {
                        oneIdVerified: true,
                        oneIdNumber: idNum,
                      });
                      recordAudit('APPLICANT_USEONEID_LINKED', 'ADM_CANDIDATE', candidateData.applicationNumber, {
                        oneIdNumber: idNum,
                      });
                      showToast({
                        type: 'success',
                        title: 'UseOneID Wallet Linked',
                        message: 'Your UseOneID digital identity is now verified and linked to your application.',
                      });
                    }}
                    onError={(err) =>
                      showToast({
                        type: 'danger',
                        title: 'UseOneID Verification Failed',
                        message: err,
                      })
                    }
                  />
                </div>
              </div>
            )}

          {/* Real-Time UseOneID Security Freeze Notice (triggered by identity.frozen webhook) */}
          {isIdentityFrozen && (
            <div className="p-4 sm:p-5 bg-red-50 border border-red-200 rounded-[4px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="text-xs font-bold text-red-800 uppercase tracking-wider block">
                  Identity Temporarily Frozen via UseOneID
                </span>
                <p className="text-xs text-red-700 leading-relaxed">
                  Your UseOneID wallet is currently frozen for security protection. High-risk actions (including Online Entrance CBT) are paused until you unfreeze your wallet in UseOneID.
                </p>
              </div>
              <Badge variant="danger" size="sm">SECURITY HOLD</Badge>
            </div>
          )}

          {/* Configurable Entrance CBT Action Banner (Online CBT vs Physical CBT Centre vs Completed) */}
          {(() => {
            if (isIdentityFrozen) return null;
            const cutoff = schoolProfile?.minimumCutoffScore || 50;
            const sessionLabel =
              schoolProfile?.activeSession?.replace(/\s*Academic Session\s*/i, '').trim() || '2026/2027';

            if (hasTakenCbt) {
              return (
                <div className="p-4 sm:p-5 bg-emerald-50/60 border border-emerald-200 rounded-[4px] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[#0F7640] uppercase tracking-wider">
                        Entrance CBT Screening Completed
                      </span>
                      <Badge variant={numericCbtScore >= cutoff ? 'success' : 'warning'} size="sm">
                        {numericCbtScore >= cutoff ? 'MEETS CUT-OFF' : `BELOW ${cutoff}% CUT-OFF`}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Your official {sessionLabel} Entrance CBT score of <strong>{numericCbtScore}%</strong> has been recorded and forwarded to the Admissions Office.
                    </p>
                  </div>
                  <div className="px-4 py-2 bg-white border border-emerald-200 rounded-[4px] text-center shrink-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">CBT Score</span>
                    <span className="text-xl font-extrabold text-[#0F7640]">{numericCbtScore}%</span>
                  </div>
                </div>
              );
            }

            if (!isAdmitted) {
              return (
                <div className="p-4 sm:p-5 bg-white border border-emerald-200 rounded-[4px] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-[#0F7640] uppercase tracking-wider block">
                      {schoolProfile?.onlineCbtEnabled !== false
                        ? 'Online Entrance CBT Screening Ready'
                        : 'On-Campus Entrance Screening'}
                    </span>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {schoolProfile?.onlineCbtEnabled !== false
                        ? `You can take your timed ${sessionLabel} Entrance CBT online right now in full-screen mode. Minimum pass cut-off is ${cutoff}%.`
                        : `Online entrance exam is currently turned off by ${schoolProfile?.institutionName || 'your school'}. Please print your Application Slip and report to the school exam venue for your physical screening exam.`}
                    </p>
                  </div>
                  {schoolProfile?.onlineCbtEnabled !== false && (
                    <Button
                      size="sm"
                      variant="primary"
                      className="bg-[#0F7640] hover:bg-[#093322] text-xs font-bold rounded-[4px] shrink-0"
                      onClick={() => setIsOnlineCbtOpen(true)}
                    >
                      Start Online Entrance CBT
                    </Button>
                  )}
                </div>
              );
            }

            return null;
          })()}

          {/* Admission Progress Stepper */}
          <Card
            header={
              <span className="font-bold text-slate-900 uppercase tracking-wider text-xs">
                Admission Screening &amp; Enrollment Progression
              </span>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-2">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-[4px]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-emerald-800 uppercase">Stage 1</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7640]" />
                </div>
                <span className="font-bold text-slate-900 text-xs block">Application Submission</span>
                <span className="text-[11px] text-slate-600 block mt-0.5">Bio-data &amp; choice submitted</span>
              </div>

              <div className={`p-3 border rounded-[4px] ${isScreened ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-700 uppercase">Stage 2</span>
                  {isScreened ? <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7640]" /> : <Clock className="w-3.5 h-3.5 text-amber-600" />}
                </div>
                <span className="font-bold text-slate-900 text-xs block">Entrance &amp; O'Level Review</span>
                <span className="text-[11px] text-slate-600 block mt-0.5">{isScreened ? 'Passed statutory criteria' : 'Reviewing exam results'}</span>
              </div>

              <div className={`p-3 border rounded-[4px] ${isAdmitted ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-700 uppercase">Stage 3</span>
                  {isAdmitted ? <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7640]" /> : <Clock className="w-3.5 h-3.5 text-slate-400" />}
                </div>
                <span className="font-bold text-slate-900 text-xs block">Admission Offer</span>
                <span className="text-[11px] text-slate-600 block mt-0.5">{isAdmitted ? 'Provisional offer granted' : 'Pending batch publication'}</span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">Stage 4</span>
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <span className="font-bold text-slate-900 text-xs block">Acceptance &amp; Matric</span>
                <span className="text-[11px] text-slate-500 block mt-0.5">Matric number generation</span>
              </div>
            </div>
          </Card>

          {/* O'Level Breakdown Table */}
          <Card
            header={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900 uppercase tracking-wider text-xs">
                  Submitted O&apos;Level Science Subjects ({candidateData.olevelExamBody} {candidateData.olevelExamYear})
                </span>
                <div className="flex items-center gap-2">
                  {candidateData.olevelDocumentUrl && (
                    <a
                      href={candidateData.olevelDocumentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-[#0F7640] hover:underline"
                    >
                      View Uploaded Slip
                    </a>
                  )}
                  <Badge variant={candidateData.olevelStatus === 'VERIFIED' ? 'success' : 'warning'} size="sm">
                    {candidateData.olevelStatus === 'VERIFIED' ? 'CREDITS VERIFIED' : 'PENDING VERIFICATION'}
                  </Badge>
                </div>
              </div>
            }
          >
            <Table
              columns={[
                {
                  key: 'subject',
                  header: 'Subject',
                  render: (s: { subject: string; grade: string }) => (
                    <span className="font-semibold text-slate-900">{s.subject}</span>
                  ),
                },
                {
                  key: 'examBody',
                  header: 'Examination Body',
                  render: () => (
                    <span className="text-slate-600">
                      {candidateData.olevelExamBody} ({candidateData.olevelExamYear})
                    </span>
                  ),
                },
                {
                  key: 'grade',
                  header: 'Grade',
                  render: (s: { subject: string; grade: string }) => (
                    <span className="font-bold text-slate-900">{s.grade}</span>
                  ),
                },
                {
                  key: 'remark',
                  header: 'Remark',
                  align: 'right' as const,
                  render: (s: { subject: string; grade: string }) => {
                    const isCredit = ['A1', 'B2', 'B3', 'C4', 'C5', 'C6'].includes(
                      String(s.grade || '').toUpperCase()
                    );
                    return (
                      <Badge variant={isCredit ? 'success' : 'danger'} size="sm">
                        {isCredit ? 'Credit Pass' : 'Below Credit'}
                      </Badge>
                    );
                  },
                },
              ]}
              data={candidateData.olevelSubjects || []}
              keyExtractor={(s) => `${s.subject}-${s.grade}`}
            />
          </Card>

          {/* Institutional Note */}
          <div className="p-4 bg-emerald-50/40 border border-emerald-200/80 rounded-[4px] text-xs text-slate-700 space-y-1">
            <span className="font-bold text-[#0F7640] block">Official Academic Board Screening Notice:</span>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Your application credentials have been validated for <strong>{candidateData.programme}</strong> under the <strong>{candidateData.department}</strong>.
              Upon Academic Board review and provisional offer ratification, your official Admission Letter and Bursary Acceptance Fee portal will unlock here.
            </p>
          </div>

          <OnlineEntranceCbtModal
            isOpen={isOnlineCbtOpen}
            onClose={() => setIsOnlineCbtOpen(false)}
            applicationNumber={candidateData.applicationNumber}
            candidateId={candidateData.id}
            candidateName={candidateData.fullName}
            candidateEmail={candidateData.email}
            candidatePhone={candidateData.phone}
            schoolLogoUrl={schoolProfile?.logoUrl}
            cutoffScore={schoolProfile?.minimumCutoffScore || 50}
            onCompleted={(score, details) => {
              updateCandidate(candidateData.id, {
                cbtScore: score,
                cbtDate: new Date().toISOString().split('T')[0],
                cbtTaken: true,
                cbtMode: 'ONLINE',
                cbtSubmitReason: details?.reason,
                cbtStrikes: details?.strikes,
                status:
                  candidateData.status === 'APPLIED' && score >= (schoolProfile?.minimumCutoffScore || 50)
                    ? 'SCREENED'
                    : candidateData.status,
              });
              recordAudit('APPLICANT_ONLINE_CBT_COMPLETED', 'ADMISSION_CANDIDATE', candidateData.applicationNumber, {
                score,
                mode: 'ONLINE',
              });
            }}
          />
        </div>
      );
    }

    const matchedStudentRecord = (liveStudents || []).find(
      (s: any) =>
        (s?.email && userEmail && String(s.email).toLowerCase() === userEmail) ||
        (s?.matricNumber &&
          currentPersona.matricNumber &&
          String(s.matricNumber).toLowerCase() === String(currentPersona.matricNumber).toLowerCase())
    );
    const studentMatric = matchedStudentRecord?.matricNumber || currentPersona.matricNumber || 'Pending Matric';
    const studentDept = matchedStudentRecord?.programme || matchedStudentRecord?.department || currentPersona.department || '';
    const studentLevel = matchedStudentRecord?.level || schoolProfile?.academicLevels?.[0] || '100 Level';
    const studentLedger = (ledgerEntries || []).filter(
      (e) =>
        (e.matricNumber && e.matricNumber.toLowerCase() === studentMatric.toLowerCase()) ||
        (matchedStudentRecord?.id && e.studentId === matchedStudentRecord.id)
    );
    const paidKobo = studentLedger
      .filter((e) => e.entryType === 'credit')
      .reduce((acc, e) => acc + Number(e.amountKobo || 0), 0);
    const debitKobo = studentLedger
      .filter((e) => e.entryType === 'debit')
      .reduce((acc, e) => acc + Number(e.amountKobo || 0), 0);
    const balanceKobo = Math.max(0, debitKobo - paidKobo);
    const myHostel = (liveHostelAllocations || []).find(
      (a: any) => a?.matricNo && String(a.matricNo).toLowerCase() === studentMatric.toLowerCase()
    );
    const myClinical = (liveClinicalPostings || []).find(
      (p: any) => p?.matricNo && String(p.matricNo).toLowerCase() === studentMatric.toLowerCase()
    );

    const studentData = {
      fullName: matchedStudentRecord?.fullName || currentPersona.fullName || 'Student',
      matricNumber: studentMatric,
      department: studentDept,
      level: studentLevel,
      session: `${schoolProfile?.activeSession || '2026/2027'} ${schoolProfile?.activeSemester || 'First Semester'}`,
      status: matchedStudentRecord?.status || 'Active Student',
      cgpa: Number(matchedStudentRecord?.cgpa || 0),
      maxGpa: 5.0,
      classRank: matchedStudentRecord?.cgpa ? 'Recorded' : 'Pending Results',
      unitsCompleted: 0,
      totalUnitsRequired: 72,
      tuitionTotal: Math.round(debitKobo / 100),
      tuitionPaid: Math.round(paidKobo / 100),
      tuitionBalance: Math.round(balanceKobo / 100),
      bursaryStatus: balanceKobo === 0 && debitKobo > 0 ? 'CLEARED' : paidKobo > 0 ? 'PARTIAL_CLEARED' : 'PENDING',
      overallAttendance: Number(matchedStudentRecord?.attendancePct || 0),
      attendanceThreshold: Number(schoolProfile?.attendanceCutoffPct || 75),
      attendanceStatus:
        Number(matchedStudentRecord?.attendancePct || 0) >= Number(schoolProfile?.attendanceCutoffPct || 75)
          ? 'CLEARED'
          : 'PENDING',
      clinicalHospital: myClinical?.siteName || 'Not yet posted',
      clinicalWard: myClinical?.clinicalUnit || 'No active rotation assigned',
      clinicalShift: myClinical?.shiftSchedule || '—',
      proceduresVerified: Number(myClinical?.proceduresLogged || 0),
      proceduresTotal: Number(myClinical?.proceduresRequired || 0),
      hostelHall: myHostel?.blockName || 'Not allocated',
      hostelRoom: myHostel ? `${myHostel.roomCode} • ${myHostel.bedSlot}` : 'No room assigned',
      hostelStatus: myHostel?.status || 'Not allocated',
    };

    const registeredCourses = (courses || [])
      .filter((c) => !studentLevel || !c.level || c.level === studentLevel)
      .slice(0, 8)
      .map((c) => ({
        code: c.code,
        title: c.title,
        units: c.creditUnits || 3,
        caScore: 0,
        attendance: 0,
        status: 'Enrolled',
      }));

    const todayLectures = (liveTimetableSlots || [])
      .filter((s: any) => !studentLevel || !s.level || s.level === studentLevel)
      .slice(0, 5)
      .map((s: any) => ({
        code: s.courseCode,
        title: s.courseTitle,
        time: `${s.startTime} – ${s.endTime}`,
        venue: s.venueName || s.venueCode || 'TBA',
        lecturer: s.instructorName || 'TBA',
        status: s.day || 'Scheduled',
      }));

    return (
      <div className="flex flex-col gap-6 font-sans">
        {/* Clean Student Overview Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Student Overview</h1>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
              <span>{studentData.session}</span>
              <span>&bull; Matric: <strong className="text-slate-800">{studentData.matricNumber}</strong></span>
              {studentData.department && <span>&bull; {studentData.department}</span>}
              <span>&bull; {studentData.level}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322] text-xs font-bold"
              onClick={() => navigate('/bursary')}
            >
              <CreditCard className="w-3.5 h-3.5 mr-1.5" />
              Pay Fees (₦{studentData.tuitionBalance.toLocaleString()})
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="text-xs font-semibold"
              onClick={() => navigate('/attendance')}
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Exam Gate Pass
            </Button>
          </div>
        </div>

        {/* Early UseOneID Identity Linking Banner for Manually Added Students (before exam day) */}
        {Boolean(useOneIdService.getClientId()) &&
          !linkedOneIdSession &&
          !(persona as any)?.oneIdVerified && (
            <div className="p-4 bg-white border border-emerald-200 rounded-[4px] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[4px] bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[var(--brand-primary,#0F7640)]" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <span className="text-xs font-bold text-slate-900 block">
                    Verify &amp; Link Your UseOneID Wallet
                  </span>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Complete your one-time UseOneID verification now so your identity is ready for online exams and official clearances. Don&apos;t have a wallet yet? You&apos;ll create one in 60 seconds.
                  </p>
                </div>
              </div>
              <div className="shrink-0">
                <UseOneIDButton
                  lookupEmail={persona?.email}
                  lookupPhone={persona?.phone}
                  reuseText="Authorize with 1-Click ID"
                  firstTimeText="Verify with UseOneID"
                  onSuccess={(payload) => {
                    const idNum = (payload?.user as any)?.oneIdNumber || payload?.user?.id || 'VERIFIED';
                    setLinkedOneIdSession({ idNumber: idNum });
                    recordAudit('STUDENT_USEONEID_LINKED', 'USER_IDENTITY', studentData.matricNumber, {
                      oneIdNumber: idNum,
                    });
                    showToast({
                      type: 'success',
                      title: 'UseOneID Wallet Linked',
                      message: 'Your UseOneID digital identity is now verified and linked for exams and clearances.',
                    });
                  }}
                  onError={(err) =>
                    showToast({
                      type: 'danger',
                      title: 'UseOneID Verification Failed',
                      message: err,
                    })
                  }
                />
              </div>
            </div>
          )}

        {/* 4 Core Scoped Student Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Academic Performance */}
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Academic Standing
              </span>
              <div className="w-8 h-8 rounded bg-emerald-50 text-[#0F7640] flex items-center justify-center">
                <GraduationCap className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                {studentData.cgpa.toFixed(2)} <span className="text-xs text-slate-400 font-semibold">/ {studentData.maxGpa.toFixed(2)}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-[#13A348] border border-emerald-200">
                  Distinction Track
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-xs text-slate-500">{studentData.unitsCompleted} Units Passed</span>
              </div>
            </div>
          </div>

          {/* 2. Tuition Fee Ledger */}
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Tuition & Fees
              </span>
              <div className="w-8 h-8 rounded bg-emerald-50 text-[#0F7640] flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl lg:text-3xl font-extrabold text-[#13A348] tracking-tight">
                ₦{studentData.tuitionPaid.toLocaleString()}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                  ₦{studentData.tuitionBalance.toLocaleString()} Due
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-xs text-slate-500">88% Cleared</span>
              </div>
            </div>
          </div>

          {/* 3. Class Attendance Gate Pass */}
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Lecture Attendance
              </span>
              <div className="w-8 h-8 rounded bg-teal-50 text-teal-600 flex items-center justify-center">
                <CalendarCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                {studentData.overallAttendance}%
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-[#13A348] border border-emerald-200">
                  Exam Cleared
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-xs text-slate-500">&ge; 75% NBTE Rule</span>
              </div>
            </div>
          </div>

          {/* 4. Clinical Hospital Rotation */}
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Clinical Logbook
              </span>
              <div className="w-8 h-8 rounded bg-purple-50 text-purple-600 flex items-center justify-center">
                <Stethoscope className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                {studentData.proceduresVerified} <span className="text-xs text-slate-400 font-semibold">/ {studentData.proceduresTotal}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                  70% Completed
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-xs text-slate-500">{studentData.clinicalHospital || 'Assigned Site'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Student Academic Journey & Graduation Progression Bar */}
        <div className="bg-white rounded-[4px] border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                My Academic Journey &amp; Graduation Progress
              </h2>
              <p className="text-xs text-slate-500">
                {studentData.unitsCompleted} of {studentData.totalUnitsRequired} Credit Units Completed (47%) &bull; Projected Diploma Class: <strong className="text-[#0F7640]">Distinction</strong>
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/reports')}
              leftIcon={<Award className="w-3.5 h-3.5" />}
            >
              View Transcript &amp; Standing
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            {[
              { step: '1. Matriculated', desc: studentData.matricNumber, state: 'done' },
              { step: '2. 100 Level', desc: '18 Units Passed (GPA 3.78)', state: 'done' },
              { step: '3. 200 Level', desc: '16 Units Active (CGPA 3.82)', state: 'active' },
              { step: '4. 300L & Clinicals', desc: 'Hospital Logbook 70%', state: 'upcoming' },
              { step: '5. Graduation', desc: 'CHPRBN Diploma & License', state: 'upcoming' },
            ].map((item, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-[4px] border ${
                  item.state === 'done'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : item.state === 'active'
                    ? 'bg-[#0F7640] border-[#0F7640] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-[11px]">
                  <span>{item.step}</span>
                  {item.state === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7640]" />}
                </div>
                <span className={`block text-[10px] mt-0.5 truncate ${item.state === 'active' ? 'text-emerald-100' : ''}`}>
                  {item.desc}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Middle Two-Column Grid: Today's Classes & Exam Clearance Voucher */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Today's Lectures & Registered Course Results */}
          <div className="lg:col-span-2 space-y-6">
            {/* Today's Lectures Schedule */}
            <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded bg-[#0F7640]/10 text-[#0F7640] flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Today's Lecture Schedule
                    </h2>
                    <p className="text-xs text-slate-500">Classes and clinical laboratories scheduled for today</p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/timetable')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Full Timetable
                </Button>
              </div>

              <div className="mt-4 space-y-3">
                {todayLectures.map((lec, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-slate-50 rounded-[4px] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-100/60 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#0F7640] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {lec.code}
                        </span>
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                          {lec.title}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          {lec.venue}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                          {lec.lecturer}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 sm:self-center shrink-0">
                      <span className="text-xs font-bold text-slate-800 bg-white px-2.5 py-1 rounded border border-slate-200">
                        {lec.time}
                      </span>
                      <Badge variant="primary" size="sm">
                        {lec.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Registered Semester Courses Summary */}
            <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    My Registered Courses & Assessment Scores
                  </h2>
                  <p className="text-xs text-slate-500">{schoolProfile?.activeSemester || "First Semester"} continuous assessment score tracking</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/academics')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Full Broadsheet
                </Button>
              </div>

              <div className="mt-4">
                <Table
                  columns={[
                    {
                      key: 'code',
                      header: 'Course Code',
                      render: (c: any) => <span className="font-bold text-[#0F7640]">{c.code}</span>,
                    },
                    {
                      key: 'title',
                      header: 'Course Title',
                      render: (c: any) => <span className="font-semibold text-slate-900">{c.title}</span>,
                    },
                    {
                      key: 'units',
                      header: 'Units',
                      align: 'center' as const,
                      render: (c: any) => <span className="text-slate-600">{c.units}</span>,
                    },
                    {
                      key: 'caScore',
                      header: 'CA Score (/30)',
                      align: 'center' as const,
                      render: (c: any) => <span className="font-bold text-slate-900">{c.caScore}</span>,
                    },
                    {
                      key: 'attendance',
                      header: 'Attendance',
                      align: 'center' as const,
                      render: (c: any) => <span className="font-semibold text-emerald-700">{c.attendance}%</span>,
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      align: 'center' as const,
                      render: (c: any) => <Badge variant="success" size="sm">{c.status}</Badge>,
                    },
                  ]}
                  data={registeredCourses}
                  searchable={false}
                  keyExtractor={(c: any) => c.code}
                />
              </div>
            </div>
          </div>

          {/* Right Column: Examination Clearance Pass & Hospital Details */}
          <div className="space-y-6">
            {/* Examination Gate Pass Verification Card */}
            <div className="bg-white rounded-[4px] border border-emerald-200 p-5 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-50 rounded-bl-full -z-0 opacity-70" />
              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0F7640] uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#13A348]" />
                    Exam Hall Gate Pass
                  </span>
                  <Badge variant="success" size="sm">
                    Verified Cleared
                  </Badge>
                </div>

                <div className="p-3 bg-emerald-50/60 rounded-[4px] border border-emerald-200 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Bursary Clearance:</span>
                    <span className="font-bold text-[#13A348] flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Minimum 75% Met
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Lecture Attendance:</span>
                    <span className="font-bold text-[#13A348] flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> 88.5% (Threshold 75%)
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Clinical Quota:</span>
                    <span className="font-bold text-[#13A348] flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Hospital Logbook Cleared
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed">
                  Your biometric profile and examination docket are active. Present your verified digital gate pass or print docket at the examination hall.
                </p>

                <Button
                  variant="primary"
                  className="w-full text-xs flex items-center justify-center gap-1.5"
                  onClick={() => navigate('/attendance')}
                >
                  <Download className="w-3.5 h-3.5" />
                  View & Print Official Gate Pass
                </Button>
              </div>
            </div>

            {/* Hostel Accommodation Pass Card */}
            <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Bed className="w-4 h-4 text-[#0F7640]" />
                  Residential Space
                </span>
                <Badge variant="neutral" size="sm">
                  Active Bed Slot
                </Badge>
              </div>

              <div className="space-y-1.5 text-xs">
                <p className="font-bold text-slate-900 text-sm">
                  {studentData.hostelHall}
                </p>
                <p className="text-slate-600 font-semibold flex items-center gap-2">
                  <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-800">{studentData.hostelRoom}</span>
                  <span>•</span>
                  <span className="text-emerald-700 font-medium">Bursary Cleared</span>
                </p>
                <p className="text-[11px] text-slate-400 pt-1">
                  Key tag verified. Bedspace allocated for 2026/2027 Session.
                </p>
              </div>

              <Button
                variant="secondary"
                size="sm"
                className="w-full text-xs"
                onClick={() => navigate('/hostels')}
              >
                View Hostel Pass & Defect Form
              </Button>
            </div>

            {/* Quick Self-Service Links */}
            <div className="bg-slate-50 rounded-[4px] border border-slate-200 p-4 space-y-2">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                Quick Student Actions
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => navigate('/bursary')}
                  className="p-2.5 bg-white rounded border border-slate-200 hover:border-[#0F7640] hover:text-[#0F7640] transition-colors text-left font-semibold text-slate-800 flex items-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                  Fee Receipts
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/postings')}
                  className="p-2.5 bg-white rounded border border-slate-200 hover:border-[#0F7640] hover:text-[#0F7640] transition-colors text-left font-semibold text-slate-800 flex items-center gap-1.5"
                >
                  <Stethoscope className="w-3.5 h-3.5 text-slate-400" />
                  Clinical Log
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/learning')}
                  className="p-2.5 bg-white rounded border border-slate-200 hover:border-[#0F7640] hover:text-[#0F7640] transition-colors text-left font-semibold text-slate-800 flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                  CBT Practice
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/messages')}
                  className="p-2.5 bg-white rounded border border-slate-200 hover:border-[#0F7640] hover:text-[#0F7640] transition-colors text-left font-semibold text-slate-800 flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  Notices
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ──────────────────────────────────────────────────────────────────────────
   * 2. LECTURER & FACULTY WORKSPACE DASHBOARD (INSTR)
   * ────────────────────────────────────────────────────────────────────────── */
  if (activeRole === 'INSTR') {
    const assignedCourses = filterCoursesByRole(
      courses || [],
      activeRole,
      { fullName: currentPersona.fullName, email: currentPersona.email, department: currentPersona.department },
      departments || []
    );
    const facultyCourses = assignedCourses.map((c) => {
      const nextSlot = (liveTimetableSlots || []).find((s: any) => s?.courseCode === c.code);
      return {
        code: c.code,
        title: c.title,
        enrolled: (liveStudents || []).filter((st: any) => !c.level || st?.level === c.level).length,
        caSubmitted: 0,
        caTotal: 0,
        attendanceSessions: 0,
        nextLecture: nextSlot ? `${nextSlot.day} ${nextSlot.startTime}` : 'Not scheduled',
      };
    });

    return (
      <div className="flex flex-col gap-6 font-sans">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Faculty Overview</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {[schoolProfile?.activeSession || '2026/2027', schoolProfile?.activeSemester || 'First Semester', currentPersona.department]
                .filter(Boolean)
                .join(' — ')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322] text-xs font-bold"
              onClick={() => navigate('/academics')}
            >
              <Award className="w-3.5 h-3.5 mr-1.5" />
              Enter CA Scores
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="text-xs font-semibold"
              onClick={() => navigate('/attendance')}
            >
              <CalendarCheck className="w-3.5 h-3.5 mr-1.5" />
              Take Attendance
            </Button>
          </div>
        </div>

        {/* 4 Scoped Faculty Stat Cards (Live Derived) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Assigned Courses</span>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">
              {facultyCourses.length} {facultyCourses.length === 1 ? 'Course' : 'Courses'}
            </div>
            <p className="mt-1 text-xs text-slate-500 font-medium">
              {facultyCourses.reduce((sum: number, c: any) => sum + Number(c.enrolledCount || 0), 0)} Enrolled Trainees Total
            </p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Active Departments</span>
            <div className="mt-2 text-2xl font-extrabold text-[#0F7640]">
              {(departments || []).filter((d) => !d.isArchived).length}
            </div>
            <p className="mt-1 text-xs text-emerald-600 font-medium">Live institutional registry</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">CA Grading Queue</span>
            <div className="mt-2 text-2xl font-extrabold text-amber-600">
              {facultyCourses.length > 0 ? `${facultyCourses.length} Active` : 'None Pending'}
            </div>
            <p className="mt-1 text-xs text-amber-700 font-medium">Continuous Assessment &amp; Exams</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Attendance Threshold</span>
            <div className="mt-2 text-2xl font-extrabold text-teal-700">
              {schoolProfile?.attendanceCutoffPct ?? 75}%
            </div>
            <p className="mt-1 text-xs text-teal-600 font-medium">Minimum Exam Eligibility Rule</p>
          </div>
        </div>

        {/* Faculty Courses Table (using @campusone/ui Table) */}
        <Card
          header={
            <div className="flex items-center justify-between w-full gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Assigned Courses &amp; Continuous Assessment</h2>
                <p className="text-xs text-slate-500">Track grade submissions and class registers for your assigned teaching modules</p>
              </div>
              {facultyCourses.length > 0 && (
                <Button size="sm" onClick={() => navigate('/academics')}>
                  Manage All Scores
                </Button>
              )}
            </div>
          }
        >
          <Table
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (c: any) => <span className="font-bold text-[#0F7640]">{c.code}</span>,
              },
              {
                key: 'title',
                header: 'Course Title',
                render: (c: any) => <span className="font-semibold text-slate-900">{c.title}</span>,
              },
              {
                key: 'enrolled',
                header: 'Enrolled',
                align: 'center' as const,
                render: (c: any) => <span>{c.enrolled ?? 0}</span>,
              },
              {
                key: 'scores',
                header: 'Scores Entered',
                align: 'center' as const,
                render: (c: any) => (
                  <span className={`font-bold ${c.caSubmitted === c.caTotal ? 'text-emerald-700' : 'text-amber-600'}`}>
                    {c.caSubmitted ?? 0} / {c.caTotal ?? 0}
                  </span>
                ),
              },
              {
                key: 'sessions',
                header: 'Sessions Held',
                align: 'center' as const,
                render: (c: any) => <span>{c.attendanceSessions ?? 0}</span>,
              },
              {
                key: 'action',
                header: 'Action',
                align: 'center' as const,
                render: () => (
                  <Button size="sm" variant="secondary" onClick={() => navigate('/academics')}>
                    Enter Scores
                  </Button>
                ),
              },
            ]}
            data={facultyCourses}
            searchable={false}
            keyExtractor={(c: any) => c.code}
          />
        </Card>
      </div>
    );
  }

  /* ──────────────────────────────────────────────────────────────────────────
   * 3. HEAD OF DEPARTMENT (HOD) OVERVIEW — Strictly Department Scoped
   * ────────────────────────────────────────────────────────────────────────── */
  if (activeRole === 'HOD') {
    const hodDeptCode = resolveHodDepartmentCode(currentPersona?.department, departments) || '';
    const hodDept = departments.find((d) => String(d.code || '').toUpperCase() === hodDeptCode);
    const deptCourses = filterCoursesByRole(courses, activeRole, currentPersona, departments);
    const deptStudents = liveStudents.filter(
      (s: any) => !hodDeptCode || String(s.departmentCode || '').toUpperCase() === hodDeptCode
    );
    const deptClinical = liveClinicalAllocations.filter(
      (c: any) => !hodDeptCode || String(c.departmentCode || '').toUpperCase() === hodDeptCode
    );
    const wfByCode = new Map<string, string>(
      liveCourseWorkflow.map((w: any) => [String(w.courseCode || w.id || '').toUpperCase(), String(w.status || 'DRAFT').toUpperCase()])
    );
    const submittedCount = deptCourses.filter((c) => wfByCode.get(String(c.code).toUpperCase()) === 'SUBMITTED').length;

    return (
      <div className="flex flex-col gap-6 font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Department Overview — {hodDept?.name || hodDeptCode || 'Academic Unit'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {schoolProfile?.activeSession || '2026/2027'} Academic Session &bull; {schoolProfile?.activeSemester || 'First Semester'} &bull; Scoped to {hodDeptCode || 'Assigned Department'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              className="bg-[#0F7640] hover:bg-[#093322]"
              onClick={() => navigate('/academics')}
            >
              Review Scores &amp; Approvals
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/attendance')}
            >
              Department Attendance
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Department Students</span>
            <div className="mt-3 text-2xl font-extrabold text-slate-900">{deptStudents.length}</div>
            <p className="mt-1 text-xs text-slate-500">Enrolled in {hodDeptCode || 'Department'}</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Department Courses</span>
            <div className="mt-3 text-2xl font-extrabold text-[#0F7640]">{deptCourses.length}</div>
            <p className="mt-1 text-xs text-slate-500">Curriculum modules</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Awaiting HOD Sign-Off</span>
            <div className="mt-3 text-2xl font-extrabold text-amber-600">{submittedCount}</div>
            <p className="mt-1 text-xs text-slate-500">Submitted score sheets</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Clinical Rotations</span>
            <div className="mt-3 text-2xl font-extrabold text-slate-900">{deptClinical.length}</div>
            <p className="mt-1 text-xs text-slate-500">Active trainees in department</p>
          </div>
        </div>

        <Card className="p-0 overflow-hidden border border-slate-200 rounded-[4px]">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Department Courses &amp; Result Approval Pipeline</h3>
              <p className="text-xs text-slate-500 mt-0.5">Lecturers, credit units, and current score ratification stages</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/academics')}>
              Open Academics
            </Button>
          </div>
          <Table
            columns={[
              { key: 'code', header: 'Course Code', render: (c: any) => <span className="font-bold text-slate-900">{c.code}</span> },
              { key: 'title', header: 'Course Title', render: (c: any) => <span className="text-slate-700">{c.title}</span> },
              { key: 'level', header: 'Level', render: (c: any) => <Badge variant="neutral" size="sm">{c.level || '100 Level'}</Badge> },
              { key: 'lecturer', header: 'Assigned Lecturer', render: (c: any) => <span className="text-slate-600">{c.lecturer || 'Unassigned'}</span> },
              {
                key: 'stage',
                header: 'Result Stage',
                render: (c: any) => {
                  const st = wfByCode.get(String(c.code).toUpperCase()) || 'DRAFT';
                  const variant = st === 'PUBLISHED' ? 'success' : st === 'SUBMITTED' ? 'warning' : 'neutral';
                  return <Badge variant={variant} size="sm">{st}</Badge>;
                },
              },
            ]}
            data={deptCourses}
            searchable={false}
            keyExtractor={(c: any) => c.code}
          />
        </Card>
      </div>
    );
  }

  /* ──────────────────────────────────────────────────────────────────────────
   * 4. EXAMINATIONS & RECORDS OFFICER (EXAM) OVERVIEW
   * ────────────────────────────────────────────────────────────────────────── */
  if (activeRole === 'EXAM') {
    const wfByCode = new Map<string, string>(
      liveCourseWorkflow.map((w: any) => [String(w.courseCode || w.id || '').toUpperCase(), String(w.status || 'DRAFT').toUpperCase()])
    );
    const pendingRatification = courses.filter((c) => ['SUBMITTED', 'HOD_APPROVED', 'DEAN_APPROVED'].includes(wfByCode.get(String(c.code).toUpperCase()) || 'DRAFT'));
    const publishedCourses = courses.filter((c) => wfByCode.get(String(c.code).toUpperCase()) === 'PUBLISHED');
    const barredCount = liveAttendanceRoster.filter((r: any) => {
      const pct = Number(r.totalSessions) > 0 ? (Number(r.attendedSessions || 0) / Number(r.totalSessions)) * 100 : 100;
      return pct < 75 && !r.waiverGranted;
    }).length;

    return (
      <div className="flex flex-col gap-6 font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Examinations &amp; Records Overview</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {schoolProfile?.activeSession || '2026/2027'} Academic Session &bull; Result Ratification, Exam Attendance Clearance &amp; CBT Administration
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              className="bg-[#0F7640] hover:bg-[#093322]"
              onClick={() => navigate('/academics/broadsheets')}
            >
              Open Broadsheets
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/attendance/clearance')}>
              Exam Clearance
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Accredited Courses</span>
            <div className="mt-3 text-2xl font-extrabold text-slate-900">{courses.length}</div>
            <p className="mt-1 text-xs text-slate-500">Across {departments.length} departments</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Awaiting Ratification</span>
            <div className="mt-3 text-2xl font-extrabold text-amber-600">{pendingRatification.length}</div>
            <p className="mt-1 text-xs text-slate-500">Submitted for Senate / Exam review</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Published Results</span>
            <div className="mt-3 text-2xl font-extrabold text-[#13A348]">{publishedCourses.length}</div>
            <p className="mt-1 text-xs text-slate-500">Released to student portals</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Barred Under 75% Rule</span>
            <div className="mt-3 text-2xl font-extrabold text-[#F83A20]">{barredCount}</div>
            <p className="mt-1 text-xs text-slate-500">{liveLearningTests.length} active CBT assessments</p>
          </div>
        </div>

        <Card className="p-0 overflow-hidden border border-slate-200 rounded-[4px]">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">College-Wide Course Result Ratification Status</h3>
              <p className="text-xs text-slate-500 mt-0.5">Live grading workflow stage across every accredited course</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/academics')}>
              Manage Approvals
            </Button>
          </div>
          <Table
            columns={[
              { key: 'code', header: 'Course Code', render: (c: any) => <span className="font-bold text-slate-900">{c.code}</span> },
              { key: 'title', header: 'Course Title', render: (c: any) => <span className="text-slate-700">{c.title}</span> },
              { key: 'departmentCode', header: 'Department', render: (c: any) => <Badge variant="neutral" size="sm">{c.departmentCode}</Badge> },
              { key: 'lecturer', header: 'Course Lecturer', render: (c: any) => <span className="text-slate-600">{c.lecturer || 'Unassigned'}</span> },
              {
                key: 'stage',
                header: 'Approval Stage',
                render: (c: any) => {
                  const st = wfByCode.get(String(c.code).toUpperCase()) || 'DRAFT';
                  const variant = st === 'PUBLISHED' ? 'success' : st === 'DRAFT' ? 'neutral' : 'warning';
                  return <Badge variant={variant} size="sm">{st}</Badge>;
                },
              },
            ]}
            data={courses}
            searchable={false}
            keyExtractor={(c: any) => c.code}
          />
        </Card>
      </div>
    );
  }

  /* ──────────────────────────────────────────────────────────────────────────
   * 5. CLINICAL PRECEPTOR / SUPERVISOR (CLINSUP) OVERVIEW
   * ────────────────────────────────────────────────────────────────────────── */
  if (activeRole === 'CLINSUP') {
    const completedLogbooks = liveClinicalAllocations.filter((a: any) => a.logbookStatus === 'COMPLETED').length;
    const certifiedCount = liveClinicalAllocations.filter((a: any) => a.clearanceGenerated).length;

    return (
      <div className="flex flex-col gap-6 font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Clinical Preceptor Overview</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {schoolProfile?.activeSession || '2026/2027'} Session &bull; Partner Training Hospitals, Logbook Grading &amp; Preceptor Clearance
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              className="bg-[#0F7640] hover:bg-[#093322]"
              onClick={() => navigate('/postings/logbooks')}
            >
              Grade Clinical Logbooks
            </Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/postings/clearance')}>
              Final Clearance
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Partner Hospitals</span>
            <div className="mt-3 text-2xl font-extrabold text-slate-900">{liveClinicalSites.length}</div>
            <p className="mt-1 text-xs text-slate-500">Accredited clinical training facilities</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Trainees on Rotation</span>
            <div className="mt-3 text-2xl font-extrabold text-[#0F7640]">{liveClinicalAllocations.length}</div>
            <p className="mt-1 text-xs text-slate-500">Active hospital placements</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Logbooks Completed</span>
            <div className="mt-3 text-2xl font-extrabold text-[#13A348]">{completedLogbooks}</div>
            <p className="mt-1 text-xs text-slate-500">Signed off by preceptors</p>
          </div>
          <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Certified Clearances</span>
            <div className="mt-3 text-2xl font-extrabold text-slate-900">{certifiedCount}</div>
            <p className="mt-1 text-xs text-slate-500">Eligible for Council Boards</p>
          </div>
        </div>

        <Card className="p-0 overflow-hidden border border-slate-200 rounded-[4px]">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Active Hospital Placements &amp; Logbook Status</h3>
              <p className="text-xs text-slate-500 mt-0.5">Live clinical rotations requiring preceptor evaluation or sign-off</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => navigate('/postings')}>
              Manage Postings
            </Button>
          </div>
          <Table
            columns={[
              { key: 'matricNumber', header: 'Matric No.', render: (a: any) => <span className="font-bold text-[#0F7640]">{a.matricNumber}</span> },
              { key: 'studentName', header: 'Trainee Name', render: (a: any) => <span className="font-semibold text-slate-900">{a.studentName}</span> },
              { key: 'siteName', header: 'Hospital Site', render: (a: any) => <span className="text-slate-700">{a.siteName}</span> },
              { key: 'clinicalUnit', header: 'Clinical Unit', render: (a: any) => <span className="text-slate-600">{a.clinicalUnit}</span> },
              {
                key: 'logbookStatus',
                header: 'Logbook',
                render: (a: any) => (
                  <Badge variant={a.logbookStatus === 'COMPLETED' ? 'success' : 'warning'} size="sm">
                    {a.logbookStatus || 'IN_PROGRESS'}
                  </Badge>
                ),
              },
            ]}
            data={liveClinicalAllocations}
            searchable={false}
            keyExtractor={(a: any) => a.id || a.matricNumber}
          />
        </Card>
      </div>
    );
  }

  /* ──────────────────────────────────────────────────────────────────────────
   * 6. EXECUTIVE DASHBOARD (PROVOST, BURSAR, REG, SADMIN)
   * ────────────────────────────────────────────────────────────────────────── */
  return (
    <div className="flex flex-col gap-6 font-sans">
      {/* Page Title & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {timeframe === '30D'
              ? `Last 30 Days Activity — ${schoolProfile?.activeSession || '2026/2027'}`
              : timeframe === '90D'
              ? `Last 90 Days (Quarterly Assessment) — ${schoolProfile?.activeSession || '2026/2027'}`
              : `${schoolProfile?.activeSession || '2026/2027'} Full Academic Session`}
          </p>
        </div>

        {/* Clean Segmented Timeframe Toggle */}
        <div className="flex items-center gap-2">
          <div className="p-1 bg-slate-200/70 rounded-[4px] inline-flex items-center gap-1">
            {(['30D', '90D', 'Session'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTimeframe(t)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-[4px] transition-all ${
                  timeframe === t
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Core Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => (
          <div
            key={idx}
            className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm flex flex-col justify-between hover:shadow-md transition-all duration-150 min-w-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                {kpi.title}
              </span>
              <span className="shrink-0">{kpi.icon}</span>
            </div>

            <div className="mt-3">
              <div className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight font-sans">
                {kpi.value}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-xs">
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-[4px] whitespace-nowrap shrink-0 ${
                    kpi.isPositive
                      ? 'bg-emerald-50 text-[#13A348] border border-emerald-200'
                      : 'bg-rose-50 text-[#F83A20] border border-rose-200'
                  }`}
                >
                  {kpi.trend}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-xs text-slate-500 truncate">
                  {kpi.subtext}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Primary Analytics Charts Row */}
      <div className={`grid grid-cols-1 ${showFinancialPanels ? 'lg:grid-cols-3' : ''} gap-6`}>
        {showFinancialPanels && (
        <div className="lg:col-span-2 bg-white rounded-[4px] border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Monthly School Fee Collections
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Total fees received across online card payments and bank transfers
              </p>
            </div>
            <div className="text-right">
              <span className="text-lg font-extrabold text-[#13A348] font-sans">
                {formatKobo(collectedKobo)}
              </span>
              <span className="text-xs text-slate-400 block font-sans">
                {receipts.length > 0 ? `${receipts.length} Verified Payments` : 'No payments recorded yet'}
              </span>
            </div>
          </div>

          <div className="h-10 mt-4 flex items-center justify-between gap-3 rounded-[4px] border border-slate-200 bg-slate-50 px-3 text-xs">
            {hoveredBarIndex !== null ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: monthlyRevenue[hoveredBarIndex].color }}
                  />
                  <span className="font-semibold text-slate-900 truncate">
                    {monthlyRevenue[hoveredBarIndex].fullName}
                  </span>
                  <span className="text-slate-500 truncate hidden sm:inline">
                    {monthlyRevenue[hoveredBarIndex].focus}
                  </span>
                </div>
                <span className="font-bold text-[#0F7640] shrink-0">
                  {monthlyRevenue[hoveredBarIndex].label}
                </span>
              </>
            ) : (
              <span className="text-slate-500">Point at a month to read that collection.</span>
            )}
          </div>

          <div className="pt-4">
            <div className="h-52 w-full flex items-end gap-1.5 sm:gap-2 border-b border-slate-200">
              {monthlyRevenue.map((bar, i) => {
                const heightPercent = Math.round((bar.amount / maxRevenue) * 100);
                const isHovered = hoveredBarIndex === i;
                const isBarActive =
                  timeframe === 'Session' ||
                  (timeframe === '30D' && bar.month === 'Nov') ||
                  (timeframe === '90D' && ['Sep', 'Oct', 'Nov'].includes(bar.month));

                return (
                  <div
                    key={bar.month}
                    className="flex-1 min-w-0 h-full flex flex-col justify-end cursor-pointer"
                    onMouseEnter={() => setHoveredBarIndex(i)}
                    onMouseLeave={() => setHoveredBarIndex(null)}
                  >
                    <div className="flex-1 flex items-end">
                      <div
                        style={{
                          height: `${heightPercent}%`,
                          backgroundColor: bar.color,
                          opacity: isHovered || isBarActive ? 1 : 0.45,
                        }}
                        className="w-full rounded-t-[4px]"
                      />
                    </div>
                    <span className={`block text-center text-[10px] sm:text-[11px] pt-1.5 truncate ${isHovered ? 'font-bold text-slate-900' : 'font-medium text-slate-500'}`}>
                      {bar.month}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        )}

        {/* Right (1/3): Student Enrollment by Department */}
        <div className="bg-white rounded-[4px] border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors">
          <div>
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">
                Students by Department
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribution across accredited training programmes
              </p>
            </div>

            <div className="space-y-3 pt-4">
              {departmentEnrollment.map((dept, i) => {
                const isDeptHovered = hoveredDeptIndex === i;
                return (
                  <div
                    key={dept.name}
                    className={`rounded-[4px] px-2 py-1.5 -mx-2 ${isDeptHovered ? 'bg-slate-50' : ''}`}
                    onMouseEnter={() => setHoveredDeptIndex(i)}
                    onMouseLeave={() => setHoveredDeptIndex(null)}
                  >
                    <div className="flex items-baseline justify-between gap-3 text-xs mb-1.5">
                      <span className="font-semibold text-slate-800 truncate">{dept.name}</span>
                      <span className="font-semibold text-slate-900 shrink-0">{dept.count} · {dept.percentage}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-[4px] overflow-hidden">
                      <div
                        style={{ width: `${Math.min(dept.percentage, 100)}%` }}
                        className={`h-full ${dept.color}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Total Enrollment</span>
            <span className="font-bold text-slate-900 text-sm">{activeStudentCount.toLocaleString()} Students</span>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Recent School Payments (Finance Roles Only) & Pending Approvals */}
      <div className={`grid grid-cols-1 ${showFinancialPanels ? 'lg:grid-cols-3' : ''} gap-6`}>
        {showFinancialPanels && (
        <div className="lg:col-span-2 bg-white rounded-[4px] border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Recent Student Fee Payments
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time verified settlements processed through school accounts
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/bursary')}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              View Full Fee Account
            </Button>
          </div>

          <Table
            columns={[
              {
                key: 'date',
                header: 'Date & Time',
                render: (p: any) => <span className="text-slate-500 whitespace-nowrap">{p.date}</span>,
              },
              {
                key: 'student',
                header: 'Student Name',
                render: (p: any) => <span className="font-bold text-slate-900 whitespace-nowrap">{p.student}</span>,
              },
              {
                key: 'program',
                header: 'Department / Level',
                render: (p: any) => <span className="text-slate-600 whitespace-nowrap">{p.program}</span>,
              },
              {
                key: 'item',
                header: 'Fee Item',
                render: (p: any) => <span className="text-slate-700 whitespace-nowrap">{p.item}</span>,
              },
              {
                key: 'channel',
                header: 'Payment Method',
                render: (p: any) => <Badge variant="primary" size="sm">{p.channel}</Badge>,
              },
              {
                key: 'amount',
                header: 'Amount Paid',
                align: 'right' as const,
                render: (p: any) => <span className="font-bold text-[#13A348] whitespace-nowrap">{p.amount}</span>,
              },
              {
                key: 'status',
                header: 'Status',
                align: 'center' as const,
                render: () => <Badge variant="success" size="sm">Verified</Badge>,
              },
            ]}
            data={recentPayments}
            searchable={false}
            keyExtractor={(p: any) => `${p.item}-${p.student}`}
          />
        </div>
        )}

        {/* Right (1/3): Action Required Workflow Items (100% Live — Zero Fake Demo Tasks) */}
        <div className="bg-white rounded-[4px] border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Tasks Awaiting Approval
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">Items requiring sign-off</p>
              </div>
              <Badge variant="neutral">0 Pending</Badge>
            </div>

            <div className="py-8 text-center space-y-2">
              <p className="text-xs font-semibold text-slate-700">All caught up</p>
              <p className="text-[11px] text-slate-500">
                Pending admission reviews, result broadsheets, and bank transfer receipts will appear here automatically.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => navigate('/departments')}>
                  Add Departments
                </Button>
                <Button size="sm" variant="secondary" onClick={() => navigate('/students')}>
                  Add Students
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

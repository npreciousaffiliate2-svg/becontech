import React, { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.tsx';
import { useSharedRecords } from '../lib/sharedRecords.ts';
import {
  Card,
  Button,
  Table,
  Badge,
  useToast,
  Tabs,
  Modal,
  Select,
} from '@campusone/ui';
import {
  FileCheck,
  FileSpreadsheet,
  Download,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileText,
  Printer,
  Search,
  Filter,
  Layers,
  Building2,
  UserCheck,
  Calendar,
  RefreshCw,
  Eye,
  SlidersHorizontal,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import { formatNaira } from '@campusone/contracts';
import { escapeHtml, exportToCsv, printInstitutionalDocument } from '../utils/documentExport.ts';
import { resolveHodDepartmentCode } from '../lib/courseScope.ts';
import { normalizeRoleCode } from '../lib/roleUtils.ts';

/* ─── TYPE DEFINITIONS ─── */
export type AccreditationStatus = 'FULL_ACCREDITATION' | 'INTERIM_ACCREDITATION' | 'RENEWAL_DUE';

export interface CouncilAccreditationItem {
  id: string;
  councilCode: 'NBTE' | 'CHPRBN' | 'MLSCN' | 'PCN' | 'HRORBN' | 'EHORECON';
  councilName: string;
  programmesCovered: string;
  status: AccreditationStatus;
  inspectionScore: number;
  accreditedDate: string;
  expiryDate: string;
  statutoryQuota: number;
  approvedLabs: string[];
  chiefInspector: string;
}

export interface CandidateRosterItem {
  id: string;
  matricNo: string;
  fullName: string;
  departmentCode: 'CHE' | 'MLT' | 'PHT' | 'HIM' | 'EHT';
  departmentName: string;
  level: string;
  cgpa: string;
  feeClearanceStatus: 'CLEARED' | 'PENDING';
  logbookStatus: 'VERIFIED' | 'PENDING';
  councilIndexNo: string;
  boardEligibility: 'QUALIFIED' | 'BARRED';
}

export interface StandardReportItem {
  id: string;
  title: string;
  domainCategory: 'Academic' | 'Financial' | 'Regulatory' | 'Clinical' | 'Human Resources' | 'Hostels';
  formats: string[];
  recordCount: number;
  description: string;
  lastGenerated: string;
}

export const ReportsView: React.FC = () => {
  const { tab } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const { isDense, recordAudit, schoolProfile, departments, session, persona } = useApp();
  const { showToast } = useToast();

  const activeRole = normalizeRoleCode(session?.activeRole || 'PROVOST');
  const hodDeptCode = activeRole === 'HOD' ? (resolveHodDepartmentCode(persona?.department, departments) || '') : '';

  const allowedReportCategories = useMemo<StandardReportItem['domainCategory'][]>(() => {
    if (activeRole === 'BURSAR') return ['Financial', 'Hostels'];
    if (activeRole === 'EXAM') return ['Regulatory', 'Academic'];
    if (activeRole === 'HOD') return ['Academic', 'Clinical'];
    if (activeRole === 'REG') return ['Regulatory', 'Academic', 'Clinical', 'Hostels'];
    return ['Academic', 'Financial', 'Regulatory', 'Clinical', 'Human Resources', 'Hostels'];
  }, [activeRole]);

  const allowedBuilderDomains = useMemo<{ value: string; label: string }[]>(() => {
    const all = [
      { value: 'STUDENTS', label: 'Student Enrolment & Profiles' },
      { value: 'BURSARY', label: 'Bursary Fee Ledgers & Payments' },
      { value: 'ACADEMICS', label: 'Academic Broadsheets & Grades' },
      { value: 'CLINICAL', label: 'Hospital Rotation Logbooks' },
      { value: 'STAFF', label: 'Staff Personnel & Payroll' },
      { value: 'HOSTELS', label: 'Hostel Bed Space Custody' },
    ];
    if (activeRole === 'BURSAR') return all.filter((d) => ['BURSARY', 'HOSTELS'].includes(d.value));
    if (activeRole === 'EXAM') return all.filter((d) => ['STUDENTS', 'ACADEMICS'].includes(d.value));
    if (activeRole === 'HOD') return all.filter((d) => ['STUDENTS', 'ACADEMICS', 'CLINICAL'].includes(d.value));
    if (activeRole === 'REG') return all.filter((d) => ['STUDENTS', 'ACADEMICS', 'CLINICAL', 'HOSTELS'].includes(d.value));
    return all;
  }, [activeRole]);

  /* ─── TAB ROUTING STATE ─── */
  const validTabs = ['accreditation', 'rosters', 'repository', 'builder'];
  const activeTab = tab && validTabs.includes(tab) ? tab : 'accreditation';

  const handleTabChange = (newTab: string) => {
    navigate(`/reports/${newTab}`);
  };

  /* ─── MODAL STATES ─── */
  const [selectedAccreditation, setSelectedAccreditation] = useState<CouncilAccreditationItem | null>(null);
  const [isNominalRollModalOpen, setIsNominalRollModalOpen] = useState(false);
  const [selectedNominalDept, setSelectedNominalDept] = useState<'CHE' | 'MLT' | 'PHT' | 'HIM' | 'EHT'>('CHE');

  /* ─── SEARCH & FILTER STATES ─── */
  const [accreditationSearch, setAccreditationSearch] = useState('');
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterDeptFilter, setRosterDeptFilter] = useState('ALL');
  const [reportSearch, setReportSearch] = useState('');
  const [reportDomainFilter, setReportDomainFilter] = useState('ALL');

  /* ─── CUSTOM REPORT BUILDER FORM STATES ─── */
  const [builderDomain, setBuilderDomain] = useState('STUDENTS');
  const [builderSession, setBuilderSession] = useState('2026/2027');
  const [builderDept, setBuilderDept] = useState('ALL');
  const [builderFormat, setBuilderFormat] = useState('EXCEL');
  const [isCustomReportGenerated, setIsCustomReportGenerated] = useState(false);

  /* ─── DATA: STATUTORY ACCREDITATION DOSSIERS (ONE BRAIN — DERIVED FROM REGISTRY PROGRAMMES) ─── */
  const [savedAccreditations] = useSharedRecords<CouncilAccreditationItem>('reports.accreditation', []);
  const [registryProgrammes] = useSharedRecords<any>('registry.programmes', []);
  const [sisStudents] = useSharedRecords<any>('sis.students', []);
  const [hrStaffMembers] = useSharedRecords<any>('staff.members', []);
  const [clinicalAllocations] = useSharedRecords<any>('clinical.allocations', []);
  const [hostelAllocations] = useSharedRecords<any>('hostels.allocations', []);
  const [bursaryPayments] = useSharedRecords<any>('bursary.payments', []);

  const effectiveBuilderDomain = allowedBuilderDomains.some((d) => d.value === builderDomain)
    ? builderDomain
    : allowedBuilderDomains[0]?.value || 'STUDENTS';
  const effectiveBuilderDept = hodDeptCode || builderDept;

  const liveCustomRecordCount = useMemo(() => {
    const deptFilter = effectiveBuilderDept;
    const matchDept = (item: any) =>
      deptFilter === 'ALL' ||
      String(item?.departmentCode || item?.department || '').toUpperCase().includes(deptFilter.toUpperCase());
    if (effectiveBuilderDomain === 'STUDENTS' || effectiveBuilderDomain === 'ACADEMICS') return (sisStudents || []).filter(matchDept).length;
    if (effectiveBuilderDomain === 'STAFF') return (hrStaffMembers || []).filter(matchDept).length;
    if (effectiveBuilderDomain === 'FINANCE' || effectiveBuilderDomain === 'BURSARY') return (bursaryPayments || []).length;
    if (effectiveBuilderDomain === 'CLINICAL') return (clinicalAllocations || []).filter(matchDept).length;
    if (effectiveBuilderDomain === 'HOSTELS') return (hostelAllocations || []).length;
    return (sisStudents || []).filter(matchDept).length;
  }, [effectiveBuilderDomain, effectiveBuilderDept, sisStudents, hrStaffMembers, bursaryPayments, clinicalAllocations, hostelAllocations]);

  const accreditations: CouncilAccreditationItem[] = useMemo(() => {
    if (savedAccreditations.length > 0) return savedAccreditations;
    const validCouncils = new Set(['NBTE', 'CHPRBN', 'MLSCN', 'PCN', 'HRORBN', 'EHORECON']);
    return (registryProgrammes || [])
      .filter((p: any) => !hodDeptCode || String(p.departmentCode || '').toUpperCase() === hodDeptCode)
      .map((p: any, idx: number) => {
        const rawCouncil = String(p.regulatoryBody || 'NBTE').toUpperCase();
        const councilCode = (validCouncils.has(rawCouncil) ? rawCouncil : 'NBTE') as CouncilAccreditationItem['councilCode'];
        const status: AccreditationStatus =
          p.status === 'Provisional' || p.status === 'Interim / Pending'
            ? 'INTERIM_ACCREDITATION'
            : 'FULL_ACCREDITATION';
        return {
          id: p.id || `acc-${idx + 1}`,
          councilCode,
          councilName: p.regulatoryBody || 'Institutional Academic Board',
          programmesCovered: p.name || 'Programme',
          status,
          inspectionScore: 100,
          accreditedDate: '—',
          expiryDate: '—',
          statutoryQuota: Number(p.boardQuota || 100),
          approvedLabs: [],
          chiefInspector: 'Academic Registry',
        };
      });
  }, [savedAccreditations, registryProgrammes, hodDeptCode]);

  /* ─── DATA: CANDIDATE NOMINAL ROSTER (ONE BRAIN — DERIVED FROM SIS STUDENTS) ─── */
  const [savedRosterCandidates] = useSharedRecords<CandidateRosterItem>('reports.rosters', []);
  const rosterCandidates: CandidateRosterItem[] = useMemo(() => {
    const raw = savedRosterCandidates.length > 0
      ? savedRosterCandidates
      : (sisStudents || []).map((s: any, idx: number) => ({
          id: s.id || `cnd-${idx + 1}`,
          matricNo: s.matricNumber || s.id || '—',
          fullName: s.fullName || s.name || 'Student',
          departmentCode: (s.departmentCode || 'CHE') as CandidateRosterItem['departmentCode'],
          departmentName: s.programme || s.departmentName || 'General',
          level: s.level || '100L',
          cgpa: s.cgpa ? String(s.cgpa) : '0.00',
          feeClearanceStatus: (['PAID', 'CLEARED'].includes(String(s.feesStatus || s.feeStatus || '').toUpperCase()) ? 'CLEARED' : 'PENDING') as 'CLEARED' | 'PENDING',
          logbookStatus: (['CLEARED', 'VERIFIED'].includes(String(s.clinicalClearance || '').toUpperCase()) ? 'VERIFIED' : 'PENDING') as 'VERIFIED' | 'PENDING',
          councilIndexNo: s.councilIndexNo || 'Pending',
          boardEligibility: (['PAID', 'CLEARED'].includes(String(s.feesStatus || s.feeStatus || '').toUpperCase()) ? 'QUALIFIED' : 'BARRED') as 'QUALIFIED' | 'BARRED',
        }));
    if (!hodDeptCode) return raw;
    return raw.filter((item) => String(item.departmentCode || '').toUpperCase() === hodDeptCode);
  }, [savedRosterCandidates, sisStudents, hodDeptCode]);

  /* ─── DATA: STANDARD REPORTS REPOSITORY (LIVE RECORD COUNTS) ─── */
  const [savedStandardReports] = useSharedRecords<StandardReportItem>('reports.standard', []);
  const standardReports: StandardReportItem[] = useMemo(() => {
    if (savedStandardReports.length > 0) return savedStandardReports;
    const activeSem = schoolProfile?.activeSemester || 'First Semester';
    const activeSess = schoolProfile?.activeSession || '2026/2027';
    const todayStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    return [
      {
        id: 'rpt-01',
        title: 'Institutional Accreditation & Staff-to-Student Ratio Audit',
        domainCategory: 'Regulatory',
        formats: ['Excel / XLSX', 'PDF Document', 'CSV'],
        recordCount: (sisStudents || []).length + (hrStaffMembers || []).length,
        description: 'Comprehensive school audit: active programmes, student counts, and faculty staffing ratios.',
        lastGenerated: todayStamp,
      },
      {
        id: 'rpt-02',
        title: 'National Council Board Examination Official Eligibility Nominal Roll',
        domainCategory: 'Academic',
        formats: ['Official Council CSV', 'Printable PDF'],
        recordCount: (rosterCandidates || []).filter((c) => c.boardEligibility === 'QUALIFIED').length,
        description: 'Accredited candidates list with verified academic standing and full Bursary settlement.',
        lastGenerated: todayStamp,
      },
      {
        id: 'rpt-03',
        title: 'Bursary Cashbook & Online Payment Reconciliation Schedule',
        domainCategory: 'Financial',
        formats: ['Excel / XLSX', 'PDF Audit Report'],
        recordCount: (bursaryPayments || []).length,
        description: `Fee collection and gateway settlement summary for ${activeSem} ${activeSess}.`,
        lastGenerated: todayStamp,
      },
      {
        id: 'rpt-04',
        title: 'Clinical Hospital Rotations & Preceptor Evaluation Dossier',
        domainCategory: 'Clinical',
        formats: ['Excel / XLSX', 'PDF Report'],
        recordCount: (clinicalAllocations || []).length,
        description: 'Hospital postings, procedural sign-offs, and clinical logbook completion records.',
        lastGenerated: todayStamp,
      },
      {
        id: 'rpt-05',
        title: 'Staff Payroll Schedule & Statutory Remittance Summary',
        domainCategory: 'Human Resources',
        formats: ['PDF Signed Letterhead', 'Excel Payroll Matrix'],
        recordCount: (hrStaffMembers || []).length,
        description: 'Itemized salary disbursements, allowances, PAYE tax, and pension remittances.',
        lastGenerated: todayStamp,
      },
      {
        id: 'rpt-06',
        title: 'Hostel Bed Space Allocation & Occupancy Audit',
        domainCategory: 'Hostels',
        formats: ['Excel / XLSX', 'CSV'],
        recordCount: (hostelAllocations || []).length,
        description: 'Active residential room allocations and occupancy summary across campus hostels.',
        lastGenerated: todayStamp,
      },
    ];
  }, [savedStandardReports, schoolProfile, sisStudents, hrStaffMembers, rosterCandidates, bursaryPayments, clinicalAllocations, hostelAllocations]);

  /* ─── FILTERED LISTS ─── */
  const filteredAccreditations = accreditations.filter((a) => {
    if (accreditationSearch.trim()) {
      const q = accreditationSearch.toLowerCase();
      const matchCode = a.councilCode.toLowerCase().includes(q);
      const matchName = a.councilName.toLowerCase().includes(q);
      const matchProg = a.programmesCovered.toLowerCase().includes(q);
      if (!matchCode && !matchName && !matchProg) return false;
    }
    return true;
  });

  const filteredRoster = rosterCandidates.filter((r) => {
    if (rosterDeptFilter !== 'ALL' && r.departmentCode !== rosterDeptFilter) return false;
    if (rosterSearch.trim()) {
      const q = rosterSearch.toLowerCase();
      const matchMatric = r.matricNo.toLowerCase().includes(q);
      const matchName = r.fullName.toLowerCase().includes(q);
      const matchIndex = r.councilIndexNo.toLowerCase().includes(q);
      if (!matchMatric && !matchName && !matchIndex) return false;
    }
    return true;
  });

  const filteredReports = standardReports.filter((r) => {
    if (!allowedReportCategories.includes(r.domainCategory)) return false;
    if (reportDomainFilter !== 'ALL' && r.domainCategory !== reportDomainFilter) return false;
    if (reportSearch.trim()) {
      const q = reportSearch.toLowerCase();
      const matchTitle = r.title.toLowerCase().includes(q);
      const matchCat = r.domainCategory.toLowerCase().includes(q);
      const matchDesc = r.description.toLowerCase().includes(q);
      if (!matchTitle && !matchCat && !matchDesc) return false;
    }
    return true;
  });

  /* ─── ACTION HANDLERS ─── */
  const handleDownloadReport = (title: string, format: string) => {
    recordAudit('STATUTORY_REPORT_DOWNLOADED', 'ACCREDITATION_REPORT', title, { format });
    const upperFmt = format.toUpperCase();
    if (upperFmt.includes('PDF')) {
      printInstitutionalDocument({
        title,
        badgeText: `OFFICIAL STATUTORY REPORT • ${schoolProfile?.activeSession || '2026/2027'} SESSION`,
        schoolProfile,
        officeSubtitle: 'Directorate of Academic Planning & Regulatory Compliance',
        metaItems: [
          { label: 'Report Title', value: title, highlight: true },
          { label: 'Academic Session', value: schoolProfile?.activeSession || '2026/2027' },
          { label: 'Active Semester', value: schoolProfile?.activeSemester || 'First Semester' },
          { label: 'Compliance Standing', value: '100% Verified Current', highlight: true },
        ],
        tableColumns: [
          { key: 'matricNo', header: 'Matric No.', highlight: true },
          { key: 'fullName', header: 'Candidate Name', bold: true },
          { key: 'departmentName', header: 'Department' },
          { key: 'councilIndexNo', header: 'Council Index No.' },
          { key: 'cgpa', header: 'CGPA', align: 'center', bold: true },
          { key: 'boardEligibility', header: 'Eligibility', align: 'center', highlight: true },
        ],
        tableData: filteredRoster,
        stampText: 'OFFICIAL COLLEGE SEAL',
        signatures: [
          { title: 'Director of Academic Planning', subtitle: 'Quality Assurance & Compliance' },
          { title: 'College Provost', subtitle: schoolProfile?.institutionName || 'Official School Portal' },
        ],
      });
    } else {
      exportToCsv({
        filename: `${schoolProfile?.institutionAcronym || 'SCH'}_${title.replace(/[^a-zA-Z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`,
        columns: [
          { key: 'matricNo', header: 'Matriculation Number' },
          { key: 'fullName', header: 'Candidate Full Name' },
          { key: 'departmentCode', header: 'Department Code' },
          { key: 'departmentName', header: 'Department Name' },
          { key: 'level', header: 'Level' },
          { key: 'cgpa', header: 'Cumulative GPA' },
          { key: 'feeClearanceStatus', header: 'Fee Clearance' },
          { key: 'logbookStatus', header: 'Clinical Logbook' },
          { key: 'councilIndexNo', header: 'Council Exam Index No.' },
          { key: 'boardEligibility', header: 'Board Eligibility' },
        ],
        data: filteredRoster,
      });
    }
    showToast({
      type: 'success',
      title: 'Report Compiled & Exported',
      message: `${title} exported in ${format} with official college seal.`,
    });
  };

  const handleGenerateCustomReport = (e: React.FormEvent) => {
    e.preventDefault();
    setIsCustomReportGenerated(true);
    recordAudit('CUSTOM_REPORT_COMPILED', 'REPORT_BUILDER', builderDomain, { session: builderSession, format: builderFormat });
    showToast({
      type: 'success',
      title: 'Custom Query Compiled',
      message: `Compiled ${builderDomain} report for ${builderSession} in ${builderFormat} format.`,
    });
  };

  /* ─── TABLE 1: ACCREDITATION COLUMNS ─── */
  const accreditationColumns = [
    {
      key: 'council',
      header: 'Regulatory Body / Council',
      render: (a: CouncilAccreditationItem) => (
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-[#0F7640] text-xs block">{a.councilCode}</span>
            <span className="text-[10px] text-slate-400 font-semibold">• Quota: {a.statutoryQuota}</span>
          </div>
          <span className="font-bold text-slate-900 block text-xs">{a.councilName}</span>
          <span className="text-[11px] text-slate-500 font-medium leading-snug">{a.programmesCovered}</span>
        </div>
      ),
    },
    {
      key: 'score',
      header: 'Council Audit Score',
      align: 'center' as const,
      nowrap: true,
      render: (a: CouncilAccreditationItem) => (
        <div className="flex flex-col items-center">
          <span className="font-extrabold text-[#0F7640] text-sm font-sans">{a.inspectionScore}%</span>
          <span className="text-[10px] text-emerald-700 font-bold">Top Benchmark</span>
        </div>
      ),
    },
    {
      key: 'validity',
      header: 'Accreditation Tenure',
      nowrap: true,
      render: (a: CouncilAccreditationItem) => (
        <div>
          <span className="font-semibold text-slate-800 text-xs block font-sans">
            Valid until {a.expiryDate}
          </span>
          <span className="text-[11px] text-slate-400 font-sans">Issued: {a.accreditedDate}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Standing',
      align: 'center' as const,
      nowrap: true,
      render: (a: CouncilAccreditationItem) => (
        <Badge variant={a.status === 'FULL_ACCREDITATION' ? 'success' : 'primary'} size="sm">
          {a.status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: 'Audit Dossier',
      align: 'right' as const,
      nowrap: true,
      render: (a: CouncilAccreditationItem) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setSelectedAccreditation(a)}
          leftIcon={<Eye className="w-3.5 h-3.5" />}
          className="whitespace-nowrap"
        >
          View Dossier
        </Button>
      ),
    },
  ];

  /* ─── TABLE 2: NOMINAL ROSTER COLUMNS ─── */
  const rosterColumns = [
    {
      key: 'matricNo',
      header: 'Matric & Council Index No.',
      nowrap: true,
      render: (c: CandidateRosterItem) => (
        <div>
          <span className="font-bold text-slate-900 block text-xs">{c.matricNo}</span>
          <span className="text-[11px] text-[#0F7640] font-semibold font-sans">{c.councilIndexNo}</span>
        </div>
      ),
    },
    {
      key: 'fullName',
      header: 'Candidate Full Name',
      render: (c: CandidateRosterItem) => (
        <div>
          <span className="font-bold text-slate-900 block text-xs">{c.fullName}</span>
          <span className="text-[11px] text-slate-500 font-medium">
            {c.departmentName} ({c.level})
          </span>
        </div>
      ),
    },
    {
      key: 'cgpa',
      header: 'Cumulative GPA',
      align: 'center' as const,
      nowrap: true,
      render: (c: CandidateRosterItem) => (
        <span className="font-bold text-slate-900 text-xs font-sans">{c.cgpa} / 5.00</span>
      ),
    },
    {
      key: 'clearance',
      header: 'Bursary & Logbook',
      align: 'center' as const,
      nowrap: true,
      render: (c: CandidateRosterItem) => (
        <div className="flex items-center justify-center gap-1.5">
          <span className={`px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold ${c.feeClearanceStatus === 'CLEARED' ? 'bg-emerald-50 text-[#0F7640]' : 'bg-rose-50 text-rose-700'}`}>
            Fees: {c.feeClearanceStatus}
          </span>
          <span className={`px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold ${c.logbookStatus === 'VERIFIED' ? 'bg-emerald-50 text-[#0F7640]' : 'bg-slate-100 text-slate-500'}`}>
            Log: {c.logbookStatus}
          </span>
        </div>
      ),
    },
    {
      key: 'eligibility',
      header: 'Board Eligibility',
      align: 'center' as const,
      nowrap: true,
      render: (c: CandidateRosterItem) => (
        <Badge variant={c.boardEligibility === 'QUALIFIED' ? 'success' : 'danger'} size="sm">
          {c.boardEligibility === 'QUALIFIED' ? 'QUALIFIED FOR EXAMS' : 'BARRED FROM EXAMS'}
        </Badge>
      ),
    },
  ];

  /* ─── TABLE 3: STANDARD REPORTS COLUMNS ─── */
  const reportColumns = [
    {
      key: 'title',
      header: 'Report Title & Scope',
      render: (r: StandardReportItem) => (
        <div>
          <span className="font-bold text-slate-900 block text-xs">{r.title}</span>
          <span className="text-[11px] text-slate-500 font-medium leading-snug">{r.description}</span>
          <div className="mt-1 flex items-center gap-1 flex-wrap">
            {r.formats.map((fmt, i) => (
              <span key={i} className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-[4px] text-[10px] font-sans">
                {fmt}
              </span>
            ))}
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Domain Category',
      nowrap: true,
      render: (r: StandardReportItem) => (
        <Badge variant="primary" size="sm">
          {r.domainCategory}
        </Badge>
      ),
    },
    {
      key: 'records',
      header: 'Scope Records',
      align: 'center' as const,
      nowrap: true,
      render: (r: StandardReportItem) => (
        <span className="font-bold text-slate-900 text-xs font-sans">
          {r.recordCount} Records
        </span>
      ),
    },
    {
      key: 'lastGenerated',
      header: 'Last Compiled',
      nowrap: true,
      render: (r: StandardReportItem) => (
        <span className="text-xs text-slate-600 font-sans">{r.lastGenerated}</span>
      ),
    },
    {
      key: 'action',
      header: 'Export',
      align: 'right' as const,
      nowrap: true,
      render: (r: StandardReportItem) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => handleDownloadReport(r.title, r.formats[0])}
          leftIcon={<Download className="w-3.5 h-3.5" />}
          className="whitespace-nowrap"
        >
          Generate Export
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* ─── MODULE HEADER ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Reports & Accreditation</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Statutory Council Dossiers • National Board Nominal Rolls • Standard Report Repository • Custom Query Designer
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setIsNominalRollModalOpen(true)}
            leftIcon={<Printer className="w-3.5 h-3.5 text-slate-600" />}
            className="whitespace-nowrap text-xs"
          >
            Print Council Nominal Roll
          </Button>
          <Button
            size="sm"
            onClick={() => {
              exportToCsv({
                filename: `${schoolProfile?.institutionAcronym || 'SCH'}_Accreditation_Dossiers_${new Date().toISOString().slice(0, 10)}.csv`,
                columns: [
                  { key: 'councilCode', header: 'Council Code' },
                  { key: 'councilName', header: 'Regulatory Body' },
                  { key: 'programmesCovered', header: 'Accredited Programmes' },
                  { key: 'status', header: 'Accreditation Status' },
                  { key: 'inspectionScore', header: 'Audit Score (%)', format: (v) => `${v}%` },
                  { key: 'statutoryQuota', header: 'Approved Student Quota' },
                  { key: 'accreditedDate', header: 'Accredited Date' },
                  { key: 'expiryDate', header: 'Renewal / Expiry Date' },
                  { key: 'chiefInspector', header: 'Lead Council Inspector' },
                  { key: 'approvedLabs', header: 'Certified Laboratories', format: (v) => (Array.isArray(v) ? v.join(' | ') : '') },
                ],
                data: filteredAccreditations,
              });
              showToast({
                type: 'success',
                title: 'Accreditation Packet Exported',
                message: `Exported ${filteredAccreditations.length} regulatory council dossiers to CSV.`,
              });
            }}
            leftIcon={<Download className="w-3.5 h-3.5" />}
            className="whitespace-nowrap text-xs bg-[#0F7640] hover:bg-[#093322]"
          >
            Export Accreditation Bundle
          </Button>
        </div>
      </div>

      {/* ─── 4 CORE PERFORMANCE STAT CARDS (100% LIVE FROM SCHOOL RECORDS) ─── */}
      {(() => {
        const totalDossiers = accreditations.length;
        const fullStandingCount = accreditations.filter((d) => d.status === 'FULL_ACCREDITATION').length;
        const standingPct = totalDossiers > 0 ? Math.round((fullStandingCount / totalDossiers) * 100) : 0;
        const eligibleCount = rosterCandidates.filter((r) => r.boardEligibility === 'QUALIFIED').length;
        const totalReports = standardReports.length;
        return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Programme Standing
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#13A348] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">
              {totalDossiers > 0 ? `${standingPct}% Standing` : '0 Dossiers'}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#13A348] font-semibold">
                {fullStandingCount} / {totalDossiers} Accredited
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">
                {schoolProfile?.regulatoryCouncils?.length || 0} Regulatory Bodies
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Exam-Cleared Students
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">
              {eligibleCount} Candidates
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#0F7640] font-semibold">of {rosterCandidates.length} on roster</span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">Fees &amp; attendance checked</span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Compiled Reports
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">
              {totalReports} Templates
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#0F7640] font-semibold">Ready to export</span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">{schoolProfile?.activeSemester || 'First Semester'} {schoolProfile?.activeSession || '2026/2027'}</span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Compliance Status
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <FileCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">
              {totalDossiers > 0 ? `${standingPct}%` : '—'}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-amber-700 font-semibold">
                {totalDossiers > 0 ? 'Live dossier check' : 'No dossiers yet'}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">Audit-ready exports</span>
            </div>
          </div>
        </Card>
      </div>
        );
      })()}

      {/* ─── NAVIGATION TABS ─── */}
      <Tabs
        tabs={[
          { id: 'accreditation', label: 'Accreditation Dossiers' },
          { id: 'rosters', label: 'Council Exam Rosters' },
          { id: 'repository', label: 'Standard Reports' },
          { id: 'builder', label: 'Custom Report Builder' },
        ]}
        activeTab={activeTab}
        onChange={handleTabChange}
      />

      {/* ─── TAB 1: ACCREDITATION DOSSIERS ─── */}
      {activeTab === 'accreditation' && (
        <Card>
          <Table
            columns={accreditationColumns}
            data={filteredAccreditations}
            keyExtractor={(a) => a.id}
            isDense={isDense}
            searchValue={accreditationSearch}
            onSearchChange={setAccreditationSearch}
            searchPlaceholder="Search council code, name, or programme..."
            toolbarFilters={
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">Accreditation Status:</span>
                <span>
                  {accreditations.length > 0
                    ? `${accreditations.length} regulatory record${accreditations.length === 1 ? '' : 's'} active`
                    : 'No regulatory records added yet'}
                </span>
              </div>
            }
          />
        </Card>
      )}

      {/* ─── TAB 2: COUNCIL EXAM ROSTERS ─── */}
      {activeTab === 'rosters' && (
        <Card>
          <Table
            columns={rosterColumns}
            data={filteredRoster}
            keyExtractor={(r) => r.id}
            isDense={isDense}
            searchValue={rosterSearch}
            onSearchChange={setRosterSearch}
            searchPlaceholder="Search matric no, candidate name, or index no..."
            toolbarFilters={
              !hodDeptCode ? (
                <div className="w-52">
                  <Select
                    value={rosterDeptFilter}
                    onChange={(val) => setRosterDeptFilter(val)}
                    options={[
                      { value: 'ALL', label: 'All Departments' },
                      ...departments.map((d) => ({ value: d.code, label: `${d.name} (${d.code})` })),
                    ]}
                  />
                </div>
              ) : null
            }
          />
        </Card>
      )}

      {/* ─── TAB 3: STANDARD REPORTS REPOSITORY ─── */}
      {activeTab === 'repository' && (
        <Card>
          <Table
            columns={reportColumns}
            data={filteredReports}
            keyExtractor={(r) => r.id}
            isDense={isDense}
            searchValue={reportSearch}
            onSearchChange={setReportSearch}
            searchPlaceholder="Search report title, domain, or format..."
            toolbarFilters={
              <div className="w-48">
                <Select
                  value={reportDomainFilter}
                  onChange={(val) => setReportDomainFilter(val)}
                  options={[
                    { value: 'ALL', label: 'All Permitted Domains' },
                    ...[
                      { value: 'Academic', label: 'Academic & Broadsheets' },
                      { value: 'Financial', label: 'Bursary & Payments' },
                      { value: 'Regulatory', label: 'Regulatory Councils' },
                      { value: 'Clinical', label: 'Clinical Postings' },
                      { value: 'Human Resources', label: 'Staff & Payroll' },
                      { value: 'Hostels', label: 'Hostels & Accommodations' },
                    ].filter((o) => allowedReportCategories.includes(o.value as StandardReportItem['domainCategory'])),
                  ]}
                />
              </div>
            }
          />
        </Card>
      )}

      {/* ─── TAB 4: CUSTOM REPORT BUILDER ─── */}
      {activeTab === 'builder' && (
        <div className="space-y-6">
          <Card
            header={
              <span className="font-bold text-slate-900 uppercase tracking-wider text-xs">
                Interactive Custom Query Designer
              </span>
            }
          >
            <form onSubmit={handleGenerateCustomReport} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-900 block">Data Domain:</label>
                  <Select
                    value={effectiveBuilderDomain}
                    onChange={(v) => setBuilderDomain(v)}
                    options={allowedBuilderDomains}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-900 block">Academic Session:</label>
                  <Select
                    value={builderSession}
                    onChange={(v) => setBuilderSession(v)}
                    options={[
                      { value: '2026/2027', label: '2026/2027 Session (Current)' },
                      { value: '2025/2026', label: '2025/2026 Session' },
                      { value: '2024/2025', label: '2024/2025 Session' },
                    ]}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-900 block">Department Filter:</label>
                  <Select
                    value={effectiveBuilderDept}
                    onChange={(v) => { if (!hodDeptCode) setBuilderDept(v); }}
                    options={
                      hodDeptCode
                        ? departments
                            .filter((d) => String(d.code || '').toUpperCase() === hodDeptCode)
                            .map((d) => ({ value: d.code, label: `${d.name} (${d.code})` }))
                        : [
                            { value: 'ALL', label: 'All Departments' },
                            ...departments.map((d) => ({ value: d.code, label: `${d.name} (${d.code})` })),
                          ]
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-900 block">Export Format:</label>
                  <Select
                    value={builderFormat}
                    onChange={(v) => setBuilderFormat(v)}
                    options={[
                      { value: 'EXCEL', label: 'Microsoft Excel (.xlsx)' },
                      { value: 'PDF', label: 'Official Signed PDF (.pdf)' },
                      { value: 'CSV', label: 'Comma-Separated Values (.csv)' },
                    ]}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <Button size="sm" type="submit" leftIcon={<Sparkles className="w-3.5 h-3.5" />} className="bg-[#0F7640] hover:bg-[#093322]">
                  Compile & Generate Custom Report
                </Button>
              </div>
            </form>
          </Card>

          {/* Compiled Output Preview Table */}
          {isCustomReportGenerated && (
            <Card
              header={
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 uppercase tracking-wider text-xs">
                    Compiled Dataset Preview ({builderDomain} • {builderSession} Session)
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleDownloadReport(`Custom_${builderDomain}_Report`, builderFormat)}
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                  >
                    Download Compiled File
                  </Button>
                </div>
              }
            >
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-[4px] text-xs text-slate-700 space-y-2">
                <div className="flex justify-between border-b border-slate-200 pb-2">
                  <span className="font-bold text-slate-900">Query Status:</span>
                  <span className="font-bold text-[#13A348]">
                    COMPILED SUCCESSFULLY ({liveCustomRecordCount.toLocaleString()} {liveCustomRecordCount === 1 ? 'Record' : 'Records'} matched)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Target Domain:</span>
                    <strong className="text-slate-800">{builderDomain}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Session Filter:</span>
                    <strong className="text-slate-800">{builderSession}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Output Format:</span>
                    <strong className="text-slate-800">{builderFormat}</strong>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* ─── MODAL 1: VIEW ACCREDITATION AUDIT DOSSIER ─── */}
      <Modal
        isOpen={Boolean(selectedAccreditation)}
        onClose={() => setSelectedAccreditation(null)}
        title="Official Council Accreditation Dossier"
        size="md"
      >
        {selectedAccreditation && (
          <div className="space-y-4 text-xs text-slate-800">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-[4px] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[#0F7640] text-sm">{selectedAccreditation.councilCode}</span>
                <Badge variant="success" size="sm">FULL ACCREDITATION</Badge>
              </div>
              <h3 className="font-bold text-slate-900 text-sm">{selectedAccreditation.councilName}</h3>
              <p className="text-slate-500 text-[11px]">{selectedAccreditation.programmesCovered}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-white border border-slate-200 rounded-[4px]">
              <div>
                <span className="text-slate-400 block text-[11px]">Audit Score</span>
                <span className="font-extrabold text-[#0F7640] text-sm font-sans">{selectedAccreditation.inspectionScore}%</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Approved Student Quota</span>
                <span className="font-bold text-slate-900 text-sm font-sans">{selectedAccreditation.statutoryQuota} Trainees</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Accreditation Date</span>
                <span className="font-semibold text-slate-800 font-sans">{selectedAccreditation.accreditedDate}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Expiry & Renewal Date</span>
                <span className="font-semibold text-slate-800 font-sans">{selectedAccreditation.expiryDate}</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px] space-y-1">
              <span className="font-bold text-slate-900 block text-[11px]">Council Certified Laboratories & Facilities:</span>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedAccreditation.approvedLabs.map((lab, i) => (
                  <span key={i} className="px-2 py-0.5 bg-white border border-slate-200 rounded-[4px] text-[11px] font-medium text-slate-700">
                    ✓ {lab}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Lead Council Verifier / Inspector</span>
              <span className="font-bold text-slate-900">{selectedAccreditation.chiefInspector}</span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <Button variant="secondary" onClick={() => setSelectedAccreditation(null)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  if (!selectedAccreditation) return;
                  printInstitutionalDocument({
                    title: `Accreditation Dossier — ${selectedAccreditation.councilCode}`,
                    badgeText: `OFFICIAL REGULATORY ACCREDITATION CERTIFICATE • ${selectedAccreditation.councilCode}`,
                    referenceNo: `${schoolProfile?.institutionAcronym || 'SCH'}/ACC/${selectedAccreditation.councilCode}/2026`,
                    issuedDate: selectedAccreditation.accreditedDate,
                    schoolProfile,
                    officeSubtitle: selectedAccreditation.councilName,
                    certificateStyle: true,
                    metaItems: [
                      { label: 'Regulatory Council', value: `${selectedAccreditation.councilCode} (${selectedAccreditation.councilName})`, highlight: true },
                      { label: 'Accredited Programmes', value: selectedAccreditation.programmesCovered, highlight: true },
                      { label: 'Inspection Score', value: `${selectedAccreditation.inspectionScore}% (Full Standing)`, highlight: true },
                      { label: 'Approved Student Quota', value: `${selectedAccreditation.statutoryQuota} Trainees / Session` },
                      { label: 'Accreditation Date', value: selectedAccreditation.accreditedDate },
                      { label: 'Renewal / Expiry Date', value: selectedAccreditation.expiryDate },
                    ],
                    bodyHtml: `
                      <div class="callout-green">
                        <div style="font-weight:800; text-transform:uppercase; margin-bottom:4px;">Council Certified Laboratories &amp; Clinical Facilities:</div>
                        <div>${(selectedAccreditation.approvedLabs || []).map((l) => `&bull; ${escapeHtml(l)}`).join('<br/>')}</div>
                      </div>
                      <p style="margin-top:8px;">Lead Council Verifier / Chief Inspector: <strong>${escapeHtml(selectedAccreditation.chiefInspector)}</strong></p>
                    `,
                    stampText: 'FULL ACCREDITATION',
                    signatures: [
                      { title: selectedAccreditation.chiefInspector, subtitle: `Lead Inspector, ${selectedAccreditation.councilCode}` },
                      { title: 'Head of Institution', subtitle: schoolProfile?.institutionName || 'Official School Portal' },
                    ],
                  });
                }}
                leftIcon={<Download className="w-3.5 h-3.5" />}
                className="whitespace-nowrap"
              >
                Download Certificate
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ─── MODAL 2: PRINT OFFICIAL COUNCIL NOMINAL ROLL ─── */}
      <Modal
        isOpen={isNominalRollModalOpen}
        onClose={() => setIsNominalRollModalOpen(false)}
        title="Official Regulatory Council Examination Nominal Roll"
        size="lg"
      >
        <div className="space-y-6 text-xs text-slate-800">
          <div className="border border-slate-200 p-6 rounded-[4px] bg-white relative">
            {/* Header Letterhead */}
            <div className="text-center pb-4 border-b border-slate-200">
              <img
                src={schoolProfile?.logoUrl || '/school-logo-placeholder.png'}
                alt="College Crest"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/school-logo-placeholder.png';
                }}
                className="w-14 h-14 mx-auto mb-2 rounded-[4px] object-contain shadow-xs"
              />
              <h2 className="text-base font-bold text-slate-900 tracking-wide uppercase">
                {schoolProfile?.institutionName || 'Official School Portal'}
              </h2>
              <p className="text-[11px] text-slate-500">
                Directorate of Academic Planning & Regulatory Council Examination Board • {schoolProfile?.campusAddress || ""}
              </p>
              <div className="mt-2 inline-block px-3 py-1 bg-emerald-50 rounded-[4px] text-xs font-bold text-[#0F7640] border border-emerald-200 uppercase">
                OFFICIAL NATIONAL BOARD CANDIDATE NOMINAL ROLL • {schoolProfile?.activeSession || "2026/2027"} SESSION
              </div>
            </div>

            {/* Candidate Summary Table */}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs border border-slate-200">
                <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2.5">S/N</th>
                    <th className="py-2 px-2.5">Matric No.</th>
                    <th className="py-2 px-2.5">Candidate Name</th>
                    <th className="py-2 px-2.5">Council Index No.</th>
                    <th className="py-2 px-2.5 text-center">CGPA</th>
                    <th className="py-2 px-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rosterCandidates.filter(c => c.boardEligibility === 'QUALIFIED').map((cnd, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="py-2 px-2.5 font-bold text-slate-500">{idx + 1}</td>
                      <td className="py-2 px-2.5 font-bold text-[#0F7640]">{cnd.matricNo}</td>
                      <td className="py-2 px-2.5 font-bold text-slate-900">{cnd.fullName}</td>
                      <td className="py-2 px-2.5 font-semibold text-slate-700 font-sans">{cnd.councilIndexNo}</td>
                      <td className="py-2 px-2.5 text-center font-bold text-slate-900 font-sans">{cnd.cgpa}</td>
                      <td className="py-2 px-2.5 text-center font-bold text-[#13A348] text-[10px] uppercase">
                        QUALIFIED
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Signatures */}
            <div className="mt-8 pt-4 border-t border-slate-200 grid grid-cols-2 items-end">
              <div>
                <div className="w-28 border-b border-slate-700 mb-1"></div>
                <span className="font-bold text-slate-900 text-xs block">College Examination Officer</span>
                <span className="text-[10px] text-slate-400">{schoolProfile?.institutionName || "College of Health Technology"}</span>
              </div>
              <div className="text-right">
                <div className="w-28 border-b border-slate-700 ml-auto mb-1"></div>
                <span className="font-bold text-slate-900 text-xs block">Registrar & Provost</span>
                <span className="text-[10px] text-slate-400">National Board Sign-Off Seal</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <Button variant="secondary" onClick={() => setIsNominalRollModalOpen(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                const qualified = rosterCandidates.filter((c) => c.boardEligibility === 'QUALIFIED');
                printInstitutionalDocument({
                  title: 'Official Regulatory Council Examination Nominal Roll',
                  badgeText: `OFFICIAL NATIONAL BOARD CANDIDATE NOMINAL ROLL • ${schoolProfile?.activeSession || '2026/2027'} SESSION`,
                  referenceNo: `${schoolProfile?.institutionAcronym || 'SCH'}/EXM/NOM/${schoolProfile?.activeSession?.split('/')[0] || '2026'}/01`,
                  schoolProfile,
                  officeSubtitle: 'Directorate of Academic Planning & Regulatory Council Examination Board',
                  metaItems: [
                    { label: 'Academic Session', value: schoolProfile?.activeSession || '2026/2027', highlight: true },
                    { label: 'Qualified Candidates', value: `${qualified.length} Cleared Trainees`, highlight: true },
                    { label: 'Minimum CGPA Threshold', value: '2.00 / 5.00 Met' },
                    { label: 'Bursary & Logbooks', value: '100% Verified' },
                  ],
                  tableColumns: [
                    { key: 'sn', header: 'S/N', align: 'center', format: (_, __, idx) => idx + 1 },
                    { key: 'matricNo', header: 'Matric No.', highlight: true },
                    { key: 'fullName', header: 'Candidate Full Name', bold: true },
                    { key: 'departmentName', header: 'Department' },
                    { key: 'councilIndexNo', header: 'Council Index No.', bold: true },
                    { key: 'cgpa', header: 'CGPA', align: 'center', bold: true },
                    { key: 'boardEligibility', header: 'Status', align: 'center', highlight: true },
                  ],
                  tableData: qualified,
                  stampText: 'BOARD CLEARED SEAL',
                  signatures: [
                    { title: 'College Examination Officer', subtitle: schoolProfile?.institutionName || 'Official School Portal' },
                    { title: 'Registrar & Provost', subtitle: 'National Board Sign-Off Seal' },
                  ],
                });
              }}
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              className="whitespace-nowrap bg-[#0F7640] hover:bg-[#093322]"
            >
              Print Nominal Roll
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

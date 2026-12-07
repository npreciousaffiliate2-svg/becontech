import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.tsx';
import { useSharedRecords } from '../lib/sharedRecords.ts';
import { buildDocumentVerifyUrl } from '../lib/qrCode.ts';
import {
  Card,
  Button,
  Table,
  Badge,
  Modal,
  Input,
  Select,
  useToast,
  Tabs,
} from '@campusone/ui';
import {
  CheckCircle2,
  Lock,
  Printer,
  Download,
  Search,
  Plus,
  FileText,
  Award,
  GraduationCap,
  Calendar,
  Layers,
  BookOpen,
} from 'lucide-react';
import {
  computeSemesterGpa,
  computeCourseResult,
  DEFAULT_GRADING_SCALE,
} from '@campusone/contracts';
import { exportToCsv, printInstitutionalDocument, requestDocumentDigitalSeal } from '../utils/documentExport.ts';
import { PersonAvatar, pluralize } from '../components/common/PersonAvatar.tsx';

interface StudentScoreRecord {
  id?: string;
  courseCode?: string;
  matricNumber: string;
  studentName: string;
  caScore: number;
  examScore: number;
}

type ScoreWorkflowStatus = 'DRAFT' | 'SUBMITTED' | 'HOD_APPROVED' | 'DEAN_APPROVED' | 'PUBLISHED';

interface CourseWorkflowRecord {
  id: string;
  courseCode: string;
  status: ScoreWorkflowStatus;
  updatedBy: string;
  updatedAt: string;
}

/** Roles allowed to move a course's results out of each stage (strict separation of duties). */
const WORKFLOW_ADVANCE_ROLES: Record<Exclude<ScoreWorkflowStatus, 'PUBLISHED'>, string[]> = {
  DRAFT: ['INSTR', 'HOD', 'SADMIN', 'EXAM', 'REG', 'PROVOST'],
  SUBMITTED: ['HOD', 'SADMIN'],
  HOD_APPROVED: ['PROVOST', 'SADMIN'],
  DEAN_APPROVED: ['EXAM', 'SADMIN'],
};

const WORKFLOW_ACTION_LABEL: Record<Exclude<ScoreWorkflowStatus, 'PUBLISHED'>, string> = {
  DRAFT: 'Submit to HOD',
  SUBMITTED: 'Approve as HOD',
  HOD_APPROVED: 'Approve as Dean',
  DEAN_APPROVED: 'Publish to Portals',
};

const WORKFLOW_WAITING_LABEL: Record<Exclude<ScoreWorkflowStatus, 'PUBLISHED'>, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Awaiting HOD approval',
  HOD_APPROVED: 'Awaiting Dean sign-off',
  DEAN_APPROVED: 'Awaiting Exams Office publication',
};

const levelDigits = (lvl?: string): string => String(lvl || '').match(/\d{3}/)?.[0] || String(lvl || '').match(/\d/)?.[0] || '';

interface BroadsheetRow {
  matricNumber: string;
  studentName: string;
  courseScores: Record<string, { total: number; grade: string; points: number }>;
  totalUnits: number;
  totalPoints: number;
  gpa: number;
  cgpa: number;
  standing: 'PASS' | 'DEAN_LIST' | 'PROBATION';
}

interface CurriculumCourse {
  code: string;
  title: string;
  departmentCode: string;
  departmentName: string;
  level: string;
  semester: string;
  creditUnits: number;
  theoryHours: number;
  practicalHours: number;
  lecturer: string;
}

export const AcademicsView: React.FC = () => {
  const { session, persona, recordAudit, isDense, courses, addCourse, updateCourse, deleteCourse, departments, schoolProfile } = useApp();
  const { showToast } = useToast();
  const { tab: routeTab } = useParams();
  const navigate = useNavigate();

  // Role Scope Enforcer:
  // - Students & Sponsors view personal broadsheet & transcripts only
  // - Lecturers (INSTR) ONLY access Score Entry for their assigned courses (cannot view/alter other courses, broadsheets, transcripts, or curriculum)
  // - HODs (HOD) are scoped strictly to their own department
  const isStudent = session.activeRole === 'STU' || session.activeRole === 'SPON';
  const isLecturer = session.activeRole === 'INSTR';
  const isHod = session.activeRole === 'HOD';
  const canManageCurriculum = ['SADMIN', 'PROVOST', 'REG', 'HOD'].includes(String(session.activeRole || ''));
  const hodDeptCode = useMemo(() => {
    if (!isHod) return '';
    const myDept = String(persona?.department || '').trim().toLowerCase();
    if (!myDept) return '';
    const matched = (departments || []).find(
      (d) =>
        d.code.toLowerCase() === myDept ||
        d.name.toLowerCase() === myDept ||
        d.name.toLowerCase().includes(myDept) ||
        myDept.includes(d.name.toLowerCase())
    );
    return matched ? matched.code : String(persona?.department || '').trim().toUpperCase();
  }, [isHod, persona?.department, departments]);
  const isApplicant = isStudent && persona.scopeBadge === 'Admission Applicant';

  // Industry-standard page routing with strict role defaults
  const activeTab = isStudent
    ? routeTab === 'transcript'
      ? 'transcript'
      : 'broadsheet'
    : isLecturer
    ? 'scores'
    : routeTab || 'scores';

  const handleTabChange = (id: string) => {
    if (isLecturer && id !== 'scores') return;
    if (id === 'scores') {
      navigate('/academics');
    } else {
      navigate(`/academics/${id}`);
    }
  };

  // Strict course scoping by role
  const scopedCourses = useMemo(() => {
    const all = courses || [];
    if (isLecturer) {
      const myName = String(session.fullName || persona?.fullName || '').trim().toLowerCase();
      const myEmail = String(session.email || persona?.email || '').trim().toLowerCase();
      return all.filter((c) => {
        const lec = String(c.lecturer || '').trim().toLowerCase();
        if (!lec || lec === 'tbd') return false;
        return (myName && (lec === myName || lec.includes(myName) || myName.includes(lec))) || (myEmail && lec === myEmail);
      });
    }
    if (isHod) {
      const myDept = String(persona?.department || '').trim().toLowerCase();
      if (!myDept) return all;
      const matchedDept = (departments || []).find(
        (d) =>
          d.code.toLowerCase() === myDept ||
          d.name.toLowerCase().includes(myDept) ||
          myDept.includes(d.name.toLowerCase())
      );
      if (matchedDept) {
        return all.filter((c) => c.departmentCode === matchedDept.code);
      }
    }
    return all;
  }, [courses, departments, isLecturer, isHod, session.fullName, session.email, persona]);

  // Score Entry Grid State (100% Live — Synced from Registry Courses & SIS Students)
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState('ALL');
  // Approval stage is stored PER COURSE and persisted per school (never shared across courses or schools)
  const [workflowRecords, setWorkflowRecords] = useSharedRecords<CourseWorkflowRecord>('academics.workflow', []);
  const workflowStatus: ScoreWorkflowStatus =
    (workflowRecords || []).find((w) => w.courseCode === selectedCourse)?.status || 'DRAFT';
  const publishedCourseCodes = useMemo(
    () => new Set((workflowRecords || []).filter((w) => w.status === 'PUBLISHED').map((w) => w.courseCode)),
    [workflowRecords]
  );
  const canAdvanceWorkflow =
    workflowStatus !== 'PUBLISHED' &&
    WORKFLOW_ADVANCE_ROLES[workflowStatus].includes(String(session.activeRole));
  const canReturnToLecturer = workflowStatus === 'SUBMITTED' && ['HOD', 'SADMIN'].includes(String(session.activeRole));
  // Lecturers edit only while the sheet is a draft; after submission only the Exams Office / admin can amend
  const canEditScores =
    !isStudent &&
    workflowStatus !== 'PUBLISHED' &&
    (workflowStatus === 'DRAFT'
      ? ['INSTR', 'HOD', 'SADMIN', 'EXAM', 'REG', 'PROVOST'].includes(String(session.activeRole))
      : ['SADMIN', 'EXAM'].includes(String(session.activeRole)));

  useEffect(() => {
    if (scopedCourses.length === 0) {
      if (selectedCourse) setSelectedCourse('');
      return;
    }
    if (!selectedCourse || !scopedCourses.some((c) => c.code === selectedCourse)) {
      setSelectedCourse(scopedCourses[0].code);
    }
  }, [scopedCourses, selectedCourse]);

  // One Brain: Enrolled students from SIS & active teaching staff from Staff & HR
  const [sisStudents] = useSharedRecords<any>('sis.students', []);
  const [hrStaffMembers] = useSharedRecords<any>('staff.members', []);
  const [savedScores, setSavedScores] = useSharedRecords<StudentScoreRecord>('academics.scores', []);

  const formatContactDuration = (hours: number) => {
    const num = Number(hours || 0);
    if (!num || num <= 0) return '0m';
    const totalMins = Math.round(num * 60);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  };

  const lecturerOptions = useMemo(() => {
    const names = new Set<string>();
    (hrStaffMembers || [])
      .filter((s: any) => s && s.employmentStatus !== 'EXITED' && s.employmentType !== 'ADMINISTRATIVE')
      .forEach((s: any) => {
        if (s.fullName) names.add(String(s.fullName).trim());
      });
    (courses || []).forEach((c) => {
      if (c.lecturer && c.lecturer !== 'TBD') names.add(String(c.lecturer).trim());
    });
    return Array.from(names).map((name) => ({ value: name, label: name }));
  }, [hrStaffMembers, courses]);

  const scores: StudentScoreRecord[] = useMemo(() => {
    if (isStudent) return [];
    if (scopedCourses.length === 0 || !selectedCourse) return [];
    const activeCourseObj = scopedCourses.find((c) => c.code === selectedCourse);
    if (!activeCourseObj) return [];

    // A course sheet lists ONLY students of that course's department and level (never the whole school)
    const courseDept = String(activeCourseObj.departmentCode || '').trim().toUpperCase();
    const courseDeptName = String((activeCourseObj as any).departmentName || '').trim().toLowerCase();
    const courseLevel = levelDigits(activeCourseObj.level);
    const deptFilter = !isLecturer && selectedDeptFilter !== 'ALL' ? selectedDeptFilter.toUpperCase() : '';

    const courseScores = new Map<string, StudentScoreRecord>();
    (savedScores || []).forEach((s) => {
      if (s?.matricNumber && s.courseCode === selectedCourse) {
        courseScores.set(s.matricNumber.trim().toLowerCase(), s);
      }
    });

    const rows: StudentScoreRecord[] = [];
    (sisStudents || []).forEach((st: any) => {
      const matric = st.matricNumber || st.id;
      if (!matric) return;
      const stDept = String(st.departmentCode || '').trim().toUpperCase();
      const stDeptName = String(st.department || st.departmentName || '').trim().toLowerCase();
      const deptMatches =
        !courseDept ||
        stDept === courseDept ||
        (courseDeptName && stDeptName === courseDeptName);
      if (!deptMatches) return;
      if (deptFilter && stDept !== deptFilter) return;
      const stLevel = levelDigits(st.level);
      if (courseLevel && stLevel && courseLevel !== stLevel) return;
      const status = String(st.status || 'ACTIVE').toUpperCase();
      if (status === 'WITHDRAWN' || status === 'EXITED') return;
      const existing = courseScores.get(String(matric).trim().toLowerCase());
      rows.push(
        existing || {
          id: `${selectedCourse}::${matric}`,
          courseCode: selectedCourse,
          matricNumber: matric,
          studentName: st.fullName || st.name || 'Student',
          caScore: 0,
          examScore: 0,
        }
      );
    });
    return rows;
  }, [sisStudents, savedScores, isStudent, isLecturer, scopedCourses, selectedCourse, selectedDeptFilter]);

  // Broadsheet State
  const [broadsheetDept, setBroadsheetDept] = useState('ALL');
  const [broadsheetLevel, setBroadsheetLevel] = useState('100 Level');
  const [broadsheetSemester, setBroadsheetSemester] = useState('First Semester');
  const [isBroadsheetRatified, setIsBroadsheetRatified] = useState(true);

  // Broadsheet Data: built from ALL saved scores grouped by student and course (units come from the school's own curriculum).
  // Students only ever see results of courses that have been formally PUBLISHED.
  const broadsheetData: BroadsheetRow[] = useMemo(() => {
    const unitsByCourse = new Map<string, number>();
    (courses || []).forEach((c) => unitsByCourse.set(c.code, Number(c.creditUnits) || 3));
    const byStudent = new Map<string, BroadsheetRow>();
    (savedScores || []).forEach((s) => {
      if (!s?.matricNumber || !s.courseCode) return;
      if (isStudent && !publishedCourseCodes.has(s.courseCode)) return;
      const total = Number(s.caScore || 0) + Number(s.examScore || 0);
      const grade = total >= 70 ? 'A' : total >= 60 ? 'B' : total >= 50 ? 'C' : total >= 45 ? 'D' : 'F';
      const gp = grade === 'A' ? 5 : grade === 'B' ? 4 : grade === 'C' ? 3 : grade === 'D' ? 2 : 0;
      const units = unitsByCourse.get(s.courseCode) || 3;
      const key = s.matricNumber.trim().toLowerCase();
      const row: BroadsheetRow =
        byStudent.get(key) ||
        {
          matricNumber: s.matricNumber,
          studentName: s.studentName,
          courseScores: {},
          totalUnits: 0,
          totalPoints: 0,
          gpa: 0,
          cgpa: 0,
          standing: 'PASS',
        };
      row.courseScores[s.courseCode] = { total, grade, points: gp * units };
      row.totalUnits += units;
      row.totalPoints += gp * units;
      byStudent.set(key, row);
    });
    return Array.from(byStudent.values()).map((row) => {
      const gpa = row.totalUnits > 0 ? row.totalPoints / row.totalUnits : 0;
      return {
        ...row,
        gpa,
        cgpa: gpa,
        standing: gpa >= 4 ? 'DEAN_LIST' : gpa >= 2 ? 'PASS' : 'PROBATION',
      } as BroadsheetRow;
    });
  }, [savedScores, courses, isStudent, publishedCourseCodes]);

  // Transcript State
  const [transcriptMatric, setTranscriptMatric] = useState('');
  const [selectedTranscript, setSelectedTranscript] = useState<boolean>(false);

  // Curriculum State (Role-scoped: HOD sees only own department courses)
  const curriculumCourses: CurriculumCourse[] = scopedCourses as CurriculumCourse[];

  // Modal State for New Course
  const [isNewCourseOpen, setIsNewCourseOpen] = useState(false);
  const [newCourseForm, setNewCourseForm] = useState({
    code: '',
    title: '',
    departmentCode: departments[0]?.code || '',
    level: '100 Level',
    semester: 'First Semester',
    creditUnits: '3',
    theoryHours: '2',
    practicalHours: '3',
    lecturer: '',
  });

  // Edit & Delete Course States
  const [editingCourse, setEditingCourse] = useState<CurriculumCourse | null>(null);
  const [isEditCourseOpen, setIsEditCourseOpen] = useState(false);
  const [deletingCourse, setDeletingCourse] = useState<CurriculumCourse | null>(null);
  const [isDeleteCourseOpen, setIsDeleteCourseOpen] = useState(false);

  const handleSaveEditCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse) return;

    if (updateCourse) {
      updateCourse(editingCourse.code, {
        title: editingCourse.title,
        creditUnits: editingCourse.creditUnits,
        level: editingCourse.level,
        semester: editingCourse.semester,
        lecturer: editingCourse.lecturer,
        theoryHours: editingCourse.theoryHours,
        practicalHours: editingCourse.practicalHours,
      });
    }

    recordAudit('COURSE_UPDATED', 'CURRICULUM_COURSE', editingCourse.code, {
      title: editingCourse.title,
      level: editingCourse.level,
    });

    setIsEditCourseOpen(false);
    setEditingCourse(null);
    showToast({
      type: 'success',
      title: 'Course Updated',
      message: `${editingCourse.code} curriculum details updated successfully.`,
    });
  };

  const handleConfirmDeleteCourse = () => {
    if (!deletingCourse) return;

    if (deleteCourse) {
      deleteCourse(deletingCourse.code);
    }

    recordAudit('COURSE_DELETED', 'CURRICULUM_COURSE', deletingCourse.code, {
      title: deletingCourse.title,
    });

    setIsDeleteCourseOpen(false);
    setDeletingCourse(null);
    showToast({
      type: 'success',
      title: 'Course Removed',
      message: `${deletingCourse.code} removed from the active curriculum.`,
    });
  };

  // Handle Score Input (keyed by student AND course; blocked unless this role may edit at the current approval stage)
  const handleScoreChange = (index: number, field: 'caScore' | 'examScore', val: string) => {
    if (!canEditScores) {
      showToast({
        type: 'danger',
        title: 'Score Sheet Locked',
        message:
          workflowStatus === 'DRAFT'
            ? 'Your role cannot edit this score sheet.'
            : 'This sheet has been submitted for approval. Only the Exams Office can amend it now.',
      });
      return;
    }
    const targetRow = scores[index];
    if (!targetRow || !selectedCourse) return;
    const num = Math.min(field === 'caScore' ? 30 : 70, Math.max(0, parseFloat(val) || 0));
    const updatedRow: StudentScoreRecord = {
      ...targetRow,
      id: `${selectedCourse}::${targetRow.matricNumber}`,
      courseCode: selectedCourse,
      [field]: num,
    };
    setSavedScores((prev) => {
      const idx = prev.findIndex(
        (s) =>
          s.courseCode === selectedCourse &&
          s.matricNumber.trim().toLowerCase() === updatedRow.matricNumber.trim().toLowerCase()
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updatedRow;
        return copy;
      }
      return [...prev, updatedRow];
    });
  };

  const setCourseWorkflow = (next: ScoreWorkflowStatus) => {
    setWorkflowRecords((prev) => {
      const record: CourseWorkflowRecord = {
        id: `wf-${selectedCourse}`,
        courseCode: selectedCourse,
        status: next,
        updatedBy: String(session.email || session.fullName || session.activeRole),
        updatedAt: new Date().toISOString(),
      };
      const idx = prev.findIndex((w) => w.courseCode === selectedCourse);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = record;
        return copy;
      }
      return [...prev, record];
    });
  };

  // Handle Advance Approval Workflow (each stage can only be completed by the role that owns it)
  const handleAdvanceApproval = () => {
    if (!selectedCourse || !canAdvanceWorkflow) return;
    if (workflowStatus === 'DRAFT') {
      setCourseWorkflow('SUBMITTED');
      recordAudit('COURSE_SCORES_SUBMITTED', 'EXM_SCORES', selectedCourse);
      showToast({
        type: 'success',
        title: 'Submitted to HOD',
        message: `${selectedCourse} scores are now locked for editing and awaiting HOD approval.`,
      });
    } else if (workflowStatus === 'SUBMITTED') {
      setCourseWorkflow('HOD_APPROVED');
      recordAudit('COURSE_SCORES_HOD_APPROVED', 'EXM_SCORES', selectedCourse);
      showToast({
        type: 'success',
        title: 'HOD Approval Completed',
        message: `${selectedCourse} scores verified and passed to the Dean for sign-off.`,
      });
    } else if (workflowStatus === 'HOD_APPROVED') {
      setCourseWorkflow('DEAN_APPROVED');
      recordAudit('COURSE_SCORES_DEAN_APPROVED', 'EXM_SCORES', selectedCourse);
      showToast({
        type: 'success',
        title: 'Dean Sign-Off Completed',
        message: `${selectedCourse} scores confirmed. Transferred to the Exams Office for publication.`,
      });
    } else if (workflowStatus === 'DEAN_APPROVED') {
      setCourseWorkflow('PUBLISHED');
      recordAudit('RESULT_PUBLISHED', 'EXM_SCORES', selectedCourse);
      showToast({
        type: 'success',
        title: 'Scores Published',
        message: `${selectedCourse} scores released to the student portal and broadsheets.`,
      });
    }
  };

  const handleReturnToLecturer = () => {
    if (!selectedCourse || !canReturnToLecturer) return;
    setCourseWorkflow('DRAFT');
    recordAudit('COURSE_SCORES_RETURNED_TO_LECTURER', 'EXM_SCORES', selectedCourse);
    showToast({
      type: 'info',
      title: 'Returned to Lecturer',
      message: `${selectedCourse} scores were returned to the lecturer for correction.`,
    });
  };

  // Handle Add Course Submit
  const handleAddCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseForm.code || !newCourseForm.title) {
      showToast({
        type: 'danger',
        title: 'Missing Fields',
        message: 'Please provide course code and course title.',
      });
      return;
    }

    const matchedDept = (departments || []).find((d) => d.code === newCourseForm.departmentCode);
    const deptName = matchedDept ? matchedDept.name : 'Health Sciences';

    const createdCourse: CurriculumCourse = {
      code: newCourseForm.code.toUpperCase(),
      title: newCourseForm.title,
      departmentCode: newCourseForm.departmentCode,
      departmentName: deptName,
      level: newCourseForm.level,
      semester: newCourseForm.semester,
      creditUnits: parseInt(newCourseForm.creditUnits) || 3,
      theoryHours: parseFloat(newCourseForm.theoryHours) || 0,
      practicalHours: parseFloat(newCourseForm.practicalHours) || 0,
      lecturer: newCourseForm.lecturer,
    };

    addCourse(createdCourse);
    setIsNewCourseOpen(false);
    showToast({
      type: 'success',
      title: 'Course Registered',
      message: `${createdCourse.code}: ${createdCourse.title} added to curriculum.`,
    });
  };

  // Score Entry Columns
  const scoreColumns = [
    {
      key: 'matricNumber',
      header: 'Matric No.',
      render: (s: StudentScoreRecord) => (
        <span className="font-extrabold text-[#0F7640] text-sm tracking-wide font-sans">
          {s.matricNumber}
        </span>
      ),
    },
    {
      key: 'studentName',
      header: 'Student Full Name',
      render: (s: StudentScoreRecord) => (
        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <PersonAvatar name={s.studentName} matricNumber={s.matricNumber} size="sm" />
          <span className="font-bold text-slate-900 font-sans">{s.studentName}</span>
        </div>
      ),
    },
    {
      key: 'caScore',
      header: 'CA Score (Max 30)',
      align: 'right' as const,
      render: (s: StudentScoreRecord, idx: number) => (
        <input
          type="number"
          min="0"
          max="30"
          disabled={!canEditScores}
          value={s.caScore}
          onChange={(e) => handleScoreChange(idx, 'caScore', e.target.value)}
          className="w-16 h-8 text-right px-2.5 border border-slate-300 rounded-[4px] text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#0F7640] disabled:bg-slate-50 font-sans"
        />
      ),
    },
    {
      key: 'examScore',
      header: 'Exam Score (Max 70)',
      align: 'right' as const,
      render: (s: StudentScoreRecord, idx: number) => (
        <input
          type="number"
          min="0"
          max="70"
          disabled={!canEditScores}
          value={s.examScore}
          onChange={(e) => handleScoreChange(idx, 'examScore', e.target.value)}
          className="w-16 h-8 text-right px-2.5 border border-slate-300 rounded-[4px] text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#0F7640] disabled:bg-slate-50 font-sans"
        />
      ),
    },
    {
      key: 'totalScore',
      header: 'Total (100%)',
      align: 'right' as const,
      render: (s: StudentScoreRecord) => {
        const total = s.caScore + s.examScore;
        return <span className="font-extrabold text-slate-900 text-sm font-sans">{total}%</span>;
      },
    },
    {
      key: 'grade',
      header: 'Grade & Points',
      align: 'center' as const,
      render: (s: StudentScoreRecord) => {
        const computed = computeCourseResult({
          courseCode: selectedCourse,
          courseTitle: 'Course Offering',
          creditUnits: 3,
          caScore: s.caScore,
          examScore: s.examScore,
        });
        return (
          <Badge variant={computed.grade === 'F' ? 'danger' : 'success'}>
            Grade {computed.grade} ({computed.gradePoint.toFixed(1)} GP)
          </Badge>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Academics & Examination</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Continuous assessments, examination broadsheets, Senate ratifications, and official transcripts.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isStudent || activeTab !== 'scores' || !selectedCourse ? null : workflowStatus === 'PUBLISHED' ? (
            <Badge variant="success" size="md">
              <Lock className="w-3 h-3 inline mr-1" /> Results Published
            </Badge>
          ) : (
            <>
              {canReturnToLecturer && (
                <Button size="sm" variant="secondary" onClick={handleReturnToLecturer}>
                  Return to Lecturer
                </Button>
              )}
              {canAdvanceWorkflow ? (
                <Button
                  size="sm"
                  onClick={handleAdvanceApproval}
                  leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                >
                  {WORKFLOW_ACTION_LABEL[workflowStatus]}
                </Button>
              ) : (
                <Badge variant="neutral" size="md">
                  {WORKFLOW_WAITING_LABEL[workflowStatus]}
                </Badge>
              )}
            </>
          )}
        </div>
      </div>

      {/* 4 Academic KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Accredited Courses
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">{scopedCourses.length}</div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-slate-600 font-semibold">Curriculum modules</span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">First & Second Semester</span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Average Pass Rate
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[#0F7640] font-sans tracking-tight">
              {broadsheetData.length > 0
                ? `${Math.round((broadsheetData.filter((r) => r.standing !== 'PROBATION').length / broadsheetData.length) * 100)}%`
                : '0%'}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#13A348] font-semibold">
                {broadsheetData.length > 0 ? `${broadsheetData.length} graded` : 'No scores yet'}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">Live exam diets</span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Dean’s Honor List
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[#0F7640] font-sans tracking-tight">
              {broadsheetData.filter((r) => r.standing === 'DEAN_LIST').length}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#0F7640] font-semibold">Students CGPA &ge; 4.00</span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">Distinction standing</span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Broadsheets Status
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#13A348] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-emerald-700 font-sans tracking-tight">
              {broadsheetData.length > 0 ? (isBroadsheetRatified ? 'Ratified' : 'Draft') : '0'}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#13A348] font-semibold">
                {broadsheetData.length > 0 ? 'Live broadsheets' : 'No broadsheets yet'}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">{schoolProfile?.activeSemester || 'First Semester'}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Nav Tabs (Scoped by Role) */}
      <Tabs
        tabs={
          isStudent
            ? [
                { id: 'broadsheet', label: 'My Semester Results' },
                { id: 'transcript', label: 'My Official Transcript' },
              ]
            : isLecturer
            ? [
                { id: 'scores', label: 'My Assigned Courses — Score Entry' },
              ]
            : [
                { id: 'scores', label: 'Score Entry' },
                { id: 'broadsheet', label: 'Examination Broadsheets' },
                { id: 'transcript', label: 'Student Transcripts' },
                { id: 'curriculum', label: 'Curriculum & Courses' },
              ]
        }
        activeTab={activeTab}
        onChange={handleTabChange}
      />

      {isApplicant ? (
        <Card className="p-8 text-center bg-white border border-slate-200 rounded-[4px] shadow-sm space-y-3 max-w-xl mx-auto my-8">
          <div className="w-12 h-12 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center mx-auto">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">Academic Records Established Upon Enrollment</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Welcome, <strong>{persona.fullName}</strong>. You are currently in the <strong>Admission Screening Stage</strong> under application number <strong>{persona.matricNumber}</strong>. Course registrations, continuous assessments, and semester transcripts will be generated once your provisional admission is confirmed and matriculation is completed.
          </p>
          <div className="pt-2">
            <Button size="sm" onClick={() => navigate('/')} className="bg-[#0F7640] hover:bg-[#093322]">
              View Admission Screening Status
            </Button>
          </div>
        </Card>
      ) : (
        <>
      {/* ─── TAB 1: Score Entry Grid ─── */}
      {activeTab === 'scores' && (
        <div className="space-y-4">
          {isLecturer && scopedCourses.length === 0 ? (
            <Card className="p-8 text-center bg-white border border-slate-200 rounded-[4px] shadow-sm space-y-3 max-w-xl mx-auto my-6">
              <div className="w-12 h-12 rounded-[4px] bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-slate-900">No Courses Assigned Yet</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                You can only view and enter scores for courses assigned directly to you. Contact your Head of Department or Registrar to assign your teaching modules for this semester.
              </p>
            </Card>
          ) : (
            <>
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-[4px] border border-slate-200 shadow-sm">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full sm:w-auto">
              <div className="w-64">
                <Select
                  options={scopedCourses.map((c) => ({
                    value: c.code,
                    label: `${c.code}: ${c.title} (${c.creditUnits ?? 3}U)`,
                  }))}
                  value={selectedCourse}
                  onChange={(val) => setSelectedCourse(val)}
                />
              </div>
              {!isLecturer && (
                <div className="w-48">
                  <Select
                    options={[
                      { value: 'ALL', label: 'All Departments' },
                      ...(departments || [])
                        .filter((d) => !d.isArchived)
                        .map((d) => ({ value: d.code, label: d.name })),
                    ]}
                    value={selectedDeptFilter}
                    onChange={(val) => setSelectedDeptFilter(val)}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <span className="text-xs text-slate-500 font-medium">Approval Stage:</span>
              <Badge
                variant={
                  workflowStatus === 'PUBLISHED'
                    ? 'success'
                    : workflowStatus === 'DRAFT'
                    ? 'neutral'
                    : 'warning'
                }
              >
                {workflowStatus.replace('_', ' ')}
              </Badge>
            </div>
          </div>

          <Card
            header={
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full gap-2">
                <div>
                  <span className="font-bold text-slate-900 text-sm">{selectedCourse} Score Sheet</span>
                  <span className="text-xs text-slate-500 font-medium block">
                    Continuous Assessment (30%) + Examination (70%) = Total (100%)
                  </span>
                </div>
                <span className="text-xs text-slate-500 font-medium shrink-0">
                  {scores.length} enrolled candidates
                </span>
              </div>
            }
          >
            <Table
              columns={scoreColumns}
              data={scores}
              keyExtractor={(s) => s.matricNumber}
              isDense={isDense}
            />
          </Card>
            </>
          )}
        </div>
      )}

      {/* ─── TAB 2: Examination Broadsheets ─── */}
      {activeTab === 'broadsheet' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-[4px] border border-slate-200 shadow-sm">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full sm:w-auto">
              <div className="w-52">
                <Select
                  options={[
                    { value: 'ALL', label: 'All Departments' },
                    ...(departments || [])
                      .filter((d) => !d.isArchived)
                      .map((d) => ({ value: d.code, label: d.name })),
                  ]}
                  value={broadsheetDept}
                  onChange={(val) => setBroadsheetDept(val)}
                />
              </div>
              <div className="w-36">
                <Select
                  options={[
                    { value: '100 Level', label: '100 Level' },
                    { value: '200 Level', label: '200 Level' },
                    { value: '300 Level', label: '300 Level' },
                  ]}
                  value={broadsheetLevel}
                  onChange={(val) => setBroadsheetLevel(val)}
                />
              </div>
              <div className="w-36">
                <Select
                  options={[
                    { value: 'First Semester', label: 'First Semester' },
                    { value: 'Second Semester', label: 'Second Semester' },
                  ]}
                  value={broadsheetSemester}
                  onChange={(val) => setBroadsheetSemester(val)}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Printer className="w-3.5 h-3.5" />}
                onClick={() => {
                  const rows = isStudent
                    ? broadsheetData.filter(
                        (b) => b.matricNumber === (persona?.matricNumber || 'CHE/2026/0014')
                      )
                    : broadsheetData;
                  printInstitutionalDocument({
                    title: `Examination Broadsheet — ${broadsheetDept} ${broadsheetLevel}`,
                    badgeText: `OFFICIAL SENATE EXAMINATION BROADSHEET • ${broadsheetSemester.toUpperCase()} SEMESTER`,
                    orientation: 'landscape',
                    schoolProfile,
                    officeSubtitle: 'Directorate of Academic Planning & Senate Examination Board',
                    metaItems: [
                      { label: 'Department / Track', value: broadsheetDept, highlight: true },
                      { label: 'Academic Level', value: broadsheetLevel },
                      { label: 'Semester & Session', value: `${broadsheetSemester} (${schoolProfile?.activeSession || '2026/2027'})` },
                      { label: 'Senate Status', value: isBroadsheetRatified ? 'SENATE RATIFIED' : 'PENDING RATIFICATION', highlight: isBroadsheetRatified },
                    ],
                    tableColumns: [
                      { key: 'matricNumber', header: 'Matric No.', highlight: true },
                      { key: 'studentName', header: 'Candidate Full Name', bold: true },
                      ...Array.from(
                        new Set(
                          rows.flatMap((r) => Object.keys(r.courseScores || {}))
                        )
                      )
                        .slice(0, 6)
                        .map((code) => ({
                          key: `course_${code}`,
                          header: code,
                          align: 'center' as const,
                          format: (_: any, r: BroadsheetRow) => {
                            const cs = r.courseScores?.[code];
                            return cs ? `${cs.total}% (${cs.grade})` : '—';
                          },
                        })),
                      { key: 'totalUnits', header: 'Units', align: 'right', bold: true },
                      { key: 'totalPoints', header: 'TQP', align: 'right', format: (v) => Number(v).toFixed(1) },
                      { key: 'gpa', header: 'GPA', align: 'right', bold: true, format: (v) => Number(v).toFixed(2) },
                      { key: 'cgpa', header: 'CGPA', align: 'right', highlight: true, format: (v) => Number(v).toFixed(2) },
                      { key: 'standing', header: 'Standing', align: 'center', format: (v) => String(v).replace('_', ' ') },
                    ],
                    tableData: rows,
                    stampText: isBroadsheetRatified ? 'SENATE RATIFIED' : 'PROVISIONAL',
                    signatures: [
                      { title: 'Head of Department', subtitle: `${broadsheetDept} Department` },
                      { title: 'Chief Examination Officer', subtitle: 'Senate Examination Committee' },
                      { title: 'College Provost', subtitle: schoolProfile?.institutionName || 'Official School Portal' },
                    ],
                  });
                }}
              >
                Print Broadsheet
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={() => {
                  const rows = isStudent
                    ? broadsheetData.filter(
                        (b) => b.matricNumber === (persona?.matricNumber || 'CHE/2026/0014')
                      )
                    : broadsheetData;
                  exportToCsv({
                    filename: `${schoolProfile?.institutionAcronym || 'SCH'}_Broadsheet_${broadsheetDept}_${broadsheetLevel.replace(/\s+/g, '')}_${new Date().toISOString().slice(0, 10)}.csv`,
                    columns: [
                      { key: 'matricNumber', header: 'Matric Number' },
                      { key: 'studentName', header: 'Candidate Full Name' },
                      ...Array.from(
                        new Set(
                          rows.flatMap((r) => Object.keys(r.courseScores || {}))
                        )
                      ).flatMap((code) => [
                        {
                          key: `score_${code}`,
                          header: `${code} Score (%)`,
                          format: (_: any, r: BroadsheetRow) => r.courseScores?.[code]?.total ?? '—',
                        },
                        {
                          key: `grade_${code}`,
                          header: `${code} Grade`,
                          format: (_: any, r: BroadsheetRow) => r.courseScores?.[code]?.grade ?? '—',
                        },
                      ]),
                      { key: 'totalUnits', header: 'Total Units' },
                      { key: 'totalPoints', header: 'Total Quality Points', format: (v) => Number(v).toFixed(1) },
                      { key: 'gpa', header: 'Semester GPA', format: (v) => Number(v).toFixed(2) },
                      { key: 'cgpa', header: 'Cumulative GPA', format: (v) => Number(v).toFixed(2) },
                      { key: 'standing', header: 'Academic Standing', format: (v) => String(v).replace('_', ' ') },
                    ],
                    data: rows,
                  });
                  showToast({
                    type: 'success',
                    title: 'Broadsheet Exported',
                    message: `${broadsheetDept} ${broadsheetLevel} broadsheet downloaded as CSV.`,
                  });
                }}
              >
                Export CSV
              </Button>
            </div>
          </div>

          <Card
            header={
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full gap-2">
                <div>
                  <span className="font-bold text-slate-900">
                    Official Departmental Examination Broadsheet — {broadsheetDept} {broadsheetLevel}
                  </span>
                  <span className="text-xs text-slate-500 font-medium block">
                    {broadsheetSemester.toLowerCase().includes('semester') ? broadsheetSemester : `${broadsheetSemester} Semester`} {schoolProfile?.activeSession || '2026/2027'} • Approved by Senate Examination Board
                  </span>
                </div>
                <Badge variant={isBroadsheetRatified ? 'success' : 'warning'}>
                  {isBroadsheetRatified ? 'Senate Ratified' : 'Pending Ratification'}
                </Badge>
              </div>
            }
          >
            {(() => {
              const visibleBroadsheetRows = isStudent
                ? broadsheetData.filter(
                    (b) => b.matricNumber === (persona?.matricNumber || '')
                  )
                : broadsheetData;
              const dynamicCourseCodes = Array.from(
                new Set(
                  visibleBroadsheetRows.flatMap((r) => Object.keys(r.courseScores || {}))
                )
              ).slice(0, 6);
              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse font-sans">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold text-[11px]">
                      <tr>
                        <th className="p-3">Matric No.</th>
                        <th className="p-3">Candidate Full Name</th>
                        {dynamicCourseCodes.map((code) => {
                          const cm = courses.find((c) => c.code === code);
                          return (
                            <th key={code} className="p-3 text-center">
                              {code} ({cm?.creditUnits || 3}U)
                            </th>
                          );
                        })}
                        <th className="p-3 text-right">Units</th>
                        <th className="p-3 text-right">TQP</th>
                        <th className="p-3 text-right font-bold">GPA</th>
                        <th className="p-3 text-right font-bold">CGPA</th>
                        <th className="p-3 text-center">Academic Standing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleBroadsheetRows.length === 0 ? (
                        <tr>
                          <td colSpan={dynamicCourseCodes.length + 7} className="p-6 text-center text-slate-500">
                            No examination scores recorded yet. Enter CA and exam scores in the Score Entry tab to generate this broadsheet.
                          </td>
                        </tr>
                      ) : (
                        visibleBroadsheetRows.map((row) => (
                          <tr key={row.matricNumber} className="hover:bg-slate-50/50">
                            <td className="p-3 font-extrabold text-[#0F7640] whitespace-nowrap">{row.matricNumber}</td>
                            <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{row.studentName}</td>
                            {dynamicCourseCodes.map((code) => {
                              const cs = row.courseScores?.[code];
                              return (
                                <td key={code} className="p-3 text-center font-medium text-slate-800">
                                  {cs ? `${cs.total}% (${cs.grade})` : '—'}
                                </td>
                              );
                            })}
                            <td className="p-3 text-right font-semibold text-slate-700">{row.totalUnits}</td>
                            <td className="p-3 text-right font-semibold text-slate-700">{Number(row.totalPoints || 0).toFixed(1)}</td>
                            <td className="p-3 text-right font-bold text-slate-900">{Number(row.gpa || 0).toFixed(2)}</td>
                            <td className="p-3 text-right font-extrabold text-[#0F7640]">{Number(row.cgpa || 0).toFixed(2)}</td>
                            <td className="p-3 text-center">
                              <Badge
                                size="sm"
                                variant={
                                  row.standing === 'DEAN_LIST'
                                    ? 'primary'
                                    : row.standing === 'PASS'
                                    ? 'success'
                                    : 'danger'
                                }
                              >
                                {String(row.standing || 'PASS').replace(/_/g, ' ')}
                              </Badge>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </Card>
        </div>
      )}

      {/* ─── TAB 3: Student Transcripts ─── */}
      {activeTab === 'transcript' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-[4px] border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <span className="text-xs text-slate-500 font-medium shrink-0">Student Record:</span>
              <div className="w-72">
                {isStudent ? (
                  <div className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-[4px] flex items-center text-xs font-bold text-slate-800">
                    {persona?.fullName || session?.fullName || 'Student'}
                    {persona?.matricNumber ? ` (${persona.matricNumber})` : ''}
                  </div>
                ) : (
                  <Select
                    placeholder={broadsheetData.length > 0 ? 'Select student...' : 'No student records yet'}
                    disabled={broadsheetData.length === 0}
                    searchable
                    options={broadsheetData.map((b) => ({
                      value: b.matricNumber,
                      label: `${b.studentName} (${b.matricNumber})`,
                    }))}
                    value={transcriptMatric}
                    onChange={(val) => setTranscriptMatric(val)}
                  />
                )}
              </div>
            </div>

            <Button
              size="sm"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              disabled={broadsheetData.length === 0}
              onClick={() => setSelectedTranscript(true)}
            >
              Print Official Transcript
            </Button>
          </div>

          {/* Transcript Document View (100% Live — Zero Hardcoded Demo Student) */}
          {(() => {
            const activeRow =
              broadsheetData.find((b) => b.matricNumber === transcriptMatric) || broadsheetData[0] || null;
            if (!activeRow) {
              return (
                <div className="bg-white p-10 rounded-[4px] border border-slate-200 shadow-sm text-center space-y-2">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900">No Student Transcript Available Yet</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Enroll students and enter course scores under <strong>Score Entry</strong> to automatically generate official per-student academic transcripts here.
                  </p>
                </div>
              );
            }
            const matchedSis = (sisStudents || []).find(
              (s: any) => String(s.matricNumber || s.id || '').toLowerCase() === activeRow.matricNumber.toLowerCase()
            );
            const courseEntries = Object.entries(activeRow.courseScores || {});
            const issuedDate = new Date().toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            });
            return (
              <div className="bg-white p-6 sm:p-8 rounded-[4px] border border-slate-200 shadow-sm space-y-6 font-sans">
                {/* Official Letterhead */}
                <div className="border-b-2 border-[#0F7640] pb-4 flex flex-col items-center text-center">
                  <img
                    src={schoolProfile?.logoUrl || '/school-logo-placeholder.png'}
                    alt="School Crest"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/school-logo-placeholder.png';
                    }}
                    className="w-14 h-14 mx-auto mb-2 rounded-[4px] object-contain shadow-xs"
                  />
                  <h2 className="text-base font-extrabold text-slate-900 uppercase tracking-wider">
                    {schoolProfile?.institutionName || 'Official School Portal'}
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    {schoolProfile?.campusAddress || ''}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Official Statement of Academic Record &amp; Transcript
                  </p>
                </div>

                {/* Candidate Metadata Block */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50 rounded-[4px] border border-slate-200 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 block font-medium">Student Name</span>
                    <span className="font-bold text-slate-900">{activeRow.studentName}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block font-medium">Matriculation</span>
                    <span className="font-extrabold text-[#0F7640]">{activeRow.matricNumber}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block font-medium">Programme</span>
                    <span className="font-semibold text-slate-800">
                      {matchedSis?.programme || matchedSis?.departmentName || 'Enrolled Programme'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block font-medium">Cumulative GPA</span>
                    <span className="font-extrabold text-slate-900 text-sm">
                      {activeRow.cgpa.toFixed(2)} / 5.00
                    </span>
                  </div>
                </div>

                {/* Semester Course Table */}
                <div className="space-y-2">
                  <span className="font-bold text-slate-900 text-xs uppercase tracking-wider block">
                    {broadsheetSemester} {schoolProfile?.activeSession || `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`} Results
                  </span>
                  <div className="border border-slate-200 rounded-[4px] overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          <th className="px-3 py-2">Course Code</th>
                          <th className="px-3 py-2">Course Title</th>
                          <th className="px-3 py-2 text-center">Credit Units</th>
                          <th className="px-3 py-2 text-center">Score</th>
                          <th className="px-3 py-2 text-center">Grade</th>
                          <th className="px-3 py-2 text-right">Quality Points</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {courseEntries.map(([code, cs]) => {
                          const courseMeta = curriculumCourses.find((c) => c.code === code);
                          const units = courseMeta?.creditUnits || 3;
                          return (
                            <tr key={code}>
                              <td className="px-3 py-2.5 font-bold text-[#0F7640]">{code}</td>
                              <td className="px-3 py-2.5 text-slate-800">{courseMeta?.title || code}</td>
                              <td className="px-3 py-2.5 text-center font-semibold">{units}</td>
                              <td className="px-3 py-2.5 text-center font-bold">{cs.total}%</td>
                              <td className="px-3 py-2.5 text-center font-extrabold text-[#0F7640]">{cs.grade}</td>
                              <td className="px-3 py-2.5 text-right font-bold">{Number(cs.points || 0).toFixed(1)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                        <tr>
                          <td colSpan={2} className="px-3 py-2 text-right">Semester Totals:</td>
                          <td className="px-3 py-2 text-center">{activeRow.totalUnits} Units</td>
                          <td colSpan={2} className="px-3 py-2 text-right">SGPA:</td>
                          <td className="px-3 py-2 text-right text-[#0F7640]">{activeRow.gpa.toFixed(2)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Official Certification Footer */}
                <div className="pt-6 border-t border-slate-200 flex justify-between items-end text-xs">
                  <div>
                    <div className="w-32 border-b border-slate-400 mb-1" />
                    <p className="font-bold text-slate-900">Office of the Academic Registrar</p>
                    <p className="text-[11px] text-slate-500">{schoolProfile?.institutionName || 'Academic Registry'}</p>
                    <p className="text-[10px] text-slate-400">Date Issued: {issuedDate}</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-3 py-1 border-2 border-dashed border-[#0F7640] rounded-[4px] font-bold text-[#0F7640] text-[10px] uppercase">
                      OFFICIAL {schoolProfile?.institutionAcronym || 'SCHOOL'} SEAL
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ─── TAB 4: Curriculum & Courses ─── */}
      {activeTab === 'curriculum' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-[4px] border border-slate-200 shadow-sm">
            <span className="font-bold text-slate-900 text-sm">
              {schoolProfile?.institutionName || 'Academic'} Curriculum ({curriculumCourses.length} Courses)
            </span>
            {canManageCurriculum && (
              <Button
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => {
                  if (hodDeptCode) {
                    setNewCourseForm((prev) => ({ ...prev, departmentCode: hodDeptCode }));
                  }
                  setIsNewCourseOpen(true);
                }}
              >
                Add Course
              </Button>
            )}
          </div>

          <Card>
            <Table
              columns={[
                {
                  key: 'code',
                  header: 'Course Code',
                  render: (c: CurriculumCourse) => (
                    <span className="font-extrabold text-[#0F7640] text-sm tracking-wide font-sans">
                      {c.code}
                    </span>
                  ),
                },
                {
                  key: 'title',
                  header: 'Course Title',
                  render: (c: CurriculumCourse) => (
                    <div className="whitespace-nowrap">
                      <p className="font-bold text-slate-900">{c.title}</p>
                      <span className="text-[11px] text-slate-500">{c.departmentName}</span>
                    </div>
                  ),
                },
                {
                  key: 'level',
                  header: 'Level / Semester',
                  render: (c: CurriculumCourse) => (
                    <span className="text-xs text-slate-700 font-medium">
                      {c.level} • {c.semester}
                    </span>
                  ),
                },
                {
                  key: 'creditUnits',
                  header: 'Units',
                  align: 'center' as const,
                  render: (c: CurriculumCourse) => (
                    <span className="font-bold text-slate-800">{pluralize(c.creditUnits, 'Unit')}</span>
                  ),
                },
                {
                  key: 'hours',
                  header: 'Theory / Lab',
                  align: 'center' as const,
                  render: (c: CurriculumCourse) => (
                    <span className="text-xs text-slate-600 font-semibold">
                      {formatContactDuration(c.theoryHours)} / {formatContactDuration(c.practicalHours)}
                    </span>
                  ),
                },
                {
                  key: 'lecturer',
                  header: 'Assigned Lecturer',
                  render: (c: CurriculumCourse) => (
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      <PersonAvatar name={c.lecturer} size="xs" />
                      <span className="font-medium text-slate-800">{c.lecturer}</span>
                    </div>
                  ),
                },
                ...(canManageCurriculum ? [{
                  key: 'actions',
                  header: 'Actions',
                  align: 'right' as const,
                  render: (c: CurriculumCourse) => (
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingCourse({ ...c });
                          setIsEditCourseOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          setDeletingCourse(c);
                          setIsDeleteCourseOpen(true);
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  ),
                }] : []),
              ]}
              data={curriculumCourses}
              keyExtractor={(c) => c.code}
              isDense={isDense}
            />
          </Card>
        </div>
      )}
        </>
      )}

      {/* ─── MODAL 1: Print Official Transcript ─── */}
      <Modal
        isOpen={selectedTranscript}
        onClose={() => setSelectedTranscript(false)}
        title="Official Academic Transcript"
        description="Sealed official college statement of academic performance for statutory council certification."
        size="lg"
        footer={
          <div className="flex items-center justify-between w-full">
            <span className="text-xs text-slate-500 font-medium">
              Matriculation: {transcriptMatric} • Full Accreditation
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                leftIcon={<Printer className="w-3.5 h-3.5" />}
                onClick={async () => {
                  const matchedRow =
                    broadsheetData.find((b) => b.matricNumber === transcriptMatric) || broadsheetData[0];
                  const refNo = `${schoolProfile?.institutionAcronym || 'SCH'}/TRN/${new Date().getFullYear()}/${transcriptMatric.replace(/\//g, '-')}`;
                  const digitalSeal = await requestDocumentDigitalSeal({
                    documentTitle: `Official Academic Transcript — ${transcriptMatric}`,
                    referenceNo: refNo,
                    recipientName: matchedRow?.studentName || transcriptMatric,
                    documentContent: `${transcriptMatric}|CGPA:${(matchedRow?.cgpa || 3.85).toFixed(2)}`,
                  });
                  printInstitutionalDocument({
                    title: `Official Academic Transcript — ${transcriptMatric}`,
                    badgeText: 'OFFICIAL ACADEMIC TRANSCRIPT & STATEMENT OF RESULT',
                    referenceNo: refNo,
                    schoolProfile,
                    digitalSeal,
                    qrVerifyUrl: buildDocumentVerifyUrl({ type: 'transcript', ref: transcriptMatric }),
                    qrLabel: 'Scan QR to Verify Official Academic Transcript',
                    officeSubtitle: 'Office of the Academic Registrar • Transcripts & Records Division',
                    metaItems: [
                      { label: 'Candidate Full Name', value: matchedRow?.studentName || 'No student selected', highlight: true },
                      { label: 'Matriculation Number', value: transcriptMatric || '—', highlight: true },
                      { label: 'Programme of Study', value: (matchedRow as any)?.programme || '—' },
                      { label: 'Cumulative GPA (CGPA)', value: `${(matchedRow?.cgpa || 0).toFixed(2)} / 5.00`, highlight: true },
                      { label: 'Academic Standing', value: matchedRow?.standing || 'PENDING' },
                    ],
                    tableColumns: [
                      { key: 'code', header: 'Course Code', highlight: true },
                      { key: 'title', header: 'Course Title', bold: true },
                      { key: 'units', header: 'Credit Units', align: 'center' },
                      { key: 'score', header: 'Total Score', align: 'center', bold: true },
                      { key: 'grade', header: 'Letter Grade', align: 'center', highlight: true },
                      { key: 'remark', header: 'Standing', align: 'center' },
                    ],
                    tableData: matchedRow
                      ? Object.entries(matchedRow.courseScores || {}).map(([code, cs]: [string, any]) => {
                          const courseMeta = (courses || []).find((c) => c.code === code);
                          return {
                            code,
                            title: courseMeta?.title || code,
                            units: courseMeta?.creditUnits || 3,
                            score: `${cs?.total ?? 0}%`,
                            grade: cs?.grade ?? '—',
                            remark: Number(cs?.total || 0) >= 45 ? 'PASSED' : 'CARRYOVER',
                          };
                        })
                      : [],
                    summaryNoteHtml:
                      '<strong>Grading Scale (4.00 Point System):</strong> A (70–100% = 4.0) &bull; B (60–69% = 3.0) &bull; C (50–59% = 2.0) &bull; D (45–49% = 1.0) &bull; F (0–44% = 0.0). Any alteration or erasure renders this transcript invalid.',
                    stampText: 'SEALED & VERIFIED',
                    signatures: [
                      { title: 'Academic Registrar', subtitle: 'Custodian of Academic Records' },
                      { title: 'College Provost', subtitle: schoolProfile?.institutionName || 'Official School Portal' },
                    ],
                  });
                }}
              >
                Print Transcript
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedTranscript(false)}>
                Close
              </Button>
            </div>
          </div>
        }
      >
        <div className="bg-white p-6 border border-slate-200 rounded-[4px] space-y-5 text-xs text-slate-800 font-sans shadow-sm">
          <div className="border-b-2 border-[#0F7640] pb-3 text-center">
            <h3 className="font-extrabold text-sm text-slate-900 uppercase">{schoolProfile?.institutionName || 'Official School Portal'}</h3>
            <p className="text-[11px] text-slate-500">Official Academic Transcript & Statement of Result</p>
          </div>

          {(() => {
            const modalRow = broadsheetData.find((b) => b.matricNumber === transcriptMatric);
            const entries = modalRow ? Object.entries(modalRow.courseScores || {}) : [];
            return (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Student Name:</span>
                    <span className="font-bold text-slate-900">{modalRow?.studentName || 'No student selected'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Matriculation Number:</span>
                    <span className="font-bold text-[#0F7640]">{transcriptMatric || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Programme:</span>
                    <span className="font-semibold text-slate-800">{(modalRow as any)?.programme || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Academic Standing:</span>
                    <Badge variant={modalRow ? 'success' : 'neutral'} size="sm">
                      {modalRow?.standing || 'Pending Results'}
                    </Badge>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-[4px] overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="p-2">Code</th>
                        <th className="p-2">Course Title</th>
                        <th className="p-2 text-center">Units</th>
                        <th className="p-2 text-center">Score</th>
                        <th className="p-2 text-center">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {entries.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-4 text-center text-slate-500">
                            No published course scores recorded yet for this student.
                          </td>
                        </tr>
                      ) : (
                        entries.map(([code, cs]: [string, any]) => {
                          const courseMeta = (courses || []).find((c) => c.code === code);
                          return (
                            <tr key={code}>
                              <td className="p-2 font-bold text-[#0F7640]">{code}</td>
                              <td className="p-2">{courseMeta?.title || code}</td>
                              <td className="p-2 text-center">{courseMeta?.creditUnits || 3}</td>
                              <td className="p-2 text-center">{cs?.total ?? 0}%</td>
                              <td className="p-2 text-center font-bold text-[#0F7640]">{cs?.grade ?? '—'}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </div>
      </Modal>

      {/* ─── MODAL 2: Add New Course to Curriculum ─── */}
      <Modal
        isOpen={isNewCourseOpen}
        onClose={() => setIsNewCourseOpen(false)}
        title="Add Course to Curriculum"
        description="Register a new academic course offering into the accredited college curriculum."
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary" size="sm" onClick={() => setIsNewCourseOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleAddCourse}>
              Add Course
            </Button>
          </div>
        }
      >
        <form onSubmit={handleAddCourse} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Course Code"
              placeholder="e.g. CHE 204"
              value={newCourseForm.code}
              onChange={(e) => setNewCourseForm({ ...newCourseForm, code: e.target.value.toUpperCase() })}
              required
            />
            <Select
              label="Department"
              options={(departments || [])
                .filter((d) => !hodDeptCode || d.code.toUpperCase() === hodDeptCode.toUpperCase())
                .map((d) => ({ value: d.code, label: `${d.name} (${d.code})` }))}
              value={hodDeptCode || newCourseForm.departmentCode}
              onChange={(val) => {
                if (!hodDeptCode) setNewCourseForm({ ...newCourseForm, departmentCode: val });
              }}
            />
          </div>

          <Input
            label="Course Title"
            placeholder="e.g. Clinical Pharmacology & Therapeutics"
            value={newCourseForm.title}
            onChange={(e) => setNewCourseForm({ ...newCourseForm, title: e.target.value })}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Level"
              options={[
                { value: '100 Level', label: '100 Level' },
                { value: '200 Level', label: '200 Level' },
                { value: '300 Level', label: '300 Level' },
              ]}
              value={newCourseForm.level}
              onChange={(val) => setNewCourseForm({ ...newCourseForm, level: val })}
            />
            <Select
              label="Semester"
              options={[
                { value: 'First Semester', label: 'First Semester' },
                { value: 'Second Semester', label: 'Second Semester' },
              ]}
              value={newCourseForm.semester}
              onChange={(val) => setNewCourseForm({ ...newCourseForm, semester: val })}
            />
            <Input
              label="Credit Units"
              type="number"
              value={newCourseForm.creditUnits}
              onChange={(e) => setNewCourseForm({ ...newCourseForm, creditUnits: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Theory (hrs — e.g. 0.5 = 30m)"
              type="number"
              step="0.25"
              min="0"
              value={newCourseForm.theoryHours}
              onChange={(e) => setNewCourseForm({ ...newCourseForm, theoryHours: e.target.value })}
            />
            <Input
              label="Lab / Practical (hrs)"
              type="number"
              step="0.25"
              min="0"
              value={newCourseForm.practicalHours}
              onChange={(e) => setNewCourseForm({ ...newCourseForm, practicalHours: e.target.value })}
            />
          </div>

          <Select
            label="Assigned Lecturer"
            placeholder={lecturerOptions.length > 0 ? 'Select lecturer from Staff & HR...' : 'Add lecturers in Staff & HR first'}
            options={lecturerOptions}
            value={newCourseForm.lecturer}
            onChange={(val) => setNewCourseForm({ ...newCourseForm, lecturer: val })}
          />
        </form>
      </Modal>

      {/* ─── MODAL 3: Edit Course ─── */}
      {editingCourse && (
        <Modal
          isOpen={isEditCourseOpen}
          onClose={() => {
            setIsEditCourseOpen(false);
            setEditingCourse(null);
          }}
          title={`Edit Course: ${editingCourse.code}`}
          description="Update course specification, assigned lecturer, and credit weighting."
          size="md"
        >
          <form onSubmit={handleSaveEditCourse} className="space-y-3.5 text-xs font-sans">
            <Input
              label="Course Title"
              value={editingCourse.title}
              onChange={(e) => setEditingCourse({ ...editingCourse, title: e.target.value })}
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Academic Level"
                options={(schoolProfile?.academicLevels || ['100 Level', '200 Level', '300 Level']).map((lvl) => ({
                  value: lvl,
                  label: lvl,
                }))}
                value={editingCourse.level}
                onChange={(val) => setEditingCourse({ ...editingCourse, level: val })}
              />

              <Select
                label="Semester"
                options={(schoolProfile?.academicSemesters || ['First Semester', 'Second Semester']).map((sem) => ({
                  value: sem,
                  label: sem,
                }))}
                value={editingCourse.semester}
                onChange={(val) => setEditingCourse({ ...editingCourse, semester: val })}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Input
                label="Credit Units"
                type="number"
                min="1"
                max="6"
                value={String(editingCourse.creditUnits)}
                onChange={(e) =>
                  setEditingCourse({ ...editingCourse, creditUnits: parseInt(e.target.value) || 1 })
                }
                required
              />
              <Input
                label="Theory (hrs — e.g. 0.5 = 30m)"
                type="number"
                step="0.25"
                min="0"
                value={String(editingCourse.theoryHours)}
                onChange={(e) =>
                  setEditingCourse({ ...editingCourse, theoryHours: parseFloat(e.target.value) || 0 })
                }
              />
              <Input
                label="Lab / Practical (hrs)"
                type="number"
                step="0.25"
                min="0"
                value={String(editingCourse.practicalHours)}
                onChange={(e) =>
                  setEditingCourse({ ...editingCourse, practicalHours: parseFloat(e.target.value) || 0 })
                }
              />
            </div>

            <Select
              label="Assigned Lecturer"
              placeholder={lecturerOptions.length > 0 ? 'Select lecturer from Staff & HR...' : 'Add lecturers in Staff & HR first'}
              options={lecturerOptions}
              value={editingCourse.lecturer}
              onChange={(val) => setEditingCourse({ ...editingCourse, lecturer: val })}
            />

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button
                variant="secondary"
                type="button"
                onClick={() => {
                  setIsEditCourseOpen(false);
                  setEditingCourse(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" className="bg-[#0F7640] hover:bg-[#093322]">
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─── MODAL 4: Delete Course Confirmation ─── */}
      {deletingCourse && (
        <Modal
          isOpen={isDeleteCourseOpen}
          onClose={() => {
            setIsDeleteCourseOpen(false);
            setDeletingCourse(null);
          }}
          title="Remove Course from Curriculum"
          size="sm"
        >
          <div className="space-y-3 text-xs text-slate-700">
            <p>
              Are you sure you want to remove <strong>{deletingCourse.code} — {deletingCourse.title}</strong> from the college curriculum?
            </p>
            <p className="text-[11px] text-slate-500">
              This action will take effect across broadsheets and timetable offerings.
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button
                variant="secondary"
                type="button"
                onClick={() => {
                  setIsDeleteCourseOpen(false);
                  setDeletingCourse(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                type="button"
                onClick={handleConfirmDeleteCourse}
              >
                Confirm Removal
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

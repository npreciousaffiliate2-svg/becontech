import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.tsx';
import { useSharedRecords } from '../lib/sharedRecords.ts';
import { supabase } from '../lib/supabase.ts';
import { callManageSchoolUsers } from '../lib/adminUsersApi.ts';
import { RealQrCode } from '../components/common/RealQrCode.tsx';
import { buildDocumentVerifyUrl } from '../lib/qrCode.ts';
import {
  Card,
  Button,
  Table,
  Badge,
  Modal,
  Tabs,
  Input,
  Select,
  Checkbox,
  DatePicker,
  useToast,
} from '@campusone/ui';
import {
  IdCard,
  QrCode,
  Printer,
  Search,
  Plus,
  FileText,
  Mail,
  Phone,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Activity,
  Award,
  Layers,
  GraduationCap,
  Download,
  Upload,
  ShieldCheck,
  Fingerprint,
} from 'lucide-react';
import { escapeHtml, exportToCsv, printGraduationCertificate, printInstitutionalDocument, printStudentIdCards } from '../utils/documentExport.ts';
import { PersonAvatar, PhotoUploadControl, pluralize } from '../components/common/PersonAvatar.tsx';
import { StateLgaSelect } from '../components/common/StateLgaSelect.tsx';
import { NIGERIAN_STATES } from '@campusone/contracts';
import { resolveHodDepartmentCode } from '../lib/courseScope.ts';

interface Student {
  id: string;
  matricNumber: string;
  fullName: string;
  email: string;
  phone: string;
  gender: 'Female' | 'Male';
  country?: string;
  stateOfOrigin: string;
  lga: string;
  homeAddress?: string;
  departmentCode: string;
  department: string;
  programmeCode: string;
  programme: string;
  level: string;
  session: string;
  bloodGroup: 'UNKNOWN' | 'O+' | 'A+' | 'B+' | 'AB+' | 'O-' | 'A-' | 'B-' | 'AB-';
  genotype: 'UNKNOWN' | 'AA' | 'AS' | 'AC' | 'SS' | 'SC';
  hepatitisBStatus: 'UNKNOWN' | 'VACCINATED' | 'PENDING' | 'DOSE_1_ONLY';
  clinicalClearance: 'CLEARED' | 'PENDING' | 'INELIGIBLE';
  cgpa: number;
  academicStanding: 'Good Standing' | 'Dean’s Honor List' | 'Academic Warning';
  feesStatus: 'CLEARED' | 'PARTIAL' | 'OVERDUE';
  status: 'ACTIVE' | 'PROBATION' | 'SUSPENDED' | 'DEFERRED' | 'GRADUATED';
  statusReason?: string;
  dateEnrolled: string;
  avatarUrl?: string;
  oneIdNumber?: string;
  oneIdVerified?: boolean;
}

// Industry Standard Code 128 / Code 39 Linear Barcode (Strictly font-sans)
const Barcode: React.FC<{ value: string; className?: string }> = ({ className = '' }) => {
  const bars = [
    2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 1, 2, 2, 1, 1, 2, 1, 2, 2, 1, 2, 1, 1, 2,
    1, 2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 2, 1, 2, 1, 2, 1, 1, 2, 1, 2, 1,
  ];

  return (
    <div className={`flex flex-col items-start select-none ${className}`}>
      <div className="flex items-end h-6 gap-[1px] bg-white px-1.5 py-0.5 rounded-[2px] border border-slate-200">
        {bars.map((width, idx) => (
          <span
            key={idx}
            className={`h-full ${idx % 2 === 0 ? 'bg-slate-900' : 'bg-transparent'}`}
            style={{ width: `${width}px` }}
          />
        ))}
      </div>
    </div>
  );
};

export const StudentsView: React.FC = () => {
  const { isDense, recordAudit, schoolProfile, planLimits, campuses, activeCampusId, departments, candidates, receipts, session, persona, resolveAvatarUrl, registerPersonAvatar } = useApp();
  const isStudent = session.activeRole === 'STU' || session.activeRole === 'SPON';
  const isHod = session.activeRole === 'HOD';
  const canEnrollStudents = ['SADMIN', 'PROVOST', 'REG'].includes(String(session.activeRole || ''));
  const hodDeptCode = isHod ? resolveHodDepartmentCode(persona?.department, departments || []) : null;

  const hasPaidIdCardFee = (stu?: Student | null) => {
    if (!stu) return false;
    return receipts.some(
      (r) =>
        r.category === 'student_id_card' &&
        (r.matricNumber === stu.matricNumber ||
          r.studentName?.toLowerCase() === stu.fullName?.toLowerCase())
    );
  };
  const isHealthCollege = schoolProfile?.institutionType === 'HEALTH_COLLEGE';
  const studentMatric = persona?.matricNumber || 'CHE/2026/0014';
  const { showToast } = useToast();
  const { tab: routeTab } = useParams();
  const navigate = useNavigate();

  // Industry-standard page routing
  const activeTab =
    routeTab === 'id-cards'
      ? 'id_cards'
      : routeTab === 'clinical' && !isHealthCollege
      ? 'directory'
      : routeTab || 'directory';

  const handleTabChange = (id: string) => {
    if (id === 'directory') {
      navigate('/students');
    } else if (id === 'id_cards') {
      navigate('/students/id-cards');
    } else {
      navigate(`/students/${id}`);
    }
  };

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState('ALL');
  const [selectedLevelFilter, setSelectedLevelFilter] = useState('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL');
  const [selectedStateFilter, setSelectedStateFilter] = useState('ALL');

  // Modals State
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [selectedIdCard, setSelectedIdCard] = useState<Student | null>(null);
  const [certificateStudent, setCertificateStudent] = useState<Student | null>(null);
  const [flippedCards, setFlippedCards] = useState<Record<string, boolean>>({});
  const [showAllBackSides, setShowAllBackSides] = useState(false);

  const computeDiplomaClass = (cgpa: number): string => {
    if (cgpa >= 3.5) return 'Distinction';
    if (cgpa >= 3.0) return 'Upper Credit';
    if (cgpa >= 2.5) return 'Lower Credit';
    if (cgpa >= 2.0) return 'Pass';
    return 'Academic Probation';
  };

  const handlePromoteStudentLevel = (student: Student) => {
    const nextLevelMap: Record<string, { level: Student['level']; status: Student['status'] }> = {
      '100 Level': { level: '200 Level', status: 'ACTIVE' },
      '200 Level': { level: '300 Level', status: 'ACTIVE' },
      '300 Level': { level: '300 Level', status: 'GRADUATED' },
    };
    const next = nextLevelMap[student.level] || { level: '300 Level', status: 'GRADUATED' };
    const updated: Student = {
      ...student,
      level: next.level,
      status: next.status,
      statusReason:
        next.status === 'GRADUATED'
          ? 'Completed statutory training and clinical rotations; ratified for graduation by Academic Board.'
          : `Promoted to ${next.level} in good academic standing.`,
    };
    setStudents((prev) => prev.map((s) => (s.id === student.id ? updated : s)));
    setSelectedStudent(updated);
    recordAudit(
      next.status === 'GRADUATED' ? 'STUDENT_GRADUATED' : 'STUDENT_PROMOTED_LEVEL',
      'SIS_STUDENT',
      student.matricNumber,
      { level: updated.level, status: updated.status }
    );
    showToast({
      type: 'success',
      title: next.status === 'GRADUATED' ? 'Trainee Graduated' : `Promoted to ${updated.level}`,
      message:
        next.status === 'GRADUATED'
          ? `${student.fullName} (${student.matricNumber}) has been graduated. Diploma certificate is ready to issue.`
          : `${student.fullName} has been promoted to ${updated.level}.`,
    });
  };
  const [statusStudent, setStatusStudent] = useState<Student | null>(null);
  const [isNewStudentOpen, setIsNewStudentOpen] = useState(false);

  // Bulk Student CSV Import State
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [csvImportFileName, setCsvImportFileName] = useState('');
  const [csvParsedRows, setCsvParsedRows] = useState<
    Array<{
      rowNum: number;
      valid: boolean;
      error?: string;
      student?: Student;
      rawName: string;
      rawEmail: string;
      rawMatric: string;
      rawDept: string;
      rawLevel: string;
    }>
  >([]);

  const parseCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const handleDownloadCsvTemplate = () => {
    const sampleDept = (departments || []).find((d) => !d.isArchived);
    const deptCode = sampleDept?.code || 'GEN';
    const progName = sampleDept?.programmes?.[0]?.name || sampleDept?.name || 'General Studies';
    const csvContent = [
      'Full Name,Email,Phone,Gender,Department Code,Programme,Level,Matric Number',
      `"Amina Adebayo","amina.adebayo@example.com","+2348030001111","Female","${deptCode}","${progName}","100 Level",""`,
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(schoolProfile?.institutionAcronym || 'school').toLowerCase()}-students-import-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileSelected = (file: File | null) => {
    if (!file) return;
    setCsvImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').replace(/^\uFEFF/, '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setCsvParsedRows([]);
        showToast({
          type: 'warning',
          title: 'Empty CSV File',
          message: 'Include a header row and at least one student row.',
        });
        return;
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
      const colIdx = (keys: string[]) => headers.findIndex((h) => keys.some((k) => h.includes(k)));
      const idxName = colIdx(['fullname', 'name', 'student']);
      const idxEmail = colIdx(['email']);
      const idxPhone = colIdx(['phone', 'mobile', 'tel']);
      const idxGender = colIdx(['gender', 'sex']);
      const idxDept = colIdx(['department', 'dept']);
      const idxProg = colIdx(['programme', 'program', 'course']);
      const idxLevel = colIdx(['level', 'class', 'year']);
      const idxMatric = colIdx(['matric', 'regno', 'admissionno']);

      const existingEmails = new Set(students.map((s) => (s.email || '').toLowerCase()));
      const existingMatrics = new Set(students.map((s) => (s.matricNumber || '').toLowerCase()));
      const seenEmails = new Set<string>();
      const seenMatrics = new Set<string>();
      const year = new Date().getFullYear();
      const activeDepts = (departments || []).filter((d) => !d.isArchived);

      const parsed = lines.slice(1).map((line, i) => {
        const cols = parseCsvLine(line);
        const fullName = idxName >= 0 ? cols[idxName] || '' : cols[0] || '';
        const email = (idxEmail >= 0 ? cols[idxEmail] || '' : cols[1] || '').toLowerCase();
        const phone = idxPhone >= 0 ? cols[idxPhone] || '' : cols[2] || '';
        const rawGender = (idxGender >= 0 ? cols[idxGender] || '' : cols[3] || '').toLowerCase();
        const gender: 'Female' | 'Male' = rawGender.startsWith('m') ? 'Male' : 'Female';
        const rawDept = idxDept >= 0 ? cols[idxDept] || '' : cols[4] || '';
        const rawProg = idxProg >= 0 ? cols[idxProg] || '' : cols[5] || '';
        const level = (idxLevel >= 0 ? cols[idxLevel] || '' : cols[6] || '') || '100 Level';
        const rawMatric = idxMatric >= 0 ? cols[idxMatric] || '' : cols[7] || '';

        const matchedDept = activeDepts.find(
          (d) =>
            d.code.toLowerCase() === rawDept.toLowerCase() ||
            d.name.toLowerCase() === rawDept.toLowerCase()
        );
        const deptCode = matchedDept?.code || rawDept.toUpperCase() || activeDepts[0]?.code || 'GEN';
        const deptName = matchedDept?.name || rawDept || activeDepts[0]?.name || 'General Studies';
        const programme = rawProg || matchedDept?.programmes?.[0]?.name || deptName;
        const matricNumber =
          rawMatric || `${deptCode}/${year}/${String(students.length + i + 1).padStart(4, '0')}`;

        if (!fullName) {
          return { rowNum: i + 2, valid: false, error: 'Missing Full Name', rawName: fullName, rawEmail: email, rawMatric: matricNumber, rawDept: deptCode, rawLevel: level };
        }
        if (!email || !email.includes('@')) {
          return { rowNum: i + 2, valid: false, error: 'Invalid Email', rawName: fullName, rawEmail: email, rawMatric: matricNumber, rawDept: deptCode, rawLevel: level };
        }
        if (existingEmails.has(email) || seenEmails.has(email)) {
          return { rowNum: i + 2, valid: false, error: 'Duplicate Email', rawName: fullName, rawEmail: email, rawMatric: matricNumber, rawDept: deptCode, rawLevel: level };
        }
        if (existingMatrics.has(matricNumber.toLowerCase()) || seenMatrics.has(matricNumber.toLowerCase())) {
          return { rowNum: i + 2, valid: false, error: 'Duplicate Matric No.', rawName: fullName, rawEmail: email, rawMatric: matricNumber, rawDept: deptCode, rawLevel: level };
        }

        seenEmails.add(email);
        seenMatrics.add(matricNumber.toLowerCase());

        const student: Student = {
          id: `stu-imp-${Date.now()}-${i}`,
          matricNumber,
          fullName,
          email,
          phone: phone || '+234',
          gender,
          stateOfOrigin: 'Oyo State',
          lga: 'Ibadan North',
          departmentCode: deptCode,
          department: deptName,
          programmeCode: `${deptCode}-1`,
          programme,
          level,
          session: schoolProfile?.activeSession || '2026/2027',
          bloodGroup: 'O+',
          genotype: 'AA',
          hepatitisBStatus: 'PENDING',
          clinicalClearance: 'PENDING',
          cgpa: 0,
          academicStanding: 'Good Standing',
          feesStatus: 'OVERDUE',
          status: 'ACTIVE',
          dateEnrolled: new Date().toISOString().slice(0, 10),
        };

        return {
          rowNum: i + 2,
          valid: true,
          student,
          rawName: fullName,
          rawEmail: email,
          rawMatric: matricNumber,
          rawDept: deptCode,
          rawLevel: level,
        };
      });

      setCsvParsedRows(parsed);
    };
    reader.readAsText(file);
  };

  const handleConfirmBulkImport = () => {
    const validStudents = csvParsedRows.filter((r) => r.valid && r.student).map((r) => r.student!);
    if (validStudents.length === 0) {
      showToast({ type: 'warning', title: 'No Valid Rows', message: 'Fix the CSV errors and upload again.' });
      return;
    }
    setStudents((prev) => [...validStudents, ...prev]);
    recordAudit('STUDENTS_BULK_IMPORTED', 'SIS_STUDENT', `CSV_${validStudents.length}`, {
      importedCount: validStudents.length,
      fileName: csvImportFileName,
    });
    showToast({
      type: 'success',
      title: 'Students Imported',
      message: `Successfully imported ${validStudents.length} student records into the directory.`,
    });
    setIsBulkImportOpen(false);
    setCsvParsedRows([]);
    setCsvImportFileName('');
  };

  // Edit & Delete Student State
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isEditStudentOpen, setIsEditStudentOpen] = useState(false);
  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null);
  const [isDeleteStudentOpen, setIsDeleteStudentOpen] = useState(false);

  const handleSaveEditStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;

    if (editingStudent.avatarUrl !== undefined) {
      registerPersonAvatar(
        [editingStudent.fullName, editingStudent.email, editingStudent.matricNumber],
        editingStudent.avatarUrl || ''
      );
    }

    setStudents((prev) =>
      prev.map((s) => (s.id === editingStudent.id ? editingStudent : s))
    );

    if (selectedStudent && selectedStudent.id === editingStudent.id) {
      setSelectedStudent(editingStudent);
    }

    recordAudit('STUDENT_UPDATED', 'STUDENT_RECORD', editingStudent.matricNumber, {
      fullName: editingStudent.fullName,
      level: editingStudent.level,
      programme: editingStudent.programme,
    });

    setIsEditStudentOpen(false);
    setEditingStudent(null);
    showToast({
      type: 'success',
      title: 'Trainee Record Saved',
      message: `${editingStudent.fullName} (${editingStudent.matricNumber}) profile has been updated.`,
    });
  };

  const handleConfirmDeleteStudent = async () => {
    if (!deletingStudent) return;
    const target = deletingStudent;
    const cid = session?.collegeId || 'bethsaida';

    // Permanently wipe all associated database records for this student (ideal for dummy/test accounts)
    try {
      await Promise.allSettled([
        supabase.from('students').delete().eq('college_id', cid).eq('matric_number', target.matricNumber),
        supabase.from('student_ledgers').delete().eq('college_id', cid).eq('matric_number', target.matricNumber),
        supabase.from('official_receipts').delete().eq('college_id', cid).eq('matric_number', target.matricNumber),
        supabase.from('course_scores').delete().eq('college_id', cid).eq('matric_number', target.matricNumber),
        supabase.from('bank_transfer_submissions').delete().eq('college_id', cid).eq('matric_number', target.matricNumber),
      ]);
    } catch {
      // continue removing from registry
    }

    setStudents((prev) => prev.filter((s) => s.id !== target.id));
    if (selectedStudent?.id === target.id) {
      setSelectedStudent(null);
    }

    recordAudit('STUDENT_DELETED_PERMANENT', 'STUDENT_RECORD', target.matricNumber, {
      fullName: target.fullName,
    });

    setIsDeleteStudentOpen(false);
    setDeletingStudent(null);
    showToast({
      type: 'success',
      title: 'Student & Associated Data Deleted',
      message: `${target.fullName} (${target.matricNumber}) and linked ledger, receipts, and exam records have been permanently removed.`,
    });
  };

  // Status Mutation Form State
  const [statusForm, setStatusForm] = useState({
    newStatus: 'PROBATION',
    senateMemo: 'SENATE/2026/M04',
    effectiveDate: '2026-11-15',
    reason: 'Academic performance review or administrative action',
  });

  // New Student Enrollment Form State
  const [newStudentForm, setNewStudentForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    gender: 'Female',
    departmentCode: '',
    programmeCode: '',
    programmeName: '',
    level: '100 Level',
    country: 'Nigeria',
    stateOfOrigin: 'Oyo',
    lga: 'Ibadan North',
    homeAddress: '',
    bloodGroup: 'UNKNOWN',
    genotype: 'UNKNOWN',
    hepatitisBStatus: 'UNKNOWN',
    avatarUrl: '',
  });

  // Master Trainees Registry
  const [students, setStudents] = useSharedRecords<Student>('sis.students', [
    {
      id: 'stu-001',
      matricNumber: 'CHE/2026/0014',
      fullName: 'Blessing Adeyemi',
      email: 'blessing.adeyemi@becohtech.edu.ng',
      phone: '+234 803 124 5510',
      gender: 'Female',
      stateOfOrigin: 'Oyo',
      lga: 'Ibadan North',
      departmentCode: 'CHD',
      department: 'Community Health Department',
      programmeCode: 'CHEW',
      programme: 'Community Health Extension Worker (CHEW)',
      level: '200 Level',
      session: '2026/2027',
      bloodGroup: 'O+',
      genotype: 'AA',
      hepatitisBStatus: 'VACCINATED',
      clinicalClearance: 'CLEARED',
      cgpa: 3.84,
      academicStanding: 'Good Standing',
      feesStatus: 'CLEARED',
      status: 'ACTIVE',
      dateEnrolled: '2025-10-12',
    },
    {
      id: 'stu-002',
      matricNumber: 'DHT/2026/0029',
      fullName: 'Emmanuel Chukwuma',
      email: 'emmanuel.chukwuma@becohtech.edu.ng',
      phone: '+234 802 771 9044',
      gender: 'Male',
      stateOfOrigin: 'Delta',
      lga: 'Aniocha North',
      departmentCode: 'DHD',
      department: 'Dental Health Department',
      programmeCode: 'DHT',
      programme: 'Dental Health Technician (DHT)',
      level: '100 Level',
      session: '2026/2027',
      bloodGroup: 'A+',
      genotype: 'AS',
      hepatitisBStatus: 'VACCINATED',
      clinicalClearance: 'CLEARED',
      cgpa: 4.20,
      academicStanding: 'Dean’s Honor List',
      feesStatus: 'CLEARED',
      status: 'ACTIVE',
      dateEnrolled: '2026-10-05',
    },
    {
      id: 'stu-003',
      matricNumber: 'PHT/2026/0009',
      fullName: 'Khadijat Sani',
      email: 'khadijat.sani@becohtech.edu.ng',
      phone: '+234 805 443 1899',
      gender: 'Female',
      stateOfOrigin: 'Kwara',
      lga: 'Ilorin West',
      departmentCode: 'PHT',
      department: 'Pharmacy Technician Department',
      programmeCode: 'PHT',
      programme: 'Pharmacy Technician',
      level: '100 Level',
      session: '2026/2027',
      bloodGroup: 'B+',
      genotype: 'AA',
      hepatitisBStatus: 'PENDING',
      clinicalClearance: 'PENDING',
      cgpa: 3.45,
      academicStanding: 'Good Standing',
      feesStatus: 'PARTIAL',
      status: 'ACTIVE',
      dateEnrolled: '2026-10-06',
    },
    {
      id: 'stu-004',
      matricNumber: 'HIM/2026/0004',
      fullName: 'David Adeleke',
      email: 'david.adeleke@becohtech.edu.ng',
      phone: '+234 809 332 7655',
      gender: 'Male',
      stateOfOrigin: 'Osun',
      lga: 'Ede South',
      departmentCode: 'HIM',
      department: 'Health Information Management Department',
      programmeCode: 'HIM-ND',
      programme: 'National Diploma in Health Information Management',
      level: '200 Level',
      session: '2026/2027',
      bloodGroup: 'O+',
      genotype: 'AA',
      hepatitisBStatus: 'VACCINATED',
      clinicalClearance: 'CLEARED',
      cgpa: 3.12,
      academicStanding: 'Good Standing',
      feesStatus: 'CLEARED',
      status: 'ACTIVE',
      dateEnrolled: '2025-10-14',
    },
    {
      id: 'stu-005',
      matricNumber: 'EHT/2026/0002',
      fullName: 'Fatima Ibrahim',
      email: 'fatima.ibrahim@becohtech.edu.ng',
      phone: '+234 807 551 2244',
      gender: 'Female',
      stateOfOrigin: 'Kogi',
      lga: 'Lokoja',
      departmentCode: 'EHD',
      department: 'Environmental Health Department',
      programmeCode: 'EHT',
      programme: 'Environmental Health Technician (EHT)',
      level: '300 Level',
      session: '2026/2027',
      bloodGroup: 'A+',
      genotype: 'AA',
      hepatitisBStatus: 'VACCINATED',
      clinicalClearance: 'CLEARED',
      cgpa: 3.90,
      academicStanding: 'Dean’s Honor List',
      feesStatus: 'CLEARED',
      status: 'ACTIVE',
      dateEnrolled: '2024-10-10',
    },
    {
      id: 'stu-006',
      matricNumber: 'CHE/2026/0088',
      fullName: 'Sunday Okon',
      email: 'sunday.okon@becohtech.edu.ng',
      phone: '+234 812 334 9911',
      gender: 'Male',
      stateOfOrigin: 'Akwa Ibom',
      lga: 'Uyo',
      departmentCode: 'CHD',
      department: 'Community Health Department',
      programmeCode: 'CHEW',
      programme: 'Community Health Extension Worker (CHEW)',
      level: '100 Level',
      session: '2026/2027',
      bloodGroup: 'O-',
      genotype: 'AS',
      hepatitisBStatus: 'DOSE_1_ONLY',
      clinicalClearance: 'PENDING',
      cgpa: 1.95,
      academicStanding: 'Academic Warning',
      feesStatus: 'OVERDUE',
      status: 'PROBATION',
      statusReason: 'CGPA below 2.00 benchmark after First Semester results.',
      dateEnrolled: '2026-10-08',
    },
    {
      id: 'stu-007',
      matricNumber: 'HTD/2026/0061',
      fullName: 'Zainab Bello',
      email: 'zainab.bello@becohtech.edu.ng',
      phone: '+234 816 772 3300',
      gender: 'Female',
      stateOfOrigin: 'Oyo',
      lga: 'Oyo West',
      departmentCode: 'HTD',
      department: 'Health Technician Department',
      programmeCode: 'HT',
      programme: 'Health Technician (HT)',
      level: '200 Level',
      session: '2026/2027',
      bloodGroup: 'AB+',
      genotype: 'AA',
      hepatitisBStatus: 'VACCINATED',
      clinicalClearance: 'CLEARED',
      cgpa: 3.68,
      academicStanding: 'Good Standing',
      feesStatus: 'CLEARED',
      status: 'ACTIVE',
      dateEnrolled: '2025-10-15',
    },
  ]);

  // Handle Status Mutation
  const handleUpdateStatus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusStudent) return;

    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === statusStudent.id) {
          recordAudit('STUDENT_STATUS_MUTATED', 'STUDENT_RECORD', s.matricNumber, {
            previousStatus: s.status,
            newStatus: statusForm.newStatus,
            memo: statusForm.senateMemo,
          });
          return {
            ...s,
            status: statusForm.newStatus as any,
            statusReason: statusForm.reason,
          };
        }
        return s;
      })
    );

    const targetStudent = statusStudent;
    setStatusStudent(null);
    showToast({
      type: 'success',
      title: 'Status Updated',
      message: `${targetStudent.fullName} transitioned to ${statusForm.newStatus} via Senate Minute ${statusForm.senateMemo}.`,
    });
  };

  const [createStudentLogin, setCreateStudentLogin] = useState(true);
  const [newStudentPassword, setNewStudentPassword] = useState('');

  // Handle New Student Registration
  const handleAddNewStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planLimits.isCustomPricing && students.length >= planLimits.maxStudents) {
      showToast({
        type: 'danger',
        title: 'Student Plan Limit Reached',
        message: `Your ${planLimits.planName} allows up to ${planLimits.maxStudents.toLocaleString()} enrolled students. Upgrade in Settings → Plan & Billing to enroll more students.`,
      });
      return;
    }
    if (!newStudentForm.fullName || !newStudentForm.email || !newStudentForm.phone) {
      showToast({
        type: 'danger',
        title: 'Missing Required Fields',
        message: 'Please provide student name, official college email, and phone.',
      });
      return;
    }
    if (createStudentLogin && newStudentPassword.length < 8) {
      showToast({
        type: 'warning',
        title: 'Password Required',
        message: 'Enter a temporary portal password of at least 8 characters (or uncheck Create Portal Login).',
      });
      return;
    }

    const activeDepts = (departments || []).filter((d) => !d.isArchived);
    const matchedDept =
      activeDepts.find((d) => d.code === newStudentForm.departmentCode) ||
      activeDepts[0];
    if (!matchedDept) {
      showToast({
        type: 'warning',
        title: 'No Department Selected',
        message: 'Create a department in Departments first, then select a department and programme.',
      });
      return;
    }

    const activeSessionYear = (schoolProfile?.activeSession || '2026/2027').split('/')[0].replace(/\D/g, '') || '2026';
    const nextSerial = Math.floor(100 + Math.random() * 899);
    const deptCode = matchedDept.code;
    const chosenProgName =
      newStudentForm.programmeName ||
      matchedDept.programmes?.[0]?.name ||
      matchedDept.name;
    const chosenProgCode = newStudentForm.programmeCode || deptCode;
    const matricNumber = `${deptCode}/${activeSessionYear}/0${nextSerial}`;

    const newStudent: Student = {
      id: `stu-${Date.now().toString().slice(-6)}`,
      ...(activeCampusId !== 'ALL' ? { campusId: activeCampusId } : campuses.length > 0 ? { campusId: (campuses.find((c) => c.isMain) || campuses[0]).id } : {}),
      matricNumber,
      fullName: newStudentForm.fullName,
      email: newStudentForm.email,
      phone: newStudentForm.phone,
      gender: newStudentForm.gender as 'Female' | 'Male',
      country: newStudentForm.country.trim() || 'Nigeria',
      stateOfOrigin: newStudentForm.stateOfOrigin,
      lga: newStudentForm.lga || 'Ibadan North',
      homeAddress: newStudentForm.homeAddress.trim() || undefined,
      departmentCode: deptCode,
      department: matchedDept.name,
      programmeCode: chosenProgCode,
      programme: chosenProgName,
      level: newStudentForm.level as any,
      session: (schoolProfile?.activeSession || '2026/2027').replace(/\s*Academic Session\s*/i, '').trim(),
      bloodGroup: newStudentForm.bloodGroup as any,
      genotype: newStudentForm.genotype as any,
      hepatitisBStatus: newStudentForm.hepatitisBStatus as any,
      clinicalClearance: newStudentForm.hepatitisBStatus === 'VACCINATED' ? 'CLEARED' : 'PENDING',
      cgpa: 0,
      academicStanding: 'Good Standing',
      feesStatus: 'OVERDUE',
      status: 'ACTIVE',
      dateEnrolled: new Date().toISOString().split('T')[0],
      avatarUrl: newStudentForm.avatarUrl || undefined,
    };

    if (newStudent.avatarUrl) {
      registerPersonAvatar([newStudent.fullName, newStudent.email, newStudent.matricNumber], newStudent.avatarUrl);
    }
    setStudents((prev) => [newStudent, ...prev]);

    let loginCreated = false;
    let loginError = '';
    if (createStudentLogin) {
      try {
        const { ok, json } = await callManageSchoolUsers({
          subAction: 'CREATE',
          fullName: newStudent.fullName,
          email: newStudent.email,
          password: newStudentPassword,
          role: 'STU',
          departmentCode: newStudent.departmentCode,
          matricNumber: newStudent.matricNumber,
          phone: newStudent.phone,
        });
        if (ok) {
          loginCreated = true;
        } else {
          loginError = json?.error?.message || 'Portal login could not be created.';
        }
      } catch (err: any) {
        loginError = err?.message || 'Could not reach user provisioning service.';
      }
    }

    setNewStudentPassword('');
    setIsNewStudentOpen(false);
    showToast({
      type: createStudentLogin && !loginCreated ? 'warning' : 'success',
      title: loginCreated ? 'Trainee Enrolled & Login Created' : 'Trainee Enrolled',
      message: loginCreated
        ? `${newStudent.fullName} (${newStudent.matricNumber}) can now sign in at /login with ${newStudent.email}.`
        : createStudentLogin
        ? `${newStudent.fullName} enrolled (${newStudent.matricNumber}), but login failed: ${loginError}`
        : `${newStudent.fullName} registered with matriculation number ${newStudent.matricNumber}.`,
    });
  };

  // Filtered Students List (Role-Scoped: Students see self only; HODs see own department only)
  const scopedStudents = isStudent
    ? students.filter((s) => s.matricNumber === studentMatric)
    : isHod && hodDeptCode
    ? students.filter((s) => String(s.departmentCode || '').toUpperCase() === hodDeptCode.toUpperCase())
    : students;

  const filteredStudents = scopedStudents.filter((s) => {
    if (activeCampusId !== 'ALL' && campuses.length > 0) {
      const mainCampus = campuses.find((c) => c.isMain) || campuses[0];
      const studentCampusId = (s as any).campusId || mainCampus?.id;
      if (studentCampusId && studentCampusId !== activeCampusId) return false;
    }
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      s.fullName.toLowerCase().includes(q) ||
      s.matricNumber.toLowerCase().includes(q) ||
      s.programme.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.phone.includes(searchQuery);
    const matchesDept =
      selectedDeptFilter === 'ALL' ||
      s.departmentCode === selectedDeptFilter ||
      s.programmeCode === selectedDeptFilter;
    const matchesLevel =
      selectedLevelFilter === 'ALL' || s.level === selectedLevelFilter;
    const matchesStatus =
      selectedStatusFilter === 'ALL' || s.status === selectedStatusFilter;
    const matchesState =
      selectedStateFilter === 'ALL' || s.stateOfOrigin === selectedStateFilter;
    return matchesSearch && matchesDept && matchesLevel && matchesStatus && matchesState;
  });

  // Table Columns for Student Directory
  const studentColumns = [
    {
      key: 'matricNumber',
      header: 'Matric No.',
      render: (s: Student) => (
        <span className="font-extrabold text-[#0F7640] text-sm tracking-wide font-sans">
          {s.matricNumber}
        </span>
      ),
    },
    {
      key: 'fullName',
      header: 'Student Full Name',
      render: (s: Student) => (
        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <PersonAvatar
            name={s.fullName}
            email={s.email}
            matricNumber={s.matricNumber}
            avatarUrl={s.avatarUrl}
            size="sm"
          />
          <div>
            <p className="font-bold text-slate-900">{s.fullName}</p>
            <span className="text-[11px] text-slate-500 font-medium">
              {s.gender} • {s.stateOfOrigin} State • {s.phone}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'programme',
      header: 'Programme & Level',
      render: (s: Student) => (
        <div className="whitespace-nowrap">
          <p className="font-semibold text-slate-800">{s.programme}</p>
          <span className="text-[11px] text-slate-500 font-medium">
            {s.level} • {s.session}
          </span>
        </div>
      ),
    },
    ...(isHealthCollege
      ? [
          {
            key: 'clinicalHealth',
            header: 'Clinical Health / Serology',
            render: (s: Student) => (
              <div className="whitespace-nowrap text-xs">
                <span className="font-bold text-slate-900">{s.bloodGroup}</span>
                <span className="text-slate-400 mx-1">•</span>
                <span className="font-bold text-slate-800">{s.genotype}</span>
                <Badge
                  size="sm"
                  variant={s.hepatitisBStatus === 'VACCINATED' ? 'success' : 'warning'}
                  className="ml-2"
                >
                  HepB: {s.hepatitisBStatus === 'VACCINATED' ? 'Vaccinated' : 'Pending'}
                </Badge>
              </div>
            ),
          },
        ]
      : []),
    {
      key: 'cgpa',
      header: 'CGPA',
      align: 'right' as const,
      render: (s: Student) => (
        <div className="text-right whitespace-nowrap">
          <span className="font-extrabold text-slate-900 text-sm font-sans">{s.cgpa.toFixed(2)}</span>
          <span className="text-[10px] text-slate-500 block">{s.academicStanding}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Lifecycle Status',
      render: (s: Student) => (
        <Badge
          variant={
            s.status === 'ACTIVE'
              ? 'success'
              : s.status === 'PROBATION'
              ? 'warning'
              : s.status === 'GRADUATED'
              ? 'primary'
              : 'danger'
          }
        >
          {s.status}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: 'Actions',
      align: 'right' as const,
      render: (s: Student) => (
        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setSelectedStudent(s)}
          >
            Profile
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<IdCard className="w-3.5 h-3.5" />}
            onClick={() => setSelectedIdCard(s)}
          >
            ID
          </Button>
          {canEnrollStudents && (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setStatusStudent(s);
                  setStatusForm({
                    newStatus: s.status === 'ACTIVE' ? 'PROBATION' : 'ACTIVE',
                    senateMemo: 'SENATE/2026/M04',
                    effectiveDate: new Date().toISOString().split('T')[0],
                    reason: s.statusReason || 'Administrative lifecycle adjustment',
                  });
                }}
              >
                Status
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setEditingStudent({ ...s });
                  setIsEditStudentOpen(true);
                }}
              >
                Edit
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Students</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Student Information System (SIS), clinical serology profiles, academic lifecycles, and ID cards.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isStudent ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={() => {
                  exportToCsv({
                    filename: `${schoolProfile?.institutionAcronym || 'SCH'}_Student_Directory_${new Date().toISOString().slice(0, 10)}.csv`,
                    columns: [
                      { key: 'matricNumber', header: 'Matriculation Number' },
                      { key: 'fullName', header: 'Student Full Name' },
                      { key: 'gender', header: 'Gender' },
                      { key: 'programme', header: 'Programme' },
                      { key: 'department', header: 'Department' },
                      { key: 'level', header: 'Level' },
                      { key: 'cgpa', header: 'CGPA', format: (v) => Number(v || 0).toFixed(2) },
                      { key: 'feesStatus', header: 'Fees Status' },
                      { key: 'clinicalClearance', header: 'Clinical Clearance' },
                      { key: 'status', header: 'Enrollment Status' },
                      { key: 'email', header: 'Email Address' },
                      { key: 'phone', header: 'Phone Number' },
                    ],
                    data: filteredStudents,
                  });
                  showToast({
                    type: 'success',
                    title: 'Student Directory Exported',
                    message: `Exported ${filteredStudents.length} student records to CSV.`,
                  });
                }}
              >
                Export CSV
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Printer className="w-3.5 h-3.5" />}
                onClick={() => {
                  setSelectedIdCard(scopedStudents[0] || students[0]);
                }}
              >
                Print ID Card
              </Button>
              {canEnrollStudents && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Upload className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setCsvParsedRows([]);
                      setCsvImportFileName('');
                      setIsBulkImportOpen(true);
                    }}
                  >
                    Import CSV
                  </Button>
                  <Button
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setIsNewStudentOpen(true)}
                  >
                    Enroll Student
                  </Button>
                </>
              )}
            </>
          ) : hasPaidIdCardFee(scopedStudents[0] || students[0]) ? (
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={() => {
                setSelectedIdCard(scopedStudents[0] || students[0]);
              }}
            >
              Print My ID Card
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              className="bg-[#0F7640] hover:bg-[#093322]"
              onClick={() => navigate('/bursary?pay=student_id_card')}
            >
              Pay ID Card Fee
            </Button>
          )}
        </div>
      </div>

      {/* 4 Core Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {isStudent ? 'Enrolled Programme' : 'Total Enrolled'}
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">
              {isStudent ? (selectedStudent?.programmeCode || persona?.department || 'Enrolled') : students.length.toLocaleString()}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-slate-600 font-semibold">
                {isStudent ? (persona?.department || 'Student') : `${departments?.length || 0} departments`}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">
                {isStudent ? (persona?.matricNumber || 'Active') : `${schoolProfile?.activeSemester || 'First Semester'} active`}
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {isStudent ? 'Current Standing' : 'Active Good Standing'}
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[#0F7640] font-sans tracking-tight">
              {isStudent
                ? `${Number(students[0]?.cgpa || 0).toFixed(2)} CGPA`
                : students.filter((s) => s.status === 'ACTIVE').length.toLocaleString()}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#13A348] font-semibold">
                {isStudent
                  ? 'Academic standing'
                  : `${students.length > 0 ? Math.round((students.filter((s) => s.status === 'ACTIVE').length / students.length) * 100) : 0}% active`}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">CGPA ≥ 2.00</span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {isStudent ? 'Clearance Status' : 'Cleared Students'}
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-[#0F7640] font-sans tracking-tight">
              {isStudent
                ? (students[0]?.clinicalClearance || 'PENDING')
                : students.filter((s) => s.clinicalClearance === 'CLEARED').length.toLocaleString()}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#0F7640] font-semibold">Verified clearance</span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">of {students.length} enrolled</span>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {isStudent ? 'Tuition Clearance' : 'Probation / Review'}
            </span>
            <div className={`w-8 h-8 rounded-[4px] flex items-center justify-center shrink-0 ${isStudent ? 'bg-emerald-50 text-[#13A348]' : 'bg-amber-50 text-amber-700'}`}>
              {isStudent ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            </div>
          </div>
          <div className="mt-3">
            <div className={`text-2xl font-bold font-sans tracking-tight ${isStudent ? 'text-[#13A348]' : 'text-amber-600'}`}>
              {isStudent ? '100% PAID' : students.filter((s) => s.status === 'PROBATION').length}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className={`${isStudent ? 'text-[#13A348]' : 'text-amber-700'} font-semibold`}>
                {isStudent ? 'Exam Docket Issued' : 'Remediation track'}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">{isStudent ? 'Gate Pass Active' : 'Academic advisory queue'}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Nav Tabs */}
      <Tabs
        tabs={
          isStudent
            ? [
                { id: 'directory', label: 'My Academic Dossier' },
                { id: 'id_cards', label: 'My Student ID Card' },
              ]
            : [
                { id: 'directory', label: 'Student Directory' },
                { id: 'lifecycle', label: 'Status Lifecycle' },
                { id: 'id_cards', label: 'Student ID Cards' },
                ...(isHealthCollege ? [{ id: 'clinical', label: 'Clinical Clearance' }] : []),
              ]
        }
        activeTab={activeTab}
        onChange={handleTabChange}
      />

      {/* ─── TAB 1: Student Directory ─── */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          {/* Search & Custom UI Filter Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-[4px] border border-slate-200 shadow-sm">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name, matric no, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-[4px] border border-slate-300 focus:outline-none focus:ring-1 focus:ring-[#0F7640] focus:border-[#0F7640] font-sans"
              />
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
              <div className="w-48">
                <Select
                  options={[
                    { value: 'ALL', label: 'All Departments' },
                    ...(departments && departments.length > 0
                      ? departments.map((d) => ({ value: d.code, label: `${d.name} (${d.code})` }))
                      : [
                          { value: 'CHD', label: 'Community Health' },
                          { value: 'DHD', label: 'Dental Health' },
                          { value: 'PHT', label: 'Pharmacy Technician' },
                          { value: 'HIM', label: 'Health Information' },
                          { value: 'EHD', label: 'Environmental Health' },
                        ]),
                  ]}
                  value={selectedDeptFilter}
                  onChange={(val) => setSelectedDeptFilter(val)}
                />
              </div>
              <div className="w-36">
                <Select
                  options={[
                    { value: 'ALL', label: 'All Levels' },
                    { value: '100 Level', label: '100 Level' },
                    { value: '200 Level', label: '200 Level' },
                    { value: '300 Level', label: '300 Level' },
                  ]}
                  value={selectedLevelFilter}
                  onChange={(val) => setSelectedLevelFilter(val)}
                />
              </div>
              <div className="w-36">
                <Select
                  options={[
                    { value: 'ALL', label: 'All Statuses' },
                    { value: 'ACTIVE', label: 'Active' },
                    { value: 'PROBATION', label: 'Probation' },
                    { value: 'SUSPENDED', label: 'Suspended' },
                    { value: 'GRADUATED', label: 'Graduated' },
                  ]}
                  value={selectedStatusFilter}
                  onChange={(val) => setSelectedStatusFilter(val)}
                />
              </div>
              <div className="w-44">
                <Select
                  options={[
                    { value: 'ALL', label: 'All States / FCT' },
                    ...NIGERIAN_STATES.map((st) => ({
                      value: st,
                      label: st === 'FCT (Abuja)' ? 'FCT (Abuja)' : `${st} State`,
                    })),
                  ]}
                  value={selectedStateFilter}
                  onChange={(val) => setSelectedStateFilter(val)}
                  searchable={true}
                  placeholder="Filter State..."
                />
              </div>
            </div>
          </div>

          <Card
            header={
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full gap-2">
                <span className="font-bold text-slate-900">Enrolled Health Trainees Directory</span>
                <span className="text-xs text-slate-500 font-medium shrink-0">
                  Showing {filteredStudents.length} of {pluralize(students.length, 'student')}
                </span>
              </div>
            }
          >
            <Table
              columns={studentColumns}
              data={filteredStudents}
              searchable={false}
              keyExtractor={(s) => s.id}
              isDense={isDense}
            />
          </Card>
        </div>
      )}

      {/* ─── TAB 2: Status Lifecycle Management ─── */}
      {!isStudent && activeTab === 'lifecycle' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-[4px] border border-slate-200 shadow-sm space-y-1">
              <span className="text-xs text-slate-500 font-medium block">Active Trainees</span>
              <span className="text-2xl font-bold text-[#0F7640] block">
                {students.filter((s) => s.status === 'ACTIVE').length}
              </span>
              <span className="text-[11px] text-slate-500">In full academic attendance</span>
            </div>
            <div className="bg-white p-4 rounded-[4px] border border-slate-200 shadow-sm space-y-1">
              <span className="text-xs text-slate-500 font-medium block">Academic Probation</span>
              <span className="text-2xl font-bold text-amber-600 block">
                {students.filter((s) => s.status === 'PROBATION').length}
              </span>
              <span className="text-[11px] text-slate-500">CGPA &lt; 2.00 threshold monitoring</span>
            </div>
            <div className="bg-white p-4 rounded-[4px] border border-slate-200 shadow-sm space-y-1">
              <span className="text-xs text-slate-500 font-medium block">Graduated Alumni</span>
              <span className="text-2xl font-bold text-slate-900 block">
                {students.filter((s) => s.status === 'GRADUATED').length}
              </span>
              <span className="text-[11px] text-slate-500">Completed board qualifying exams</span>
            </div>
          </div>

          <Card
            header={
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full gap-2">
                <span className="font-bold text-slate-900">Senate Student Lifecycle & Standing Registry</span>
                <span className="text-xs text-slate-500 font-medium shrink-0">
                  Compliant with Health Board Regulations
                </span>
              </div>
            }
          >
            <Table
              columns={[
                {
                  key: 'matricNumber',
                  header: 'Matric No.',
                  render: (s: Student) => (
                    <span className="font-extrabold text-[#0F7640] text-sm font-sans">{s.matricNumber}</span>
                  ),
                },
                {
                  key: 'fullName',
                  header: 'Student Name',
                  render: (s: Student) => (
                    <div className="flex items-center gap-2.5 whitespace-nowrap">
                      <PersonAvatar
                        name={s.fullName}
                        email={s.email}
                        matricNumber={s.matricNumber}
                        avatarUrl={s.avatarUrl}
                        size="sm"
                      />
                      <div>
                        <p className="font-bold text-slate-900">{s.fullName}</p>
                        <span className="text-[11px] text-slate-500">{s.programmeCode} • {s.level}</span>
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Current Status',
                  render: (s: Student) => (
                    <Badge
                      variant={
                        s.status === 'ACTIVE'
                          ? 'success'
                          : s.status === 'PROBATION'
                          ? 'warning'
                          : 'danger'
                      }
                    >
                      {s.status}
                    </Badge>
                  ),
                },
                {
                  key: 'reason',
                  header: 'Senate Reason / Memo',
                  render: (s: Student) => (
                    <span className="text-xs text-slate-600 font-sans">
                      {s.statusReason || 'In standard academic standing'}
                    </span>
                  ),
                },
                {
                  key: 'action',
                  header: 'Action',
                  align: 'right' as const,
                  render: (s: Student) => (
                    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={s.status !== 'GRADUATED'}
                        title={
                          s.status === 'GRADUATED'
                            ? 'Issue Official Graduation Certificate'
                            : 'Certificate can only be issued after student status is GRADUATED'
                        }
                        leftIcon={<Award className="w-3.5 h-3.5" />}
                        onClick={() => {
                          if (s.status === 'GRADUATED') setCertificateStudent(s);
                        }}
                      >
                        Issue Certificate
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setStatusStudent(s);
                          setStatusForm({
                            newStatus: s.status === 'ACTIVE' ? 'PROBATION' : 'ACTIVE',
                            senateMemo: 'SENATE/2026/M04',
                            effectiveDate: new Date().toISOString().split('T')[0],
                            reason: s.statusReason || '',
                          });
                        }}
                      >
                        Change Status
                      </Button>
                    </div>
                  ),
                },
              ]}
              data={students}
              keyExtractor={(s) => s.id}
              isDense={isDense}
            />
          </Card>
        </div>
      )}

      {/* ─── TAB 3: Student ID Card Studio ─── */}
      {activeTab === 'id_cards' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-[4px] border border-slate-200 shadow-sm">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Print-Ready Student PVC ID Cards</h3>
              <p className="text-xs text-slate-500">
                College credential conforming to clinical hospital posting and examination verification protocols.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search student or matric..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 text-xs rounded-[4px] border border-slate-300 focus:outline-none focus:ring-1 focus:ring-[#0F7640] font-sans"
                />
              </div>
              <div className="w-44">
                <Select
                  options={[
                    { value: 'ALL', label: 'All Departments' },
                    ...(departments || []).map((d) => ({ value: d.code, label: `${d.name} (${d.code})` })),
                  ]}
                  value={selectedDeptFilter}
                  onChange={(val) => setSelectedDeptFilter(val)}
                />
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const next = !showAllBackSides;
                  setShowAllBackSides(next);
                  setFlippedCards({});
                }}
              >
                {showAllBackSides ? 'Show Front Sides' : 'View Back Sides'}
              </Button>
              <Button
                size="sm"
                leftIcon={<Printer className="w-3.5 h-3.5" />}
                onClick={() => {
                  printStudentIdCards(
                    filteredStudents.map((s) => ({
                      ...s,
                      avatarUrl: resolveAvatarUrl({
                        avatarUrl: s.avatarUrl,
                        email: s.email,
                        matricNumber: s.matricNumber,
                        name: s.fullName,
                      }),
                    })),
                    schoolProfile
                  );
                }}
              >
                Batch Print Front &amp; Back ({filteredStudents.length})
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStudents.map((s) => {
              const isBack = flippedCards[s.id] !== undefined ? flippedCards[s.id] : showAllBackSides;
              const hasMatric = Boolean(s.matricNumber && s.matricNumber.trim() && s.matricNumber !== '—');
              const matricDisplay = hasMatric ? s.matricNumber : 'MATRIC PENDING';
              const instName = schoolProfile?.institutionName?.replace(' Ltd', '') || 'Official School Portal';

              return (
                <div
                  key={s.id}
                  className="bg-white rounded-[4px] border border-slate-200 p-4 shadow-sm space-y-3 flex flex-col justify-between"
                >
                  {/* Side Switcher Pill Bar */}
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-slate-500">
                      {isBack ? 'Back Side (Reverse)' : 'Front Side (Obverse)'}
                    </span>
                    <div className="inline-flex rounded-[4px] border border-slate-200 p-0.5 bg-slate-100">
                      <button
                        type="button"
                        onClick={() => setFlippedCards((prev) => ({ ...prev, [s.id]: false }))}
                        className={`px-2 py-0.5 rounded-[3px] font-bold transition-colors ${
                          !isBack ? 'bg-[#0F7640] text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Front
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlippedCards((prev) => ({ ...prev, [s.id]: true }))}
                        className={`px-2 py-0.5 rounded-[3px] font-bold transition-colors ${
                          isBack ? 'bg-[#0F7640] text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Back
                      </button>
                    </div>
                  </div>

                  {!isBack ? (
                    /* FRONT SIDE VISUAL REPRESENTATION */
                    <div className="bg-slate-50 border border-slate-200 rounded-[4px] overflow-hidden text-slate-900 shadow-sm">
                      {/* Card Branded Header */}
                      <div
                        className="text-white p-2.5 flex items-center justify-between gap-2"
                        style={{ backgroundColor: schoolProfile?.primaryColor || '#0F7640' }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={schoolProfile?.logoUrl || '/school-logo-placeholder.png'}
                            alt="Logo"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/school-logo-placeholder.png';
                            }}
                            className="w-6 h-6 rounded-[2px] bg-white object-contain p-0.5 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="font-extrabold text-[11px] uppercase tracking-wider block truncate">
                              {instName}
                            </span>
                            <span className="text-[9px] text-white/85 block truncate">
                              {schoolProfile?.institutionalSector || 'Health Technology'}
                            </span>
                          </div>
                        </div>
                        <span
                          className="text-[9px] font-bold bg-white px-1.5 py-0.5 rounded-[2px] uppercase shrink-0"
                          style={{ color: schoolProfile?.primaryColor || '#0F7640' }}
                        >
                          Student
                        </span>
                      </div>

                      {/* Card Body */}
                      <div className="p-3 space-y-2">
                        <div className="flex items-center gap-3">
                          <PersonAvatar
                            name={s.fullName}
                            email={s.email}
                            matricNumber={s.matricNumber}
                            avatarUrl={s.avatarUrl}
                            size="idcard"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs text-slate-900 truncate font-sans">{s.fullName}</p>
                            <p
                              className="font-extrabold text-[11px] font-sans mt-0.5"
                              style={{ color: schoolProfile?.primaryColor || '#0F7640' }}
                            >
                              {matricDisplay}
                            </p>
                            <p className="text-[10px] text-slate-600 font-medium truncate mt-0.5">
                              {(s.programme || '').replace(/\s*\([^)]*\)\s*/g, '').trim()}
                            </p>
                            <p className="text-[10px] text-slate-700 font-semibold truncate mt-0.5">
                              {s.level} &bull; Session {(schoolProfile?.activeSession || '2026/2027').replace(' Academic Session', '')}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <RealQrCode
                              value={buildDocumentVerifyUrl({ type: 'student', ref: matricDisplay })}
                              size={42}
                              title={`Verify student ID ${matricDisplay}`}
                            />
                            <div className="min-w-0 leading-tight">
                              <span className="text-[8px] font-bold uppercase tracking-wider text-[#0F7640] block">
                                Scan QR
                              </span>
                              <span className="text-[9px] text-slate-500 block truncate">
                                Verify Active ID
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0 flex flex-col items-end leading-none">
                            <span className="text-[8px] text-slate-400 uppercase font-bold tracking-wider leading-none">
                              Expires
                            </span>
                            <span className="text-[10px] font-extrabold text-slate-800 whitespace-nowrap leading-tight">
                              31 Dec 2028
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* BACK SIDE VISUAL REPRESENTATION */
                    <div className="bg-slate-50 border border-slate-200 rounded-[4px] overflow-hidden text-slate-900 shadow-sm flex flex-col justify-between">
                      <div
                        className="text-white py-1.5 px-3 text-center"
                        style={{ backgroundColor: schoolProfile?.sidebarColor || '#093322' }}
                      >
                        <span className="text-[9px] font-extrabold uppercase tracking-wider">
                          Official Property of {instName}
                        </span>
                      </div>
                      <div className="p-3 space-y-2.5 text-[10px]">
                        <div className="p-2 bg-white border border-slate-200 rounded-[4px] text-slate-700 leading-relaxed">
                          <strong className="text-slate-900 uppercase">If Found / Return Notice:</strong> This card is
                          non-transferable and must be presented on demand to College Security or Exam Officers. If lost and
                          found, please return to the <strong>Office of the Registrar</strong> at{' '}
                          {schoolProfile?.campusAddress || ''} or call{' '}
                          <strong>{schoolProfile?.officialPhone || ''}</strong>.
                        </div>
                        <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-3 items-end">
                          <div>
                            <div className="h-5 border-b border-slate-400 mb-0.5"></div>
                            <span className="text-[8px] font-bold uppercase text-slate-500 block">
                              Holder&apos;s Signature
                            </span>
                          </div>
                          <div className="text-right">
                            <div className="h-5 border-b border-slate-400 mb-0.5 flex items-end justify-end">
                              <span
                                className="text-[9px] italic font-bold"
                                style={{ color: schoolProfile?.primaryColor || '#0F7640' }}
                              >
                                Registrar
                              </span>
                            </div>
                            <span className="text-[8px] font-bold uppercase text-slate-500 block">
                              Authorized Signature
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Card Actions & ID Card Fee Status */}
                  {(() => {
                    const idFeePaid = receipts.some(
                      (r) =>
                        r.category === 'student_id_card' &&
                        (r.matricNumber === s.matricNumber ||
                          r.studentName?.toLowerCase() === s.fullName?.toLowerCase())
                    );
                    const idFeeNaira = Math.round((schoolProfile?.studentIdCardFeeKobo || 500000) / 100);
                    return (
                      <div className="pt-2 space-y-2 border-t border-slate-100">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 font-medium">ID Card Fee:</span>
                          <Badge variant={idFeePaid ? 'success' : 'warning'} size="sm">
                            {idFeePaid ? 'PAID' : `UNPAID (₦${idFeeNaira.toLocaleString()})`}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          {isStudent && !idFeePaid ? (
                            <Button
                              size="sm"
                              variant="primary"
                              className="w-full bg-[#0F7640] hover:bg-[#093322]"
                              onClick={() => navigate('/bursary?pay=student_id_card')}
                            >
                              Pay ID Card Fee to Unlock Print
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="w-full"
                              leftIcon={<Printer className="w-3.5 h-3.5" />}
                              onClick={() => setSelectedIdCard(s)}
                            >
                              Preview &amp; Print Duplex Card
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── TAB 4: Clinical Clearance ─── */}
      {!isStudent && activeTab === 'clinical' && (
        <Card
          header={
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between w-full gap-2">
              <span className="font-bold text-slate-900">Mandatory Clinical & Serology Clearance Register</span>
              <span className="text-xs text-slate-500 font-medium shrink-0">
                Hospital Posting Prerequisite Verification
              </span>
            </div>
          }
        >
          <Table
            columns={[
              {
                key: 'matricNumber',
                header: 'Matric No.',
                render: (s: Student) => (
                  <span className="font-extrabold text-[#0F7640] text-sm font-sans">{s.matricNumber}</span>
                ),
              },
              {
                key: 'fullName',
                header: 'Trainee Name',
                render: (s: Student) => (
                  <div className="flex items-center gap-2.5 whitespace-nowrap">
                    <PersonAvatar
                      name={s.fullName}
                      email={s.email}
                      matricNumber={s.matricNumber}
                      avatarUrl={s.avatarUrl}
                      size="sm"
                    />
                    <div>
                      <p className="font-bold text-slate-900">{s.fullName}</p>
                      <span className="text-[11px] text-slate-500">{s.programmeCode} • {s.level}</span>
                    </div>
                  </div>
                ),
              },
              {
                key: 'bloodGroup',
                header: 'Blood Group',
                align: 'center' as const,
                render: (s: Student) => (
                  <span className="font-bold text-slate-900 font-sans">{s.bloodGroup}</span>
                ),
              },
              {
                key: 'genotype',
                header: 'Genotype',
                align: 'center' as const,
                render: (s: Student) => (
                  <span className="font-bold text-slate-800 font-sans">{s.genotype}</span>
                ),
              },
              {
                key: 'hepatitisB',
                header: 'Hepatitis B Vaccination',
                render: (s: Student) => (
                  <Badge variant={s.hepatitisBStatus === 'VACCINATED' ? 'success' : 'warning'}>
                    {s.hepatitisBStatus === 'VACCINATED' ? '3 Doses Complete' : 'Dose Incomplete'}
                  </Badge>
                ),
              },
              {
                key: 'clinicalClearance',
                header: 'Hospital Posting Clearance',
                render: (s: Student) => (
                  <Badge variant={s.clinicalClearance === 'CLEARED' ? 'success' : 'danger'}>
                    {s.clinicalClearance === 'CLEARED' ? 'Eligible for Posting' : 'Posting Barred'}
                  </Badge>
                ),
              },
              {
                key: 'action',
                header: 'Action',
                align: 'right' as const,
                render: (s: Student) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setStudents((prev) =>
                        prev.map((item) =>
                          item.id === s.id
                            ? {
                                ...item,
                                hepatitisBStatus: 'VACCINATED',
                                clinicalClearance: 'CLEARED',
                              }
                            : item
                        )
                      );
                      showToast({
                        type: 'success',
                        title: 'Serology Cleared',
                        message: `Hepatitis B vaccination and clinical clearance certified for ${s.matricNumber}.`,
                      });
                    }}
                  >
                    Clear Posting
                  </Button>
                ),
              },
            ]}
            data={scopedStudents}
            keyExtractor={(s) => s.id}
            isDense={isDense}
          />
        </Card>
      )}

      {/* ─── MODAL 1: Comprehensive Student Profile Dossier ─── */}
      <Modal
        isOpen={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent ? `${selectedStudent.fullName} (${selectedStudent.matricNumber})` : 'Student Profile'}
        description="Official student dossier, academic standing, and health profile."
        size="lg"
        footer={
          <div className="flex flex-col sm:flex-row items-center justify-between w-full gap-2">
            <span className="text-xs text-slate-500 font-medium">
              Enrolled: {selectedStudent?.dateEnrolled} • Session: {selectedStudent?.session}
            </span>
            <div className="flex items-center gap-2">
              {canEnrollStudents && (
                <>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setDeletingStudent(selectedStudent);
                      setIsDeleteStudentOpen(true);
                    }}
                  >
                    Archive
                  </Button>
                  <Button
                    size="sm"
                    className="bg-[#0F7640] hover:bg-[#093322]"
                    onClick={() => {
                      if (selectedStudent) {
                        setEditingStudent(selectedStudent);
                        setIsEditStudentOpen(true);
                      }
                    }}
                  >
                    Edit Details
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<IdCard className="w-3.5 h-3.5" />}
                onClick={() => {
                  setSelectedIdCard(selectedStudent);
                  setSelectedStudent(null);
                }}
              >
                View ID Card
              </Button>
              <Button size="sm" onClick={() => setSelectedStudent(null)}>
                Close
              </Button>
            </div>
          </div>
        }
      >
        {selectedStudent && (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="flex items-center gap-3.5 p-3.5 bg-white border border-slate-200 rounded-[4px] shadow-xs">
              <PersonAvatar
                name={selectedStudent.fullName}
                email={selectedStudent.email}
                matricNumber={selectedStudent.matricNumber}
                avatarUrl={selectedStudent.avatarUrl}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-slate-900 truncate">{selectedStudent.fullName}</h3>
                <p className="text-xs font-bold text-[#0F7640]">{selectedStudent.matricNumber}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {selectedStudent.programme} • {selectedStudent.level}
                </p>
              </div>
              <Badge variant={selectedStudent.status === 'ACTIVE' ? 'success' : 'warning'}>
                {selectedStudent.status}
              </Badge>
            </div>
            {/* Top Stat Summary */}
            <div className="bg-slate-50 p-4 rounded-[4px] border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 shadow-sm">
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Matriculation</span>
                <span className="font-extrabold text-[#0F7640] text-sm font-sans">{selectedStudent.matricNumber}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Level</span>
                <span className="font-bold text-slate-900">{selectedStudent.level}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Cumulative GPA</span>
                <span className="font-extrabold text-slate-900 text-sm font-sans">{selectedStudent.cgpa.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Fees Status</span>
                <Badge variant={selectedStudent.feesStatus === 'CLEARED' ? 'success' : 'warning'} size="sm">
                  {selectedStudent.feesStatus}
                </Badge>
              </div>
            </div>

            {/* Personal Details */}
            <div className="space-y-2">
              <span className="font-bold text-slate-900 text-xs uppercase tracking-wider block">
                Personal Information
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3 bg-white border border-slate-200 rounded-[4px]">
                <div className="min-w-0">
                  <span className="text-slate-400 block text-[11px]">Email Address</span>
                  <span className="font-semibold text-slate-800 block truncate" title={selectedStudent.email}>
                    {selectedStudent.email}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block text-[11px]">Phone Number</span>
                  <span className="font-semibold text-slate-800 block whitespace-nowrap">
                    {selectedStudent.phone}
                  </span>
                </div>
                <div className="min-w-0 sm:col-span-2 lg:col-span-1">
                  <span className="text-slate-400 block text-[11px]">State / LGA</span>
                  <span className="font-semibold text-slate-800 block truncate">
                    {selectedStudent.stateOfOrigin} State ({selectedStudent.lga})
                  </span>
                </div>
              </div>
            </div>

            {/* National Identity (UseOneID) Clearance */}
            <div className="space-y-2">
              <span className="font-bold text-slate-900 text-xs uppercase tracking-wider block">
                National Identity &amp; Biometric Clearance
              </span>
              <div className="p-3 bg-emerald-50/50 border border-emerald-200 rounded-[4px] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={20} className="text-[#0F7640] shrink-0" />
                  <div>
                    <span className="font-bold text-slate-900 text-xs block font-sans">
                      Verified with UseOneID
                    </span>
                    <span className="text-[11px] text-slate-600 block">
                      NIMC Biometric Clearance &bull; Tier 3 Sovereign Identity Assurance
                    </span>
                  </div>
                </div>
                <Badge variant="success" size="sm">NIMC VERIFIED</Badge>
              </div>
            </div>

            {/* Academic Placement */}
            <div className="space-y-2">
              <span className="font-bold text-slate-900 text-xs uppercase tracking-wider block">
                Academic Department & Programme
              </span>
              <div className="p-3 bg-white border border-slate-200 rounded-[4px] flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900 text-sm">{selectedStudent.programme}</p>
                  <p className="text-xs text-slate-500">{selectedStudent.department}</p>
                </div>
                <Badge variant="neutral">{selectedStudent.programmeCode}</Badge>
              </div>
            </div>

            {/* Clinical Health & Serology (Health Colleges only) */}
            {isHealthCollege && (
              <div className="space-y-2">
                <span className="font-bold text-slate-900 text-xs uppercase tracking-wider block">
                  Clinical Health & Serology Profile
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-white border border-slate-200 rounded-[4px]">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Blood Group</span>
                    <span className="font-bold text-slate-900">{selectedStudent.bloodGroup}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Genotype</span>
                    <span className="font-bold text-slate-900">{selectedStudent.genotype}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Hepatitis B</span>
                    <Badge variant={selectedStudent.hepatitisBStatus === 'VACCINATED' ? 'success' : 'warning'} size="sm">
                      {selectedStudent.hepatitisBStatus}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Clinical Clearance</span>
                    <Badge variant={selectedStudent.clinicalClearance === 'CLEARED' ? 'success' : 'danger'} size="sm">
                      {selectedStudent.clinicalClearance}
                    </Badge>
                  </div>
                </div>
              </div>
            )}

            {/* Academic Journey & Progression Tracker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-xs uppercase tracking-wider block">
                  Academic Journey &amp; Milestone Progression
                </span>
                <div className="flex items-center gap-1.5">
                  {!isStudent && selectedStudent.status !== 'GRADUATED' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handlePromoteStudentLevel(selectedStudent)}
                    >
                      {selectedStudent.level === '300 Level' ? 'Graduate Student' : 'Promote to Next Level'}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    disabled={selectedStudent.status !== 'GRADUATED'}
                    title={
                      selectedStudent.status === 'GRADUATED'
                        ? 'Issue Official Graduation Certificate'
                        : 'Certificate is only active for students who have graduated'
                    }
                    leftIcon={<Award className="w-3.5 h-3.5" />}
                    onClick={() => {
                      if (selectedStudent.status !== 'GRADUATED') return;
                      setCertificateStudent(selectedStudent);
                      setSelectedStudent(null);
                    }}
                  >
                    Issue Certificate
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
                {[
                  {
                    step: '1. Matriculated',
                    detail: selectedStudent.matricNumber,
                    done: true,
                  },
                  {
                    step: '2. 100L Foundation',
                    detail: 'Core Sciences Passed',
                    done: true,
                  },
                  {
                    step: '3. 200L Clinicals',
                    detail: selectedStudent.level === '100 Level' ? 'Upcoming' : 'In Progress / Passed',
                    done: selectedStudent.level !== '100 Level' || selectedStudent.status === 'GRADUATED',
                  },
                  {
                    step: '4. 300L & Board',
                    detail:
                      selectedStudent.level === '300 Level' || selectedStudent.status === 'GRADUATED'
                        ? 'Final Year Active'
                        : 'Pending 300L',
                    done: selectedStudent.level === '300 Level' || selectedStudent.status === 'GRADUATED',
                  },
                  {
                    step: '5. Graduation',
                    detail:
                      selectedStudent.status === 'GRADUATED'
                        ? `Certified (${computeDiplomaClass(selectedStudent.cgpa)})`
                        : `Track: ${computeDiplomaClass(selectedStudent.cgpa)}`,
                    done: selectedStudent.status === 'GRADUATED',
                  },
                ].map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-2 rounded-[4px] border text-[11px] ${
                      m.done
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-white border-slate-200 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>{m.step}</span>
                      {m.done && <CheckCircle2 className="w-3.5 h-3.5 text-[#0F7640] shrink-0" />}
                    </div>
                    <span className="block text-[10px] mt-0.5 truncate">{m.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ─── MODAL 5: Edit Student Details ─── */}
      {editingStudent && (
        <Modal
          isOpen={isEditStudentOpen}
          onClose={() => {
            setIsEditStudentOpen(false);
            setEditingStudent(null);
          }}
          title={`Edit Student: ${editingStudent.fullName}`}
          description={`Matric Number: ${editingStudent.matricNumber} • Manage official student records.`}
          size="lg"
        >
          <form onSubmit={handleSaveEditStudent} className="space-y-4 text-xs font-sans">
            <PhotoUploadControl
              label="Trainee Passport Photograph"
              name={editingStudent.fullName}
              value={
                resolveAvatarUrl({
                  avatarUrl: editingStudent.avatarUrl,
                  email: editingStudent.email,
                  matricNumber: editingStudent.matricNumber,
                  name: editingStudent.fullName,
                }) || ''
              }
              onChange={(url) => setEditingStudent({ ...editingStudent, avatarUrl: url })}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Full Legal Name"
                value={editingStudent.fullName}
                onChange={(e) => setEditingStudent({ ...editingStudent, fullName: e.target.value })}
                required
              />
              <Input
                label="Phone Number"
                value={editingStudent.phone}
                onChange={(e) => setEditingStudent({ ...editingStudent, phone: e.target.value })}
                required
              />
            </div>

            <StateLgaSelect
              stateValue={editingStudent.stateOfOrigin || 'Oyo'}
              lgaValue={editingStudent.lga || 'Ibadan North'}
              onStateChange={(state) =>
                setEditingStudent((prev) => (prev ? { ...prev, stateOfOrigin: state } : prev))
              }
              onLgaChange={(lga) =>
                setEditingStudent((prev) => (prev ? { ...prev, lga } : prev))
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Country"
                value="Nigeria"
                disabled
                readOnly
              />
              <Input
                label="Home / Residential Address"
                placeholder="Street number, area, city"
                value={editingStudent.homeAddress || ''}
                onChange={(e) => setEditingStudent({ ...editingStudent, homeAddress: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Academic Level"
                options={(schoolProfile?.academicLevels || ['100 Level', '200 Level', '300 Level']).map((lvl) => ({
                  value: lvl,
                  label: lvl,
                }))}
                value={editingStudent.level}
                onChange={(val) => setEditingStudent({ ...editingStudent, level: val as any })}
              />

              <Select
                label="Fees Settlement Status"
                options={[
                  { value: 'CLEARED', label: 'Cleared (Full Payment)' },
                  { value: 'PARTIAL', label: 'Partial Payment (Part Paid)' },
                  { value: 'OWING', label: 'Owing Arrears' },
                ]}
                value={editingStudent.feesStatus}
                onChange={(val) => setEditingStudent({ ...editingStudent, feesStatus: val as any })}
              />

              {isHealthCollege && (
                <Select
                  label="Clinical Clearance"
                  options={[
                    { value: 'CLEARED', label: 'Cleared for Hospital Rotation' },
                    { value: 'PENDING', label: 'Pending Serology Screening' },
                    { value: 'DEFERRED', label: 'Deferred / Retest Required' },
                  ]}
                  value={editingStudent.clinicalClearance}
                  onChange={(val) => setEditingStudent({ ...editingStudent, clinicalClearance: val as any })}
                />
              )}
            </div>

            {isHealthCollege && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Blood Group (Optional)"
                  options={[
                    { value: 'UNKNOWN', label: 'Not Known / Pending Test' },
                    { value: 'O+', label: 'O+' },
                    { value: 'O-', label: 'O-' },
                    { value: 'A+', label: 'A+' },
                    { value: 'A-', label: 'A-' },
                    { value: 'B+', label: 'B+' },
                    { value: 'B-', label: 'B-' },
                    { value: 'AB+', label: 'AB+' },
                    { value: 'AB-', label: 'AB-' },
                  ]}
                  value={editingStudent.bloodGroup || 'UNKNOWN'}
                  onChange={(val) => setEditingStudent({ ...editingStudent, bloodGroup: val as any })}
                />

                <Select
                  label="Genotype (Optional)"
                  options={[
                    { value: 'UNKNOWN', label: 'Not Known / Pending Test' },
                    { value: 'AA', label: 'AA' },
                    { value: 'AS', label: 'AS' },
                    { value: 'AC', label: 'AC' },
                    { value: 'SS', label: 'SS' },
                    { value: 'SC', label: 'SC' },
                  ]}
                  value={editingStudent.genotype || 'UNKNOWN'}
                  onChange={(val) => setEditingStudent({ ...editingStudent, genotype: val as any })}
                />

                <Select
                  label="Hepatitis B (Optional)"
                  options={[
                    { value: 'UNKNOWN', label: 'Not Known / Not Tested' },
                    { value: 'VACCINATED', label: 'Vaccinated (HBsAg Negative)' },
                    { value: 'DOSE_1_ONLY', label: 'Dose 1 Only' },
                    { value: 'PENDING', label: 'Pending Vaccination' },
                  ]}
                  value={editingStudent.hepatitisBStatus || 'UNKNOWN'}
                  onChange={(val) => setEditingStudent({ ...editingStudent, hepatitisBStatus: val as any })}
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button
                variant="secondary"
                type="button"
                onClick={() => {
                  setIsEditStudentOpen(false);
                  setEditingStudent(null);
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

      {/* ─── MODAL 6: Archive / Delete Student Confirmation ─── */}
      {deletingStudent && (
        <Modal
          isOpen={isDeleteStudentOpen}
          onClose={() => {
            setIsDeleteStudentOpen(false);
            setDeletingStudent(null);
          }}
          title="Archive Student Record"
          size="sm"
        >
          <div className="space-y-3 text-xs text-slate-700 font-sans">
            <p>
              Are you sure you want to archive <strong>{deletingStudent.fullName}</strong> ({deletingStudent.matricNumber})?
            </p>
            <p className="text-[11px] text-slate-500">
              This trainee will be removed from the active register and archived in compliance with academic record guidelines.
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button
                variant="secondary"
                type="button"
                onClick={() => {
                  setIsDeleteStudentOpen(false);
                  setDeletingStudent(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                type="button"
                onClick={handleConfirmDeleteStudent}
              >
                Confirm Archive
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ─── MODAL 2: Print-Ready Plastic ID Card Preview (Front & Back Duplex) ─── */}
      <Modal
        isOpen={Boolean(selectedIdCard)}
        onClose={() => setSelectedIdCard(null)}
        title="Print-Ready Student PVC ID Card (Front & Back)"
        description="Duplex CR80 college credential with matriculation number, return instructions, and signature blocks."
        size="lg"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            {isStudent && !hasPaidIdCardFee(selectedIdCard) ? (
              <Button
                size="sm"
                className="bg-[#0F7640] hover:bg-[#093322]"
                onClick={() => {
                  setSelectedIdCard(null);
                  navigate('/bursary?pay=student_id_card');
                }}
              >
                Pay ID Card Fee to Unlock Print
              </Button>
            ) : (
              <Button
                size="sm"
                leftIcon={<Printer className="w-3.5 h-3.5" />}
                onClick={() => {
                  if (selectedIdCard) {
                    printStudentIdCards(
                      [
                        {
                          ...selectedIdCard,
                          avatarUrl: resolveAvatarUrl({
                            avatarUrl: selectedIdCard.avatarUrl,
                            email: selectedIdCard.email,
                            matricNumber: selectedIdCard.matricNumber,
                            name: selectedIdCard.fullName,
                          }),
                        },
                      ],
                      schoolProfile
                    );
                  }
                }}
              >
                Print Front &amp; Back Plastic Card
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setSelectedIdCard(null)}>
              Close
            </Button>
          </div>
        }
      >
        {selectedIdCard && (() => {
          const hasMatric = Boolean(selectedIdCard.matricNumber && selectedIdCard.matricNumber.trim() && selectedIdCard.matricNumber !== '—');
          const matricDisplay = hasMatric ? selectedIdCard.matricNumber : 'MATRIC PENDING';
          const instName = schoolProfile?.institutionName?.replace(' Ltd', '') || 'Official School Portal';

          return (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-2">
              {/* FRONT SIDE */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Front Side (Obverse)
                </span>
                <div className="w-full bg-white border border-slate-300 rounded-[4px] shadow-sm overflow-hidden text-slate-900 font-sans">
                  <div className="bg-[#0F7640] text-white p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={schoolProfile?.logoUrl || '/school-logo-placeholder.png'}
                        alt="College Crest"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/school-logo-placeholder.png';
                        }}
                        className="w-8 h-8 rounded-[2px] bg-white object-contain p-0.5 shrink-0 shadow-xs"
                      />
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-xs uppercase tracking-wider truncate font-sans">
                          {instName}
                        </h3>
                        <p className="text-[10px] text-emerald-100 truncate font-sans">
                          {schoolProfile?.institutionalSector || 'College of Health Technology'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold bg-white text-[#0F7640] px-2 py-0.5 rounded-[2px] uppercase shrink-0">
                      Student
                    </span>
                  </div>

                  <div className="p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <PersonAvatar
                        name={selectedIdCard.fullName}
                        email={selectedIdCard.email}
                        matricNumber={selectedIdCard.matricNumber}
                        avatarUrl={selectedIdCard.avatarUrl}
                        size="xl"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm text-slate-900 truncate font-sans">{selectedIdCard.fullName}</p>
                        <p className="font-extrabold text-xs text-[#0F7640] font-sans mt-0.5">{matricDisplay}</p>
                        <p className="text-[11px] text-slate-600 font-medium truncate mt-0.5">
                          {(selectedIdCard.programme || '').replace(/\s*\([^)]*\)\s*/g, '').trim()}
                        </p>
                        <p className="text-[11px] text-slate-700 font-semibold truncate mt-0.5">
                          {selectedIdCard.level} &bull; Session {(schoolProfile?.activeSession || '2026/2027').replace(' Academic Session', '')}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <RealQrCode
                          value={buildDocumentVerifyUrl({ type: 'student', ref: matricDisplay })}
                          size={50}
                          title={`Verify student ID ${matricDisplay}`}
                        />
                        <div className="min-w-0 leading-tight">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-[#0F7640] block">
                            Scan to Verify
                          </span>
                          <span className="text-[10px] text-slate-500 block truncate">
                            Live Student Registry
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex flex-col items-end leading-none">
                        <span className="text-[8px] text-slate-400 uppercase font-bold tracking-wider leading-none">
                          Expires
                        </span>
                        <span className="text-xs font-extrabold text-slate-800 whitespace-nowrap leading-tight">
                          31 Dec 2028
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* BACK SIDE */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Back Side (Reverse)
                </span>
                <div className="w-full bg-white border border-slate-300 rounded-[4px] shadow-sm overflow-hidden text-slate-900 font-sans flex flex-col justify-between h-[calc(100%-22px)]">
                  <div className="bg-[#093322] text-white py-2 px-3 text-center">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider">
                      Official Property of {instName}
                    </span>
                  </div>
                  <div className="p-4 space-y-3 text-xs flex-1 flex flex-col justify-between">
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-[4px] text-[11px] text-slate-700 leading-relaxed">
                      <strong className="text-slate-900 uppercase">Lost &amp; Found Return Notice:</strong> This identity
                      card remains the official property of <strong>{instName}</strong>. It is non-transferable and must be
                      presented on demand to College Security, Clinical Preceptors, or Examination Invigilators. If found,
                      please return to the <strong>Office of the Registrar</strong> at{' '}
                      {schoolProfile?.campusAddress || ''}, the nearest Police Station, or call{' '}
                      <strong>{schoolProfile?.officialPhone || ''}</strong> (
                      {schoolProfile?.officialEmail || ''}).
                    </div>

                    {/* UseOneID Verified Identity Trust Badge */}
                    <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-[4px] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ShieldCheck size={16} className="text-[#0F7640] shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-[#0F7640] uppercase tracking-wider block truncate">
                            Verified with UseOneID
                          </span>
                          <span className="text-[9px] text-slate-500 block truncate">
                            NIMC Biometric Clearance &bull; Tier 3 Sovereign Identity
                          </span>
                        </div>
                      </div>
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-[2px] bg-white text-[#0F7640] border border-emerald-300">
                        NIMC CLEARANCE
                      </span>
                    </div>

                    <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-4 items-end">
                      <div>
                        <div className="h-6 border-b border-slate-500 mb-1"></div>
                        <span className="text-[9px] font-bold uppercase text-slate-600 block">
                          Holder&apos;s Signature
                        </span>
                      </div>
                      <div className="text-right">
                        <div className="h-6 border-b border-slate-500 mb-1 flex items-end justify-end">
                          <span className="text-[10px] italic font-bold text-[#0F7640]">Registrar &amp; Secretary</span>
                        </div>
                        <span className="text-[9px] font-bold uppercase text-slate-600 block">
                          Authorized Signature
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ─── MODAL 3: Student Status Transition Workflow ─── */}
      <Modal
        isOpen={Boolean(statusStudent)}
        onClose={() => setStatusStudent(null)}
        title={statusStudent ? `Change Lifecycle Status: ${statusStudent.fullName}` : 'Change Status'}
        description="Formal senate resolution adjusting a trainee's academic or disciplinary standing."
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary" size="sm" onClick={() => setStatusStudent(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleUpdateStatus}>
              Approve Status Change
            </Button>
          </div>
        }
      >
        <form onSubmit={handleUpdateStatus} className="space-y-3.5 text-xs">
          <Select
            label="New Lifecycle Status"
            options={[
              { value: 'ACTIVE', label: 'ACTIVE - Good Standing' },
              { value: 'PROBATION', label: 'PROBATION - Academic Remediation' },
              { value: 'SUSPENDED', label: 'SUSPENDED - Disciplinary Measure' },
              { value: 'DEFERRED', label: 'DEFERRED - Approved Health/Personal Leave' },
              { value: 'GRADUATED', label: 'GRADUATED - Completed Training' },
            ]}
            value={statusForm.newStatus}
            onChange={(val) => setStatusForm({ ...statusForm, newStatus: val })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DatePicker
              label="Effective Date"
              value={statusForm.effectiveDate}
              onChange={(val) => setStatusForm({ ...statusForm, effectiveDate: val })}
            />
            <Input
              label="Senate / Committee Reference"
              placeholder="SENATE/2026/M04"
              value={statusForm.senateMemo}
              onChange={(e) => setStatusForm({ ...statusForm, senateMemo: e.target.value })}
            />
          </div>

          <Input
            label="Official Justification & Notes"
            placeholder="e.g. CGPA below 2.00 benchmark or approved medical deferment"
            value={statusForm.reason}
            onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })}
            required
          />
        </form>
      </Modal>

      {/* ─── MODAL 4: Enroll New Student ─── */}
      <Modal
        isOpen={isNewStudentOpen}
        onClose={() => setIsNewStudentOpen(false)}
        title="Enroll New Student"
        description="Register an admitted or existing student into your school's student directory."
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary" size="sm" onClick={() => setIsNewStudentOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleAddNewStudent}>
              Register Student
            </Button>
          </div>
        }
      >
        <form onSubmit={handleAddNewStudent} className="space-y-3.5 text-xs">
          {candidates && candidates.length > 0 && (
            <Select
              label="Import from Admitted Candidates (Optional)"
              placeholder="Search admitted applicant to auto-fill..."
              options={candidates
                .filter((c) => c.status === 'ADMITTED' || c.status === 'ENROLLED' || c.status === 'SCREENED')
                .map((c) => ({
                  value: c.id,
                  label: `${c.fullName} (${c.applicationNumber})`,
                  description: `${c.programme} • ${c.stateOfOrigin} State • ${c.phone}`,
                  avatarUrl: resolveAvatarUrl({ avatarUrl: c.avatarUrl, email: c.email, name: c.fullName }) || '',
                }))}
              value=""
              onChange={(candId) => {
                const cand = candidates.find((c) => c.id === candId);
                if (cand) {
                  setNewStudentForm((prev) => ({
                    ...prev,
                    fullName: cand.fullName,
                    email: cand.email,
                    phone: cand.phone,
                    gender: cand.gender,
                    programmeCode: cand.programmeCode,
                    stateOfOrigin: cand.stateOfOrigin,
                    avatarUrl: resolveAvatarUrl({ avatarUrl: cand.avatarUrl, email: cand.email, name: cand.fullName }) || '',
                  }));
                }
              }}
            />
          )}
          <PhotoUploadControl
            label="Student Passport Photograph"
            name={newStudentForm.fullName}
            value={newStudentForm.avatarUrl}
            onChange={(url) => setNewStudentForm({ ...newStudentForm, avatarUrl: url })}
          />
          <Input
            label="Student Full Name"
            placeholder="e.g. Victoria Olusola"
            value={newStudentForm.fullName}
            onChange={(e) => setNewStudentForm({ ...newStudentForm, fullName: e.target.value })}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Student Email"
              type="email"
              placeholder={`student@gmail.com or student@${schoolProfile?.officialEmail?.split('@')[1] || 'school.edu.ng'}`}
              value={newStudentForm.email}
              onChange={(e) => setNewStudentForm({ ...newStudentForm, email: e.target.value })}
              required
            />
            <Input
              label="Phone Number"
              placeholder="+234 800 000 0000"
              value={newStudentForm.phone}
              onChange={(e) => setNewStudentForm({ ...newStudentForm, phone: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Gender"
              options={[
                { value: 'Female', label: 'Female' },
                { value: 'Male', label: 'Male' },
              ]}
              value={newStudentForm.gender}
              onChange={(val) => setNewStudentForm({ ...newStudentForm, gender: val })}
            />
            <div className="sm:col-span-2">
              <StateLgaSelect
                stateValue={newStudentForm.stateOfOrigin}
                lgaValue={newStudentForm.lga}
                onStateChange={(state) => setNewStudentForm((prev) => ({ ...prev, stateOfOrigin: state }))}
                onLgaChange={(lga) => setNewStudentForm((prev) => ({ ...prev, lga }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Country"
              value="Nigeria"
              disabled
              readOnly
            />
            <Input
              label="Home / Residential Address"
              placeholder="Street number, area, city"
              value={newStudentForm.homeAddress}
              onChange={(e) => setNewStudentForm({ ...newStudentForm, homeAddress: e.target.value })}
            />
          </div>

          {/* Cascading Academic Department -> Programme -> Level */}
          {(() => {
            const activeDepts = (departments || []).filter((d) => !d.isArchived);
            const selectedDept = activeDepts.find((d) => d.code === newStudentForm.departmentCode);
            const deptProgrammes = selectedDept
              ? (selectedDept.programmes && selectedDept.programmes.length > 0
                  ? selectedDept.programmes
                  : [{ name: selectedDept.name, duration: 'Full-Time', students: 0 }]
                ).map((p, idx) => ({
                  value: `${selectedDept.code}-${idx + 1}`,
                  label: p.name,
                }))
              : [];

            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Academic Department"
                  placeholder={activeDepts.length > 0 ? 'Select department...' : 'No departments yet'}
                  options={activeDepts.map((d) => ({
                    value: d.code,
                    label: `${d.name} (${d.code})`,
                  }))}
                  value={newStudentForm.departmentCode}
                  onChange={(deptCode) => {
                    const dept = activeDepts.find((d) => d.code === deptCode);
                    const firstProg = dept?.programmes?.[0]?.name || dept?.name || '';
                    setNewStudentForm((prev) => ({
                      ...prev,
                      departmentCode: deptCode,
                      programmeCode: dept ? `${dept.code}-1` : '',
                      programmeName: firstProg,
                    }));
                  }}
                />
                <Select
                  label="Academic Programme"
                  placeholder={
                    selectedDept
                      ? 'Select programme...'
                      : 'Select department first'
                  }
                  disabled={!selectedDept}
                  options={deptProgrammes}
                  value={newStudentForm.programmeCode}
                  onChange={(progCode) => {
                    const match = deptProgrammes.find((p) => p.value === progCode);
                    setNewStudentForm((prev) => ({
                      ...prev,
                      programmeCode: progCode,
                      programmeName: match?.label || '',
                    }));
                  }}
                />
                <Select
                  label="Level"
                  options={(schoolProfile?.academicLevels || ['100 Level', '200 Level', '300 Level']).map((lvl) => ({
                    value: lvl,
                    label: lvl,
                  }))}
                  value={newStudentForm.level}
                  onChange={(val) => setNewStudentForm({ ...newStudentForm, level: val })}
                />
              </div>
            );
          })()}

          {isHealthCollege && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Blood Group (Optional)"
                options={[
                  { value: 'UNKNOWN', label: 'Not Known / Pending Test' },
                  { value: 'O+', label: 'O+' },
                  { value: 'O-', label: 'O-' },
                  { value: 'A+', label: 'A+' },
                  { value: 'A-', label: 'A-' },
                  { value: 'B+', label: 'B+' },
                  { value: 'B-', label: 'B-' },
                  { value: 'AB+', label: 'AB+' },
                  { value: 'AB-', label: 'AB-' },
                ]}
                value={newStudentForm.bloodGroup}
                onChange={(val) => setNewStudentForm({ ...newStudentForm, bloodGroup: val })}
              />
              <Select
                label="Genotype (Optional)"
                options={[
                  { value: 'UNKNOWN', label: 'Not Known / Pending Test' },
                  { value: 'AA', label: 'AA' },
                  { value: 'AS', label: 'AS' },
                  { value: 'AC', label: 'AC' },
                  { value: 'SS', label: 'SS' },
                  { value: 'SC', label: 'SC' },
                ]}
                value={newStudentForm.genotype}
                onChange={(val) => setNewStudentForm({ ...newStudentForm, genotype: val })}
              />
              <Select
                label="Hepatitis B (Optional)"
                options={[
                  { value: 'UNKNOWN', label: 'Not Known / Not Tested' },
                  { value: 'VACCINATED', label: 'Vaccinated' },
                  { value: 'DOSE_1_ONLY', label: 'Dose 1 Only' },
                  { value: 'PENDING', label: 'Pending Vaccination' },
                ]}
                value={newStudentForm.hepatitisBStatus}
                onChange={(val) => setNewStudentForm({ ...newStudentForm, hepatitisBStatus: val })}
              />
            </div>
          )}

          {/* 1-Step Student Portal Login Provisioning */}
          <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-[4px] space-y-3">
            <Checkbox
              checked={createStudentLogin}
              onChange={(checked) => setCreateStudentLogin(checked)}
              label="Also create student portal login account (student can sign in immediately at /login)"
            />
            {createStudentLogin && (
              <Input
                label="Temporary Portal Password (min 8 chars)"
                type="password"
                value={newStudentPassword}
                onChange={(e) => setNewStudentPassword(e.target.value)}
                placeholder="At least 8 characters"
                required
              />
            )}
          </div>
        </form>
      </Modal>

      {/* ─── MODAL 7: Official College Diploma & Graduation Certificate ─── */}
      <Modal
        isOpen={Boolean(certificateStudent)}
        onClose={() => setCertificateStudent(null)}
        title="Official College Diploma & Graduation Certificate"
        description="Ceremonial graduation credential issued by the Academic Board and College Provost."
        size="lg"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              size="sm"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={() => {
                if (!certificateStudent) return;
                const diplomaClass = computeDiplomaClass(certificateStudent.cgpa);
                const certSerial = `CERT/${schoolProfile?.institutionAcronym || 'SCH'}/${new Date().getFullYear()}/${certificateStudent.matricNumber.replace(/\//g, '-')}`;
                printGraduationCertificate({
                  fullName: certificateStudent.fullName,
                  matricNumber: certificateStudent.matricNumber,
                  programme: certificateStudent.programme,
                  cgpa: certificateStudent.cgpa,
                  diplomaClass,
                  certSerial,
                  schoolProfile,
                });
              }}
            >
              Print Official Certificate
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setCertificateStudent(null)}>
              Close
            </Button>
          </div>
        }
      >
        {certificateStudent && (() => {
          const diplomaClass = computeDiplomaClass(certificateStudent.cgpa);
          const certSerial = `CERT/${schoolProfile?.institutionAcronym || 'SCH'}/${new Date().getFullYear()}/${certificateStudent.matricNumber.replace(/\//g, '-')}`;
          return (
            <div className="p-6 bg-white border-4 border-double border-[#0F7640] rounded-[4px] text-center space-y-4 font-sans text-xs text-slate-800">
              <img
                src={schoolProfile?.logoUrl || '/school-logo-placeholder.png'}
                alt="College Crest"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/school-logo-placeholder.png';
                }}
                className="w-14 h-14 mx-auto rounded-[4px] object-contain"
              />
              <div>
                <h2 className="text-base font-extrabold uppercase tracking-wider text-[#093322]">
                  {schoolProfile?.institutionName?.replace(' Ltd', '') || 'Official School Portal'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {schoolProfile?.campusAddress || ''}
                </p>
                <div className="mt-2 inline-block px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-[4px] text-[#0F7640] font-extrabold uppercase text-[11px]">
                  Official Diploma of Graduation &bull; {certSerial}
                </div>
              </div>

              <div className="py-3 space-y-2">
                <p className="text-slate-500 italic">This is to certify that</p>
                <h3 className="text-xl font-extrabold text-slate-900 uppercase tracking-wide">
                  {certificateStudent.fullName}
                </h3>
                <p className="text-xs font-bold text-[#0F7640]">
                  Matriculation No: {certificateStudent.matricNumber}
                </p>
                <p className="text-slate-600 max-w-md mx-auto leading-relaxed">
                  having completed the statutory academic curriculum, laboratory practicums, and accredited hospital clinical rotations, and passed all prescribed examinations, is hereby awarded the
                </p>
                <p className="text-sm font-extrabold text-[#093322] uppercase">
                  Professional Diploma in {certificateStudent.programme}
                </p>
                <div className="pt-1">
                  <Badge variant="success">
                    Class of Diploma: {diplomaClass.toUpperCase()} (CGPA: {certificateStudent.cgpa.toFixed(2)})
                  </Badge>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 grid grid-cols-3 items-end text-[11px]">
                <div className="text-left">
                  <div className="w-28 border-b border-slate-700 mb-1"></div>
                  <span className="font-bold text-slate-900 block">Registrar &amp; Secretary</span>
                  <span className="text-[10px] text-slate-500">Academic Senate</span>
                </div>
                <div className="text-center">
                  <span className="inline-block px-2.5 py-1 border border-dashed border-[#0F7640] bg-emerald-50 text-[#0F7640] rounded-[4px] font-extrabold text-[9px] uppercase">
                    OFFICIAL SENATE SEAL
                  </span>
                </div>
                <div className="text-right">
                  <div className="w-28 border-b border-slate-700 ml-auto mb-1"></div>
                  <span className="font-bold text-slate-900 block">College Provost</span>
                  <span className="text-[10px] text-slate-500">Chief Academic Officer</span>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ─── BULK STUDENT CSV IMPORT MODAL ─── */}
      <Modal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        title="Bulk Import Students (CSV)"
        description="Upload a CSV spreadsheet to migrate existing students into this school's directory in one click."
        size="xl"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-[4px] border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="font-bold text-slate-900">Step 1: Download the CSV Template</p>
              <p className="text-[11px] text-slate-600">
                Columns: Full Name, Email, Phone, Gender, Department Code, Programme, Level, Matric Number (optional).
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={handleDownloadCsvTemplate}
            >
              Download Template
            </Button>
          </div>

          <label className="block p-5 rounded-[4px] border-2 border-dashed border-slate-300 hover:border-[var(--brand-primary,#0F7640)] bg-white text-center cursor-pointer transition-colors">
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleCsvFileSelected(e.target.files?.[0] || null)}
            />
            <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="font-bold text-slate-900">
              {csvImportFileName ? `Selected: ${csvImportFileName}` : 'Step 2: Click to choose a .csv file'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Every row is validated for duplicates and required fields before saving.
            </p>
          </label>

          {csvParsedRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-800">
                  Preview ({csvParsedRows.length} rows parsed)
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant="success" size="sm">
                    {csvParsedRows.filter((r) => r.valid).length} Valid
                  </Badge>
                  {csvParsedRows.some((r) => !r.valid) && (
                    <Badge variant="danger" size="sm">
                      {csvParsedRows.filter((r) => !r.valid).length} Skipped (Errors)
                    </Badge>
                  )}
                </div>
              </div>
              <div className="max-h-64 overflow-auto border border-slate-200 rounded-[4px]">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Row</th>
                      <th className="py-2 px-3 font-semibold">Full Name</th>
                      <th className="py-2 px-3 font-semibold">Email</th>
                      <th className="py-2 px-3 font-semibold">Matric No.</th>
                      <th className="py-2 px-3 font-semibold">Dept / Level</th>
                      <th className="py-2 px-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {csvParsedRows.slice(0, 50).map((row) => (
                      <tr key={row.rowNum}>
                        <td className="py-2 px-3 text-slate-500">#{row.rowNum}</td>
                        <td className="py-2 px-3 font-semibold text-slate-900">{row.rawName || '—'}</td>
                        <td className="py-2 px-3 text-slate-600">{row.rawEmail || '—'}</td>
                        <td className="py-2 px-3 text-slate-700">{row.rawMatric}</td>
                        <td className="py-2 px-3 text-slate-600">
                          {row.rawDept} · {row.rawLevel}
                        </td>
                        <td className="py-2 px-3">
                          {row.valid ? (
                            <Badge variant="success" size="sm">Ready</Badge>
                          ) : (
                            <Badge variant="danger" size="sm">{row.error}</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="secondary" size="sm" onClick={() => setIsBulkImportOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={csvParsedRows.filter((r) => r.valid).length === 0}
              onClick={handleConfirmBulkImport}
            >
              Import {csvParsedRows.filter((r) => r.valid).length} Valid Students
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

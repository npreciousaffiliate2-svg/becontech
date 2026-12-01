export type InstitutionType =
  | 'HEALTH_COLLEGE'
  | 'POLYTECHNIC'
  | 'UNIVERSITY'
  | 'SECONDARY_SCHOOL';

export type GradingModel = 'CGPA_4' | 'CGPA_5' | 'TERMLY_PERCENT';

export interface InstitutionProfileConfig {
  type: InstitutionType;
  label: string;
  headTitle: string;
  studentIdLabel: string;
  periodLabel: string;
  defaultPeriods: string[];
  defaultLevels: string[];
  showClinicalPostings: boolean;
  clinicalModuleLabel: string;
  showMedicalSerology: boolean;
  gradingModel: GradingModel;
  resultsLabel: string;
}

export const INSTITUTION_PROFILES: Record<InstitutionType, InstitutionProfileConfig> = {
  HEALTH_COLLEGE: {
    type: 'HEALTH_COLLEGE',
    label: 'College of Health Technology',
    headTitle: 'Provost',
    studentIdLabel: 'Matriculation Number',
    periodLabel: 'Semester',
    defaultPeriods: ['Harmattan Semester', 'Rain Semester'],
    defaultLevels: ['100 Level', '200 Level', '300 Level', '400 Level'],
    showClinicalPostings: true,
    clinicalModuleLabel: 'Clinical Postings',
    showMedicalSerology: true,
    gradingModel: 'CGPA_4',
    resultsLabel: 'Academic Transcript (4.00 CGPA)',
  },
  POLYTECHNIC: {
    type: 'POLYTECHNIC',
    label: 'Polytechnic / Monotechnic',
    headTitle: 'Rector',
    studentIdLabel: 'Matriculation Number',
    periodLabel: 'Semester',
    defaultPeriods: ['First Semester', 'Second Semester'],
    defaultLevels: ['ND 1', 'ND 2', 'HND 1', 'HND 2'],
    showClinicalPostings: true,
    clinicalModuleLabel: 'SIWES & Industrial Training',
    showMedicalSerology: false,
    gradingModel: 'CGPA_4',
    resultsLabel: 'Academic Transcript (4.00 CGPA)',
  },
  UNIVERSITY: {
    type: 'UNIVERSITY',
    label: 'University / Degree-Awarding Institution',
    headTitle: 'Vice-Chancellor',
    studentIdLabel: 'Matriculation Number',
    periodLabel: 'Semester',
    defaultPeriods: ['First Semester', 'Second Semester'],
    defaultLevels: ['100 Level', '200 Level', '300 Level', '400 Level', '500 Level'],
    showClinicalPostings: false,
    clinicalModuleLabel: 'Industrial Training',
    showMedicalSerology: false,
    gradingModel: 'CGPA_5',
    resultsLabel: 'Academic Transcript (5.00 CGPA)',
  },
  SECONDARY_SCHOOL: {
    type: 'SECONDARY_SCHOOL',
    label: 'Private Primary / Secondary School',
    headTitle: 'Principal',
    studentIdLabel: 'Admission Number',
    periodLabel: 'Term',
    defaultPeriods: ['First Term', 'Second Term', 'Third Term'],
    defaultLevels: [
      'Primary 1',
      'Primary 2',
      'Primary 3',
      'Primary 4',
      'Primary 5',
      'Primary 6',
      'JSS 1',
      'JSS 2',
      'JSS 3',
      'SS 1',
      'SS 2',
      'SS 3',
    ],
    showClinicalPostings: false,
    clinicalModuleLabel: 'Co-Curricular',
    showMedicalSerology: false,
    gradingModel: 'TERMLY_PERCENT',
    resultsLabel: 'Termly Report Card (%)',
  },
};

export function normalizeInstitutionType(type?: string | null): InstitutionType {
  const raw = String(type || 'HEALTH_COLLEGE').trim().toUpperCase();
  if (raw === 'HEALTH_TECHNOLOGY' || raw === 'HEALTH_COLLEGE') return 'HEALTH_COLLEGE';
  if (raw === 'POLYTECHNIC' || raw === 'MONOTECHNIC') return 'POLYTECHNIC';
  if (raw === 'UNIVERSITY') return 'UNIVERSITY';
  if (raw === 'SECONDARY_SCHOOL' || raw === 'PRIVATE_SCHOOL' || raw === 'K12') return 'SECONDARY_SCHOOL';
  return 'HEALTH_COLLEGE';
}

export function getInstitutionProfile(type?: string | null): InstitutionProfileConfig {
  return INSTITUTION_PROFILES[normalizeInstitutionType(type)];
}

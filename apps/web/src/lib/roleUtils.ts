import type { RoleCode } from '@campusone/contracts';

const VALID_ROLES = new Set<RoleCode>([
  'PROVOST',
  'REG',
  'BURSAR',
  'HOD',
  'INSTR',
  'EXAM',
  'CLINSUP',
  'SADMIN',
  'STU',
  'SPON',
]);

const LEGACY_ROLE_MAP: Record<string, RoleCode> = {
  LECT: 'INSTR',
  LECTURER: 'INSTR',
  FACULTY: 'INSTR',
  LIB: 'INSTR',
  REGISTRAR: 'REG',
  ADMOFF: 'REG',
  ADMISSIONS: 'REG',
  CLINIC: 'CLINSUP',
  CLINICAL: 'CLINSUP',
  EXAMOFF: 'EXAM',
  EXAMS: 'EXAM',
  BUR: 'BURSAR',
  PROV: 'PROVOST',
  ICT: 'SADMIN',
  ADMIN: 'SADMIN',
};

/**
 * Normalizes any database/legacy role code (e.g. LECT, REGISTRAR, CLINIC, EXAMOFF)
 * into a canonical CampusOne RoleCode so RBAC, sidebar, and persona lookups never
 * silently fall back to STU.
 */
export function normalizeRoleCode(raw?: string | null): RoleCode {
  const clean = String(raw || '').trim().toUpperCase();
  if (VALID_ROLES.has(clean as RoleCode)) {
    return clean as RoleCode;
  }
  return LEGACY_ROLE_MAP[clean] || 'STU';
}

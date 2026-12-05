export interface ScopedCourseLike {
  code: string;
  title?: string;
  departmentCode?: string;
  departmentName?: string;
  level?: string;
  semester?: string;
  creditUnits?: number;
  lecturer?: string;
}

export interface ScopedDeptLike {
  code: string;
  name: string;
  isArchived?: boolean;
}

export function extractLevelDigits(lvl?: string | null): string {
  const s = String(lvl || '');
  return s.match(/\d{3}/)?.[0] || s.match(/\d/)?.[0] || '';
}

export function resolveHodDepartmentCode(
  personaDepartment: string | undefined,
  departments: ScopedDeptLike[]
): string | null {
  const myDept = String(personaDepartment || '').trim().toLowerCase();
  if (!myDept) return null;
  const matched = (departments || []).find(
    (d) =>
      d.code.toLowerCase() === myDept ||
      d.name.toLowerCase() === myDept ||
      d.name.toLowerCase().includes(myDept) ||
      myDept.includes(d.name.toLowerCase())
  );
  return matched ? matched.code : String(personaDepartment || '').trim().toUpperCase();
}

export function filterCoursesByRole<T extends ScopedCourseLike>(
  courses: T[],
  role: string | undefined,
  identity: { fullName?: string; email?: string; department?: string },
  departments: ScopedDeptLike[]
): T[] {
  const all = courses || [];
  const r = String(role || '').toUpperCase();
  if (r === 'INSTR') {
    const myName = String(identity.fullName || '').trim().toLowerCase();
    const myEmail = String(identity.email || '').trim().toLowerCase();
    return all.filter((c) => {
      const lec = String(c.lecturer || '').trim().toLowerCase();
      if (!lec || lec === 'tbd') return false;
      return (
        (myName && (lec === myName || lec.includes(myName) || myName.includes(lec))) ||
        (myEmail && lec === myEmail)
      );
    });
  }
  if (r === 'HOD') {
    const deptCode = resolveHodDepartmentCode(identity.department, departments);
    if (!deptCode) return [];
    return all.filter((c) => String(c.departmentCode || '').toUpperCase() === deptCode.toUpperCase());
  }
  return all;
}

export function doesStudentMatchCourse(
  student: any,
  courseObj: ScopedCourseLike | undefined | null,
  extraDeptFilter?: string
): boolean {
  if (!courseObj) return false;
  const courseDept = String(courseObj.departmentCode || '').trim().toUpperCase();
  const courseDeptName = String(courseObj.departmentName || '').trim().toLowerCase();
  const courseLevel = extractLevelDigits(courseObj.level);

  const stDept = String(student?.departmentCode || '').trim().toUpperCase();
  const stDeptName = String(student?.department || student?.departmentName || '').trim().toLowerCase();
  const deptMatches =
    !courseDept ||
    stDept === courseDept ||
    (courseDeptName && stDeptName === courseDeptName);
  if (!deptMatches) return false;

  if (extraDeptFilter && extraDeptFilter !== 'ALL' && stDept !== extraDeptFilter.toUpperCase()) {
    return false;
  }

  const stLevel = extractLevelDigits(student?.level);
  if (courseLevel && stLevel && courseLevel !== stLevel) return false;

  const status = String(student?.status || 'ACTIVE').toUpperCase();
  if (status === 'WITHDRAWN' || status === 'EXITED') return false;
  return true;
}

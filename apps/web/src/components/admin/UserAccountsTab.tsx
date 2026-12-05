import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus, ShieldOff, RefreshCw, CheckCircle2, Search, LogIn, KeyRound } from 'lucide-react';
import { Card, Button, Table, Badge, Modal, Input, Select, useToast } from '@campusone/ui';
import { supabase } from '../../lib/supabase.ts';
import { callManageSchoolUsers } from '../../lib/adminUsersApi.ts';
import { normalizeRoleCode } from '../../lib/roleUtils.ts';
import { useApp } from '../../context/AppContext.tsx';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy.ts';
import { PasswordStrengthMeter } from '../common/PasswordStrengthMeter.tsx';

interface ManagedUserRow {
  id: string;
  email: string;
  full_name: string;
  role: string;
  department_code?: string | null;
  matric_number?: string | null;
  phone?: string | null;
  status?: 'ACTIVE' | 'SUSPENDED' | 'EXITED' | string;
  offboarded_at?: string | null;
  offboard_reason?: string | null;
  created_at?: string;
}

const ROLE_OPTIONS = [
  { value: 'STU', label: 'Student / Applicant (STU)' },
  { value: 'INSTR', label: 'Lecturer / Faculty (INSTR)' },
  { value: 'HOD', label: 'Head of Department (HOD)' },
  { value: 'BURSAR', label: 'Bursar / Finance (BURSAR)' },
  { value: 'REG', label: 'Registrar / Admissions (REG)' },
  { value: 'PROVOST', label: 'Provost (PROVOST)' },
  { value: 'CLINSUP', label: 'Clinical Supervisor (CLINSUP)' },
  { value: 'EXAM', label: 'Exams Officer (EXAM)' },
  { value: 'SPON', label: 'Parent / Sponsor (SPON)' },
  { value: 'SADMIN', label: 'Super Administrator (SADMIN)' },
];

export const UserAccountsTab: React.FC = () => {
  const navigate = useNavigate();
  const { departments, isDense, isSuperAdmin, canImpersonate, impersonateUser, activeCollegeId, persona, schoolProfile } = useApp();
  const schoolEmailDomain = schoolProfile?.officialEmail?.split('@')[1] || `${activeCollegeId || 'school'}.edu.ng`;
  const { showToast } = useToast();

  const [users, setUsers] = useState<ManagedUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'INSTR',
    departmentCode: '',
    matricNumber: '',
    phone: '',
  });

  const [offboardTarget, setOffboardTarget] = useState<ManagedUserRow | null>(null);
  const [offboardStatus, setOffboardStatus] = useState<'EXITED' | 'SUSPENDED'>('EXITED');
  const [offboardReason, setOffboardReason] = useState('');
  const [roleTarget, setRoleTarget] = useState<ManagedUserRow | null>(null);
  const [nextRole, setNextRole] = useState<string>('INSTR');
  const [nextDeptCode, setNextDeptCode] = useState<string>('');
  const [roleReason, setRoleReason] = useState<string>('');
  const [resettingEmail, setResettingEmail] = useState<string | null>(null);

  const handleUpdateUserRole = async () => {
    if (!roleTarget) return;
    setIsSubmitting(true);
    try {
      const { ok, json } = await callManageSchoolUsers({
        subAction: 'UPDATE_ROLE',
        collegeId: activeCollegeId,
        id: roleTarget.id,
        email: roleTarget.email,
        role: nextRole,
        departmentCode: nextDeptCode || null,
        reason: roleReason.trim() || 'Role promotion / reassignment',
      });
      if (!ok) {
        throw new Error(json?.error?.message || 'Could not update user role.');
      }
      showToast({
        type: 'success',
        title: 'Role Updated & Audited',
        message: `${roleTarget.full_name} is now assigned role ${nextRole}. Their permissions and scope update immediately while all historical records are preserved.`,
      });
      setRoleTarget(null);
      setRoleReason('');
      await loadUsers();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Role Change Failed',
        message: err?.message || 'Could not update user role.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTriggerPasswordReset = async (target: ManagedUserRow) => {
    const email = (target.email || '').trim().toLowerCase();
    if (!email) return;
    setResettingEmail(email);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const supabaseUrl = ((import.meta as any).env?.VITE_SUPABASE_URL || 'https://fkurdkmokuvifgzrdlvm.supabase.co').replace(/\/$/, '');
      const anonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
      const fnRes = await fetch(`${supabaseUrl}/functions/v1/tenant-integrations?action=school-password-reset`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(anonKey ? { apikey: anonKey, Authorization: `Bearer ${anonKey}` } : {}),
        },
        body: JSON.stringify({
          action: 'school-password-reset',
          email,
          collegeId: activeCollegeId,
          redirectTo,
        }),
      });
      const fnJson = await fnRes.json().catch(() => null);
      if (fnRes.ok && fnJson?.data?.sentViaSchoolEmail) {
        showToast({
          type: 'success',
          title: 'Password Reset Email Sent',
          message: `A branded password reset link has been emailed to ${target.full_name || email} (${email}).`,
        });
        return;
      }
      // Fallback to Supabase built-in recovery email if school Resend is not yet configured
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      showToast({
        type: 'success',
        title: 'Password Reset Email Sent',
        message: `A password recovery link has been dispatched to ${email}.`,
      });
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Reset Dispatch Failed',
        message: err?.message || 'Could not send password reset email. Ensure the user has an active login account.',
      });
    } finally {
      setResettingEmail(null);
    }
  };

  const getBearerHeader = async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : null;
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { ok, json } = await callManageSchoolUsers<ManagedUserRow[]>({
        subAction: 'LIST',
        collegeId: activeCollegeId,
      });
      if (ok && Array.isArray(json?.data)) {
        setUsers(json.data);
        setLoading(false);
        return;
      }
      // Fallback direct Supabase read for authenticated staff
      const { data } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, department_code, matric_number, phone, status, offboarded_at, offboard_reason, created_at')
        .eq('college_id', activeCollegeId)
        .order('created_at', { ascending: false });
      if (Array.isArray(data)) {
        setUsers(data as ManagedUserRow[]);
      }
    } catch (err) {
      console.warn('[CampusOne] Could not load user accounts:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCollegeId]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwdCheck = evaluatePasswordStrength(createForm.password);
    if (!createForm.fullName.trim() || !createForm.email.trim() || !pwdCheck.valid) {
      showToast({
        type: 'danger',
        title: 'Strong Password Required',
        message: !createForm.fullName.trim() || !createForm.email.trim()
          ? 'Provide full name and valid email address.'
          : pwdCheck.message,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const { ok, json } = await callManageSchoolUsers({
        subAction: 'CREATE',
        ...createForm,
        collegeId: activeCollegeId,
      });
      if (!ok) {
        throw new Error(json?.error?.message || 'Could not create user account.');
      }

      showToast({
        type: 'success',
        title: 'Account Created',
        message: `${createForm.fullName} (${createForm.role}) can now sign in with ${createForm.email}.`,
      });
      setIsCreateOpen(false);
      setCreateForm({
        fullName: '',
        email: '',
        password: '',
        role: 'INSTR',
        departmentCode: '',
        matricNumber: '',
        phone: '',
      });
      await loadUsers();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Account Creation Failed',
        message: err?.message || 'Ensure SUPABASE_SERVICE_ROLE_KEY is configured on the server.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateAccountStatus = async (
    target: ManagedUserRow,
    status: 'ACTIVE' | 'SUSPENDED' | 'EXITED',
    reason?: string
  ) => {
    setIsSubmitting(true);
    try {
      const { ok, json } = await callManageSchoolUsers({
        subAction: 'UPDATE_STATUS',
        collegeId: activeCollegeId,
        id: target.id,
        email: target.email,
        status,
        reason: reason || undefined,
      });
      if (!ok) {
        throw new Error(json?.error?.message || 'Could not update account status.');
      }

      showToast({
        type: status === 'ACTIVE' ? 'success' : 'warning',
        title:
          status === 'EXITED'
            ? 'Staff Offboarded & Access Revoked'
            : status === 'SUSPENDED'
            ? 'Account Suspended'
            : 'Account Reactivated',
        message:
          status === 'ACTIVE'
            ? `${target.full_name} can sign in again.`
            : `${target.full_name}'s login has been revoked immediately while preserving all historical records.`,
      });
      setOffboardTarget(null);
      setOffboardReason('');
      await loadUsers();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Status Update Failed',
        message: err?.message || 'Could not update user status.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const rowStatus = String(u.status || 'ACTIVE').toUpperCase();
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && rowStatus !== statusFilter) return false;
      if (q) {
        return (
          String(u.full_name || '').toLowerCase().includes(q) ||
          String(u.email || '').toLowerCase().includes(q) ||
          String(u.role || '').toLowerCase().includes(q) ||
          String(u.matric_number || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const roleChoices = isSuperAdmin ? ROLE_OPTIONS : ROLE_OPTIONS.filter((r) => r.value !== 'SADMIN');

  return (
    <div className="space-y-4">
      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-[4px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-emerald-950 text-sm">
            Institutional User Provisioning &amp; Staff Offboarding
          </h3>
          <p className="text-xs text-emerald-800 mt-0.5">
            Create real login accounts for staff, officers, or students. When a staff member leaves, offboarding revokes their login immediately while preserving payroll, grading, and audit history.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void loadUsers()}
          >
            Refresh
          </Button>
          <Button
            size="sm"
            leftIcon={<UserPlus className="w-3.5 h-3.5" />}
            className="bg-[#0F7640] hover:bg-[#093322]"
            onClick={() => setIsCreateOpen(true)}
          >
            Create User Account
          </Button>
        </div>
      </div>

      <Card>
        <div className="p-3 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, role, or matric..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <Select
                value={roleFilter}
                onChange={setRoleFilter}
                options={[{ value: 'ALL', label: 'All Roles' }, ...ROLE_OPTIONS]}
              />
            </div>
            <div className="w-40">
              <Select
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'ALL', label: 'All Statuses' },
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'EXITED', label: 'Exited / Offboarded' },
                  { value: 'SUSPENDED', label: 'Suspended' },
                ]}
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded-[4px] animate-pulse" />
            ))}
          </div>
        ) : (
          <Table
            columns={[
              {
                key: 'full_name',
                header: 'User',
                render: (u: ManagedUserRow) => (
                  <div>
                    <p className="font-bold text-slate-900">{u.full_name || 'Unnamed Account'}</p>
                    <p className="text-[11px] text-slate-500">{u.email}</p>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Role',
                render: (u: ManagedUserRow) => <Badge variant="primary" size="sm">{u.role}</Badge>,
              },
              {
                key: 'department_code',
                header: 'Dept / Matric',
                render: (u: ManagedUserRow) => (
                  <span className="text-xs text-slate-600">
                    {u.matric_number || u.department_code || 'General'}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Access Status',
                render: (u: ManagedUserRow) => {
                  const st = String(u.status || 'ACTIVE').toUpperCase();
                  return (
                    <Badge
                      variant={st === 'ACTIVE' ? 'success' : st === 'EXITED' ? 'danger' : 'warning'}
                      size="sm"
                    >
                      {st}
                    </Badge>
                  );
                },
              },
              {
                key: 'actions',
                header: 'Action',
                align: 'right' as const,
                render: (u: ManagedUserRow) => {
                  const st = String(u.status || 'ACTIVE').toUpperCase();
                  return (
                    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {st === 'ACTIVE' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<KeyRound className="w-3.5 h-3.5" />}
                          isLoading={resettingEmail === u.email.toLowerCase()}
                          onClick={() => void handleTriggerPasswordReset(u)}
                          title="Send Password Reset Email"
                        >
                          Reset Password
                        </Button>
                      )}
                      {st === 'ACTIVE' &&
                        canImpersonate &&
                        u.role !== 'SADMIN' &&
                        u.email.toLowerCase() !== (persona?.email || '').toLowerCase() && (
                          <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<LogIn className="w-3.5 h-3.5" />}
                            onClick={() => {
                              const canonicalRole = normalizeRoleCode(u.role);
                              impersonateUser(canonicalRole, {
                                id: u.id,
                                name: u.full_name || u.email,
                                email: u.email,
                                matricNumber: u.matric_number || undefined,
                                departmentCode: u.department_code || undefined,
                              });
                              showToast({
                                type: 'info',
                                title: 'Impersonation Active',
                                message: `Now viewing the portal as ${u.full_name || u.email} (${canonicalRole}). Click "Exit Impersonation" in the top bar when done.`,
                              });
                              navigate('/', { replace: true });
                            }}
                          >
                            Impersonate
                          </Button>
                        )}
                      {st === 'ACTIVE' &&
                        isSuperAdmin &&
                        u.email.toLowerCase() !== (persona?.email || '').toLowerCase() && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setRoleTarget(u);
                              setNextRole(normalizeRoleCode(u.role));
                              setNextDeptCode(u.department_code || '');
                              setRoleReason('');
                            }}
                          >
                            Change Role
                          </Button>
                        )}
                      {st === 'ACTIVE' ? (
                        <Button
                          size="sm"
                          variant="danger"
                          leftIcon={<ShieldOff className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setOffboardTarget(u);
                            setOffboardStatus(u.role === 'STU' ? 'SUSPENDED' : 'EXITED');
                            setOffboardReason('');
                          }}
                        >
                          {u.role === 'STU' ? 'Suspend' : 'Offboard'}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() => void handleUpdateAccountStatus(u, 'ACTIVE')}
                        >
                          Reactivate
                        </Button>
                      )}
                    </div>
                  );
                },
              },
            ]}
            data={filteredUsers}
            searchable={false}
            keyExtractor={(u) => u.id}
            isDense={isDense}
          />
        )}
      </Card>

      {/* Create New User Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create New Portal User Account"
        description="Creates an active login account and assigns their institutional role immediately."
        size="lg"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="p-3 rounded-[4px] bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
            <strong className="text-slate-900">When to use this form:</strong> Use this for standalone <strong>Admin, ICT, or Parent/Sponsor</strong> accounts, or to issue a portal login for an already-registered user. To onboard new staff with payroll &amp; department records, use <strong>Staff &amp; HR</strong>; to enroll a new student, use <strong>Students</strong>.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Full Name"
              required
              value={createForm.fullName}
              onChange={(e) => setCreateForm((p) => ({ ...p, fullName: e.target.value }))}
              placeholder="e.g., Dr. Grace Okafor"
            />
            <Input
              label="Email Address"
              type="email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
              placeholder={`name@gmail.com or name@${schoolEmailDomain}`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Input
                label="Temporary Strong Password"
                type="password"
                required
                value={createForm.password}
                onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="Upper, lower, number & symbol (8+ chars)"
              />
              <PasswordStrengthMeter password={createForm.password} />
            </div>
            <Select
              label="Assigned Portal Role"
              value={createForm.role}
              onChange={(val) => setCreateForm((p) => ({ ...p, role: val }))}
              options={roleChoices}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Department (Optional)"
              value={createForm.departmentCode}
              onChange={(val) => setCreateForm((p) => ({ ...p, departmentCode: val }))}
              options={[
                { value: '', label: 'None / College-Wide' },
                ...departments.map((d) => ({ value: d.code, label: `${d.code} — ${d.name}` })),
              ]}
            />
            <Input
              label="Phone Number (Optional)"
              value={createForm.phone}
              onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+234..."
            />
            <Input
              label="Matric Number (Students Only)"
              value={createForm.matricNumber}
              onChange={(e) => setCreateForm((p) => ({ ...p, matricNumber: e.target.value }))}
              placeholder="e.g., CHE/2026/0041"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" isLoading={isSubmitting} className="bg-[#0F7640] hover:bg-[#093322]">
              Create Account
            </Button>
          </div>
        </form>
      </Modal>

      {/* Offboard / Suspend Confirmation Modal */}
      <Modal
        isOpen={Boolean(offboardTarget)}
        onClose={() => setOffboardTarget(null)}
        title={offboardStatus === 'EXITED' ? 'Offboard Departing Staff Account' : 'Suspend Portal Account'}
        description={
          offboardTarget
            ? `${offboardTarget.full_name} (${offboardTarget.email}) — Login access will be revoked immediately while preserving all historical records.`
            : ''
        }
        size="md"
      >
        {offboardTarget && (
          <div className="space-y-4">
            <Select
              label="Deactivation Status"
              value={offboardStatus}
              onChange={(val) => setOffboardStatus(val as 'EXITED' | 'SUSPENDED')}
              options={[
                { value: 'EXITED', label: 'EXITED — Staff Left Institution' },
                { value: 'SUSPENDED', label: 'SUSPENDED — Temporary Access Hold' },
              ]}
            />
            <Input
              label="Reason (Logged in Audit Trail)"
              value={offboardReason}
              onChange={(e) => setOffboardReason(e.target.value)}
              placeholder="e.g., Resignation effective Dec 2026"
            />
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <Button type="button" variant="secondary" size="sm" onClick={() => setOffboardTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                isLoading={isSubmitting}
                onClick={() => void handleUpdateAccountStatus(offboardTarget, offboardStatus, offboardReason)}
              >
                Confirm &amp; Revoke Access
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Promote / Change Role Modal */}
      <Modal
        isOpen={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title="Promote or Reassign User Role"
        description="Update this staff member's institutional role and department scope. All historical grades, courses, and payroll records are preserved and the change is logged in the audit trail."
        size="md"
      >
        {roleTarget && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
              <p className="font-bold text-slate-900">{roleTarget.full_name}</p>
              <p className="text-slate-500">
                {roleTarget.email} • Current Role: <strong>{normalizeRoleCode(roleTarget.role)}</strong>
              </p>
            </div>
            <Select
              label="New Portal Role"
              value={nextRole}
              onChange={(val) => setNextRole(val)}
              options={roleChoices}
            />
            <Select
              label="Department Scope (Required for HOD / Lecturer)"
              value={nextDeptCode}
              onChange={(val) => setNextDeptCode(val)}
              options={[
                { value: '', label: 'Institution-wide / Unassigned' },
                ...(departments || [])
                  .filter((d) => !d.isArchived)
                  .map((d) => ({ value: d.code, label: `${d.code} — ${d.name}` })),
              ]}
            />
            <Input
              label="Promotion / Reassignment Reason (Logged in Audit Trail)"
              value={roleReason}
              onChange={(e) => setRoleReason(e.target.value)}
              placeholder="e.g., Promoted from Lecturer to Head of Community Health Department"
            />
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <Button type="button" variant="secondary" size="sm" onClick={() => setRoleTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-[#0F7640] hover:bg-[#093322]"
                isLoading={isSubmitting}
                onClick={() => void handleUpdateUserRole()}
              >
                Save New Role
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Modal, Select, Table, Tabs, useToast } from '@campusone/ui';
import {
  Users,
  ShieldCheck,
  UserCheck,
  UserX,
  LayoutGrid,
  List,
  Search,
  Mail,
  Trash2,
  Phone,
  Copy,
  Eye,
  LogIn,
  Building2,
  X,
  ExternalLink,
} from 'lucide-react';
import {
  deleteSchoolUser,
  impersonateSchoolUser,
  type HQSchool,
  type HQSnapshot,
  type HQUser,
} from './hqApi.ts';

function getInitials(name?: string | null): string {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface HQUsersSectionProps {
  schools: HQSchool[];
  users: HQSnapshot['users'];
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
}

export const HQUsersSection: React.FC<HQUsersSectionProps> = ({
  schools,
  users,
  canDelete,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'ALL' | 'ADMINS' | 'STAFF' | 'STUDENTS'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deleteTarget, setDeleteTarget] = useState<HQUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedUser, setSelectedUser] = useState<HQUser | null>(null);
  const [impersonatingId, setImpersonatingId] = useState<string | null>(null);

  const handleImpersonate = async (u: HQUser) => {
    setImpersonatingId(u.id);
    try {
      const school = schools.find((s) => s.college_id === (u.college_id || 'bethsaida'));
      const redirectBase = school?.custom_domain
        ? `https://${school.custom_domain}`
        : undefined;
      const res = await impersonateSchoolUser({ userId: u.id, email: u.email, redirectBase });
      window.open(res.actionLink, '_blank', 'noopener,noreferrer');
      showToast({
        type: 'success',
        title: 'Support Impersonation Started',
        message: `Opened audited session as ${u.full_name} (${u.role}) in a new tab.`,
      });
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Impersonation Failed',
        message: err?.message || 'Could not start support impersonation session.',
      });
    } finally {
      setImpersonatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSchoolUser(deleteTarget.id);
      showToast({
        type: 'success',
        title: 'User Permanently Deleted',
        message: `${deleteTarget.full_name} (${deleteTarget.email}) has been removed from database and auth.`,
      });
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Delete Failed',
        message: err?.message || 'Could not delete user.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const isSchoolAdminRole = (role?: string) => {
    const r = String(role || '').toUpperCase();
    return r === 'SADMIN' || r === 'ICT';
  };

  const kpis = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => isSchoolAdminRole(u.role)).length;
    const students = users.filter((u) => u.role === 'STU').length;
    const staff = users.filter((u) => !isSchoolAdminRole(u.role) && u.role !== 'STU').length;
    const active = users.filter((u) => u.status !== 'EXITED' && u.status !== 'SUSPENDED').length;
    const inactive = total - active;
    return { total, admins, staff, students, active, inactive };
  }, [users]);

  const schoolOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Institutions' },
      ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
    ],
    [schools]
  );

  const roleOptions = useMemo(() => {
    const roles = Array.from(new Set(users.map((u) => u.role).filter(Boolean))).sort();
    return [
      { value: 'ALL', label: 'All Roles' },
      ...roles.map((r) => ({ value: r, label: r })),
    ];
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (tab === 'ADMINS' && !isSchoolAdminRole(u.role)) return false;
      if (tab === 'STUDENTS' && u.role !== 'STU') return false;
      if (tab === 'STAFF' && (isSchoolAdminRole(u.role) || u.role === 'STU')) return false;
      if (schoolFilter !== 'ALL' && (u.college_id || 'bethsaida') !== schoolFilter) return false;
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      const st = (u.status || 'ACTIVE').toUpperCase();
      if (statusFilter === 'ACTIVE' && (st === 'EXITED' || st === 'SUSPENDED')) return false;
      if (statusFilter === 'INACTIVE' && st !== 'EXITED' && st !== 'SUSPENDED') return false;
      if (!q) return true;
      return (
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.college_id || '').toLowerCase().includes(q)
      );
    });
  }, [users, tab, search, schoolFilter, roleFilter, statusFilter]);

  const getSchoolName = (collegeId?: string) => {
    const cid = collegeId || 'bethsaida';
    return schools.find((s) => s.college_id === cid)?.institution_name || cid.toUpperCase();
  };

  return (
    <div className="space-y-6">
      {/* Live KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Portal Accounts
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.total}</p>
              <p className="text-[11px] text-slate-500 mt-1">Across {schools.length} institutions</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                School Admins (SADMIN &amp; ICT)
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.admins}</p>
              <p className="text-[11px] text-blue-700 font-medium mt-1">Primary school contacts &amp; IT</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-blue-50 text-blue-700 flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Active Accounts
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.active}</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-1">Enabled portal logins</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-violet-50 text-[#6D28D9] flex items-center justify-center">
              <UserCheck size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Suspended / Exited
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.inactive}</p>
              <p className="text-[11px] text-slate-500 mt-1">Revoked or archived logins</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-rose-50 text-rose-600 flex items-center justify-center">
              <UserX size={18} />
            </div>
          </div>
        </Card>
      </div>

      {/* Segmented Toggle Tabs + View Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'ALL', label: `All Users (${kpis.total})` },
            { id: 'ADMINS', label: `School Admins & ICT (${kpis.admins})` },
            { id: 'STAFF', label: `Staff & Faculty (${kpis.staff})` },
            { id: 'STUDENTS', label: `Students (${kpis.students})` },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as 'ALL' | 'ADMINS' | 'STAFF' | 'STUDENTS')}
        />

        <div className="inline-flex items-center p-1 bg-slate-100 rounded-[4px] border border-slate-200 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
              viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <List size={13} />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
              viewMode === 'cards' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <LayoutGrid size={13} />
            <span>Cards</span>
          </button>
        </div>
      </div>

      {/* Table or Cards View */}
      {viewMode === 'table' ? (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredUsers}
            keyExtractor={(u) => u.id}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search name, email, role..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-48">
                  <Select value={schoolFilter} onChange={setSchoolFilter} options={schoolOptions} />
                </div>
                <div className="w-36">
                  <Select value={roleFilter} onChange={setRoleFilter} options={roleOptions} />
                </div>
                <div className="w-36">
                  <Select
                    value={statusFilter}
                    onChange={setStatusFilter}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'ACTIVE', label: 'Active Only' },
                      { value: 'INACTIVE', label: 'Suspended / Exited' },
                    ]}
                  />
                </div>
              </div>
            }
            columns={[
              {
                key: 'college_id',
                header: 'Institution',
                render: (u) => <Badge variant="neutral" size="sm">{(u.college_id || 'bethsaida').toUpperCase()}</Badge>,
              },
              {
                key: 'full_name',
                header: 'Full Name',
                render: (u) => (
                  <button
                    type="button"
                    onClick={() => setSelectedUser(u)}
                    className="font-semibold text-slate-900 hover:text-[#6D28D9] hover:underline text-left cursor-pointer"
                  >
                    {u.full_name}
                  </button>
                ),
              },
              {
                key: 'email',
                header: 'Email',
                render: (u) => <span className="text-slate-600">{u.email}</span>,
              },
              {
                key: 'role',
                header: 'Role',
                render: (u) => (
                  <Badge variant={isSchoolAdminRole(u.role) ? 'primary' : 'neutral'} size="sm">
                    {u.role}
                  </Badge>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (u) => (
                  <Badge variant={u.status === 'EXITED' || u.status === 'SUSPENDED' ? 'danger' : 'success'} size="sm">
                    {u.status || 'ACTIVE'}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (u: HQUser) => (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Eye size={12} />}
                      onClick={() => setSelectedUser(u)}
                    >
                      Details
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      className="bg-[#6D28D9] hover:bg-[#5B21B6]"
                      leftIcon={<LogIn size={12} />}
                      isLoading={impersonatingId === u.id}
                      onClick={() => void handleImpersonate(u)}
                    >
                      Impersonate
                    </Button>
                    {canDelete && (
                      <Button
                        size="sm"
                        variant="danger"
                        leftIcon={<Trash2 size={12} />}
                        onClick={() => setDeleteTarget(u)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-48">
                  <Select value={schoolFilter} onChange={setSchoolFilter} options={schoolOptions} />
                </div>
                <div className="w-full sm:w-36">
                  <Select value={roleFilter} onChange={setRoleFilter} options={roleOptions} />
                </div>
                <div className="w-full sm:w-36">
                  <Select
                    value={statusFilter}
                    onChange={setStatusFilter}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'ACTIVE', label: 'Active Only' },
                      { value: 'INACTIVE', label: 'Suspended / Exited' },
                    ]}
                  />
                </div>
              </div>
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email, role..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9]"
                />
              </div>
            </div>
          </Card>

          {filteredUsers.length === 0 ? (
            <Card className="p-10 text-center border border-slate-200 rounded-[4px] shadow-sm text-xs text-slate-500">
              No portal users match your selected filters.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredUsers.map((u) => (
                <Card key={u.id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-[4px] bg-[#6D28D9]/10 text-[#6D28D9] flex items-center justify-center text-xs font-bold shrink-0">
                          {getInitials(u.full_name)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">{u.full_name}</h3>
                          <p className="text-xs text-slate-500 flex items-center gap-1 truncate mt-0.5">
                            <Mail size={11} className="shrink-0 text-slate-400" />
                            <span className="truncate">{u.email}</span>
                          </p>
                        </div>
                      </div>
                      <Badge variant={u.status === 'EXITED' || u.status === 'SUSPENDED' ? 'danger' : 'success'} size="sm">
                        {u.status || 'ACTIVE'}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                      <span className="text-slate-600 font-medium truncate">
                        {getSchoolName(u.college_id)}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={isSchoolAdminRole(u.role) ? 'primary' : 'neutral'} size="sm">
                          {u.role}
                        </Badge>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Eye size={12} />}
                          onClick={() => setSelectedUser(u)}
                        >
                          Details
                        </Button>
                        {canDelete && (
                          <Button
                            size="sm"
                            variant="danger"
                            leftIcon={<Trash2 size={12} />}
                            onClick={() => setDeleteTarget(u)}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Slide-Over Contact & Support Drawer for School Admins (SADMIN/ICT) & Users */}
      {selectedUser && (() => {
        const userSchool = schools.find((s) => s.college_id === (selectedUser.college_id || 'bethsaida'));
        const portalUrl = userSchool?.custom_domain
          ? `https://${userSchool.custom_domain}`
          : `https://${userSchool?.subdomain || selectedUser.college_id}.onecampusos.com`;
        return (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-sm">
            <div className="w-full max-w-md bg-white h-full shadow-xl border-l border-slate-200 flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-[4px] bg-[#6D28D9] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(selectedUser.full_name)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{selectedUser.full_name}</h3>
                    <p className="text-xs text-slate-500 truncate">{selectedUser.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="p-1.5 rounded-[4px] text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={isSchoolAdminRole(selectedUser.role) ? 'primary' : 'neutral'} size="sm">
                    {selectedUser.role}
                  </Badge>
                  <Badge
                    variant={
                      selectedUser.status === 'EXITED' || selectedUser.status === 'SUSPENDED'
                        ? 'danger'
                        : 'success'
                    }
                    size="sm"
                  >
                    {selectedUser.status || 'ACTIVE'}
                  </Badge>
                  <Badge variant="neutral" size="sm">
                    {(selectedUser.college_id || 'bethsaida').toUpperCase()}
                  </Badge>
                </div>

                {/* Direct Contact Card */}
                <div className="p-4 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Direct Contact Details
                  </p>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Email Address</span>
                      <span className="font-semibold text-slate-900 truncate">{selectedUser.email}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">School Office Phone</span>
                      <span className="font-semibold text-slate-900">
                        {userSchool?.official_phone || 'Not provided'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">School Official Email</span>
                      <span className="font-semibold text-slate-900 truncate">
                        {userSchool?.official_email || selectedUser.email}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Account Created</span>
                      <span className="font-semibold text-slate-900">
                        {selectedUser.created_at
                          ? new Date(selectedUser.created_at).toLocaleDateString()
                          : '-'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                    <a
                      href={`mailto:${selectedUser.email}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100"
                    >
                      <Mail size={13} />
                      <span>Email User</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(selectedUser.email).catch(() => {});
                        showToast({ type: 'success', title: 'Copied', message: 'Email copied to clipboard.' });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
                    >
                      <Copy size={13} />
                      <span>Copy Email</span>
                    </button>
                    {userSchool?.official_phone && userSchool.official_phone !== 'Not provided yet' && (
                      <a
                        href={`tel:${userSchool.official_phone}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100"
                      >
                        <Phone size={13} />
                        <span>Call Office</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Institution Summary */}
                <div className="p-4 rounded-[4px] bg-white border border-slate-200 space-y-2.5">
                  <div className="flex items-center gap-2 text-slate-800 font-bold">
                    <Building2 size={14} className="text-[#6D28D9]" />
                    <span>{userSchool?.institution_name || selectedUser.college_id}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Portal URL</span>
                    <a
                      href={portalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:underline"
                    >
                      <span>{portalUrl.replace(/^https?:\/\//, '')}</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Active Session</span>
                    <span className="font-semibold text-slate-800">
                      {userSchool?.active_session || '-'} ({userSchool?.active_semester || '-'})
                    </span>
                  </div>
                </div>

                {/* Support Impersonation Box */}
                <div className="p-4 rounded-[4px] bg-violet-50 border border-violet-200 space-y-2.5">
                  <p className="text-xs font-bold text-slate-900">Support Impersonation</p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Launch an audited one-time support session as <strong>{selectedUser.full_name}</strong> to
                    troubleshoot issues directly inside their school portal. Every impersonation is permanently recorded in the Audit Trail.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    className="w-full bg-[#6D28D9] hover:bg-[#5B21B6]"
                    leftIcon={<LogIn size={13} />}
                    isLoading={impersonatingId === selectedUser.id}
                    onClick={() => void handleImpersonate(selectedUser)}
                  >
                    Impersonate {selectedUser.full_name}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Permanent Delete User Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Permanently Delete School User"
        size="sm"
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-[4px] bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1.5">
            <p className="font-bold">This action cannot be undone.</p>
            <p>
              Deleting <strong>{deleteTarget?.full_name}</strong> ({deleteTarget?.email}) will permanently remove their profile, matching student/admission records, and Supabase Auth login so the email can be reused cleanly.
            </p>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" size="sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              leftIcon={<Trash2 size={13} />}
              isLoading={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              Delete User
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

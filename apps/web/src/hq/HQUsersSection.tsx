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
} from 'lucide-react';
import { deleteSchoolUser, type HQSchool, type HQSnapshot, type HQUser } from './hqApi.ts';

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

  const kpis = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => u.role === 'SADMIN').length;
    const students = users.filter((u) => u.role === 'STU').length;
    const staff = users.filter((u) => u.role !== 'SADMIN' && u.role !== 'STU').length;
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
      if (tab === 'ADMINS' && u.role !== 'SADMIN') return false;
      if (tab === 'STUDENTS' && u.role !== 'STU') return false;
      if (tab === 'STAFF' && (u.role === 'SADMIN' || u.role === 'STU')) return false;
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
                School Super Admins
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.admins}</p>
              <p className="text-[11px] text-blue-700 font-medium mt-1">Primary tenant administrators</p>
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
            <div className="w-9 h-9 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center">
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
            { id: 'ADMINS', label: `School Admins (${kpis.admins})` },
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
                render: (u) => <span className="font-semibold text-slate-900">{u.full_name}</span>,
              },
              {
                key: 'email',
                header: 'Email',
                render: (u) => <span className="text-slate-600">{u.email}</span>,
              },
              {
                key: 'role',
                header: 'Role',
                render: (u) => <Badge variant={u.role === 'SADMIN' ? 'primary' : 'neutral'} size="sm">{u.role}</Badge>,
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
              ...(canDelete
                ? [
                    {
                      key: 'actions',
                      header: 'Actions',
                      render: (u: HQUser) => (
                        <Button
                          size="sm"
                          variant="danger"
                          leftIcon={<Trash2 size={12} />}
                          onClick={() => setDeleteTarget(u)}
                        >
                          Delete
                        </Button>
                      ),
                    },
                  ]
                : []),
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
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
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
                        <div className="w-10 h-10 rounded-[4px] bg-[#0F7640]/10 text-[#0F7640] flex items-center justify-center text-xs font-bold shrink-0">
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
                        <Badge variant={u.role === 'SADMIN' ? 'primary' : 'neutral'} size="sm">
                          {u.role}
                        </Badge>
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
              Permanently Delete User
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

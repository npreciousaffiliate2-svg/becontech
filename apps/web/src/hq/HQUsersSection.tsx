import React, { useMemo, useState } from 'react';
import { Card, Badge, Select, Table } from '@campusone/ui';
import type { HQSchool, HQSnapshot } from './hqApi.ts';

interface HQUsersSectionProps {
  schools: HQSchool[];
  users: HQSnapshot['users'];
}

export const HQUsersSection: React.FC<HQUsersSectionProps> = ({ schools, users }) => {
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');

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
      if (schoolFilter !== 'ALL' && (u.college_id || 'bethsaida') !== schoolFilter) return false;
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, schoolFilter, roleFilter]);

  return (
    <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
      <Table
        data={filteredUsers}
        keyExtractor={(u) => u.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search user name, email, role..."
        toolbarFilters={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48">
              <Select value={schoolFilter} onChange={setSchoolFilter} options={schoolOptions} />
            </div>
            <div className="w-36">
              <Select value={roleFilter} onChange={setRoleFilter} options={roleOptions} />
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
        ]}
      />
    </Card>
  );
};

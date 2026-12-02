import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Select, Table } from '@campusone/ui';
import { Download } from 'lucide-react';
import type { HQSchool, HQSnapshot } from './hqApi.ts';

interface HQAuditSectionProps {
  schools: HQSchool[];
  audits: HQSnapshot['audits'];
}

export const HQAuditSection: React.FC<HQAuditSectionProps> = ({ schools, audits }) => {
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');

  const schoolOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Institutions' },
      ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
    ],
    [schools]
  );

  const filteredAudits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return audits.filter((a) => {
      if (schoolFilter !== 'ALL' && (a.college_id || 'bethsaida') !== schoolFilter) return false;
      if (!q) return true;
      return (
        (a.action || '').toLowerCase().includes(q) ||
        (a.actor_id || '').toLowerCase().includes(q) ||
        (a.entity_id || '').toLowerCase().includes(q)
      );
    });
  }, [audits, search, schoolFilter]);

  const handleExportCsv = () => {
    const header = 'Timestamp,Institution,Actor,Role,Action,EntityType,EntityId';
    const rows = filteredAudits.map((a) =>
      [
        a.timestamp,
        a.college_id || 'bethsaida',
        a.actor_id,
        a.actor_role,
        a.action,
        a.entity_type,
        a.entity_id,
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `OneCampusOS_Compliance_Audit_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
      <Table
        data={filteredAudits}
        keyExtractor={(a) => a.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search actor, operation, target..."
        toolbarFilters={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <Select value={schoolFilter} onChange={setSchoolFilter} options={schoolOptions} />
            </div>
            <Button size="sm" variant="secondary" leftIcon={<Download size={13} />} onClick={handleExportCsv}>
              Export Compliance CSV
            </Button>
          </div>
        }
        columns={[
          {
            key: 'timestamp',
            header: 'Timestamp',
            render: (a) => (
              <span className="text-slate-500 whitespace-nowrap">
                {String(a.timestamp || '').replace('T', ' ').slice(0, 19)}
              </span>
            ),
          },
          {
            key: 'college_id',
            header: 'Institution',
            render: (a) => <Badge variant="neutral" size="sm">{(a.college_id || 'bethsaida').toUpperCase()}</Badge>,
          },
          {
            key: 'actor_id',
            header: 'Actor',
            render: (a) => (
              <span className="text-slate-700">
                {a.actor_id} <span className="text-slate-400">({a.actor_role})</span>
              </span>
            ),
          },
          {
            key: 'action',
            header: 'Operation',
            render: (a) => <span className="font-semibold text-slate-900">{a.action}</span>,
          },
          {
            key: 'entity_id',
            header: 'Target',
            render: (a) => <span className="text-slate-600">{a.entity_id}</span>,
          },
        ]}
      />
    </Card>
  );
};

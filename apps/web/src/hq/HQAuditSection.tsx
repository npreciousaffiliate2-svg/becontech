import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Select, Table, Tabs } from '@campusone/ui';
import {
  FileCheck,
  LogIn,
  Settings,
  Building2,
  Download,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';
import type { HQSchool, HQSnapshot } from './hqApi.ts';

interface HQAuditSectionProps {
  schools: HQSchool[];
  audits: HQSnapshot['audits'];
}

export const HQAuditSection: React.FC<HQAuditSectionProps> = ({ schools, audits }) => {
  const [tab, setTab] = useState<'ALL' | 'AUTH' | 'CONFIG' | 'OTHER'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');

  const isAuthAction = (action?: string) => {
    const a = (action || '').toUpperCase();
    return a.includes('LOGIN') || a.includes('LOGOUT') || a.includes('PASSWORD') || a.includes('AUTH');
  };

  const isConfigAction = (action?: string) => {
    const a = (action || '').toUpperCase();
    return (
      a.includes('SETTING') ||
      a.includes('POLICY') ||
      a.includes('TOGGLED') ||
      a.includes('DOMAIN') ||
      a.includes('CONFIG') ||
      a.includes('PLAN')
    );
  };

  const kpis = useMemo(() => {
    const total = audits.length;
    const authCount = audits.filter((a) => isAuthAction(a.action)).length;
    const configCount = audits.filter((a) => !isAuthAction(a.action) && isConfigAction(a.action)).length;
    const otherCount = total - authCount - configCount;
    const distinctSchools = new Set(audits.map((a) => a.college_id || 'bethsaida')).size;
    return { total, authCount, configCount, otherCount, distinctSchools };
  }, [audits]);

  const schoolOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Institutions' },
      ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
    ],
    [schools]
  );

  const roleOptions = useMemo(() => {
    const roles = Array.from(new Set(audits.map((a) => a.actor_role).filter(Boolean))).sort();
    return [
      { value: 'ALL', label: 'All Actor Roles' },
      ...roles.map((r) => ({ value: r, label: r })),
    ];
  }, [audits]);

  const actionOptions = useMemo(() => {
    const actions = Array.from(new Set(audits.map((a) => a.action).filter(Boolean))).sort();
    return [
      { value: 'ALL', label: 'All Operations' },
      ...actions.map((op) => ({ value: op, label: op.replace(/_/g, ' ') })),
    ];
  }, [audits]);

  const filteredAudits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return audits.filter((a) => {
      const auth = isAuthAction(a.action);
      const cfg = !auth && isConfigAction(a.action);
      if (tab === 'AUTH' && !auth) return false;
      if (tab === 'CONFIG' && !cfg) return false;
      if (tab === 'OTHER' && (auth || cfg)) return false;
      if (schoolFilter !== 'ALL' && (a.college_id || 'bethsaida') !== schoolFilter) return false;
      if (roleFilter !== 'ALL' && a.actor_role !== roleFilter) return false;
      if (actionFilter !== 'ALL' && a.action !== actionFilter) return false;
      if (!q) return true;
      return (
        (a.action || '').toLowerCase().includes(q) ||
        (a.actor_id || '').toLowerCase().includes(q) ||
        (a.actor_role || '').toLowerCase().includes(q) ||
        (a.entity_id || '').toLowerCase().includes(q) ||
        (a.college_id || '').toLowerCase().includes(q)
      );
    });
  }, [audits, tab, search, schoolFilter, roleFilter, actionFilter]);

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
    <div className="space-y-6">
      {/* Live KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Audit Events
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.total}</p>
              <p className="text-[11px] text-slate-500 mt-1">Immutable compliance trail</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-slate-100 text-slate-700 flex items-center justify-center">
              <FileCheck size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Logins &amp; Auth
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.authCount}</p>
              <p className="text-[11px] text-blue-700 font-medium mt-1">Authentication events</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-blue-50 text-blue-700 flex items-center justify-center">
              <LogIn size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Settings &amp; Policy
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.configCount}</p>
              <p className="text-[11px] text-amber-700 font-medium mt-1">Configuration changes</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-amber-50 text-amber-600 flex items-center justify-center">
              <Settings size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Active Institutions
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.distinctSchools}</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-1">Schools with logged activity</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-violet-50 text-[#6D28D9] flex items-center justify-center">
              <Building2 size={18} />
            </div>
          </div>
        </Card>
      </div>

      {/* Segmented Toggle Tabs + View Mode + CSV Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'ALL', label: `All Events (${kpis.total})` },
            { id: 'AUTH', label: `Logins & Auth (${kpis.authCount})` },
            { id: 'CONFIG', label: `Settings & Policy (${kpis.configCount})` },
            { id: 'OTHER', label: `Other (${kpis.otherCount})` },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as 'ALL' | 'AUTH' | 'CONFIG' | 'OTHER')}
        />

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-[4px] border border-slate-200">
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

          <Button size="sm" variant="secondary" leftIcon={<Download size={13} />} onClick={handleExportCsv}>
            Export CSV
          </Button>
        </div>
      </div>

      {/* Table or Cards View */}
      {viewMode === 'table' ? (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredAudits}
            keyExtractor={(a) => a.id}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search actor, operation, target..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <Select value={schoolFilter} onChange={setSchoolFilter} options={schoolOptions} />
                </div>
                <div className="w-36">
                  <Select value={roleFilter} onChange={setRoleFilter} options={roleOptions} />
                </div>
                <div className="w-48">
                  <Select value={actionFilter} onChange={setActionFilter} options={actionOptions} />
                </div>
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
                render: (a) => (
                  <span className="font-semibold text-slate-900">
                    {String(a.action || '')
                      .toLowerCase()
                      .replace(/_/g, ' ')
                      .replace(/\b\w/g, (c) => c.toUpperCase())}
                  </span>
                ),
              },
              {
                key: 'entity_id',
                header: 'Target',
                render: (a) => <span className="text-slate-600">{a.entity_id}</span>,
              },
            ]}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-44">
                  <Select value={schoolFilter} onChange={setSchoolFilter} options={schoolOptions} />
                </div>
                <div className="w-full sm:w-36">
                  <Select value={roleFilter} onChange={setRoleFilter} options={roleOptions} />
                </div>
                <div className="w-full sm:w-48">
                  <Select value={actionFilter} onChange={setActionFilter} options={actionOptions} />
                </div>
              </div>
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search actor, operation, target..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9]"
                />
              </div>
            </div>
          </Card>

          {filteredAudits.length === 0 ? (
            <Card className="p-10 text-center border border-slate-200 rounded-[4px] shadow-sm text-xs text-slate-500">
              No audit events match your selected filters.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAudits.slice(0, 60).map((a) => (
                <Card key={a.id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant="neutral" size="sm">
                        {(a.college_id || 'bethsaida').toUpperCase()}
                      </Badge>
                      <span className="text-[11px] text-slate-400">
                        {String(a.timestamp || '').replace('T', ' ').slice(0, 19)}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{a.action}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Target: <span className="font-medium text-slate-700">{a.entity_id || '—'}</span>
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-600 truncate">{a.actor_id}</span>
                      <Badge variant="neutral" size="sm">{a.actor_role}</Badge>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

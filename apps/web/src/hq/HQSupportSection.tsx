import React, { useMemo, useState } from 'react';
import { Card, Badge, Select, Table, Tabs } from '@campusone/ui';
import {
  LifeBuoy,
  Clock,
  AlertTriangle,
  CheckCircle2,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';
import type { HQSchool, HQSnapshot } from './hqApi.ts';

interface HQSupportSectionProps {
  schools: HQSchool[];
  tickets: HQSnapshot['tickets'];
}

export const HQSupportSection: React.FC<HQSupportSectionProps> = ({ schools, tickets }) => {
  const [tab, setTab] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  const kpis = useMemo(() => {
    const total = tickets.length;
    const resolved = tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length;
    const open = total - resolved;
    const urgent = tickets.filter(
      (t) =>
        t.status !== 'RESOLVED' &&
        t.status !== 'CLOSED' &&
        (t.priority === 'URGENT' || t.priority === 'HIGH')
    ).length;
    return { total, open, resolved, urgent };
  }, [tickets]);

  const schoolOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Institutions' },
      ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
    ],
    [schools]
  );

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      const isClosed = t.status === 'RESOLVED' || t.status === 'CLOSED';
      if (tab === 'OPEN' && isClosed) return false;
      if (tab === 'RESOLVED' && !isClosed) return false;
      if (schoolFilter !== 'ALL' && (t.college_id || 'bethsaida') !== schoolFilter) return false;
      if (priorityFilter !== 'ALL' && (t.priority || '').toUpperCase() !== priorityFilter) return false;
      if (!q) return true;
      return (
        (t.subject || '').toLowerCase().includes(q) ||
        (t.ticket_number || '').toLowerCase().includes(q) ||
        (t.user_name || '').toLowerCase().includes(q) ||
        (t.college_id || '').toLowerCase().includes(q)
      );
    });
  }, [tickets, tab, schoolFilter, priorityFilter, search]);

  const getStatusVariant = (tk: HQSnapshot['tickets'][number]) =>
    tk.status === 'RESOLVED' || tk.status === 'CLOSED'
      ? 'success'
      : tk.priority === 'URGENT' || tk.priority === 'HIGH'
      ? 'danger'
      : 'warning';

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
                Total Tickets
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.total}</p>
              <p className="text-[11px] text-slate-500 mt-1">All logged escalations</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-slate-100 text-slate-700 flex items-center justify-center">
              <LifeBuoy size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Open / In Progress
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.open}</p>
              <p className="text-[11px] text-amber-700 font-medium mt-1">Awaiting HQ resolution</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                High / Urgent Open
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.urgent}</p>
              <p className="text-[11px] text-rose-600 font-medium mt-1">Priority SLA escalations</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Resolved / Closed
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.resolved}</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-1">Completed support cases</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>
        </Card>
      </div>

      {/* Segmented Toggle Tabs + View Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'ALL', label: `All Tickets (${kpis.total})` },
            { id: 'OPEN', label: `Open (${kpis.open})` },
            { id: 'RESOLVED', label: `Resolved (${kpis.resolved})` },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as 'ALL' | 'OPEN' | 'RESOLVED')}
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
            data={filteredTickets}
            keyExtractor={(tk) => tk.id}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search ticket #, subject, reporter..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-48">
                  <Select value={schoolFilter} onChange={setSchoolFilter} options={schoolOptions} />
                </div>
                <div className="w-40">
                  <Select
                    value={priorityFilter}
                    onChange={setPriorityFilter}
                    options={[
                      { value: 'ALL', label: 'All Priorities' },
                      { value: 'URGENT', label: 'Urgent' },
                      { value: 'HIGH', label: 'High' },
                      { value: 'MEDIUM', label: 'Medium' },
                      { value: 'LOW', label: 'Low' },
                    ]}
                  />
                </div>
              </div>
            }
            columns={[
              {
                key: 'ticket_number',
                header: 'Ticket #',
                render: (tk) => <span className="font-semibold text-slate-800">{tk.ticket_number}</span>,
              },
              {
                key: 'college_id',
                header: 'Institution',
                render: (tk) => <Badge variant="neutral" size="sm">{(tk.college_id || 'bethsaida').toUpperCase()}</Badge>,
              },
              {
                key: 'subject',
                header: 'Subject',
                render: (tk) => <span className="font-semibold text-slate-900">{tk.subject}</span>,
              },
              {
                key: 'user_name',
                header: 'Reporter',
                render: (tk) => (
                  <span className="text-slate-600">
                    {tk.user_name} <span className="text-slate-400">({tk.user_role})</span>
                  </span>
                ),
              },
              {
                key: 'priority',
                header: 'Priority',
                render: (tk) => (
                  <Badge
                    variant={tk.priority === 'URGENT' || tk.priority === 'HIGH' ? 'danger' : 'neutral'}
                    size="sm"
                  >
                    {tk.priority || 'MEDIUM'}
                  </Badge>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (tk) => (
                  <Badge variant={getStatusVariant(tk)} size="sm">
                    {tk.status}
                  </Badge>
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
                <div className="w-full sm:w-40">
                  <Select
                    value={priorityFilter}
                    onChange={setPriorityFilter}
                    options={[
                      { value: 'ALL', label: 'All Priorities' },
                      { value: 'URGENT', label: 'Urgent' },
                      { value: 'HIGH', label: 'High' },
                      { value: 'MEDIUM', label: 'Medium' },
                      { value: 'LOW', label: 'Low' },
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
                  placeholder="Search ticket #, subject..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                />
              </div>
            </div>
          </Card>

          {filteredTickets.length === 0 ? (
            <Card className="p-10 text-center border border-slate-200 rounded-[4px] shadow-sm text-xs text-slate-500">
              No support tickets recorded matching your filters.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredTickets.map((tk) => (
                <Card key={tk.id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-500">{tk.ticket_number}</span>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={tk.priority === 'URGENT' || tk.priority === 'HIGH' ? 'danger' : 'neutral'}
                          size="sm"
                        >
                          {tk.priority || 'MEDIUM'}
                        </Badge>
                        <Badge variant={getStatusVariant(tk)} size="sm">
                          {tk.status}
                        </Badge>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-slate-900">{tk.subject}</h3>
                      <p className="text-xs text-slate-500">
                        {tk.user_name} ({tk.user_role})
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 truncate">{getSchoolName(tk.college_id)}</span>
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

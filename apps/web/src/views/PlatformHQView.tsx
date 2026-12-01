import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Card, Button, Badge, Tabs, Table, Select } from '@campusone/ui';
import {
  Building2,
  Users,
  LifeBuoy,
  ShieldCheck,
  CreditCard,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { formatNaira } from '@campusone/contracts';
import { useApp } from '../context/AppContext.tsx';
import { supabase } from '../lib/supabase.ts';
import { SchoolTenantsTab } from '../components/admin/SchoolTenantsTab.tsx';

type HQTab = 'overview' | 'schools' | 'users' | 'support' | 'audit';

interface CrossSchoolTicket {
  id: string;
  ticket_number: string;
  college_id: string;
  user_name: string;
  user_role: string;
  subject: string;
  priority: string;
  status: string;
  created_at: string;
}

interface CrossSchoolUser {
  id: string;
  college_id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  created_at: string;
}

interface CrossSchoolAudit {
  id: string;
  college_id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  timestamp: string;
}

interface TenantBrief {
  college_id: string;
  institution_name: string;
  institution_acronym: string;
  institution_type: string;
  primary_color: string;
  is_active: boolean;
}

/**
 * CampusOne Platform HQ — rendered inside the exact same AppLayout dashboard shell
 * (unified Sidebar, Topbar, Card, Tabs, Table, and design tokens — zero fragmentation).
 * Strictly accessible only to authenticatedRole === 'SADMIN'.
 */
export const PlatformHQView: React.FC = () => {
  const { isSuperAdmin, isDense, switchTenant } = useApp();
  const navigate = useNavigate();
  const { tab: routeTab } = useParams();

  const activeTab: HQTab =
    routeTab === 'schools' || routeTab === 'users' || routeTab === 'support' || routeTab === 'audit'
      ? routeTab
      : 'overview';

  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<TenantBrief[]>([]);
  const [users, setUsers] = useState<CrossSchoolUser[]>([]);
  const [tickets, setTickets] = useState<CrossSchoolTicket[]>([]);
  const [audits, setAudits] = useState<CrossSchoolAudit[]>([]);
  const [totalStudentsCount, setTotalStudentsCount] = useState(0);
  const [totalRevenueKobo, setTotalRevenueKobo] = useState(0);

  const [userSearch, setUserSearch] = useState('');
  const [userSchoolFilter, setUserSchoolFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSchoolFilter, setAuditSchoolFilter] = useState('ALL');

  const loadPlatformData = async () => {
    setLoading(true);
    try {
      const [tenRes, stuRes, profRes, tickRes, audRes, recRes] = await Promise.all([
        supabase
          .from('tenant_settings')
          .select('college_id, institution_name, institution_acronym, institution_type, primary_color, is_active')
          .order('updated_at', { ascending: false }),
        supabase.from('students').select('id, college_id'),
        supabase
          .from('profiles')
          .select('id, college_id, email, full_name, role, status, created_at')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('support_tickets')
          .select('id, ticket_number, college_id, user_name, user_role, subject, priority, status, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('audit_logs')
          .select('id, college_id, actor_id, actor_role, action, entity_type, entity_id, timestamp')
          .order('timestamp', { ascending: false })
          .limit(100),
        supabase.from('official_receipts').select('amount_kobo'),
      ]);

      if (Array.isArray(tenRes.data)) setTenants(tenRes.data as TenantBrief[]);
      if (Array.isArray(stuRes.data)) setTotalStudentsCount(stuRes.data.length);
      if (Array.isArray(profRes.data)) setUsers(profRes.data as CrossSchoolUser[]);
      if (Array.isArray(tickRes.data)) setTickets(tickRes.data as CrossSchoolTicket[]);
      if (Array.isArray(audRes.data)) setAudits(audRes.data as CrossSchoolAudit[]);
      if (Array.isArray(recRes.data)) {
        setTotalRevenueKobo(recRes.data.reduce((acc: number, r: any) => acc + Number(r?.amount_kobo || 0), 0));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      void loadPlatformData();
    }
  }, [isSuperAdmin]);

  const schoolFilterOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All Institutions' },
      ...tenants.map((t) => ({ value: t.college_id, label: t.institution_name })),
    ],
    [tenants]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userSchoolFilter !== 'ALL' && (u.college_id || 'bethsaida') !== userSchoolFilter) return false;
      if (!q) return true;
      return (
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userSchoolFilter]);

  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return audits.filter((a) => {
      if (auditSchoolFilter !== 'ALL' && (a.college_id || 'bethsaida') !== auditSchoolFilter) return false;
      if (!q) return true;
      return (
        (a.action || '').toLowerCase().includes(q) ||
        (a.actor_id || '').toLowerCase().includes(q) ||
        (a.entity_id || '').toLowerCase().includes(q)
      );
    });
  }, [audits, auditSearch, auditSchoolFilter]);

  if (!isSuperAdmin) {
    return <Navigate to="/" replace />;
  }

  const handleEnterSchool = (collegeId: string, destination = '/') => {
    switchTenant(collegeId);
    navigate(destination);
  };

  const handleTabChange = (id: string) => {
    if (id === 'overview') navigate('/hq');
    else navigate(`/hq/${id}`);
  };

  const openTicketCount = tickets.filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED').length;

  return (
    <div className="space-y-6 font-sans">
      {/* Page Header — Identical style to AdminView / DashboardView */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Platform HQ</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cross-institution visibility and onboarding control across every school on CampusOne.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void loadPlatformData()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh Data</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards Row — Same clean card structure as school dashboard */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Institutions</span>
            <Building2 size={15} className="text-[#0F7640]" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{loading ? '—' : tenants.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {tenants.filter((t) => t.is_active !== false).length} active
          </p>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Students</span>
            <Users size={15} className="text-[#0F7640]" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {loading ? '—' : totalStudentsCount.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Across all schools</p>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Portal Accounts</span>
            <ShieldCheck size={15} className="text-[#0F7640]" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {loading ? '—' : users.filter((u) => u.status !== 'EXITED').length.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Admins, staff &amp; students</p>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Fee Volume</span>
            <CreditCard size={15} className="text-[#0F7640]" />
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1 truncate">
            {loading ? '—' : formatNaira(totalRevenueKobo)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Verified receipts</p>
        </Card>

        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Open Tickets</span>
            <LifeBuoy size={15} className="text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{loading ? '—' : openTicketCount}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Pending across schools</p>
        </Card>
      </div>

      {/* Unified Dashboard Tabs */}
      <Tabs
        tabs={[
          { id: 'overview', label: 'Platform Overview' },
          { id: 'schools', label: `Onboarded Schools (${tenants.length})` },
          { id: 'users', label: `All Users (${users.length})` },
          { id: 'support', label: `Support Queue (${openTicketCount})` },
          { id: 'audit', label: 'Global Audit Trail' },
        ]}
        activeTab={activeTab}
        onChange={handleTabChange}
      />

      {/* ─── OVERVIEW & SCHOOLS ─── */}
      {(activeTab === 'overview' || activeTab === 'schools') && (
        <SchoolTenantsTab onEnterSchool={(cid) => handleEnterSchool(cid, '/')} />
      )}

      {/* ─── ALL USERS TABLE ─── */}
      {activeTab === 'users' && (
        <Card>
          <Table
            data={filteredUsers}
            keyExtractor={(u) => u.id}
            isDense={isDense}
            searchValue={userSearch}
            onSearchChange={setUserSearch}
            searchPlaceholder="Search name, email, role..."
            toolbarFilters={
              <div className="w-48">
                <Select
                  value={userSchoolFilter}
                  onChange={setUserSchoolFilter}
                  options={schoolFilterOptions}
                />
              </div>
            }
            columns={[
              {
                key: 'college_id',
                header: 'Institution',
                render: (u) => {
                  const t = tenants.find((x) => x.college_id === (u.college_id || 'bethsaida'));
                  return (
                    <span className="font-semibold text-slate-800">
                      {t?.institution_acronym || (u.college_id || 'bethsaida').toUpperCase()}
                    </span>
                  );
                },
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
                render: (u) => <Badge variant={u.role === 'SADMIN' ? 'primary' : 'neutral'}>{u.role}</Badge>,
              },
              {
                key: 'status',
                header: 'Status',
                render: (u) => (
                  <Badge variant={u.status === 'EXITED' || u.status === 'SUSPENDED' ? 'danger' : 'success'}>
                    {u.status || 'ACTIVE'}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Action',
                render: (u) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleEnterSchool(u.college_id || 'bethsaida', '/settings/users')}
                  >
                    Manage
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* ─── SUPPORT QUEUE ─── */}
      {activeTab === 'support' && (
        <Card>
          {tickets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No support tickets recorded across onboarded institutions yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {tickets.map((tk) => (
                <div
                  key={tk.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="neutral">{(tk.college_id || 'bethsaida').toUpperCase()}</Badge>
                      <Badge
                        variant={
                          tk.status === 'RESOLVED' || tk.status === 'CLOSED'
                            ? 'success'
                            : tk.priority === 'URGENT' || tk.priority === 'HIGH'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {tk.status}
                      </Badge>
                      <span className="text-xs font-semibold text-slate-900">{tk.subject}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {tk.ticket_number} • {tk.user_name} ({tk.user_role})
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleEnterSchool(tk.college_id || 'bethsaida', '/support')}
                  >
                    <span>Open in School</span>
                    <ArrowRight size={13} />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* ─── GLOBAL AUDIT TRAIL ─── */}
      {activeTab === 'audit' && (
        <Card>
          <Table
            data={filteredAudits}
            keyExtractor={(a) => a.id}
            isDense={isDense}
            searchValue={auditSearch}
            onSearchChange={setAuditSearch}
            searchPlaceholder="Search actor, action, target..."
            toolbarFilters={
              <div className="w-48">
                <Select
                  value={auditSchoolFilter}
                  onChange={setAuditSchoolFilter}
                  options={schoolFilterOptions}
                />
              </div>
            }
            columns={[
              {
                key: 'timestamp',
                header: 'Date & Time',
                render: (a) => (
                  <span className="text-slate-500 whitespace-nowrap">
                    {String(a.timestamp || '').replace('T', ' ').slice(0, 19)}
                  </span>
                ),
              },
              {
                key: 'college_id',
                header: 'Institution',
                render: (a) => <Badge variant="neutral">{(a.college_id || 'bethsaida').toUpperCase()}</Badge>,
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
      )}
    </div>
  );
};

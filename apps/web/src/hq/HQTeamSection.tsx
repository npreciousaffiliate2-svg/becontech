import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, Tabs, useToast } from '@campusone/ui';
import {
  UserPlus,
  Users,
  ShieldCheck,
  UserCheck,
  KeyRound,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';
import {
  addHQTeamMember,
  toggleHQTeamMember,
  type HQSnapshot,
  type HQTeamRole,
} from './hqApi.ts';
import { evaluatePasswordStrength } from '../utils/passwordPolicy.ts';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter.tsx';

function getInitials(name?: string | null): string {
  const parts = String(name || 'HQ').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Platform Owner',
  BILLING: 'Billing Manager',
  ONBOARDING: 'Onboarding Specialist',
  SUPPORT: 'Technical Support',
  ANALYST: 'Read-Only Analyst',
};

const ROLE_DESCRIPTIONS: Record<string, string> = {
  OWNER: 'Full HQ control, team governance, billing & school provisioning',
  BILLING: 'Subscriptions, pricing plans, invoices & Paystack SaaS billing',
  ONBOARDING: 'Leads pipeline, new school provisioning & custom domains',
  SUPPORT: 'Support escalations, system health monitoring & broadcasts',
  ANALYST: 'Read-only access to overview metrics, usage & audit exports',
};

interface HQTeamSectionProps {
  owner: HQSnapshot['owner'];
  team: HQSnapshot['team'];
  onRefresh: () => Promise<void>;
}

export const HQTeamSection: React.FC<HQTeamSectionProps> = ({ owner, team, onRefresh }) => {
  const { showToast } = useToast();
  const [statusTab, setStatusTab] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const [showAddModal, setShowAddModal] = useState(false);
  const [adding, setAdding] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [teamForm, setTeamForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'SUPPORT' as HQTeamRole,
  });

  const kpis = useMemo(() => {
    const total = team.length;
    const active = team.filter((m) => m.status === 'ACTIVE').length;
    const suspended = total - active;
    const owners = team.filter((m) => m.role === 'OWNER').length;
    const distinctRoles = new Set(team.map((m) => m.role)).size;
    return { total, active, suspended, owners, distinctRoles };
  }, [team]);

  const filteredTeam = useMemo(() => {
    const q = search.trim().toLowerCase();
    return team.filter((m) => {
      if (statusTab === 'ACTIVE' && m.status !== 'ACTIVE') return false;
      if (statusTab === 'SUSPENDED' && m.status === 'ACTIVE') return false;
      if (roleFilter !== 'ALL' && m.role !== roleFilter) return false;
      if (!q) return true;
      return (
        (m.full_name || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (ROLE_LABELS[m.role] || m.role).toLowerCase().includes(q)
      );
    });
  }, [team, statusTab, roleFilter, search]);

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwdCheck = evaluatePasswordStrength(teamForm.password);
    if (!teamForm.fullName.trim() || !teamForm.email.trim() || !pwdCheck.valid) {
      showToast({
        type: 'warning',
        title: 'Strong Password Required',
        message: !teamForm.fullName.trim() || !teamForm.email.trim()
          ? 'Enter full name and email address.'
          : pwdCheck.message,
      });
      return;
    }
    setAdding(true);
    try {
      await addHQTeamMember(teamForm);
      showToast({
        type: 'success',
        title: 'Team Member Added',
        message: `${teamForm.fullName} can now sign in to OneCampusOS HQ.`,
      });
      setShowAddModal(false);
      setTeamForm({ fullName: '', email: '', password: '', role: 'SUPPORT' });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Failed', message: err?.message || 'Could not add team member.' });
    } finally {
      setAdding(false);
    }
  };

  const handleToggleMember = async (m: HQSnapshot['team'][number]) => {
    setTogglingId(m.id);
    try {
      await toggleHQTeamMember(m.id, m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE');
      showToast({ type: 'success', title: 'Updated', message: `${m.full_name} status updated.` });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Failed', message: err?.message || 'Error updating member.' });
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total HQ Members
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.total}</p>
              <p className="text-[11px] text-slate-500 mt-1">Control plane accounts</p>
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
                Active Access
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.active}</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-1">Verified HQ logins</p>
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
                Platform Owners
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.owners}</p>
              <p className="text-[11px] text-blue-700 font-medium mt-1">Full root permissions</p>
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
                Active Role Tiers
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {kpis.distinctRoles} <span className="text-sm font-semibold text-slate-400">/ 5</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">RBAC role segregation</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-amber-50 text-amber-600 flex items-center justify-center">
              <KeyRound size={18} />
            </div>
          </div>
        </Card>
      </div>

      {/* Segmented Toggle Tabs + View Mode + Add Team Member CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'ALL', label: `All Members (${kpis.total})` },
            { id: 'ACTIVE', label: `Active (${kpis.active})` },
            { id: 'SUSPENDED', label: `Suspended (${kpis.suspended})` },
          ]}
          activeTab={statusTab}
          onChange={(id) => setStatusTab(id as 'ALL' | 'ACTIVE' | 'SUSPENDED')}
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

          {owner?.role === 'OWNER' && (
            <Button
              variant="primary"
              size="sm"
              className="bg-[#6D28D9] hover:bg-[#5B21B6]"
              leftIcon={<UserPlus size={14} />}
              onClick={() => setShowAddModal(true)}
            >
              Add Member
            </Button>
          )}
        </div>
      </div>

      {/* Table or Cards View */}
      {viewMode === 'table' ? (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredTeam}
            keyExtractor={(m) => m.id}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search member name, email, role..."
            toolbarFilters={
              <div className="w-48">
                <Select
                  value={roleFilter}
                  onChange={setRoleFilter}
                  options={[
                    { value: 'ALL', label: 'All HQ Roles' },
                    { value: 'OWNER', label: 'Platform Owner' },
                    { value: 'BILLING', label: 'Billing Manager' },
                    { value: 'ONBOARDING', label: 'Onboarding Specialist' },
                    { value: 'SUPPORT', label: 'Technical Support' },
                    { value: 'ANALYST', label: 'Read-Only Analyst' },
                  ]}
                />
              </div>
            }
            columns={[
              {
                key: 'full_name',
                header: 'Team Member',
                render: (m) => (
                  <div className="flex items-center gap-2.5">
                    {m.avatar_url ? (
                      <img src={m.avatar_url} alt={m.full_name} className="w-8 h-8 rounded-[4px] object-cover" />
                    ) : (
                      <div className="w-8 h-8 rounded-[4px] bg-slate-800 text-white flex items-center justify-center text-xs font-bold">
                        {getInitials(m.full_name)}
                      </div>
                    )}
                    <div>
                      <p className="font-bold text-slate-900">{m.full_name}</p>
                      <p className="text-[11px] text-slate-500">{m.email}</p>
                    </div>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'HQ Role',
                render: (m) => (
                  <Badge variant={m.role === 'OWNER' ? 'primary' : 'neutral'} size="sm">
                    {ROLE_LABELS[m.role] || m.role}
                  </Badge>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (m) => (
                  <Badge variant={m.status === 'ACTIVE' ? 'success' : 'danger'} size="sm">
                    {m.status}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (m) =>
                  m.id !== owner?.id && owner?.role === 'OWNER' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      isLoading={togglingId === m.id}
                      onClick={() => void handleToggleMember(m)}
                    >
                      {m.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </Button>
                  ) : (
                    <span className="text-xs text-slate-400">Current Session</span>
                  ),
              },
            ]}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="w-full sm:w-48">
                <Select
                  value={roleFilter}
                  onChange={setRoleFilter}
                  options={[
                    { value: 'ALL', label: 'All HQ Roles' },
                    { value: 'OWNER', label: 'Platform Owner' },
                    { value: 'BILLING', label: 'Billing Manager' },
                    { value: 'ONBOARDING', label: 'Onboarding Specialist' },
                    { value: 'SUPPORT', label: 'Technical Support' },
                    { value: 'ANALYST', label: 'Read-Only Analyst' },
                  ]}
                />
              </div>
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search member name, email..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9]"
                />
              </div>
            </div>
          </Card>

          {filteredTeam.length === 0 ? (
            <Card className="p-10 text-center border border-slate-200 rounded-[4px] shadow-sm text-xs text-slate-500">
              No HQ team members match your selected filters.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredTeam.map((m) => (
                <Card key={m.id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {m.avatar_url ? (
                          <img src={m.avatar_url} alt={m.full_name} className="w-10 h-10 rounded-[4px] object-cover shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-[4px] bg-slate-800 text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {getInitials(m.full_name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">{m.full_name}</h3>
                          <p className="text-xs text-slate-500 truncate mt-0.5">{m.email}</p>
                        </div>
                      </div>
                      <Badge variant={m.status === 'ACTIVE' ? 'success' : 'danger'} size="sm">
                        {m.status}
                      </Badge>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-100 rounded-[4px] space-y-1.5">
                      <Badge variant={m.role === 'OWNER' ? 'primary' : 'neutral'} size="sm">
                        {ROLE_LABELS[m.role] || m.role}
                      </Badge>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {ROLE_DESCRIPTIONS[m.role] || 'HQ Control Plane access'}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                      {m.id !== owner?.id && owner?.role === 'OWNER' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          isLoading={togglingId === m.id}
                          onClick={() => void handleToggleMember(m)}
                        >
                          {m.status === 'ACTIVE' ? 'Suspend' : 'Restore'}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">Current Session</span>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add HQ Team Member Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add OneCampusOS HQ Team Member"
        size="md"
      >
        <form onSubmit={handleAddTeam} className="space-y-4">
          <Input
            label="Full Name"
            placeholder="e.g., Chisom Okafor"
            value={teamForm.fullName}
            onChange={(e) => setTeamForm({ ...teamForm, fullName: e.target.value })}
            required
          />
          <Input
            label="Email Address"
            type="email"
            placeholder="member@gmail.com or member@onecampusos.com"
            value={teamForm.email}
            onChange={(e) => setTeamForm({ ...teamForm, email: e.target.value })}
            required
          />
          <Select
            label="HQ Role"
            value={teamForm.role}
            onChange={(val) => setTeamForm({ ...teamForm, role: val as HQTeamRole })}
            options={[
              { value: 'OWNER', label: 'Platform Owner (Full HQ, Team & Billing Control)' },
              { value: 'BILLING', label: 'Billing Manager (Subscriptions, Plans & Invoices)' },
              { value: 'ONBOARDING', label: 'Onboarding Specialist (Leads, Provisioning & Domains)' },
              { value: 'SUPPORT', label: 'Technical Support (Escalations, Health & Broadcasts)' },
              { value: 'ANALYST', label: 'Read-Only Analyst (Overview, Usage & Audit Export)' },
            ]}
          />
          <div>
            <Input
              label="Initial Strong Password"
              type="text"
              placeholder="e.g. Campus@2026!"
              value={teamForm.password}
              onChange={(e) => setTeamForm({ ...teamForm, password: e.target.value })}
              required
            />
            <PasswordStrengthMeter password={teamForm.password} />
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="bg-[#6D28D9] hover:bg-[#5B21B6]" isLoading={adding}>
              Add Member
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

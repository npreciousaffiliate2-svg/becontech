import React, { useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, useToast } from '@campusone/ui';
import { UserPlus } from 'lucide-react';
import {
  addHQTeamMember,
  toggleHQTeamMember,
  type HQSnapshot,
  type HQTeamRole,
} from './hqApi.ts';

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

interface HQTeamSectionProps {
  owner: HQSnapshot['owner'];
  team: HQSnapshot['team'];
  onRefresh: () => Promise<void>;
}

export const HQTeamSection: React.FC<HQTeamSectionProps> = ({ owner, team, onRefresh }) => {
  const { showToast } = useToast();
  const [showAddModal, setShowAddModal] = useState(false);
  const [adding, setAdding] = useState(false);
  const [teamForm, setTeamForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'SUPPORT' as HQTeamRole,
  });

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamForm.fullName.trim() || !teamForm.email.trim() || teamForm.password.length < 8) {
      showToast({ type: 'warning', title: 'Missing Details', message: 'Enter name, email, and password (8+ chars).' });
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">HQ Team &amp; Access Control</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Add platform owners, billing managers, onboarding specialists, and support engineers who can access OneCampusOS HQ.
          </p>
        </div>
        {owner?.role === 'OWNER' && (
          <Button
            variant="primary"
            size="sm"
            className="bg-[#0F7640] hover:bg-[#093322]"
            leftIcon={<UserPlus size={14} />}
            onClick={() => setShowAddModal(true)}
          >
            Add Team Member
          </Button>
        )}
      </div>

      <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
        <Table
          data={team}
          keyExtractor={(m) => m.id}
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
                    onClick={async () => {
                      try {
                        await toggleHQTeamMember(m.id, m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE');
                        showToast({ type: 'success', title: 'Updated', message: `${m.full_name} status updated.` });
                        await onRefresh();
                      } catch (err: any) {
                        showToast({ type: 'danger', title: 'Failed', message: err?.message || 'Error updating member.' });
                      }
                    }}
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
            placeholder="support@onecampusos.com"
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
          <Input
            label="Initial Password (min 8 chars)"
            type="text"
            placeholder="Enter temporary password"
            value={teamForm.password}
            onChange={(e) => setTeamForm({ ...teamForm, password: e.target.value })}
            required
          />
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="bg-[#0F7640] hover:bg-[#093322]" isLoading={adding}>
              Add Team Member
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

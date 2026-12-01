import React, { useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, useToast } from '@campusone/ui';
import { Plus, Rocket, CheckCircle2, Circle } from 'lucide-react';
import {
  createLead,
  updateLeadStage,
  type HQSchool,
  type HQLead,
} from './hqApi.ts';

interface HQOnboardingPipelineSectionProps {
  schools: HQSchool[];
  leads: HQLead[];
  onRefresh: () => Promise<void>;
  onConvertLead: (lead: HQLead) => void;
}

const STAGE_OPTIONS = [
  { value: 'NEW', label: 'New Inquiry' },
  { value: 'DEMO_SCHEDULED', label: 'Demo Scheduled' },
  { value: 'TRIAL', label: 'In Trial' },
  { value: 'CONVERTED', label: 'Converted' },
  { value: 'LOST', label: 'Closed / Lost' },
];

export const HQOnboardingPipelineSection: React.FC<HQOnboardingPipelineSectionProps> = ({
  schools,
  leads,
  onRefresh,
  onConvertLead,
}) => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'leads' | 'checklist'>('leads');
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    schoolName: '',
    institutionType: 'UNIVERSITY',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    estimatedStudents: '500',
    notes: '',
  });

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createLead({
        schoolName: form.schoolName,
        institutionType: form.institutionType,
        contactName: form.contactName,
        contactEmail: form.contactEmail,
        contactPhone: form.contactPhone,
        estimatedStudents: Number(form.estimatedStudents) || 300,
        notes: form.notes,
      });
      showToast({ type: 'success', title: 'Lead Added', message: `${form.schoolName} added to pipeline.` });
      setShowModal(false);
      setForm({
        schoolName: '',
        institutionType: 'UNIVERSITY',
        contactName: '',
        contactEmail: '',
        contactPhone: '',
        estimatedStudents: '500',
        notes: '',
      });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Error', message: err?.message || 'Could not add lead.' });
    } finally {
      setSaving(false);
    }
  };

  const handleStageChange = async (lead: HQLead, nextStage: HQLead['stage']) => {
    try {
      await updateLeadStage(lead.id, nextStage);
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update stage.' });
    }
  };

  const checkBadge = (done: boolean, label: string) => (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${done ? 'text-emerald-700' : 'text-slate-400'}`}>
      {done ? <CheckCircle2 size={12} /> : <Circle size={12} />}
      {label}
    </span>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'leads', label: `Leads & Trials (${leads.length})` },
              { id: 'checklist', label: `Launch Readiness (${schools.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-[#0F7640] text-[#0F7640]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'leads' && (
          <div className="pb-2">
            <Button
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322]"
              leftIcon={<Plus size={13} />}
              onClick={() => setShowModal(true)}
            >
              Add Lead
            </Button>
          </div>
        )}
      </div>

      {tab === 'leads' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={leads}
            keyExtractor={(l) => l.id}
            columns={[
              {
                key: 'school_name',
                header: 'Prospective School',
                render: (l) => (
                  <div>
                    <span className="font-semibold text-slate-900 block">{l.school_name}</span>
                    <span className="text-[11px] text-slate-400">
                      {l.institution_type} &bull; Est. {l.estimated_students.toLocaleString()} students
                    </span>
                  </div>
                ),
              },
              {
                key: 'contact_name',
                header: 'Contact Person',
                render: (l) => (
                  <div>
                    <span className="font-medium text-slate-800 block">{l.contact_name}</span>
                    <span className="text-[11px] text-slate-500">{l.contact_email}</span>
                  </div>
                ),
              },
              {
                key: 'stage',
                header: 'Stage',
                render: (l) => (
                  <div className="w-40">
                    <Select
                      value={l.stage}
                      onChange={(v) => void handleStageChange(l, v as HQLead['stage'])}
                      options={STAGE_OPTIONS}
                    />
                  </div>
                ),
              },
              {
                key: 'actions',
                header: 'Action',
                render: (l) =>
                  l.stage !== 'CONVERTED' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Rocket size={12} />}
                      onClick={() => onConvertLead(l)}
                    >
                      Provision School
                    </Button>
                  ) : (
                    <Badge variant="success" size="sm">Provisioned</Badge>
                  ),
              },
            ]}
          />
        </Card>
      )}

      {tab === 'checklist' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={schools}
            keyExtractor={(s) => s.college_id}
            columns={[
              {
                key: 'institution_name',
                header: 'Institution',
                render: (s) => <span className="font-semibold text-slate-900">{s.institution_name}</span>,
              },
              {
                key: 'milestones',
                header: 'Onboarding Milestones',
                render: (s) => {
                  const hasLogo = Boolean(s.logo_url || s.college_id === 'bethsaida');
                  const hasDomain = Boolean(s.custom_domain && s.dns_verified);
                  const hasPaystack = Boolean(s.integrations_status?.paystack);
                  const hasStudents = s.student_count > 0;
                  return (
                    <div className="flex flex-wrap items-center gap-3">
                      {checkBadge(hasLogo, 'Logo')}
                      {checkBadge(hasDomain, 'Domain')}
                      {checkBadge(hasPaystack, 'Paystack')}
                      {checkBadge(hasStudents, 'Students')}
                    </div>
                  );
                },
              },
              {
                key: 'progress',
                header: 'Readiness',
                render: (s) => {
                  const done = [
                    Boolean(s.logo_url || s.college_id === 'bethsaida'),
                    Boolean(s.custom_domain && s.dns_verified),
                    Boolean(s.integrations_status?.paystack),
                    s.student_count > 0,
                  ].filter(Boolean).length;
                  const pct = done * 25;
                  return (
                    <Badge variant={pct === 100 ? 'success' : pct >= 50 ? 'warning' : 'neutral'} size="sm">
                      {pct}% Ready
                    </Badge>
                  );
                },
              },
            ]}
          />
        </Card>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Add Prospective School Lead"
        size="md"
      >
        <form onSubmit={handleCreateLead} className="space-y-4">
          <Input
            label="School Name"
            placeholder="e.g., Grace Polytechnic Ibadan"
            value={form.schoolName}
            onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Institution Type"
              value={form.institutionType}
              onChange={(v) => setForm({ ...form, institutionType: v })}
              options={[
                { value: 'HEALTH_COLLEGE', label: 'College of Health Technology' },
                { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic' },
                { value: 'UNIVERSITY', label: 'University' },
                { value: 'SECONDARY_SCHOOL', label: 'Private Primary / Secondary' },
              ]}
            />
            <Input
              label="Estimated Students"
              type="number"
              value={form.estimatedStudents}
              onChange={(e) => setForm({ ...form, estimatedStudents: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Contact Name"
              placeholder="Dr. Samuel Ogunleye"
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              required
            />
            <Input
              label="Contact Email"
              type="email"
              placeholder="rector@school.edu.ng"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              required
            />
          </div>
          <Input
            label="Phone (Optional)"
            placeholder="+234 800 000 0000"
            value={form.contactPhone}
            onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]" isLoading={saving}>
              Save Lead
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, Tabs, useToast } from '@campusone/ui';
import { Plus, Rocket, CheckCircle2, Circle, LayoutGrid, List } from 'lucide-react';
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
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [leadSearch, setLeadSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [readinessSearch, setReadinessSearch] = useState('');
  const [readinessFilter, setReadinessFilter] = useState('ALL');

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

  const getReadinessPct = (s: HQSchool) => {
    const done = [
      Boolean(s.logo_url || s.college_id === 'bethsaida'),
      Boolean(s.custom_domain && s.dns_verified),
      Boolean(s.integrations_status?.paystack),
      s.student_count > 0,
    ].filter(Boolean).length;
    return done * 25;
  };

  const avgReadiness = schools.length
    ? Math.round(schools.reduce((sum, s) => sum + getReadinessPct(s), 0) / schools.length)
    : 0;

  const filteredLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    return leads.filter((l) => {
      if (q && !`${l.school_name} ${l.contact_name} ${l.contact_email}`.toLowerCase().includes(q)) return false;
      if (stageFilter !== 'ALL' && l.stage !== stageFilter) return false;
      if (typeFilter !== 'ALL' && l.institution_type !== typeFilter) return false;
      return true;
    });
  }, [leads, leadSearch, stageFilter, typeFilter]);

  const filteredSchools = useMemo(() => {
    const q = readinessSearch.trim().toLowerCase();
    return schools.filter((s) => {
      if (q && !`${s.institution_name} ${s.college_id}`.toLowerCase().includes(q)) return false;
      const pct = getReadinessPct(s);
      if (readinessFilter === 'READY' && pct < 100) return false;
      if (readinessFilter === 'IN_PROGRESS' && pct === 100) return false;
      return true;
    });
  }, [schools, readinessSearch, readinessFilter]);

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
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Total Leads</span>
            <p className="text-2xl font-extrabold text-slate-900">{leads.length}</p>
            <span className="text-[11px] text-slate-500">All recorded school inquiries</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Demos &amp; Trials</span>
            <p className="text-2xl font-extrabold text-slate-900">
              {leads.filter((l) => l.stage === 'DEMO_SCHEDULED' || l.stage === 'TRIAL').length}
            </p>
            <span className="text-[11px] text-amber-700 font-medium">Active evaluations</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Converted Schools</span>
            <p className="text-2xl font-extrabold text-slate-900">
              {leads.filter((l) => l.stage === 'CONVERTED').length}
            </p>
            <span className="text-[11px] text-emerald-700 font-medium">Provisioned from pipeline</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Avg Launch Readiness</span>
            <p className="text-2xl font-extrabold text-slate-900">{avgReadiness}%</p>
            <span className="text-[11px] text-slate-500">Across {schools.length} institutions</span>
          </div>
        </Card>
      </div>

      {/* Official Segmented Tabs + Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'leads', label: `Leads & Trials (${leads.length})` },
            { id: 'checklist', label: `Launch Readiness (${schools.length})` },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as 'leads' | 'checklist')}
        />
        <div className="flex items-center gap-2">
          {tab === 'leads' && (
            <>
              <Button
                size="sm"
                variant={viewMode === 'table' ? 'primary' : 'secondary'}
                className={viewMode === 'table' ? 'bg-[#6D28D9] hover:bg-[#5B21B6]' : ''}
                leftIcon={<List size={13} />}
                onClick={() => setViewMode('table')}
              >
                Table
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'cards' ? 'primary' : 'secondary'}
                className={viewMode === 'cards' ? 'bg-[#6D28D9] hover:bg-[#5B21B6]' : ''}
                leftIcon={<LayoutGrid size={13} />}
                onClick={() => setViewMode('cards')}
              >
                Cards
              </Button>
              <Button
                size="sm"
                className="bg-[#6D28D9] hover:bg-[#5B21B6]"
                leftIcon={<Plus size={13} />}
                onClick={() => setShowModal(true)}
              >
                Add Lead
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tab 1: Leads & Trials */}
      {tab === 'leads' && viewMode === 'table' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredLeads}
            keyExtractor={(l) => l.id}
            searchValue={leadSearch}
            onSearchChange={setLeadSearch}
            searchPlaceholder="Search school, contact name, email..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <Select
                    value={stageFilter}
                    onChange={setStageFilter}
                    options={[{ value: 'ALL', label: 'All Stages' }, ...STAGE_OPTIONS]}
                  />
                </div>
                <div className="w-48">
                  <Select
                    value={typeFilter}
                    onChange={setTypeFilter}
                    options={[
                      { value: 'ALL', label: 'All Institution Types' },
                      { value: 'HEALTH_COLLEGE', label: 'Health College' },
                      { value: 'POLYTECHNIC', label: 'Polytechnic' },
                      { value: 'UNIVERSITY', label: 'University' },
                      { value: 'SECONDARY_SCHOOL', label: 'Primary / Secondary' },
                    ]}
                  />
                </div>
              </div>
            }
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

      {tab === 'leads' && viewMode === 'cards' && (
        filteredLeads.length === 0 ? (
          <Card className="border border-slate-200 rounded-[4px] shadow-sm">
            <div className="py-10 text-center space-y-2">
              <p className="text-xs font-semibold text-slate-700">No leads found</p>
              <p className="text-[11px] text-slate-500">Click Add Lead to track a prospective institution.</p>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredLeads.map((l) => (
              <Card key={l.id} className="border border-slate-200 rounded-[4px] shadow-sm">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{l.school_name}</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {l.institution_type} &bull; Est. {l.estimated_students.toLocaleString()} students
                      </p>
                    </div>
                    <Badge variant={l.stage === 'CONVERTED' ? 'success' : l.stage === 'LOST' ? 'danger' : 'warning'} size="sm">
                      {l.stage.replace('_', ' ')}
                    </Badge>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-[4px] text-xs space-y-1">
                    <span className="font-semibold text-slate-800 block">{l.contact_name}</span>
                    <span className="text-slate-500 block">{l.contact_email}</span>
                    {l.contact_phone && <span className="text-slate-500 block">{l.contact_phone}</span>}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="w-36">
                      <Select
                        value={l.stage}
                        onChange={(v) => void handleStageChange(l, v as HQLead['stage'])}
                        options={STAGE_OPTIONS}
                      />
                    </div>
                    {l.stage !== 'CONVERTED' && (
                      <Button size="sm" variant="secondary" leftIcon={<Rocket size={12} />} onClick={() => onConvertLead(l)}>
                        Provision
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {/* Tab 2: Launch Readiness */}
      {tab === 'checklist' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredSchools}
            keyExtractor={(s) => s.college_id}
            searchValue={readinessSearch}
            onSearchChange={setReadinessSearch}
            searchPlaceholder="Search institution..."
            toolbarFilters={
              <div className="w-48">
                <Select
                  value={readinessFilter}
                  onChange={setReadinessFilter}
                  options={[
                    { value: 'ALL', label: 'All Readiness Levels' },
                    { value: 'READY', label: '100% Launch Ready' },
                    { value: 'IN_PROGRESS', label: 'Setup In Progress' },
                  ]}
                />
              </div>
            }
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
                  const pct = getReadinessPct(s);
                  return (
                    <div className="flex items-center gap-2.5">
                      <div className="w-24 h-2 bg-slate-100 rounded-[4px] overflow-hidden">
                        <div className="h-full bg-[#6D28D9] rounded-[4px]" style={{ width: `${pct}%` }} />
                      </div>
                      <Badge variant={pct === 100 ? 'success' : pct >= 50 ? 'warning' : 'neutral'} size="sm">
                        {pct}%
                      </Badge>
                    </div>
                  );
                },
              },
            ]}
          />
        </Card>
      )}

      {/* Add Lead Modal */}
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
              placeholder="admin@gmail.com or rector@school.edu.ng"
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
            <Button type="submit" size="sm" className="bg-[#6D28D9] hover:bg-[#5B21B6]" isLoading={saving}>
              Save Lead
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

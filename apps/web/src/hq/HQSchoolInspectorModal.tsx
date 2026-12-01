import React, { useState, useEffect } from 'react';
import { Button, Badge, Input, Select, Modal, useToast } from '@campusone/ui';
import { CheckCircle2, XCircle } from 'lucide-react';
import { updateSchoolDetails, type HQSchool } from './hqApi.ts';
import { ALL_PLATFORM_MODULES } from './HQDomainsAndFeaturesSection.tsx';

interface HQSchoolInspectorModalProps {
  school: HQSchool | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const INSTITUTION_TYPE_OPTIONS = [
  { value: 'HEALTH_COLLEGE', label: 'College of Health Technology' },
  { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic' },
  { value: 'UNIVERSITY', label: 'University' },
  { value: 'SECONDARY_SCHOOL', label: 'Private Primary / Secondary School' },
];

export const HQSchoolInspectorModal: React.FC<HQSchoolInspectorModalProps> = ({
  school,
  onClose,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'general' | 'modules' | 'integrations'>('general');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    institutionName: '',
    institutionAcronym: '',
    institutionType: 'UNIVERSITY',
    primaryColor: '#0F7640',
    sidebarColor: '#093322',
    customDomain: '',
    maxStudents: '500',
    enabledModules: ALL_PLATFORM_MODULES.map((m) => m.id),
  });

  useEffect(() => {
    if (!school) return;
    setTab('general');
    setForm({
      institutionName: school.institution_name || '',
      institutionAcronym: school.institution_acronym || '',
      institutionType: school.institution_type || 'UNIVERSITY',
      primaryColor: school.primary_color || '#0F7640',
      sidebarColor: school.sidebar_color || '#093322',
      customDomain: school.custom_domain || '',
      maxStudents: String(school.max_students || 500),
      enabledModules:
        Array.isArray(school.enabled_modules) && school.enabled_modules.length > 0
          ? school.enabled_modules
          : ALL_PLATFORM_MODULES.map((m) => m.id),
    });
  }, [school]);

  if (!school) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSchoolDetails({
        collegeId: school.college_id,
        institutionName: form.institutionName,
        institutionAcronym: form.institutionAcronym,
        institutionType: form.institutionType,
        primaryColor: form.primaryColor,
        sidebarColor: form.sidebarColor,
        customDomain: form.customDomain,
        maxStudents: Math.max(50, Number(form.maxStudents) || 500),
        enabledModules: form.enabledModules,
      });
      showToast({ type: 'success', title: 'School Updated', message: `${form.institutionName} settings saved.` });
      await onRefresh();
      onClose();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not update school.' });
    } finally {
      setSaving(false);
    }
  };

  const toggleMod = (id: string) => {
    setForm((prev) => ({
      ...prev,
      enabledModules: prev.enabledModules.includes(id)
        ? prev.enabledModules.filter((m) => m !== id)
        : [...prev.enabledModules, id],
    }));
  };

  const intStatus = school.integrations_status || {
    paystack: false,
    useoneid: false,
    email: false,
    sms: false,
  };

  return (
    <Modal
      isOpen={Boolean(school)}
      onClose={onClose}
      title={`Inspect Institution — ${school.institution_name}`}
      size="lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex items-center gap-1 border-b border-slate-200">
          {(
            [
              { id: 'general', label: 'General & Branding' },
              { id: 'modules', label: 'Modules & Quotas' },
              { id: 'integrations', label: 'Integrations Status' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-[#0F7640] text-[#0F7640]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'general' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Institution Name"
                value={form.institutionName}
                onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                required
              />
              <Input
                label="Acronym"
                value={form.institutionAcronym}
                onChange={(e) => setForm({ ...form, institutionAcronym: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Institution Type"
                value={form.institutionType}
                onChange={(v) => setForm({ ...form, institutionType: v })}
                options={INSTITUTION_TYPE_OPTIONS}
              />
              <Input
                label="Custom Domain"
                placeholder="portal.school.edu.ng"
                value={form.customDomain}
                onChange={(e) => setForm({ ...form, customDomain: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">Primary Brand Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.primaryColor}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    className="w-9 h-9 rounded-[4px] border border-slate-300 cursor-pointer p-0.5 bg-white"
                  />
                  <Input
                    value={form.primaryColor}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">Sidebar Dark Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.sidebarColor}
                    onChange={(e) => setForm({ ...form, sidebarColor: e.target.value })}
                    className="w-9 h-9 rounded-[4px] border border-slate-300 cursor-pointer p-0.5 bg-white"
                  />
                  <Input
                    value={form.sidebarColor}
                    onChange={(e) => setForm({ ...form, sidebarColor: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'modules' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Maximum Students Quota"
                type="number"
                min={50}
                value={form.maxStudents}
                onChange={(e) => setForm({ ...form, maxStudents: e.target.value })}
              />
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px] flex flex-col justify-center">
                <span className="text-[11px] text-slate-500">Current Usage</span>
                <span className="text-sm font-bold text-slate-900">
                  {school.student_count} / {form.maxStudents} students ({school.user_count} portal accounts)
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">Enabled Modules</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ALL_PLATFORM_MODULES.map((mod) => {
                  const active = form.enabledModules.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => toggleMod(mod.id)}
                      className={`px-3 py-2 rounded-[4px] border text-left text-xs font-medium transition-colors flex items-center justify-between ${
                        active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      <span className="truncate">{mod.label}</span>
                      <span className={`w-2 h-2 rounded-[4px] ${active ? 'bg-[#0F7640]' : 'bg-slate-300'}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'integrations' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Read-only integration health for this institution. Secret API keys are never exposed outside the school&apos;s isolated vault.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Paystack Payments', active: intStatus.paystack },
                { label: 'UseOneID Identity KYC', active: intStatus.useoneid },
                { label: 'Resend Email Dispatch', active: intStatus.email },
                { label: 'Termii SMS Dispatch', active: intStatus.sms },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3.5 border border-slate-200 rounded-[4px] flex items-center justify-between bg-white"
                >
                  <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                  {item.active ? (
                    <Badge variant="success" size="sm">
                      <CheckCircle2 size={11} className="inline mr-1" />
                      Connected
                    </Badge>
                  ) : (
                    <Badge variant="neutral" size="sm">
                      <XCircle size={11} className="inline mr-1" />
                      Not Configured
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]" isLoading={saving}>
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
};

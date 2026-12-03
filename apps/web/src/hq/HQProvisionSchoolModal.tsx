import React, { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, useToast } from '@campusone/ui';
import { Building2, KeyRound } from 'lucide-react';
import { INSTITUTION_PROFILES, type InstitutionType } from '@campusone/contracts';
import { provisionNewSchool, updateLeadStage, type HQLead } from './hqApi.ts';
import { evaluatePasswordStrength } from '../utils/passwordPolicy.ts';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter.tsx';

const INSTITUTION_TYPE_OPTIONS = [
  { value: 'HEALTH_COLLEGE', label: 'College of Health Technology (4.00 CGPA + Clinicals)' },
  { value: 'POLYTECHNIC', label: 'Polytechnic / Monotechnic (ND/HND + SIWES)' },
  { value: 'UNIVERSITY', label: 'University (5.00 CGPA, 100L–500L)' },
  { value: 'SECONDARY_SCHOOL', label: 'Private Primary / Secondary School (Termly % Report Card)' },
];

function slugify(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

const DEFAULT_FORM = {
  institutionName: '',
  institutionAcronym: '',
  institutionType: 'POLYTECHNIC' as InstitutionType,
  slug: '',
  customDomain: '',
  primaryColor: '#1D4ED8',
  sidebarColor: '#0F2557',
  activeSession: '2026/2027',
  officialEmail: '',
  officialPhone: '',
  campusAddress: '',
  adminName: '',
  adminEmail: '',
  adminPassword: '',
};

interface HQProvisionSchoolModalProps {
  isOpen: boolean;
  leadToConvert: HQLead | null;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export const HQProvisionSchoolModal: React.FC<HQProvisionSchoolModalProps> = ({
  isOpen,
  leadToConvert,
  onClose,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const [provisioning, setProvisioning] = useState(false);
  const [form, setForm] = useState(DEFAULT_FORM);

  useEffect(() => {
    if (isOpen && leadToConvert) {
      const words = leadToConvert.school_name.trim().split(/\s+/);
      const acronym = words.map((w) => w[0] || '').join('').slice(0, 4).toUpperCase();
      setForm({
        ...DEFAULT_FORM,
        institutionName: leadToConvert.school_name,
        institutionAcronym: acronym || 'SCH',
        institutionType: (leadToConvert.institution_type as InstitutionType) || 'UNIVERSITY',
        slug: slugify(leadToConvert.school_name),
        adminName: leadToConvert.contact_name,
        adminEmail: leadToConvert.contact_email,
      });
    } else if (isOpen && !leadToConvert) {
      setForm(DEFAULT_FORM);
    }
  }, [isOpen, leadToConvert]);

  const selectedProfile = INSTITUTION_PROFILES[form.institutionType];

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.institutionName.trim() || !form.slug.trim()) {
      showToast({ type: 'warning', title: 'Missing Details', message: 'Institution name and slug are required.' });
      return;
    }
    const pwdCheck = evaluatePasswordStrength(form.adminPassword);
    if (!form.adminName.trim() || !form.adminEmail.trim() || !pwdCheck.valid) {
      showToast({
        type: 'warning',
        title: 'Strong Password Required',
        message: !form.adminName.trim() || !form.adminEmail.trim()
          ? 'Provide the initial School Super Admin name and email.'
          : pwdCheck.message,
      });
      return;
    }
    setProvisioning(true);
    try {
      const result: any = await provisionNewSchool(form);
      if (leadToConvert?.id) {
        try {
          await updateLeadStage(leadToConvert.id, 'CONVERTED', result.data?.college_id || form.slug);
        } catch {}
      }
      showToast({
        type: result.warning ? 'warning' : 'success',
        title: result.warning ? 'School Provisioned with Notice' : 'School Provisioned Successfully',
        message: result.warning
          ? `${form.institutionName} created. ${result.warning}`
          : `${form.institutionName} is live! ${
              result.welcomeEmailSent
                ? `Welcome email with login credentials sent to ${form.adminEmail}.`
                : 'Enable HQ Master Resend in Billing to auto-send welcome emails.'
            }`,
      });
      setForm(DEFAULT_FORM);
      onClose();
      await onSuccess();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Provisioning Failed', message: err?.message || 'Could not provision school.' });
    } finally {
      setProvisioning(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Provision Independent School Instance"
      size="lg"
    >
      <form onSubmit={handleProvision} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Institution Full Name"
            placeholder="e.g., Grace Polytechnic Ibadan"
            value={form.institutionName}
            onChange={(e) => {
              const name = e.target.value;
              setForm((prev) => ({ ...prev, institutionName: name, slug: prev.slug ? prev.slug : slugify(name) }));
            }}
            required
          />
          <Input
            label="Short Acronym"
            placeholder="e.g., GPI or KCA"
            value={form.institutionAcronym}
            onChange={(e) => setForm((prev) => ({ ...prev, institutionAcronym: e.target.value.toUpperCase() }))}
            required
          />
        </div>

        <Select
          label="Institution Type"
          value={form.institutionType}
          onChange={(val) => setForm((prev) => ({ ...prev, institutionType: val as InstitutionType }))}
          options={INSTITUTION_TYPE_OPTIONS}
        />

        <div className="p-3 rounded-[4px] bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
          <span><strong>Head Title:</strong> {selectedProfile.headTitle}</span>
          <span><strong>ID Label:</strong> {selectedProfile.studentIdLabel}</span>
          <span><strong>Grading:</strong> {selectedProfile.resultsLabel}</span>
          <span>
            <strong>Practical Module:</strong>{' '}
            {selectedProfile.showClinicalPostings ? selectedProfile.clinicalModuleLabel : 'Hidden'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="School Slug / Subdomain"
            placeholder="grace-poly"
            value={form.slug}
            onChange={(e) => setForm((prev) => ({ ...prev, slug: slugify(e.target.value) }))}
            required
          />
          <Input
            label="Custom Domain (Optional)"
            placeholder="portal.gracepoly.edu.ng"
            value={form.customDomain}
            onChange={(e) => setForm((prev) => ({ ...prev, customDomain: e.target.value.trim().toLowerCase() }))}
          />
        </div>

        <div className="p-3.5 rounded-[4px] bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              Custom School Brand Colors
            </span>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span
                className="px-2 py-0.5 rounded-[4px] text-white font-semibold"
                style={{ backgroundColor: form.primaryColor }}
              >
                Primary Button
              </span>
              <span
                className="px-2 py-0.5 rounded-[4px] text-white font-semibold"
                style={{ backgroundColor: form.sidebarColor }}
              >
                Sidebar
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">Primary Brand Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.primaryColor}
                  onChange={(e) => setForm((prev) => ({ ...prev, primaryColor: e.target.value }))}
                  className="w-10 h-9 p-0.5 bg-white border border-slate-300 rounded-[4px] cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  value={form.primaryColor}
                  onChange={(e) => setForm((prev) => ({ ...prev, primaryColor: e.target.value }))}
                  placeholder="#1D4ED8"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9]"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">Sidebar / Hero Dark Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.sidebarColor}
                  onChange={(e) => setForm((prev) => ({ ...prev, sidebarColor: e.target.value }))}
                  className="w-10 h-9 p-0.5 bg-white border border-slate-300 rounded-[4px] cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  value={form.sidebarColor}
                  onChange={(e) => setForm((prev) => ({ ...prev, sidebarColor: e.target.value }))}
                  placeholder="#0F2557"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9]"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 space-y-3">
          <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
            School Super Admin Account (Isolated to this school only)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="School Super Admin Name"
              placeholder="Dr. Samuel Ogunleye"
              value={form.adminName}
              onChange={(e) => setForm((prev) => ({ ...prev, adminName: e.target.value }))}
              required
            />
            <Input
              label="School Super Admin Email"
              type="email"
              placeholder="admin@gmail.com or admin@school.edu.ng"
              value={form.adminEmail}
              onChange={(e) => setForm((prev) => ({ ...prev, adminEmail: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Initial Strong Password"
                  type="text"
                  placeholder="Enter or generate strong password"
                  value={form.adminPassword}
                  onChange={(e) => setForm((prev) => ({ ...prev, adminPassword: e.target.value }))}
                  required
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    adminPassword: `Sch@${Math.random().toString(36).slice(2, 6).toUpperCase()}9a!`,
                  }))
                }
              >
                <KeyRound size={14} />
                <span>Generate</span>
              </Button>
            </div>
            <PasswordStrengthMeter password={form.adminPassword} />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="bg-[#6D28D9] hover:bg-[#5B21B6]" isLoading={provisioning}>
            <Building2 size={14} />
            <span>{provisioning ? 'Provisioning...' : 'Provision'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
};

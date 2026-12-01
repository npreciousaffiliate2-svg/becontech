import React, { useState } from 'react';
import { Card, Button, Badge, Input, Modal, Table, useToast } from '@campusone/ui';
import { Globe, Sliders, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { updateSchoolDetails, verifyCustomDomain, type HQSchool } from './hqApi.ts';

export const ALL_PLATFORM_MODULES = [
  { id: 'admissions', label: 'Admissions' },
  { id: 'students', label: 'Students (SIS)' },
  { id: 'academics', label: 'Academics & Exams' },
  { id: 'bursary', label: 'Bursary & Fees' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'learning', label: 'LMS & CBT' },
  { id: 'clinical_postings', label: 'Clinical / SIWES' },
  { id: 'hostels', label: 'Hostels' },
  { id: 'staff', label: 'Staff & Payroll' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'communications', label: 'Communications' },
  { id: 'reports', label: 'Reports' },
];

interface HQDomainsAndFeaturesSectionProps {
  schools: HQSchool[];
  onRefresh: () => Promise<void>;
}

export const HQDomainsAndFeaturesSection: React.FC<HQDomainsAndFeaturesSectionProps> = ({
  schools,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'domains' | 'features'>('domains');
  const [domainModalSchool, setDomainModalSchool] = useState<HQSchool | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [savingDomain, setSavingDomain] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  const handleSaveDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainModalSchool) return;
    setSavingDomain(true);
    try {
      await updateSchoolDetails({
        collegeId: domainModalSchool.college_id,
        customDomain: domainInput.trim().toLowerCase(),
      });
      showToast({ type: 'success', title: 'Domain Saved', message: 'Custom domain updated for this institution.' });
      setDomainModalSchool(null);
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not save domain.' });
    } finally {
      setSavingDomain(false);
    }
  };

  const handleVerifyDns = async (school: HQSchool) => {
    if (!school.custom_domain) return;
    setVerifyingId(school.college_id);
    try {
      const res = await verifyCustomDomain(school.college_id, school.custom_domain);
      showToast({
        type: res.verified ? 'success' : 'warning',
        title: res.verified ? 'DNS Verified' : 'DNS Not Pointing Yet',
        message: res.verified
          ? `${school.custom_domain} points cleanly to OneCampusOS.`
          : `Point CNAME ${school.custom_domain} to cname.vercel-dns.com and re-check.`,
      });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Check Failed', message: err?.message || 'DNS lookup failed.' });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleToggleModule = async (school: HQSchool, moduleId: string) => {
    const current = Array.isArray(school.enabled_modules) && school.enabled_modules.length > 0
      ? school.enabled_modules
      : ALL_PLATFORM_MODULES.map((m) => m.id);
    const has = current.includes(moduleId);
    const next = has ? current.filter((m) => m !== moduleId) : [...current, moduleId];
    const key = `${school.college_id}:${moduleId}`;
    setTogglingKey(key);
    try {
      await updateSchoolDetails({ collegeId: school.college_id, enabledModules: next });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not toggle module.' });
    } finally {
      setTogglingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 border-b border-slate-200">
        {(
          [
            { id: 'domains', label: 'Custom Domains & DNS', icon: Globe },
            { id: 'features', label: 'Module Entitlements', icon: Sliders },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              tab === t.id
                ? 'border-[#0F7640] text-[#0F7640]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <t.icon size={13} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {tab === 'domains' && (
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
                key: 'subdomain',
                header: 'Default Subdomain',
                render: (s) => <span className="text-slate-600">{s.subdomain}.onecampusos.com</span>,
              },
              {
                key: 'custom_domain',
                header: 'Custom Domain',
                render: (s) =>
                  s.custom_domain ? (
                    <span className="font-medium text-slate-900">{s.custom_domain}</span>
                  ) : (
                    <span className="text-slate-400">Not configured</span>
                  ),
              },
              {
                key: 'dns_verified',
                header: 'DNS Status',
                render: (s) =>
                  !s.custom_domain ? (
                    <Badge variant="neutral" size="sm">Subdomain Only</Badge>
                  ) : s.dns_verified ? (
                    <Badge variant="success" size="sm">
                      <CheckCircle2 size={11} className="inline mr-1" />
                      Verified
                    </Badge>
                  ) : (
                    <Badge variant="warning" size="sm">
                      <AlertCircle size={11} className="inline mr-1" />
                      Pending DNS
                    </Badge>
                  ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (s) => (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDomainModalSchool(s);
                        setDomainInput(s.custom_domain || '');
                      }}
                    >
                      Configure
                    </Button>
                    {s.custom_domain && (
                      <Button
                        size="sm"
                        variant="ghost"
                        isLoading={verifyingId === s.college_id}
                        leftIcon={<RefreshCw size={12} />}
                        onClick={() => void handleVerifyDns(s)}
                      >
                        Verify DNS
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}

      {tab === 'features' && (
        <div className="space-y-4">
          {schools.map((school) => {
            const enabled = Array.isArray(school.enabled_modules) && school.enabled_modules.length > 0
              ? school.enabled_modules
              : ALL_PLATFORM_MODULES.map((m) => m.id);
            return (
              <Card key={school.college_id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{school.institution_name}</h3>
                    <p className="text-[11px] text-slate-500">
                      {enabled.length} of {ALL_PLATFORM_MODULES.length} modules enabled &bull; Click any module to toggle access
                    </p>
                  </div>
                  <Badge variant={school.is_active !== false ? 'success' : 'warning'} size="sm">
                    {school.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {ALL_PLATFORM_MODULES.map((mod) => {
                    const active = enabled.includes(mod.id);
                    const busy = togglingKey === `${school.college_id}:${mod.id}`;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleModule(school, mod.id)}
                        className={`px-3 py-2 rounded-[4px] border text-left text-xs font-medium transition-colors flex items-center justify-between ${
                          active
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600'
                        }`}
                      >
                        <span className="truncate">{mod.label}</span>
                        <span
                          className={`w-2 h-2 rounded-[4px] shrink-0 ${
                            active ? 'bg-[#0F7640]' : 'bg-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Configure Custom Domain Modal */}
      <Modal
        isOpen={Boolean(domainModalSchool)}
        onClose={() => setDomainModalSchool(null)}
        title={`Custom Domain — ${domainModalSchool?.institution_name || ''}`}
        size="md"
      >
        <form onSubmit={handleSaveDomain} className="space-y-4">
          <Input
            label="Custom Domain"
            placeholder="e.g., portal.faithpoly.edu.ng"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
          />
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-[4px] space-y-2 text-xs text-slate-600">
            <p className="font-semibold text-slate-900">DNS Records for the School IT Team</p>
            <div className="grid grid-cols-3 gap-2 text-[11px] bg-white p-2.5 border border-slate-200 rounded-[4px]">
              <div><span className="text-slate-400 block">Type</span><strong>CNAME</strong></div>
              <div><span className="text-slate-400 block">Host / Name</span><strong>portal</strong></div>
              <div><span className="text-slate-400 block">Target</span><strong>cname.vercel-dns.com</strong></div>
            </div>
            <p className="text-[11px] text-slate-500">
              Add the domain in your Vercel project Domains tab as well, then click Verify DNS.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setDomainModalSchool(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]" isLoading={savingDomain}>
              Save Domain
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

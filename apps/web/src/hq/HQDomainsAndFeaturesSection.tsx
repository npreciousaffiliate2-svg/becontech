import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, Tabs, useToast } from '@campusone/ui';
import {
  Globe,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  LayoutGrid,
  List,
  Sliders,
  ShieldCheck,
  Search,
  ExternalLink,
} from 'lucide-react';
import { updateSchoolDetails, verifyCustomDomain, type HQSchool } from './hqApi.ts';
import { getRootDomain, formatSubdomain } from './hqDomain.ts';

export const ALL_PLATFORM_MODULES = [
  { id: 'admissions', label: 'Admissions', category: 'Core' },
  { id: 'students', label: 'Students (SIS)', category: 'Core' },
  { id: 'academics', label: 'Academics & Exams', category: 'Core' },
  { id: 'bursary', label: 'Bursary & Fees', category: 'Core' },
  { id: 'attendance', label: 'Attendance', category: 'Academic' },
  { id: 'learning', label: 'LMS & CBT', category: 'Academic' },
  { id: 'clinical_postings', label: 'Clinical / SIWES', category: 'Academic' },
  { id: 'hostels', label: 'Hostels', category: 'Campus' },
  { id: 'staff', label: 'Staff & Payroll', category: 'Operations' },
  { id: 'timetable', label: 'Timetable', category: 'Academic' },
  { id: 'communications', label: 'Communications', category: 'Operations' },
  { id: 'reports', label: 'Reports', category: 'Operations' },
];

const CORE_MODULE_IDS = ['admissions', 'students', 'academics', 'bursary'];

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

  // Domains tab filters & view
  const [domainView, setDomainView] = useState<'table' | 'cards'>('table');
  const [domainSearch, setDomainSearch] = useState('');
  const [dnsFilter, setDnsFilter] = useState('ALL');
  const [domainStatusFilter, setDomainStatusFilter] = useState('ALL');

  // Features tab filters
  const [featureSearch, setFeatureSearch] = useState('');
  const [featureStatusFilter, setFeatureStatusFilter] = useState('ALL');
  const [featureCoverageFilter, setFeatureCoverageFilter] = useState('ALL');

  // Modals / async states
  const [domainModalSchool, setDomainModalSchool] = useState<HQSchool | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [savingDomain, setSavingDomain] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [bulkSchoolId, setBulkSchoolId] = useState<string | null>(null);

  const getEnabledModules = (school: HQSchool) =>
    Array.isArray(school.enabled_modules) && school.enabled_modules.length > 0
      ? school.enabled_modules
      : ALL_PLATFORM_MODULES.map((m) => m.id);

  // Live KPI metrics
  const kpis = useMemo(() => {
    const verified = schools.filter((s) => s.custom_domain && s.dns_verified).length;
    const pending = schools.filter((s) => s.custom_domain && !s.dns_verified).length;
    const subdomainOnly = schools.filter((s) => !s.custom_domain).length;
    const avgModules =
      schools.length > 0
        ? Math.round(
            (schools.reduce((sum, s) => sum + getEnabledModules(s).length, 0) / schools.length) * 10
          ) / 10
        : 0;
    return { verified, pending, subdomainOnly, avgModules };
  }, [schools]);

  const filteredDomainSchools = useMemo(() => {
    const q = domainSearch.trim().toLowerCase();
    return schools.filter((s) => {
      if (dnsFilter === 'VERIFIED' && !(s.custom_domain && s.dns_verified)) return false;
      if (dnsFilter === 'PENDING' && !(s.custom_domain && !s.dns_verified)) return false;
      if (dnsFilter === 'SUBDOMAIN_ONLY' && Boolean(s.custom_domain)) return false;
      if (domainStatusFilter === 'ACTIVE' && s.is_active === false) return false;
      if (domainStatusFilter === 'PAUSED' && s.is_active !== false) return false;
      if (!q) return true;
      return (
        s.institution_name.toLowerCase().includes(q) ||
        (s.subdomain || '').toLowerCase().includes(q) ||
        (s.custom_domain || '').toLowerCase().includes(q)
      );
    });
  }, [schools, domainSearch, dnsFilter, domainStatusFilter]);

  const filteredFeatureSchools = useMemo(() => {
    const q = featureSearch.trim().toLowerCase();
    return schools.filter((s) => {
      const enabled = getEnabledModules(s);
      if (featureStatusFilter === 'ACTIVE' && s.is_active === false) return false;
      if (featureStatusFilter === 'PAUSED' && s.is_active !== false) return false;
      if (featureCoverageFilter === 'FULL' && enabled.length < ALL_PLATFORM_MODULES.length) return false;
      if (featureCoverageFilter === 'CUSTOM' && enabled.length >= ALL_PLATFORM_MODULES.length) return false;
      if (!q) return true;
      return (
        s.institution_name.toLowerCase().includes(q) ||
        (s.subdomain || '').toLowerCase().includes(q)
      );
    });
  }, [schools, featureSearch, featureStatusFilter, featureCoverageFilter]);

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
    const current = getEnabledModules(school);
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

  const handleBulkModules = async (school: HQSchool, targetModules: string[], label: string) => {
    setBulkSchoolId(school.college_id);
    try {
      await updateSchoolDetails({ collegeId: school.college_id, enabledModules: targetModules });
      showToast({
        type: 'success',
        title: 'Modules Updated',
        message: `${school.institution_name} updated to ${label}.`,
      });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update modules.' });
    } finally {
      setBulkSchoolId(null);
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
                Custom Domains Live
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.verified}</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-1">DNS &amp; SSL verified</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pending DNS Check
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.pending}</p>
              <p className="text-[11px] text-amber-700 font-medium mt-1">Awaiting CNAME propagation</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertCircle size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Subdomain-Only Schools
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.subdomainOnly}</p>
              <p className="text-[11px] text-slate-500 mt-1">Running on *.{getRootDomain()}</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-slate-100 text-slate-700 flex items-center justify-center">
              <Globe size={18} />
            </div>
          </div>
        </Card>

        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Avg. Enabled Modules
              </p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {kpis.avgModules} <span className="text-sm font-semibold text-slate-400">/ {ALL_PLATFORM_MODULES.length}</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Across {schools.length} institutions</p>
            </div>
            <div className="w-9 h-9 rounded-[4px] bg-blue-50 text-blue-700 flex items-center justify-center">
              <Sliders size={18} />
            </div>
          </div>
        </Card>
      </div>

      {/* Segmented Toggle Tabs + View Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'domains', label: `Custom Domains & DNS (${schools.length})` },
            { id: 'features', label: `Module Entitlements (${schools.length})` },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as 'domains' | 'features')}
        />

        {tab === 'domains' && (
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-[4px] border border-slate-200 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setDomainView('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
                domainView === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <List size={13} />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setDomainView('cards')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[4px] transition-colors cursor-pointer ${
                domainView === 'cards' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid size={13} />
              <span>Cards</span>
            </button>
          </div>
        )}
      </div>

      {/* ─── TAB 1: CUSTOM DOMAINS & DNS ─── */}
      {tab === 'domains' && (
        <>
          {domainView === 'table' ? (
            <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
              <Table
                data={filteredDomainSchools}
                keyExtractor={(s) => s.college_id}
                searchValue={domainSearch}
                onSearchChange={setDomainSearch}
                searchPlaceholder="Search institution, subdomain, or custom domain..."
                toolbarFilters={
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-44">
                      <Select
                        value={dnsFilter}
                        onChange={setDnsFilter}
                        options={[
                          { value: 'ALL', label: 'All DNS States' },
                          { value: 'VERIFIED', label: 'Verified Custom DNS' },
                          { value: 'PENDING', label: 'Pending DNS' },
                          { value: 'SUBDOMAIN_ONLY', label: 'Subdomain Only' },
                        ]}
                      />
                    </div>
                    <div className="w-40">
                      <Select
                        value={domainStatusFilter}
                        onChange={setDomainStatusFilter}
                        options={[
                          { value: 'ALL', label: 'All Statuses' },
                          { value: 'ACTIVE', label: 'Active Schools' },
                          { value: 'PAUSED', label: 'Paused Schools' },
                        ]}
                      />
                    </div>
                  </div>
                }
                columns={[
                  {
                    key: 'institution_name',
                    header: 'Institution',
                    render: (s) => (
                      <div>
                        <span className="font-semibold text-slate-900 block">{s.institution_name}</span>
                        <span className="text-[11px] text-slate-400">{s.college_id}</span>
                      </div>
                    ),
                  },
                  {
                    key: 'subdomain',
                    header: 'Default Subdomain',
                    render: (s) => <span className="text-slate-600">{formatSubdomain(s.subdomain)}</span>,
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
                        <Badge variant="success" size="sm">Verified</Badge>
                      ) : (
                        <Badge variant="warning" size="sm">Pending DNS</Badge>
                      ),
                  },
                  {
                    key: 'is_active',
                    header: 'Portal',
                    render: (s) => (
                      <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                        {s.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                      </Badge>
                    ),
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    render: (s) => (
                      <div className="flex items-center gap-2">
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
          ) : (
            <div className="space-y-4">
              <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-full sm:w-44">
                      <Select
                        value={dnsFilter}
                        onChange={setDnsFilter}
                        options={[
                          { value: 'ALL', label: 'All DNS States' },
                          { value: 'VERIFIED', label: 'Verified Custom DNS' },
                          { value: 'PENDING', label: 'Pending DNS' },
                          { value: 'SUBDOMAIN_ONLY', label: 'Subdomain Only' },
                        ]}
                      />
                    </div>
                    <div className="w-full sm:w-40">
                      <Select
                        value={domainStatusFilter}
                        onChange={setDomainStatusFilter}
                        options={[
                          { value: 'ALL', label: 'All Statuses' },
                          { value: 'ACTIVE', label: 'Active Schools' },
                          { value: 'PAUSED', label: 'Paused Schools' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={domainSearch}
                      onChange={(e) => setDomainSearch(e.target.value)}
                      placeholder="Search institution or domain..."
                      className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                    />
                  </div>
                </div>
              </Card>

              {filteredDomainSchools.length === 0 ? (
                <Card className="p-10 text-center border border-slate-200 rounded-[4px] shadow-sm text-xs text-slate-500">
                  No institutions match the selected domain filters.
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredDomainSchools.map((s) => (
                    <Card key={s.college_id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm">
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 truncate">{s.institution_name}</h3>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">{formatSubdomain(s.subdomain)}</p>
                          </div>
                          {!s.custom_domain ? (
                            <Badge variant="neutral" size="sm">Subdomain Only</Badge>
                          ) : s.dns_verified ? (
                            <Badge variant="success" size="sm">Verified</Badge>
                          ) : (
                            <Badge variant="warning" size="sm">Pending DNS</Badge>
                          )}
                        </div>

                        <div className="p-3 bg-slate-50 border border-slate-100 rounded-[4px] space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Custom Domain</span>
                            <span className="font-semibold text-slate-800 truncate">
                              {s.custom_domain || 'Not configured'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Portal Status</span>
                            <Badge variant={s.is_active !== false ? 'success' : 'warning'} size="sm">
                              {s.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                            </Badge>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="flex-1"
                            onClick={() => {
                              setDomainModalSchool(s);
                              setDomainInput(s.custom_domain || '');
                            }}
                          >
                            Configure
                          </Button>
                          {s.custom_domain ? (
                            <Button
                              size="sm"
                              variant="primary"
                              className="bg-[#0F7640] hover:bg-[#093322]"
                              isLoading={verifyingId === s.college_id}
                              leftIcon={<RefreshCw size={12} />}
                              onClick={() => void handleVerifyDns(s)}
                            >
                              Verify DNS
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              leftIcon={<ExternalLink size={12} />}
                              onClick={() => window.open(`https://${formatSubdomain(s.subdomain)}`, '_blank', 'noopener,noreferrer')}
                            >
                              Visit
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ─── TAB 2: MODULE ENTITLEMENTS (SPACIOUS CARDS + FILTERS) ─── */}
      {tab === 'features' && (
        <div className="space-y-5">
          <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-44">
                  <Select
                    value={featureStatusFilter}
                    onChange={setFeatureStatusFilter}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'ACTIVE', label: 'Active Schools' },
                      { value: 'PAUSED', label: 'Paused Schools' },
                    ]}
                  />
                </div>
                <div className="w-full sm:w-48">
                  <Select
                    value={featureCoverageFilter}
                    onChange={setFeatureCoverageFilter}
                    options={[
                      { value: 'ALL', label: 'All Module Tiers' },
                      { value: 'FULL', label: 'Full Suite (12/12)' },
                      { value: 'CUSTOM', label: 'Customised Subset' },
                    ]}
                  />
                </div>
              </div>
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={featureSearch}
                  onChange={(e) => setFeatureSearch(e.target.value)}
                  placeholder="Search institution or subdomain..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                />
              </div>
            </div>
          </Card>

          {filteredFeatureSchools.length === 0 ? (
            <Card className="p-10 text-center border border-slate-200 rounded-[4px] shadow-sm text-xs text-slate-500">
              No institutions match your filter criteria.
            </Card>
          ) : (
            <div className="space-y-5">
              {filteredFeatureSchools.map((school) => {
                const enabled = getEnabledModules(school);
                const pct = Math.round((enabled.length / ALL_PLATFORM_MODULES.length) * 100);
                const isBulkBusy = bulkSchoolId === school.college_id;

                return (
                  <Card
                    key={school.college_id}
                    className="p-6 border border-slate-200 rounded-[4px] shadow-sm"
                  >
                    <div className="space-y-5">
                      {/* Card Header with generous breathing room */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-base font-bold text-slate-900">
                              {school.institution_name}
                            </h3>
                            <Badge variant={school.is_active !== false ? 'success' : 'warning'} size="sm">
                              {school.is_active !== false ? 'ACTIVE' : 'PAUSED'}
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-500">
                            {formatSubdomain(school.subdomain)} &bull;{' '}
                            <span className="font-semibold text-slate-700">
                              {enabled.length} of {ALL_PLATFORM_MODULES.length} modules enabled
                            </span>{' '}
                            ({pct}%)
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            isLoading={isBulkBusy}
                            disabled={enabled.length === CORE_MODULE_IDS.length}
                            onClick={() => void handleBulkModules(school, CORE_MODULE_IDS, 'Core Modules Only')}
                          >
                            Core (4)
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            className="bg-[#0F7640] hover:bg-[#093322]"
                            isLoading={isBulkBusy}
                            disabled={enabled.length === ALL_PLATFORM_MODULES.length}
                            leftIcon={<ShieldCheck size={13} />}
                            onClick={() =>
                              void handleBulkModules(
                                school,
                                ALL_PLATFORM_MODULES.map((m) => m.id),
                                'All 12 Platform Modules'
                              )
                            }
                          >
                            Enable All
                          </Button>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full h-1.5 bg-slate-100 rounded-[4px] overflow-hidden">
                        <div
                          className="h-full bg-[#0F7640] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {/* Spacious Module Toggle Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {ALL_PLATFORM_MODULES.map((mod) => {
                          const active = enabled.includes(mod.id);
                          const busy = togglingKey === `${school.college_id}:${mod.id}`;
                          return (
                            <button
                              key={mod.id}
                              type="button"
                              disabled={busy || isBulkBusy}
                              onClick={() => void handleToggleModule(school, mod.id)}
                              className={`p-3.5 rounded-[4px] border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                                active
                                  ? 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-300'
                                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-semibold truncate ${
                                    active ? 'text-emerald-950' : 'text-slate-500'
                                  }`}
                                >
                                  {mod.label}
                                </p>
                                <p className="text-[11px] text-slate-400 mt-0.5">{mod.category}</p>
                              </div>
                              <div
                                className={`w-9 h-5 rounded-[4px] p-0.5 transition-colors flex items-center shrink-0 ${
                                  active ? 'bg-[#0F7640] justify-end' : 'bg-slate-300 justify-start'
                                }`}
                              >
                                <span className="w-4 h-4 rounded-[4px] bg-white shadow-sm block" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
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
            <p>
              Create a <strong>CNAME</strong> record pointing the custom domain above to{' '}
              <strong>cname.vercel-dns.com</strong> (or an <strong>A</strong> record to <strong>76.76.21.21</strong> for root domains).
            </p>
            <p className="text-[11px] text-slate-500">
              After saving, click <strong>Verify DNS</strong> to run a live DNS check.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setDomainModalSchool(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322]"
              isLoading={savingDomain}
            >
              Save Domain
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

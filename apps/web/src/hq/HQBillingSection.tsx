import React, { useMemo, useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, Tabs, Checkbox, useToast } from '@campusone/ui';
import { formatNaira, nairaToKobo } from '@campusone/contracts';
import { Plus, CheckCircle2, LayoutGrid, List, Check } from 'lucide-react';
import {
  assignSubscription,
  createInvoice,
  markInvoicePaid,
  savePlan,
  saveHQBillingGateway,
  type HQSchool,
  type HQPlan,
  type HQSubscription,
  type HQInvoice,
  type HQBillingGateway,
} from './hqApi.ts';

interface HQBillingSectionProps {
  schools: HQSchool[];
  plans: HQPlan[];
  subscriptions: HQSubscription[];
  invoices: HQInvoice[];
  billingGateway?: HQBillingGateway;
  onRefresh: () => Promise<void>;
}

export const HQBillingSection: React.FC<HQBillingSectionProps> = ({
  schools,
  plans,
  subscriptions,
  invoices,
  billingGateway,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'subscriptions' | 'invoices' | 'plans' | 'gateway'>('subscriptions');

  // Subscriptions Filters & View Mode
  const [subViewMode, setSubViewMode] = useState<'table' | 'cards'>('table');
  const [subSearch, setSubSearch] = useState('');
  const [subPlanFilter, setSubPlanFilter] = useState('ALL');
  const [subStatusFilter, setSubStatusFilter] = useState('ALL');
  const [subCycleFilter, setSubCycleFilter] = useState('ALL');

  // Invoices Filters
  const [invSearch, setInvSearch] = useState('');
  const [invSchoolFilter, setInvSchoolFilter] = useState('ALL');
  const [invStatusFilter, setInvStatusFilter] = useState('ALL');

  // HQ SaaS Paystack Gateway state (Test & Live vaults preserved independently)
  const [gwForm, setGwForm] = useState({
    isEnabled: billingGateway?.is_enabled ?? false,
    isLiveMode: billingGateway?.is_live_mode ?? false,
    testPublicKey: billingGateway?.test_public_key ?? (!billingGateway?.is_live_mode ? billingGateway?.paystack_public_key || '' : ''),
    testSecretKey: '',
    livePublicKey: billingGateway?.live_public_key ?? (billingGateway?.is_live_mode ? billingGateway?.paystack_public_key || '' : ''),
    liveSecretKey: '',
    billingEmail: billingGateway?.billing_email || '',
    resendEnabled: billingGateway?.resend_enabled ?? false,
    resendApiKey: '',
    resendSenderEmail: billingGateway?.resend_sender_email || '',
  });
  const [savingPaystack, setSavingPaystack] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);

  React.useEffect(() => {
    if (!billingGateway) return;
    setGwForm((prev) => ({
      ...prev,
      isEnabled: Boolean(billingGateway.is_enabled),
      isLiveMode: Boolean(billingGateway.is_live_mode),
      testPublicKey: billingGateway.test_public_key ?? (!billingGateway.is_live_mode ? billingGateway.paystack_public_key || '' : prev.testPublicKey),
      livePublicKey: billingGateway.live_public_key ?? (billingGateway.is_live_mode ? billingGateway.paystack_public_key || '' : prev.livePublicKey),
      billingEmail: billingGateway.billing_email || '',
      resendEnabled: Boolean(billingGateway.resend_enabled),
      resendSenderEmail: billingGateway.resend_sender_email || '',
    }));
  }, [billingGateway]);

  // Assign Plan Modal
  const [subModalSchool, setSubModalSchool] = useState<HQSchool | null>(null);
  const [subForm, setSubForm] = useState({
    planId: '',
    status: 'ACTIVE' as 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED',
    billingCycle: 'TERMLY' as 'MONTHLY' | 'TERMLY' | 'ANNUAL' | 'LIFETIME',
    amountNaira: '',
    periodEnd: '',
  });
  const [savingSub, setSavingSub] = useState(false);

  // Issue Invoice Modal
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invForm, setInvForm] = useState({
    collegeId: schools[0]?.college_id || '',
    description: 'OneCampusOS Termly Subscription',
    amountNaira: '350000',
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });
  const [savingInv, setSavingInv] = useState(false);
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);

  // Plan Modal
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({
    id: '',
    code: '',
    name: '',
    description: '',
    priceNaira: '150000',
    billingCycle: 'TERMLY' as 'MONTHLY' | 'TERMLY' | 'ANNUAL' | 'LIFETIME',
    maxStudents: '500',
    maxStaff: '50',
    customDomainAllowed: true,
    isCustomPricing: false,
    isPrivate: false,
    sortOrder: '25',
    featuresText: '',
  });
  const [savingPlan, setSavingPlan] = useState(false);

  const collectedKobo = invoices
    .filter((i) => i.status === 'PAID')
    .reduce((sum, i) => sum + Number(i.amount_kobo || 0), 0);
  const pendingKobo = invoices
    .filter((i) => i.status === 'ISSUED' || i.status === 'OVERDUE')
    .reduce((sum, i) => sum + Number(i.amount_kobo || 0), 0);
  const activeSubCount = subscriptions.filter((s) => s.status === 'ACTIVE').length;

  const filteredSubSchools = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return schools.filter((s) => {
      const sub = subscriptions.find((x) => x.college_id === s.college_id);
      if (q && !`${s.institution_name} ${s.college_id}`.toLowerCase().includes(q)) return false;
      if (subPlanFilter !== 'ALL' && (sub?.plan_id || 'NONE') !== subPlanFilter) return false;
      if (subStatusFilter !== 'ALL' && (sub?.status || 'TRIAL') !== subStatusFilter) return false;
      if (subCycleFilter !== 'ALL' && (sub?.billing_cycle || '') !== subCycleFilter) return false;
      return true;
    });
  }, [schools, subscriptions, subSearch, subPlanFilter, subStatusFilter, subCycleFilter]);

  const filteredInvoices = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return invoices.filter((i) => {
      const sc = schools.find((s) => s.college_id === i.college_id);
      if (q && !`${i.invoice_number} ${i.description} ${sc?.institution_name || i.college_id}`.toLowerCase().includes(q)) return false;
      if (invSchoolFilter !== 'ALL' && i.college_id !== invSchoolFilter) return false;
      if (invStatusFilter !== 'ALL' && i.status !== invStatusFilter) return false;
      return true;
    });
  }, [invoices, schools, invSearch, invSchoolFilter, invStatusFilter]);

  const openAssignModal = (school: HQSchool) => {
    const existing = subscriptions.find((s) => s.college_id === school.college_id);
    const defaultPlan = plans.find((p) => p.id === existing?.plan_id) || plans[0];
    setSubModalSchool(school);
    setSubForm({
      planId: existing?.plan_id || defaultPlan?.id || '',
      status: existing?.status || 'ACTIVE',
      billingCycle: existing?.billing_cycle || defaultPlan?.billing_cycle || 'TERMLY',
      amountNaira: String(Math.round((existing?.amount_kobo ?? defaultPlan?.price_kobo ?? 0) / 100)),
      periodEnd: (existing?.current_period_end || new Date(Date.now() + 120 * 86400000).toISOString()).slice(0, 10),
    });
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subModalSchool) return;
    setSavingSub(true);
    try {
      await assignSubscription({
        collegeId: subModalSchool.college_id,
        planId: subForm.planId,
        status: subForm.status,
        billingCycle: subForm.billingCycle,
        amountKobo: nairaToKobo(Number(subForm.amountNaira) || 0),
        currentPeriodEnd: subForm.periodEnd ? new Date(subForm.periodEnd).toISOString() : undefined,
      });
      showToast({ type: 'success', title: 'Subscription Updated', message: `${subModalSchool.institution_name} plan saved.` });
      setSubModalSchool(null);
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Update Failed', message: err?.message || 'Could not update subscription.' });
    } finally {
      setSavingSub(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInv(true);
    try {
      await createInvoice({
        collegeId: invForm.collegeId,
        description: invForm.description,
        amountKobo: nairaToKobo(Number(invForm.amountNaira) || 0),
        dueDate: invForm.dueDate,
      });
      showToast({ type: 'success', title: 'Invoice Issued', message: 'Subscription invoice recorded.' });
      setShowInvoiceModal(false);
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Failed', message: err?.message || 'Could not create invoice.' });
    } finally {
      setSavingInv(false);
    }
  };

  const handleMarkPaid = async (inv: HQInvoice) => {
    setMarkingPaidId(inv.id);
    try {
      await markInvoicePaid(inv.id);
      showToast({ type: 'success', title: 'Invoice Marked Paid', message: `${inv.invoice_number} settled.` });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Error', message: err?.message || 'Could not update invoice.' });
    } finally {
      setMarkingPaidId(null);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const parsedFeatures = planForm.featuresText
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*•✓✔]\s*/, '').trim())
        .filter(Boolean);
      await savePlan({
        id: planForm.id || undefined,
        code: planForm.code || planForm.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
        name: planForm.name,
        description: planForm.description,
        priceKobo: planForm.isCustomPricing ? 0 : nairaToKobo(Number(planForm.priceNaira) || 0),
        billingCycle: planForm.billingCycle,
        maxStudents: Number(planForm.maxStudents) || (planForm.isCustomPricing ? 100000 : 500),
        maxStaff: Number(planForm.maxStaff) || (planForm.isCustomPricing ? 10000 : 50),
        customDomainAllowed: planForm.customDomainAllowed,
        isCustomPricing: planForm.isCustomPricing,
        isPrivate: planForm.isPrivate,
        sortOrder: Number(planForm.sortOrder) || (planForm.isCustomPricing ? 40 : 25),
        features: parsedFeatures,
      });
      showToast({ type: 'success', title: 'Plan Saved', message: `${planForm.name} updated across HQ, Landing Page, and School Portals.` });
      setShowPlanModal(false);
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not save plan.' });
    } finally {
      setSavingPlan(false);
    }
  };

  const handleSavePaystack = async (e: React.FormEvent) => {
    e.preventDefault();
    const activePub = (gwForm.isLiveMode ? gwForm.livePublicKey : gwForm.testPublicKey).trim();
    const activeSec = (gwForm.isLiveMode ? gwForm.liveSecretKey : gwForm.testSecretKey).trim();
    if (activePub) {
      if (gwForm.isLiveMode && !activePub.startsWith('pk_live_')) {
        showToast({ type: 'warning', title: 'Invalid Live Key', message: 'Live Mode requires a Paystack Public Key starting with pk_live_.' });
        return;
      }
      if (!gwForm.isLiveMode && !activePub.startsWith('pk_test_')) {
        showToast({ type: 'warning', title: 'Invalid Test Key', message: 'Test Mode requires a Paystack Public Key starting with pk_test_.' });
        return;
      }
    }
    if (activeSec) {
      if (gwForm.isLiveMode && !activeSec.startsWith('sk_live_')) {
        showToast({ type: 'warning', title: 'Invalid Live Secret Key', message: 'Live Mode requires a Paystack Secret Key starting with sk_live_.' });
        return;
      }
      if (!gwForm.isLiveMode && !activeSec.startsWith('sk_test_')) {
        showToast({ type: 'warning', title: 'Invalid Test Secret Key', message: 'Test Mode requires a Paystack Secret Key starting with sk_test_.' });
        return;
      }
    }
    setSavingPaystack(true);
    try {
      await saveHQBillingGateway({
        isEnabled: gwForm.isEnabled,
        isLiveMode: gwForm.isLiveMode,
        paystackPublicKey: activePub,
        paystackSecretKey: activeSec || undefined,
        billingEmail: gwForm.billingEmail,
      });
      setGwForm((prev) => ({
        ...prev,
        testSecretKey: prev.isLiveMode ? prev.testSecretKey : '',
        liveSecretKey: prev.isLiveMode ? '' : prev.liveSecretKey,
      }));
      showToast({
        type: 'success',
        title: `${gwForm.isLiveMode ? 'Live' : 'Test'} Paystack Keys Saved`,
        message: 'Your HQ payment gateway keys are saved securely. Both Test and Live keys are preserved independently.',
      });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not save Paystack settings.' });
    } finally {
      setSavingPaystack(false);
    }
  };

  const handleSaveEmailGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    const apiKey = gwForm.resendApiKey.trim();
    const senderEmail = gwForm.resendSenderEmail.trim();
    if (apiKey && !apiKey.startsWith('re_')) {
      showToast({
        type: 'warning',
        title: 'Invalid Resend API Key',
        message: 'Resend API keys start with re_. Please copy the full key from Resend -> API Keys.',
      });
      return;
    }
    if (gwForm.resendEnabled && !senderEmail) {
      showToast({
        type: 'warning',
        title: 'Sender Email Required',
        message: 'Enter your verified sender email (e.g. noreply@onecampusos.useoneid.com) before enabling email delivery.',
      });
      return;
    }
    setSavingEmail(true);
    try {
      await saveHQBillingGateway({
        isEnabled: Boolean(billingGateway?.is_enabled),
        isLiveMode: Boolean(billingGateway?.is_live_mode),
        paystackPublicKey: '',
        billingEmail: billingGateway?.billing_email ?? gwForm.billingEmail ?? '',
        resendEnabled: gwForm.resendEnabled,
        resendApiKey: apiKey || undefined,
        resendSenderEmail: senderEmail,
      });
      setGwForm((prev) => ({ ...prev, resendApiKey: '' }));
      showToast({
        type: 'success',
        title: 'Platform Email Gateway Saved',
        message: gwForm.resendEnabled
          ? `Master Resend email delivery is active (${senderEmail}).`
          : 'Master Resend email delivery settings saved (paused).',
      });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not save email gateway settings.' });
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Collected SaaS Revenue</span>
            <p className="text-2xl font-extrabold text-slate-900">{formatNaira(collectedKobo)}</p>
            <span className="text-[11px] text-emerald-700 font-medium">Paid subscription invoices</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Pending Receivables</span>
            <p className="text-2xl font-extrabold text-slate-900">{formatNaira(pendingKobo)}</p>
            <span className="text-[11px] text-slate-500">Issued &amp; overdue invoices</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Active Subscriptions</span>
            <p className="text-2xl font-extrabold text-slate-900">{activeSubCount}</p>
            <span className="text-[11px] text-slate-500">of {schools.length} institutions</span>
          </div>
        </Card>
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Active Pricing Tiers</span>
            <p className="text-2xl font-extrabold text-slate-900">{plans.length}</p>
            <span className="text-[11px] text-slate-500">Commercial plans</span>
          </div>
        </Card>
      </div>

      {/* Official Segmented Tabs & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'subscriptions', label: 'School Subscriptions' },
            { id: 'invoices', label: `Invoices (${invoices.length})` },
            { id: 'plans', label: `Pricing Plans (${plans.length})` },
            { id: 'gateway', label: 'Payment Gateway' },
          ]}
          activeTab={tab}
          onChange={(id) => setTab(id as any)}
        />
        <div className="flex items-center gap-2">
          {tab === 'subscriptions' && (
            <>
              <Button
                size="sm"
                variant={subViewMode === 'table' ? 'primary' : 'secondary'}
                className={subViewMode === 'table' ? 'bg-[#6D28D9] hover:bg-[#5B21B6]' : ''}
                leftIcon={<List size={13} />}
                onClick={() => setSubViewMode('table')}
              >
                Table
              </Button>
              <Button
                size="sm"
                variant={subViewMode === 'cards' ? 'primary' : 'secondary'}
                className={subViewMode === 'cards' ? 'bg-[#6D28D9] hover:bg-[#5B21B6]' : ''}
                leftIcon={<LayoutGrid size={13} />}
                onClick={() => setSubViewMode('cards')}
              >
                Cards
              </Button>
            </>
          )}
          {tab === 'invoices' && (
            <Button
              size="sm"
              className="bg-[#6D28D9] hover:bg-[#5B21B6]"
              leftIcon={<Plus size={13} />}
              onClick={() => {
                setInvForm({
                  collegeId: schools[0]?.college_id || '',
                  description: 'OneCampusOS Subscription Renewal',
                  amountNaira: '350000',
                  dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
                });
                setShowInvoiceModal(true);
              }}
            >
              Issue Invoice
            </Button>
          )}
          {tab === 'plans' && (
            <Button
              size="sm"
              className="bg-[#6D28D9] hover:bg-[#5B21B6]"
              leftIcon={<Plus size={13} />}
              onClick={() => {
                setPlanForm({
                  id: '',
                  code: '',
                  name: '',
                  description: '',
                  priceNaira: '250000',
                  billingCycle: 'TERMLY',
                  maxStudents: '1000',
                  maxStaff: '80',
                  customDomainAllowed: true,
                  isCustomPricing: false,
                  isPrivate: false,
                  sortOrder: String((plans.length + 1) * 10),
                  featuresText: '',
                });
                setShowPlanModal(true);
              }}
            >
              Add Plan
            </Button>
          )}
        </div>
      </div>

      {/* Tab 1: School Subscriptions (Table View) */}
      {tab === 'subscriptions' && subViewMode === 'table' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredSubSchools}
            keyExtractor={(s) => s.college_id}
            searchValue={subSearch}
            onSearchChange={setSubSearch}
            searchPlaceholder="Search institution..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <Select
                    value={subPlanFilter}
                    onChange={setSubPlanFilter}
                    options={[{ value: 'ALL', label: 'All Plans' }, ...plans.map((p) => ({ value: p.id, label: p.name }))]}
                  />
                </div>
                <div className="w-36">
                  <Select
                    value={subStatusFilter}
                    onChange={setSubStatusFilter}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'ACTIVE', label: 'Active' },
                      { value: 'TRIAL', label: 'Trial' },
                      { value: 'PAST_DUE', label: 'Past Due' },
                      { value: 'SUSPENDED', label: 'Suspended' },
                    ]}
                  />
                </div>
                <div className="w-36">
                  <Select
                    value={subCycleFilter}
                    onChange={setSubCycleFilter}
                    options={[
                      { value: 'ALL', label: 'All Cycles' },
                      { value: 'MONTHLY', label: 'Monthly' },
                      { value: 'TERMLY', label: 'Termly' },
                      { value: 'ANNUAL', label: 'Annual' },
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
                key: 'plan',
                header: 'Plan',
                render: (s) => {
                  const sub = subscriptions.find((x) => x.college_id === s.college_id);
                  const plan = plans.find((p) => p.id === sub?.plan_id);
                  return (
                    <div>
                      <span className="font-semibold text-slate-800 block">{plan?.name || 'Unassigned'}</span>
                      <span className="text-[11px] text-slate-400">{sub?.billing_cycle || '—'}</span>
                    </div>
                  );
                },
              },
              {
                key: 'amount',
                header: 'Rate',
                render: (s) => {
                  const sub = subscriptions.find((x) => x.college_id === s.college_id);
                  return <span className="font-bold text-slate-900">{formatNaira(sub?.amount_kobo || 0)}</span>;
                },
              },
              {
                key: 'status',
                header: 'Status',
                render: (s) => {
                  const sub = subscriptions.find((x) => x.college_id === s.college_id);
                  const st = sub?.status || 'TRIAL';
                  return (
                    <Badge
                      variant={st === 'ACTIVE' ? 'success' : st === 'PAST_DUE' || st === 'SUSPENDED' ? 'danger' : 'warning'}
                      size="sm"
                    >
                      {st}
                    </Badge>
                  );
                },
              },
              {
                key: 'renewal',
                header: 'Renewal Date',
                render: (s) => {
                  const sub = subscriptions.find((x) => x.college_id === s.college_id);
                  return (
                    <span className="text-xs text-slate-600">
                      {sub?.current_period_end ? sub.current_period_end.slice(0, 10) : '—'}
                    </span>
                  );
                },
              },
              {
                key: 'actions',
                header: 'Action',
                render: (s) => (
                  <Button size="sm" variant="secondary" onClick={() => openAssignModal(s)}>
                    Manage Plan
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* Tab 1: School Subscriptions (Cards View) */}
      {tab === 'subscriptions' && subViewMode === 'cards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredSubSchools.map((s) => {
            const sub = subscriptions.find((x) => x.college_id === s.college_id);
            const plan = plans.find((p) => p.id === sub?.plan_id);
            const st = sub?.status || 'TRIAL';
            return (
              <Card key={s.college_id} className="border border-slate-200 rounded-[4px] shadow-sm">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{s.institution_name}</h3>
                      <span className="text-[11px] text-slate-400 block mt-0.5">{s.college_id}</span>
                    </div>
                    <Badge variant={st === 'ACTIVE' ? 'success' : st === 'PAST_DUE' || st === 'SUSPENDED' ? 'danger' : 'warning'} size="sm">
                      {st}
                    </Badge>
                  </div>
                  <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-[4px] grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Plan</span>
                      <span className="font-bold text-slate-900 mt-0.5 block">{plan?.name || 'Unassigned'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Rate</span>
                      <span className="font-bold text-[#6D28D9] mt-0.5 block">{formatNaira(sub?.amount_kobo || 0)}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Cycle</span>
                      <span className="font-medium text-slate-700 mt-0.5 block">{sub?.billing_cycle || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Renews</span>
                      <span className="font-medium text-slate-700 mt-0.5 block">
                        {sub?.current_period_end ? sub.current_period_end.slice(0, 10) : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex justify-end">
                    <Button size="sm" variant="secondary" onClick={() => openAssignModal(s)}>
                      Manage Plan
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Tab 2: Invoices */}
      {tab === 'invoices' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={filteredInvoices}
            keyExtractor={(i) => i.id}
            searchValue={invSearch}
            onSearchChange={setInvSearch}
            searchPlaceholder="Search invoice number, school, description..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-48">
                  <Select
                    value={invSchoolFilter}
                    onChange={setInvSchoolFilter}
                    options={[
                      { value: 'ALL', label: 'All Institutions' },
                      ...schools.map((s) => ({ value: s.college_id, label: s.institution_name })),
                    ]}
                  />
                </div>
                <div className="w-36">
                  <Select
                    value={invStatusFilter}
                    onChange={setInvStatusFilter}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'ISSUED', label: 'Issued' },
                      { value: 'PAID', label: 'Paid' },
                      { value: 'OVERDUE', label: 'Overdue' },
                    ]}
                  />
                </div>
              </div>
            }
            columns={[
              {
                key: 'invoice_number',
                header: 'Invoice No.',
                render: (i) => <span className="font-semibold text-slate-900">{i.invoice_number}</span>,
              },
              {
                key: 'college_id',
                header: 'School',
                render: (i) => {
                  const sc = schools.find((s) => s.college_id === i.college_id);
                  return <span className="text-slate-800">{sc?.institution_name || i.college_id}</span>;
                },
              },
              {
                key: 'description',
                header: 'Description',
                render: (i) => <span className="text-slate-600">{i.description}</span>,
              },
              {
                key: 'amount_kobo',
                header: 'Amount',
                render: (i) => <span className="font-bold text-slate-900">{formatNaira(i.amount_kobo)}</span>,
              },
              {
                key: 'due_date',
                header: 'Due Date',
                render: (i) => <span className="text-slate-600">{i.due_date}</span>,
              },
              {
                key: 'status',
                header: 'Status',
                render: (i) => (
                  <Badge variant={i.status === 'PAID' ? 'success' : i.status === 'OVERDUE' ? 'danger' : 'warning'} size="sm">
                    {i.status}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Action',
                render: (i) =>
                  i.status !== 'PAID' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      isLoading={markingPaidId === i.id}
                      leftIcon={<CheckCircle2 size={13} />}
                      onClick={() => void handleMarkPaid(i)}
                    >
                      Mark Paid
                    </Button>
                  ) : (
                    <span className="text-[11px] text-emerald-700 font-semibold">Settled</span>
                  ),
              },
            ]}
          />
        </Card>
      )}

      {/* Tab 3: Spacious Commercial Pricing Plans */}
      {tab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {plans.map((p) => {
            const subscriberCount = subscriptions.filter((s) => s.plan_id === p.id).length;
            const isCustom = Boolean(p.is_custom_pricing || p.code === 'CUSTOM_ENTERPRISE');
            const customFeatures = Array.isArray(p.features) ? p.features.filter(Boolean) : [];
            const lineItems =
              customFeatures.length > 0
                ? customFeatures
                : [
                    isCustom
                      ? 'Unlimited students & staff accounts'
                      : `Up to ${p.max_students.toLocaleString()} enrolled students`,
                    ...(isCustom ? [] : [`Up to ${p.max_staff.toLocaleString()} staff & admin accounts`]),
                    `Custom domain: ${p.custom_domain_allowed ? 'Included' : 'Not included'}`,
                  ];
            return (
              <Card key={p.id} className="border border-slate-200 rounded-[4px] shadow-sm">
                <div className="flex flex-col justify-between h-full space-y-5">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{p.name}</h3>
                        <span className="text-[11px] text-slate-400">
                          {subscriberCount} {subscriberCount === 1 ? 'institution' : 'institutions'} subscribed
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {p.is_private && (
                          <Badge variant="warning" size="sm">
                            HQ-Only
                          </Badge>
                        )}
                        <Badge variant={isCustom ? 'primary' : 'neutral'} size="sm">
                          {isCustom ? 'CUSTOM' : p.billing_cycle}
                        </Badge>
                      </div>
                    </div>

                    <div className="py-1">
                      <p className="text-2xl font-extrabold text-[#6D28D9] tracking-tight">
                        {isCustom ? 'Custom Pricing' : formatNaira(p.price_kobo)}
                      </p>
                      <span className="text-[11px] text-slate-400">
                        {isCustom
                          ? 'Talk to our team for tailored quote'
                          : p.billing_cycle === 'TERMLY'
                          ? 'per term / semester'
                          : p.billing_cycle === 'ANNUAL'
                          ? 'per academic year'
                          : `per ${p.billing_cycle.toLowerCase()} cycle`}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed min-h-[38px]">
                      {p.description || 'Commercial institutional subscription plan.'}
                    </p>

                    <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs text-slate-700">
                      {lineItems.map((item, idx) => (
                        <div key={`${p.id}-feat-${idx}`} className="flex items-start gap-2">
                          <Check size={14} className="text-[#6D28D9] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      onClick={() => {
                        setPlanForm({
                          id: p.id,
                          code: p.code,
                          name: p.name,
                          description: p.description || '',
                          priceNaira: String(Math.round(p.price_kobo / 100)),
                          billingCycle: p.billing_cycle,
                          maxStudents: String(p.max_students),
                          maxStaff: String(p.max_staff),
                          customDomainAllowed: p.custom_domain_allowed,
                          isCustomPricing: isCustom,
                          isPrivate: Boolean(p.is_private),
                          sortOrder: String(p.sort_order ?? 20),
                          featuresText: customFeatures.join('\n'),
                        });
                        setShowPlanModal(true);
                      }}
                    >
                      Edit Plan
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Tab 4: OneCampusOS HQ Payment Gateway & Platform Master Email (2 Separate Cards) */}
      {tab === 'gateway' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
          {/* Card 1: OneCampusOS Paystack Billing Account */}
          <Card className="border border-slate-200 rounded-[4px] shadow-sm">
            <form onSubmit={handleSavePaystack} className="space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">OneCampusOS Paystack Billing Account</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Used when schools pay their subscription invoices to you. Test and Live keys are stored in separate secure vaults so switching modes never wipes the other environment.
                  </p>
                </div>
                <Badge variant={gwForm.isEnabled ? 'success' : 'neutral'} size="sm">
                  {gwForm.isEnabled ? (gwForm.isLiveMode ? 'Live Active' : 'Test Active') : 'Disabled'}
                </Badge>
              </div>

              {/* Dual Environment Vault Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={`p-3 rounded-[4px] border text-xs flex items-center justify-between ${!gwForm.isLiveMode ? 'bg-amber-50/70 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                  <div>
                    <span className="font-bold text-slate-900 block">Test Vault</span>
                    <span className="text-[11px] text-slate-500">
                      {billingGateway?.test_public_key ? 'Public Key Set' : 'No Public Key'} &bull;{' '}
                      {billingGateway?.has_test_secret_key ? 'Secret Saved' : 'No Secret'}
                    </span>
                  </div>
                  <Badge variant={billingGateway?.has_test_secret_key && billingGateway?.test_public_key ? 'success' : 'neutral'} size="sm">
                    {billingGateway?.has_test_secret_key && billingGateway?.test_public_key ? 'Ready' : 'Incomplete'}
                  </Badge>
                </div>
                <div className={`p-3 rounded-[4px] border text-xs flex items-center justify-between ${gwForm.isLiveMode ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
                  <div>
                    <span className="font-bold text-slate-900 block">Live Vault</span>
                    <span className="text-[11px] text-slate-500">
                      {billingGateway?.live_public_key ? 'Public Key Set' : 'No Public Key'} &bull;{' '}
                      {billingGateway?.has_live_secret_key ? 'Secret Saved' : 'No Secret'}
                    </span>
                  </div>
                  <Badge variant={billingGateway?.has_live_secret_key && billingGateway?.live_public_key ? 'success' : 'neutral'} size="sm">
                    {billingGateway?.has_live_secret_key && billingGateway?.live_public_key ? 'Ready' : 'Incomplete'}
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Online SaaS Billing"
                  value={gwForm.isEnabled ? 'enabled' : 'disabled'}
                  onChange={(v) => setGwForm({ ...gwForm, isEnabled: v === 'enabled' })}
                  options={[
                    { value: 'enabled', label: 'Enabled (Schools can pay online)' },
                    { value: 'disabled', label: 'Disabled (Manual invoicing only)' },
                  ]}
                />
                <Select
                  label="Active Environment Mode"
                  value={gwForm.isLiveMode ? 'live' : 'test'}
                  onChange={(v) => setGwForm({ ...gwForm, isLiveMode: v === 'live' })}
                  options={[
                    { value: 'test', label: 'Test Mode (pk_test_ / sk_test_)' },
                    { value: 'live', label: 'Live Production (pk_live_ / sk_live_)' },
                  ]}
                />
              </div>

              <Input
                label={gwForm.isLiveMode ? 'Live Paystack Public Key' : 'Test Paystack Public Key'}
                placeholder={gwForm.isLiveMode ? 'pk_live_...' : 'pk_test_...'}
                value={gwForm.isLiveMode ? gwForm.livePublicKey : gwForm.testPublicKey}
                onChange={(e) =>
                  setGwForm(
                    gwForm.isLiveMode
                      ? { ...gwForm, livePublicKey: e.target.value }
                      : { ...gwForm, testPublicKey: e.target.value }
                  )
                }
              />

              <Input
                label={
                  (gwForm.isLiveMode ? billingGateway?.has_live_secret_key : billingGateway?.has_test_secret_key)
                    ? `${gwForm.isLiveMode ? 'Live' : 'Test'} Paystack Secret Key (Saved securely — enter new key to rotate)`
                    : `${gwForm.isLiveMode ? 'Live' : 'Test'} Paystack Secret Key`
                }
                type="password"
                placeholder={
                  (gwForm.isLiveMode ? billingGateway?.has_live_secret_key : billingGateway?.has_test_secret_key)
                    ? '••••••••••••••••••••'
                    : gwForm.isLiveMode
                    ? 'sk_live_...'
                    : 'sk_test_...'
                }
                value={gwForm.isLiveMode ? gwForm.liveSecretKey : gwForm.testSecretKey}
                onChange={(e) =>
                  setGwForm(
                    gwForm.isLiveMode
                      ? { ...gwForm, liveSecretKey: e.target.value }
                      : { ...gwForm, testSecretKey: e.target.value }
                  )
                }
              />

              <Input
                label="Billing Notification Email (Optional)"
                type="email"
                placeholder="billing@onecampusos.com"
                value={gwForm.billingEmail}
                onChange={(e) => setGwForm({ ...gwForm, billingEmail: e.target.value })}
              />

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <Button type="submit" size="sm" className="bg-[#6D28D9] hover:bg-[#5B21B6]" isLoading={savingPaystack}>
                  Save Paystack Keys
                </Button>
              </div>
            </form>
          </Card>

          {/* Card 2: Platform Master Email (Resend) — Default for All Schools */}
          <Card className="border border-slate-200 rounded-[4px] shadow-sm">
            <form onSubmit={handleSaveEmailGateway} className="space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Platform Master Email (Resend) — Default for All Schools</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Automatic branded email delivery for every school that hasn&apos;t connected its own Resend account — carrying each school&apos;s own name, logo, colors, and Reply-To email.
                  </p>
                </div>
                <Badge variant={gwForm.resendEnabled && billingGateway?.has_resend_key ? 'success' : 'neutral'} size="sm">
                  {gwForm.resendEnabled && billingGateway?.has_resend_key ? 'Active' : 'Not Configured'}
                </Badge>
              </div>

              <div className="p-3 rounded-[4px] bg-violet-50/70 border border-violet-200 text-[11px] text-slate-700 space-y-1.5 leading-relaxed">
                <p>
                  <strong className="text-slate-900">Enabled (Fallback for all schools):</strong> Schools send branded emails immediately out of the box using your master Resend key. If a school connects its own Resend key in Settings, their own key automatically takes priority.
                </p>
                <p>
                  <strong className="text-slate-900">Disabled:</strong> Your master Resend key is paused. Only schools that connect their own Resend account send branded emails (password resets fall back to Supabase&apos;s default mailer).
                </p>
              </div>

              <Select
                label="Platform Default Email Delivery"
                value={gwForm.resendEnabled ? 'enabled' : 'disabled'}
                onChange={(v) => setGwForm({ ...gwForm, resendEnabled: v === 'enabled' })}
                options={[
                  { value: 'enabled', label: 'Enabled (Fallback for all schools)' },
                  { value: 'disabled', label: 'Disabled (Schools must bring own Resend)' },
                ]}
              />

              <Input
                label="Verified Platform Sender Email"
                type="email"
                placeholder="notifications@mail.onecampusos.com"
                value={gwForm.resendSenderEmail}
                onChange={(e) => setGwForm({ ...gwForm, resendSenderEmail: e.target.value })}
              />

              <Input
                label={
                  billingGateway?.has_resend_key
                    ? 'Platform Resend API Key (Saved securely — enter new key to rotate)'
                    : 'Platform Resend API Key'
                }
                type="password"
                placeholder={billingGateway?.has_resend_key ? '••••••••••••••••••••' : 're_...'}
                value={gwForm.resendApiKey}
                onChange={(e) => setGwForm({ ...gwForm, resendApiKey: e.target.value })}
              />

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <Button type="submit" size="sm" className="bg-[#6D28D9] hover:bg-[#5B21B6]" isLoading={savingEmail}>
                  Save Email Gateway
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Assign Subscription Modal */}
      <Modal
        isOpen={Boolean(subModalSchool)}
        onClose={() => setSubModalSchool(null)}
        title={`Manage Plan — ${subModalSchool?.institution_name || ''}`}
        size="md"
      >
        <form onSubmit={handleSaveSubscription} className="space-y-4">
          <Select
            label="Subscription Plan"
            value={subForm.planId}
            onChange={(val) => {
              const p = plans.find((x) => x.id === val);
              setSubForm((prev) => ({
                ...prev,
                planId: val,
                billingCycle: p?.billing_cycle || prev.billingCycle,
                amountNaira: p ? String(Math.round(p.price_kobo / 100)) : prev.amountNaira,
              }));
            }}
            options={plans.map((p) => ({ value: p.id, label: `${p.name} (${formatNaira(p.price_kobo)} / ${p.billing_cycle})` }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Status"
              value={subForm.status}
              onChange={(v) => setSubForm({ ...subForm, status: v as any })}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'TRIAL', label: 'Trial' },
                { value: 'PAST_DUE', label: 'Past Due' },
                { value: 'SUSPENDED', label: 'Suspended' },
              ]}
            />
            <Select
              label="Billing Cycle"
              value={subForm.billingCycle}
              onChange={(v) => setSubForm({ ...subForm, billingCycle: v as any })}
              options={[
                { value: 'MONTHLY', label: 'Monthly' },
                { value: 'TERMLY', label: 'Termly / Semester' },
                { value: 'ANNUAL', label: 'Annual' },
                { value: 'LIFETIME', label: 'Lifetime (HQ-Only / Private)' },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Negotiated Amount (NGN ₦)"
              type="number"
              value={subForm.amountNaira}
              onChange={(e) => setSubForm({ ...subForm, amountNaira: e.target.value })}
              required
            />
            <Input
              label="Renewal Date"
              type="date"
              value={subForm.periodEnd}
              onChange={(e) => setSubForm({ ...subForm, periodEnd: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setSubModalSchool(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#6D28D9] hover:bg-[#5B21B6]" isLoading={savingSub}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Issue Invoice Modal */}
      <Modal
        isOpen={showInvoiceModal}
        onClose={() => setShowInvoiceModal(false)}
        title="Issue Subscription Invoice"
        size="md"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <Select
            label="Institution"
            value={invForm.collegeId}
            onChange={(v) => {
              const sub = subscriptions.find((s) => s.college_id === v);
              setInvForm((prev) => ({
                ...prev,
                collegeId: v,
                amountNaira: sub ? String(Math.round(sub.amount_kobo / 100)) : prev.amountNaira,
              }));
            }}
            options={schools.map((s) => ({ value: s.college_id, label: s.institution_name }))}
          />
          <Input
            label="Description"
            value={invForm.description}
            onChange={(e) => setInvForm({ ...invForm, description: e.target.value })}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Amount (NGN ₦)"
              type="number"
              value={invForm.amountNaira}
              onChange={(e) => setInvForm({ ...invForm, amountNaira: e.target.value })}
              required
            />
            <Input
              label="Due Date"
              type="date"
              value={invForm.dueDate}
              onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowInvoiceModal(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#6D28D9] hover:bg-[#5B21B6]" isLoading={savingInv}>
              Issue Invoice
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Plan Modal */}
      <Modal
        isOpen={showPlanModal}
        onClose={() => setShowPlanModal(false)}
        title={planForm.id ? 'Edit Pricing Plan' : 'Add Pricing Plan'}
        size="md"
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Plan Name"
              placeholder="e.g., Growth Institution"
              value={planForm.name}
              onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
              required
            />
            <Select
              label="Billing Cycle"
              value={planForm.billingCycle}
              onChange={(v) => setPlanForm({ ...planForm, billingCycle: v as any })}
              options={[
                { value: 'MONTHLY', label: 'Monthly' },
                { value: 'TERMLY', label: 'Termly / Semester' },
                { value: 'ANNUAL', label: 'Annual' },
                { value: 'LIFETIME', label: 'Lifetime (HQ-Only / Private)' },
              ]}
            />
          </div>
          <Input
            label="Description"
            value={planForm.description}
            onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={planForm.isCustomPricing ? 'Price (Custom / Quote)' : 'Price (NGN ₦)'}
              type="number"
              value={planForm.isCustomPricing ? '0' : planForm.priceNaira}
              onChange={(e) => setPlanForm({ ...planForm, priceNaira: e.target.value })}
              disabled={planForm.isCustomPricing}
              required={!planForm.isCustomPricing}
            />
            <Input
              label="Max Students"
              type="number"
              value={planForm.maxStudents}
              onChange={(e) => setPlanForm({ ...planForm, maxStudents: e.target.value })}
              required
            />
            <Input
              label="Max Staff"
              type="number"
              value={planForm.maxStaff}
              onChange={(e) => setPlanForm({ ...planForm, maxStaff: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
            <Checkbox
              id="plan-custom-domain"
              checked={planForm.customDomainAllowed}
              onChange={(checked) => setPlanForm({ ...planForm, customDomainAllowed: checked })}
              label="Custom School Domain Included"
            />
            <Checkbox
              id="plan-custom-pricing"
              checked={planForm.isCustomPricing}
              onChange={(checked) => setPlanForm({ ...planForm, isCustomPricing: checked })}
              label="Custom Pricing (Talk to Our Team)"
            />
            <div className="sm:col-span-2 pt-2 border-t border-slate-200/80">
              <Checkbox
                id="plan-is-private"
                checked={planForm.isPrivate}
                onChange={(checked) => setPlanForm({ ...planForm, isPrivate: checked })}
                label="Private / HQ-Only Plan (Hidden from public website; visible only to HQ and the school assigned to it)"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Plan Line Items / Features <span className="text-slate-400 font-normal">(one bullet per line — syncs to Landing Page &amp; School Billing)</span>
            </label>
            <textarea
              rows={5}
              value={planForm.featuresText}
              onChange={(e) => setPlanForm({ ...planForm, featuresText: e.target.value })}
              placeholder={"Up to 1,500 students & 150 staff accounts\nYour own custom school domain included\nOnline fee collection & instant receipts\nBranded school emails & announcements"}
              className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#6D28D9] leading-relaxed"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowPlanModal(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#6D28D9] hover:bg-[#5B21B6]" isLoading={savingPlan}>
              Save Plan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

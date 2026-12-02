import React, { useState } from 'react';
import { Card, Button, Badge, Input, Select, Modal, Table, useToast } from '@campusone/ui';
import { formatNaira, nairaToKobo } from '@campusone/contracts';
import { CreditCard, Plus, CheckCircle2, FileText, Layers, KeyRound } from 'lucide-react';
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

  // HQ SaaS Paystack Gateway state
  const [gwForm, setGwForm] = useState({
    isEnabled: billingGateway?.is_enabled ?? false,
    isLiveMode: billingGateway?.is_live_mode ?? false,
    paystackPublicKey: billingGateway?.paystack_public_key || '',
    paystackSecretKey: '',
    billingEmail: billingGateway?.billing_email || '',
  });
  const [savingGw, setSavingGw] = useState(false);

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGw(true);
    try {
      await saveHQBillingGateway({
        isEnabled: gwForm.isEnabled,
        isLiveMode: gwForm.isLiveMode,
        paystackPublicKey: gwForm.paystackPublicKey,
        paystackSecretKey: gwForm.paystackSecretKey || undefined,
        billingEmail: gwForm.billingEmail,
      });
      setGwForm((prev) => ({ ...prev, paystackSecretKey: '' }));
      showToast({ type: 'success', title: 'Billing Gateway Saved', message: 'Your OneCampusOS Paystack billing settings are live.' });
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not save billing gateway.' });
    } finally {
      setSavingGw(false);
    }
  };

  // Assign Plan Modal
  const [subModalSchool, setSubModalSchool] = useState<HQSchool | null>(null);
  const [subForm, setSubForm] = useState({
    planId: '',
    status: 'ACTIVE' as 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED',
    billingCycle: 'TERMLY' as 'MONTHLY' | 'TERMLY' | 'ANNUAL',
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
    billingCycle: 'TERMLY' as 'MONTHLY' | 'TERMLY' | 'ANNUAL',
    maxStudents: '500',
    maxStaff: '50',
    customDomainAllowed: true,
  });
  const [savingPlan, setSavingPlan] = useState(false);

  const collectedKobo = invoices
    .filter((i) => i.status === 'PAID')
    .reduce((sum, i) => sum + Number(i.amount_kobo || 0), 0);
  const pendingKobo = invoices
    .filter((i) => i.status === 'ISSUED' || i.status === 'OVERDUE')
    .reduce((sum, i) => sum + Number(i.amount_kobo || 0), 0);
  const activeSubCount = subscriptions.filter((s) => s.status === 'ACTIVE').length;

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
      await savePlan({
        id: planForm.id || undefined,
        code: planForm.code || planForm.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
        name: planForm.name,
        description: planForm.description,
        priceKobo: nairaToKobo(Number(planForm.priceNaira) || 0),
        billingCycle: planForm.billingCycle,
        maxStudents: Number(planForm.maxStudents) || 500,
        maxStaff: Number(planForm.maxStaff) || 50,
        customDomainAllowed: planForm.customDomainAllowed,
      });
      showToast({ type: 'success', title: 'Plan Saved', message: `${planForm.name} updated.` });
      setShowPlanModal(false);
      await onRefresh();
    } catch (err: any) {
      showToast({ type: 'danger', title: 'Save Failed', message: err?.message || 'Could not save plan.' });
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Collected SaaS Revenue</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{formatNaira(collectedKobo)}</p>
          <span className="text-[11px] text-emerald-700">Paid subscription invoices</span>
        </Card>
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Pending Receivables</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{formatNaira(pendingKobo)}</p>
          <span className="text-[11px] text-slate-500">Issued &amp; overdue invoices</span>
        </Card>
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Active Subscriptions</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{activeSubCount}</p>
          <span className="text-[11px] text-slate-500">of {schools.length} institutions</span>
        </Card>
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Active Pricing Tiers</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{plans.length}</p>
          <span className="text-[11px] text-slate-500">Commercial plans</span>
        </Card>
      </div>

      {/* Sub-Tabs & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'subscriptions', label: 'School Subscriptions', icon: CreditCard },
              { id: 'invoices', label: `Invoices (${invoices.length})`, icon: FileText },
              { id: 'plans', label: `Pricing Plans (${plans.length})`, icon: Layers },
              { id: 'gateway', label: 'Payment Gateway', icon: KeyRound },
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
        <div className="pb-2 flex items-center gap-2">
          {tab === 'invoices' && (
            <Button
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322]"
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
              className="bg-[#0F7640] hover:bg-[#093322]"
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
                });
                setShowPlanModal(true);
              }}
            >
              Add Plan
            </Button>
          )}
        </div>
      </div>

      {/* Tab 1: School Subscriptions */}
      {tab === 'subscriptions' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={schools}
            keyExtractor={(s) => s.college_id}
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

      {/* Tab 2: Invoices */}
      {tab === 'invoices' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm overflow-hidden">
          <Table
            data={invoices}
            keyExtractor={(i) => i.id}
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

      {/* Tab 3: Pricing Plans */}
      {tab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((p) => (
            <Card key={p.id} className="p-5 border border-slate-200 rounded-[4px] shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
                  <Badge variant="neutral" size="sm">{p.billing_cycle}</Badge>
                </div>
                <p className="text-2xl font-extrabold text-[#0F7640]">{formatNaira(p.price_kobo)}</p>
                <p className="text-xs text-slate-500 leading-relaxed">{p.description || 'Commercial school plan.'}</p>
                <div className="pt-2 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                  <div>Up to <strong>{p.max_students.toLocaleString()}</strong> students</div>
                  <div>Up to <strong>{p.max_staff.toLocaleString()}</strong> staff accounts</div>
                  <div>Custom domain: <strong>{p.custom_domain_allowed ? 'Included' : 'Not included'}</strong></div>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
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
                  });
                  setShowPlanModal(true);
                }}
              >
                Edit Plan
              </Button>
            </Card>
          ))}
        </div>
      )}

      {/* Tab 4: OneCampusOS HQ Payment Gateway (Schools Paying You) */}
      {tab === 'gateway' && (
        <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm max-w-2xl">
          <form onSubmit={handleSaveGateway} className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">OneCampusOS Paystack Billing Account</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Used when schools pay their subscription invoices to you. Completely isolated from schools&apos; student payment keys.
                </p>
              </div>
              <Badge variant={gwForm.isEnabled ? 'success' : 'neutral'} size="sm">
                {gwForm.isEnabled ? 'Enabled' : 'Disabled'}
              </Badge>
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
                label="Environment Mode"
                value={gwForm.isLiveMode ? 'live' : 'test'}
                onChange={(v) => setGwForm({ ...gwForm, isLiveMode: v === 'live' })}
                options={[
                  { value: 'test', label: 'Test Mode (pk_test_ / sk_test_)' },
                  { value: 'live', label: 'Live Production (pk_live_ / sk_live_)' },
                ]}
              />
            </div>

            <Input
              label="Paystack Public Key"
              placeholder="pk_live_... or pk_test_..."
              value={gwForm.paystackPublicKey}
              onChange={(e) => setGwForm({ ...gwForm, paystackPublicKey: e.target.value })}
            />

            <Input
              label={
                billingGateway?.has_secret_key
                  ? 'Paystack Secret Key (Saved — enter new key to rotate)'
                  : 'Paystack Secret Key'
              }
              type="password"
              placeholder={billingGateway?.has_secret_key ? '••••••••••••••••••••' : 'sk_live_... or sk_test_...'}
              value={gwForm.paystackSecretKey}
              onChange={(e) => setGwForm({ ...gwForm, paystackSecretKey: e.target.value })}
            />

            <Input
              label="Billing Notification Email (Optional)"
              type="email"
              placeholder="billing@onecampusos.com"
              value={gwForm.billingEmail}
              onChange={(e) => setGwForm({ ...gwForm, billingEmail: e.target.value })}
            />

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]" isLoading={savingGw}>
                Save Gateway
              </Button>
            </div>
          </form>
        </Card>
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
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]" isLoading={savingSub}>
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
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]" isLoading={savingInv}>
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
              label="Price (NGN ₦)"
              type="number"
              value={planForm.priceNaira}
              onChange={(e) => setPlanForm({ ...planForm, priceNaira: e.target.value })}
              required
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
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowPlanModal(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]" isLoading={savingPlan}>
              Save Plan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

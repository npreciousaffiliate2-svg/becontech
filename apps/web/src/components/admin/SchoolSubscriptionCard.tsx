import React, { useEffect, useState } from 'react';
import { Card, Button, Badge, useToast } from '@campusone/ui';
import { formatNaira } from '@campusone/contracts';
import { CreditCard, CheckCircle2, Check, ArrowUpRight } from 'lucide-react';
import { supabase } from '../../lib/supabase.ts';
import { useApp } from '../../context/AppContext.tsx';

interface SchoolSub {
  id: string;
  plan_id: string | null;
  status: string;
  billing_cycle: string;
  amount_kobo: number;
  current_period_end: string;
}

interface SaasPlanOption {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_kobo: number;
  billing_cycle: string;
  max_students: number;
  max_staff: number;
  custom_domain_allowed: boolean;
}

interface SchoolInvoice {
  id: string;
  invoice_number: string;
  description: string;
  amount_kobo: number;
  status: string;
  due_date: string;
  paid_at?: string | null;
}

export const SchoolSubscriptionCard: React.FC = () => {
  const { session, activeCollegeId, schoolProfile } = useApp();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [sub, setSub] = useState<SchoolSub | null>(null);
  const [planName, setPlanName] = useState<string>('');
  const [availablePlans, setAvailablePlans] = useState<SaasPlanOption[]>([]);
  const [liveUsage, setLiveUsage] = useState<{ students: number; staff: number }>({ students: 0, staff: 0 });
  const [invoices, setInvoices] = useState<SchoolInvoice[]>([]);
  const [saasGateway, setSaasGateway] = useState<{ isEnabled: boolean; publicKey: string }>({
    isEnabled: false,
    publicKey: '',
  });
  const [payingId, setPayingId] = useState<string | null>(null);
  const [requestingPlanId, setRequestingPlanId] = useState<string | null>(null);

  const loadBilling = async () => {
    setLoading(true);
    try {
      const supabaseUrl = ((import.meta as any).env?.VITE_SUPABASE_URL || '').replace(/\/$/, '');
      const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
      const [subRes, invRes, gwRes, plansRes, stuCountRes, stuOpRes, staffProfRes, staffOpRes] = await Promise.all([
        supabase
          .from('school_subscriptions')
          .select('id, plan_id, status, billing_cycle, amount_kobo, current_period_end')
          .eq('college_id', activeCollegeId)
          .maybeSingle(),
        supabase
          .from('saas_invoices')
          .select('id, invoice_number, description, amount_kobo, status, due_date, paid_at')
          .eq('college_id', activeCollegeId)
          .order('created_at', { ascending: false })
          .limit(10),
        supabase.rpc('get_saas_paystack_public_key'),
        fetch(`${supabaseUrl}/functions/v1/tenant-integrations?action=public-plans`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {}) },
          body: JSON.stringify({ action: 'public-plans' }),
        })
          .then((r) => r.json())
          .catch(() => null),
        supabase.from('students').select('id', { count: 'exact', head: true }).eq('college_id', activeCollegeId),
        supabase.from('operational_records').select('id', { count: 'exact', head: true }).eq('college_id', activeCollegeId).eq('record_kind', 'sis.students'),
        supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('college_id', activeCollegeId).neq('role', 'STU').neq('role', 'SPON'),
        supabase.from('operational_records').select('id', { count: 'exact', head: true }).eq('college_id', activeCollegeId).eq('record_kind', 'staff.members'),
      ]);

      setLiveUsage({
        students: Math.max(Number(stuCountRes.count || 0), Number(stuOpRes.count || 0)),
        staff: Math.max(Number(staffProfRes.count || 0), Number(staffOpRes.count || 0)),
      });

      if (plansRes?.success && Array.isArray(plansRes.data)) {
        setAvailablePlans(plansRes.data as SaasPlanOption[]);
      }

      if (subRes.data) {
        setSub(subRes.data as SchoolSub);
        if (subRes.data.plan_id) {
          const { data: p } = await supabase
            .from('saas_plans')
            .select('name')
            .eq('id', subRes.data.plan_id)
            .maybeSingle();
          if (p?.name) setPlanName(p.name);
        }
      }
      if (Array.isArray(invRes.data)) setInvoices(invRes.data as SchoolInvoice[]);
      if (gwRes.data && typeof gwRes.data === 'object') {
        setSaasGateway({
          isEnabled: Boolean((gwRes.data as any).isEnabled),
          publicKey: String((gwRes.data as any).publicKey || ''),
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session.activeRole === 'SADMIN') {
      void loadBilling();
    }
  }, [session.activeRole, activeCollegeId]);

  if (session.activeRole !== 'SADMIN') return null;

  const handlePayInvoice = (inv: SchoolInvoice) => {
    if (!saasGateway.isEnabled || !saasGateway.publicKey) {
      showToast({
        type: 'warning',
        title: 'Online Billing Unavailable',
        message: 'Contact OneCampusOS support to settle this invoice.',
      });
      return;
    }
    const PaystackPop = (window as any).PaystackPop;
    if (!PaystackPop) {
      showToast({ type: 'danger', title: 'Checkout Not Ready', message: 'Paystack script is still loading. Please try again.' });
      return;
    }
    setPayingId(inv.id);
    const ref = `SAAS_${activeCollegeId.toUpperCase()}_${Date.now()}`;
    const verifyPaystackPayment = async (payRef: string) => {
      try {
        const { data: authData } = await supabase.auth.getSession();
        const token = authData?.session?.access_token || '';
        const supabaseUrl = ((import.meta as any).env?.VITE_SUPABASE_URL || '').replace(/\/$/, '');
        const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
        const res = await fetch(`${supabaseUrl}/functions/v1/tenant-integrations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {}),
          },
          body: JSON.stringify({
            action: 'saas-invoice-verify',
            invoiceId: inv.id,
            reference: payRef,
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message || 'Could not verify subscription payment.');
        }
        showToast({
          type: 'success',
          title: 'Subscription Paid',
          message: `${inv.invoice_number} settled and subscription renewed.`,
        });
        await loadBilling();
      } catch (err: any) {
        showToast({ type: 'danger', title: 'Verification Failed', message: err?.message || 'Payment verification failed.' });
      } finally {
        setPayingId(null);
      }
    };

    const handler = PaystackPop.setup({
      key: saasGateway.publicKey,
      email: session.email || schoolProfile?.officialEmail || 'billing@school.edu.ng',
      amount: Number(inv.amount_kobo || 0),
      currency: 'NGN',
      ref,
      metadata: { college_id: activeCollegeId, invoice_id: inv.id, invoice_number: inv.invoice_number },
      // Paystack inline.js v1 strictly requires a synchronous function (not async) for callback
      callback: function (response: any) {
        const payRef = response?.reference || ref;
        void verifyPaystackPayment(payRef);
      },
      onClose: function () {
        setPayingId(null);
      },
    });
    handler.openIframe();
  };

  const handleUpgradePlan = async (plan: SaasPlanOption) => {
    setRequestingPlanId(plan.id);
    try {
      const invoiceId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const invoiceNo = `INV-${activeCollegeId.toUpperCase().slice(0, 6)}-${Date.now().toString().slice(-6)}`;
      const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const { data: createdInv, error } = await supabase
        .from('saas_invoices')
        .insert({
          id: invoiceId,
          college_id: activeCollegeId,
          subscription_id: sub?.id || null,
          invoice_number: invoiceNo,
          description: `Plan Upgrade / Subscription — ${plan.name} (${plan.billing_cycle})`,
          amount_kobo: plan.price_kobo,
          status: 'ISSUED',
          due_date: dueDate,
        })
        .select('id, invoice_number, description, amount_kobo, status, due_date, paid_at')
        .single();

      if (error || !createdInv) {
        throw new Error(error?.message || 'Could not generate upgrade invoice.');
      }

      await loadBilling();
      if (saasGateway.isEnabled && saasGateway.publicKey && (window as any).PaystackPop) {
        handlePayInvoice(createdInv as SchoolInvoice);
      } else {
        showToast({
          type: 'success',
          title: 'Upgrade Invoice Created',
          message: `Invoice ${invoiceNo} (${formatNaira(plan.price_kobo)}) has been generated for ${plan.name}.`,
        });
      }
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Upgrade Request Failed',
        message: err?.message || 'Could not initiate plan upgrade.',
      });
    } finally {
      setRequestingPlanId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-[4px] bg-slate-100 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-[4px] bg-slate-100 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Current Subscription &amp; Invoices</h3>
              <p className="text-xs text-slate-500">
                {sub ? (
                  <>
                    Plan: <strong>{planName || 'Standard'}</strong> &bull; {formatNaira(sub.amount_kobo)} / {sub.billing_cycle} &bull; Renews {sub.current_period_end?.slice(0, 10)}
                  </>
                ) : (
                  'No active subscription record yet. Choose a plan below to activate or upgrade.'
                )}
              </p>
            </div>
          </div>
          {sub && (
            <Badge
              variant={sub.status === 'ACTIVE' ? 'success' : sub.status === 'PAST_DUE' || sub.status === 'SUSPENDED' ? 'danger' : 'warning'}
              size="sm"
            >
              {sub.status}
            </Badge>
          )}
        </div>

        {invoices.length === 0 ? (
          <p className="text-xs text-slate-500">No subscription invoices issued yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {invoices.map((inv) => (
              <div key={inv.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{inv.invoice_number}</span>
                  <span className="text-slate-500 ml-2">{inv.description}</span>
                  <span className="text-[11px] text-slate-400 block">Due: {inv.due_date}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-slate-900">{formatNaira(inv.amount_kobo)}</span>
                  {inv.status === 'PAID' ? (
                    <Badge variant="success" size="sm">
                      <CheckCircle2 size={11} className="inline mr-1" />
                      Paid
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      className="bg-[#0F7640] hover:bg-[#093322]"
                      isLoading={payingId === inv.id}
                      disabled={!saasGateway.isEnabled || !saasGateway.publicKey}
                      onClick={() => handlePayInvoice(inv)}
                    >
                      Pay Now
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Available Plans (Live from HQ saas_plans, Capacity-Checked against Live Student & Staff Counts) */}
      {availablePlans.length > 0 && (() => {
        const currentPlanObj = availablePlans.find((x) => x.id === sub?.plan_id) || null;
        const currentPlanPrice = currentPlanObj ? currentPlanObj.price_kobo : (sub?.amount_kobo || 0);
        return (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Available Plans</h3>
              <p className="text-xs text-slate-500">
                Plans automatically check your live student and staff count. Downgrading preserves all existing data; custom domains pause if not included in the lower tier.
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-[4px] shrink-0">
              <span>Live Usage:</span>
              <span className="text-[#0F7640]">{liveUsage.students.toLocaleString()} Students</span>
              <span className="text-slate-300">&bull;</span>
              <span className="text-[#0F7640]">{liveUsage.staff.toLocaleString()} Staff</span>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {availablePlans.map((p) => {
              const isCurrent = sub?.plan_id === p.id;
              const exceedsStudents = liveUsage.students > p.max_students;
              const exceedsStaff = liveUsage.staff > p.max_staff;
              const exceedsCapacity = !isCurrent && (exceedsStudents || exceedsStaff);
              const isDowngrade = Boolean(sub) && !isCurrent && p.price_kobo < currentPlanPrice;
              const actionLabel = isCurrent
                ? 'Active Plan'
                : exceedsCapacity
                ? 'Exceeds Plan Limit'
                : isDowngrade
                ? 'Downgrade Plan'
                : sub
                ? 'Upgrade Plan'
                : 'Subscribe Now';
              return (
                <Card
                  key={p.id}
                  className={`p-6 rounded-[4px] flex flex-col justify-between h-full ${
                    isCurrent
                      ? 'border-2 border-[#0F7640] bg-emerald-50/20'
                      : exceedsCapacity
                      ? 'border border-slate-200 bg-slate-50/70 opacity-85'
                      : 'border border-slate-200 bg-white'
                  }`}
                >
                  <div className="space-y-4 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-slate-900">{p.name}</span>
                      {isCurrent && (
                        <Badge variant="success" size="sm">
                          Current Plan
                        </Badge>
                      )}
                      {exceedsCapacity && (
                        <Badge variant="danger" size="sm">
                          Over Limit
                        </Badge>
                      )}
                    </div>
                    <div className="pt-0.5">
                      <span className="text-2xl font-extrabold text-slate-950 tracking-tight">{formatNaira(p.price_kobo)}</span>
                      <span className="text-xs text-slate-500 ml-1.5">/ {p.billing_cycle.toLowerCase()}</span>
                    </div>
                    {p.description && <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>}
                    <ul className="space-y-2.5 pt-4 border-t border-slate-100 text-xs text-slate-700">
                      <li className="flex items-center gap-2.5">
                        <Check size={14} className={exceedsStudents ? 'text-rose-500 shrink-0' : 'text-[#0F7640] shrink-0'} />
                        <span className={exceedsStudents ? 'text-rose-700 font-semibold' : ''}>
                          Up to {p.max_students.toLocaleString()} students {exceedsStudents ? `(You have ${liveUsage.students})` : ''}
                        </span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <Check size={14} className={exceedsStaff ? 'text-rose-500 shrink-0' : 'text-[#0F7640] shrink-0'} />
                        <span className={exceedsStaff ? 'text-rose-700 font-semibold' : ''}>
                          Up to {p.max_staff.toLocaleString()} staff accounts {exceedsStaff ? `(You have ${liveUsage.staff})` : ''}
                        </span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <Check size={14} className={p.custom_domain_allowed ? 'text-[#0F7640] shrink-0' : 'text-slate-300 shrink-0'} />
                        <span>{p.custom_domain_allowed ? 'Custom school domain included' : 'Standard subdomain included'}</span>
                      </li>
                    </ul>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100">
                    <Button
                      size="md"
                      variant={isCurrent || isDowngrade || exceedsCapacity ? 'secondary' : 'primary'}
                      className={isCurrent || isDowngrade || exceedsCapacity ? 'w-full' : 'w-full bg-[#0F7640] hover:bg-[#093322]'}
                      rightIcon={!isCurrent && !exceedsCapacity ? <ArrowUpRight size={14} /> : undefined}
                      isLoading={requestingPlanId === p.id}
                      disabled={isCurrent || exceedsCapacity}
                      onClick={() => void handleUpgradePlan(p)}
                    >
                      {actionLabel}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
        );
      })()}
    </div>
  );
};

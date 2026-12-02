import React, { useEffect, useState } from 'react';
import { Card, Button, Badge, useToast } from '@campusone/ui';
import { formatNaira } from '@campusone/contracts';
import { CreditCard, CheckCircle2 } from 'lucide-react';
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
  const [invoices, setInvoices] = useState<SchoolInvoice[]>([]);
  const [saasGateway, setSaasGateway] = useState<{ isEnabled: boolean; publicKey: string }>({
    isEnabled: false,
    publicKey: '',
  });
  const [payingId, setPayingId] = useState<string | null>(null);

  const loadBilling = async () => {
    setLoading(true);
    try {
      const [subRes, invRes, gwRes] = await Promise.all([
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
      ]);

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
    const handler = PaystackPop.setup({
      key: saasGateway.publicKey,
      email: session.email || schoolProfile?.officialEmail || '',
      amount: Number(inv.amount_kobo || 0),
      currency: 'NGN',
      ref,
      metadata: { college_id: activeCollegeId, invoice_id: inv.id, invoice_number: inv.invoice_number },
      callback: async (response: any) => {
        const payRef = response?.reference || ref;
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
      },
      onClose: () => setPayingId(null),
    });
    handler.openIframe();
  };

  if (loading || !sub) return null;

  return (
    <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-[#0F7640]" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Platform Subscription &amp; Invoices</h3>
            <p className="text-[11px] text-slate-500">
              Plan: <strong>{planName || 'Standard'}</strong> &bull; {formatNaira(sub.amount_kobo)} / {sub.billing_cycle} &bull; Renews {sub.current_period_end?.slice(0, 10)}
            </p>
          </div>
        </div>
        <Badge
          variant={sub.status === 'ACTIVE' ? 'success' : sub.status === 'PAST_DUE' || sub.status === 'SUSPENDED' ? 'danger' : 'warning'}
          size="sm"
        >
          {sub.status}
        </Badge>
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
  );
};

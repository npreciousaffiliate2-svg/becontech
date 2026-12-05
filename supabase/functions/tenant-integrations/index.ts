import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  buildSchoolEmail,
  type SchoolEmailBranding,
  type SchoolEmailTemplateType,
} from './emailTemplates.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-paystack-signature, x-useoneid-signature, x-webhook-signature',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function computeHmacSha512Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json(405, { success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST' } });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !serviceRoleKey) {
    return json(500, { success: false, error: { code: 'SERVER_CONFIG_ERROR', message: 'Missing Supabase credentials.' } });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const url = new URL(req.url);
  const rawBody = await req.text();
  let body: Record<string, any> = {};
  try {
    body = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return json(400, { success: false, error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } });
  }

  const action = String(url.searchParams.get('action') || body.action || '').trim().toLowerCase();

  // ═══════════════════════════════════════════════════════════════════════════
  // PUBLIC READ-ONLY: School Departments & Programmes for /apply & /check-admission
  // Strictly scoped to a single college_id, excludes archived departments, exposes zero private data.
  // ═══════════════════════════════════════════════════════════════════════════
  if (action === 'public-departments') {
    const collegeId = String(body.collegeId || '').trim().toLowerCase();
    if (!collegeId) {
      return json(400, { success: false, error: { code: 'MISSING_COLLEGE_ID', message: 'collegeId is required.' } });
    }
    const { data: rows, error: deptErr } = await admin
      .from('operational_records')
      .select('payload')
      .eq('college_id', collegeId)
      .eq('record_kind', 'registry.departments')
      .order('updated_at', { ascending: true });
    if (deptErr) {
      return json(500, { success: false, error: { code: 'DB_ERROR', message: deptErr.message } });
    }
    const departments = (rows || [])
      .map((r: any) => r?.payload)
      .filter((d: any) => d && typeof d === 'object' && !d.isArchived);
    return json(200, { success: true, departments });
  }

  // Helper: fetch a specific school's integration row (strictly isolated by college_id)
  async function getSchoolGateway(collegeId: string, gatewayType: string) {
    const { data } = await admin
      .from('integration_settings')
      .select('is_enabled, environment, public_key, secret_key, webhook_secret, sender_email, sender_name')
      .eq('college_id', collegeId)
      .eq('gateway_type', gatewayType)
      .maybeSingle();
    return data;
  }

  // Helper: record real telemetry into integration_events (non-blocking)
  async function logIntegrationEvent(
    collegeId: string,
    gatewayType: string,
    eventType: string,
    status: 'SUCCESS' | 'FAILED',
    recipientOrRef?: string,
    errorMessage?: string
  ) {
    try {
      await admin.from('integration_events').insert({
        id: `iev-${collegeId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        college_id: collegeId,
        gateway_type: gatewayType,
        event_type: eventType,
        status,
        recipient_or_ref: recipientOrRef || null,
        error_message: errorMessage || null,
      });
    } catch {
      // Non-blocking telemetry
    }
  }

  // Helper: verify caller JWT belongs to the requested school (for authenticated actions)
  async function verifySchoolStaffAuth(): Promise<{ userId: string; collegeId: string; role: string } | null> {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) return null;
    const { data: userRes, error } = await admin.auth.getUser(token);
    if (error || !userRes?.user) return null;
    const { data: profile } = await admin
      .from('profiles')
      .select('college_id, role')
      .eq('id', userRes.user.id)
      .maybeSingle();
    if (!profile?.college_id) return null;
    return {
      userId: userRes.user.id,
      collegeId: String(profile.college_id).toLowerCase(),
      role: String(profile.role || 'STU'),
    };
  }

  // 1. PAYSTACK WEBHOOK (per-school HMAC-SHA512 verification)
  if (action === 'paystack-webhook' || req.headers.get('x-paystack-signature')) {
    const collegeId = String(
      url.searchParams.get('college_id') ||
      url.searchParams.get('school') ||
      body?.data?.metadata?.college_id ||
      body?.data?.metadata?.collegeId ||
      ''
    ).trim().toLowerCase();

    if (!collegeId) {
      return json(400, { success: false, error: { code: 'COLLEGE_ID_REQUIRED', message: 'Include ?college_id=<slug> in webhook URL.' } });
    }

    const gw = await getSchoolGateway(collegeId, 'payment_paystack');
    const secret = String(gw?.webhook_secret || gw?.secret_key || '').trim();
    if (!secret) {
      return json(503, { success: false, error: { code: 'SECRET_MISSING', message: `Paystack secret not configured for ${collegeId}.` } });
    }

    const sig = String(req.headers.get('x-paystack-signature') || '').trim().toLowerCase();
    const expected = await computeHmacSha512Hex(secret, rawBody);
    if (!sig || !timingSafeEqualHex(sig, expected)) {
      return json(401, { success: false, error: { code: 'INVALID_SIGNATURE', message: 'Signature verification failed.' } });
    }

    if (body?.event === 'charge.success' && body?.data?.reference) {
      await admin.from('audit_logs').insert({
        id: `aud-paystack-${collegeId}-${Date.now()}`,
        college_id: collegeId,
        actor_id: 'paystack-webhook',
        actor_role: 'SYSTEM',
        action: 'PAYSTACK_WEBHOOK_CHARGE_SUCCESS',
        entity_type: 'PAYMENT_TRANSACTION',
        entity_id: String(body.data.reference),
        after_snapshot: {
          collegeId,
          reference: body.data.reference,
          amountKobo: Number(body.data.amount || 0),
          email: body.data.customer?.email || '',
          channel: body.data.channel || 'card',
        },
        timestamp: new Date().toISOString(),
      });
      await logIntegrationEvent(collegeId, 'payment_paystack', 'webhook.charge.success', 'SUCCESS', String(body.data.reference));
    }

    return json(200, { success: true, received: true, collegeId });
  }

  // 2. PAYSTACK VERIFY (per-school secret key)
  if (action === 'paystack-verify') {
    const reference = String(body.reference || '').trim();
    const collegeId = String(body.collegeId || '').trim().toLowerCase();
    const expectedAmountKobo = Number(body.expectedAmountKobo || 0);

    if (!reference || !collegeId) {
      return json(400, { success: false, error: { code: 'PARAMS_REQUIRED', message: 'reference and collegeId are required.' } });
    }

    const gw = await getSchoolGateway(collegeId, 'payment_paystack');
    const secretKey = String(gw?.secret_key || '').trim();
    if (!secretKey) {
      return json(503, {
        success: false,
        error: { code: 'PAYSTACK_SECRET_MISSING', message: `Paystack secret key is not configured for ${collegeId}.` },
      });
    }

    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
    });
    const result = await verifyRes.json();
    if (!verifyRes.ok || !result?.status || result?.data?.status !== 'success') {
      await logIntegrationEvent(collegeId, 'payment_paystack', 'transaction.verify', 'FAILED', reference, result?.message || 'Not verified');
      return json(400, {
        success: false,
        error: { code: 'PAYSTACK_VERIFY_FAILED', message: result?.message || 'Transaction not verified as paid.' },
      });
    }

    const paidAmountKobo = Number(result.data.amount || 0);
    if (expectedAmountKobo > 0 && paidAmountKobo < expectedAmountKobo) {
      await logIntegrationEvent(collegeId, 'payment_paystack', 'transaction.verify', 'FAILED', reference, 'Amount mismatch');
      return json(400, {
        success: false,
        error: { code: 'AMOUNT_MISMATCH', message: `Paid amount (${paidAmountKobo}) is less than expected (${expectedAmountKobo}).` },
      });
    }

    await logIntegrationEvent(collegeId, 'payment_paystack', 'transaction.verify', 'SUCCESS', reference);

    // Non-blocking: send branded student fee receipt + school bursar payment alert
    try {
      const brand = await getSchoolBranding(collegeId);
      const escHtml = (v: unknown) =>
        String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const studentEmail = String(body.studentEmail || result.data.customer?.email || '').trim().toLowerCase();
      const studentName = String(body.studentName || 'Student').trim();
      const matricNumber = String(body.matricNumber || '').trim();
      const feeTitle = String(body.feeTitle || 'School Fee Payment').trim();
      const amountNaira = `₦${(paidAmountKobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const paidDate = new Date(result.data.paid_at || Date.now()).toLocaleString('en-NG');

      if (studentEmail && studentEmail.includes('@')) {
        const rendered = buildSchoolEmail('FEE_RECEIPT', brand, {
          recipientName: studentName,
          receiptNumber: String(result.data.reference),
          feeTitle: matricNumber ? `${feeTitle} (${matricNumber})` : feeTitle,
          amountFormatted: amountNaira,
          reference: result.data.reference,
          session: paidDate,
        });
        await sendViaSchoolResend(collegeId, studentEmail, rendered.subject, rendered.html, 'email.fee_receipt', brand);
      }

      if (brand.officialEmail && brand.officialEmail.includes('@')) {
        const alertHtml = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6;">
          <h2 style="margin:0 0 12px;color:${escHtml(brand.primaryColor)};">Student Fee Payment Received</h2>
          <p>A student has completed an online Paystack payment on <strong>${escHtml(brand.institutionName)}</strong>.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:14px;margin:16px 0;font-size:13px;">
            <div><strong>Student:</strong> ${escHtml(studentName)}${matricNumber ? ` (${escHtml(matricNumber)})` : ''}</div>
            <div><strong>Fee Item:</strong> ${escHtml(feeTitle)}</div>
            <div><strong>Amount Paid:</strong> ${escHtml(amountNaira)}</div>
            <div><strong>Channel:</strong> ${escHtml(result.data.channel || 'Paystack Online')}</div>
            <div><strong>Reference:</strong> ${escHtml(result.data.reference)}</div>
            <div><strong>Date:</strong> ${escHtml(paidDate)}</div>
          </div>
          <p style="font-size:12px;color:#64748b;">Log in to Bursary &amp; Fees on ${escHtml(brand.portalUrl)} to view the full ledger and receipt.</p>
        </div>`;
        await sendViaSchoolResend(
          collegeId,
          brand.officialEmail,
          `Payment Received: ${amountNaira} — ${studentName}`,
          alertHtml,
          'email.school_payment_alert',
          brand
        );
      }
    } catch {
      // Non-blocking notification
    }

    return json(200, {
      success: true,
      data: {
        verified: true,
        collegeId,
        reference: result.data.reference,
        status: result.data.status,
        amountKobo: paidAmountKobo,
        currency: result.data.currency || 'NGN',
        channel: result.data.channel || 'card',
        paidAt: result.data.paid_at || new Date().toISOString(),
        customerEmail: result.data.customer?.email || '',
      },
    });
  }

  // 2B. FLUTTERWAVE VERIFY (per-school secret key)
  if (action === 'flutterwave-verify') {
    const transactionId = String(body.transactionId || '').trim();
    const collegeId = String(body.collegeId || '').trim().toLowerCase();
    const expectedAmountKobo = Number(body.expectedAmountKobo || 0);
    if (!transactionId || !collegeId) {
      return json(400, { success: false, error: { code: 'PARAMS_REQUIRED', message: 'transactionId and collegeId are required.' } });
    }
    const gw = await getSchoolGateway(collegeId, 'payment_flutterwave');
    const secretKey = String(gw?.secret_key || '').trim();
    if (!secretKey) {
      return json(503, { success: false, error: { code: 'FLW_SECRET_MISSING', message: `Flutterwave secret key is not configured for ${collegeId}.` } });
    }
    const verifyRes = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
    });
    const result = await verifyRes.json();
    if (!verifyRes.ok || result?.status !== 'success' || result?.data?.status !== 'successful') {
      await logIntegrationEvent(collegeId, 'payment_flutterwave', 'transaction.verify', 'FAILED', transactionId, result?.message || 'Not verified');
      return json(400, { success: false, error: { code: 'FLW_VERIFY_FAILED', message: result?.message || 'Flutterwave transaction not verified.' } });
    }
    const paidKobo = Math.round(Number(result.data.amount || 0) * 100);
    if (expectedAmountKobo > 0 && paidKobo < expectedAmountKobo) {
      await logIntegrationEvent(collegeId, 'payment_flutterwave', 'transaction.verify', 'FAILED', transactionId, 'Amount mismatch');
      return json(400, { success: false, error: { code: 'AMOUNT_MISMATCH', message: 'Verified amount is less than expected.' } });
    }
    await logIntegrationEvent(collegeId, 'payment_flutterwave', 'transaction.verify', 'SUCCESS', String(result.data.tx_ref || transactionId));
    return json(200, {
      success: true,
      data: {
        verified: true,
        collegeId,
        reference: result.data.tx_ref || transactionId,
        amountKobo: paidKobo,
      },
    });
  }

  // 3. USEONEID LOOKUP (per-school client_id & secret_key)
  if (action === 'useoneid-lookup') {
    const collegeId = String(body.collegeId || '').trim().toLowerCase();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim().replace(/[\s-]/g, '');
    const identifier = String(body.identifier || '').trim();
    if (!collegeId || (!email && !phone && !identifier)) {
      return json(200, { found: false });
    }

    const gw = await getSchoolGateway(collegeId, 'identity_useoneid');
    const clientId = String(gw?.public_key || '').trim();
    const secretKey = String(gw?.secret_key || '').trim();
    const authBase = 'https://useoneid.com';

    const check = async (payload: Record<string, string>) => {
      try {
        const res = await fetch(`${authBase}/api/v1/verify/lookup-user`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(secretKey ? { Authorization: `Bearer ${secretKey}`, 'X-Client-Secret': secretKey } : {}),
            ...(clientId ? { 'X-Client-Id': clientId } : {}),
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data?.found || data?.exists || data?.verified) {
          return { found: true, matchedIdentifier: data.matchedIdentifier || payload.email || payload.phone || payload.identifier, user: data.user };
        }
        return null;
      } catch {
        return null;
      }
    };

    const checks: Promise<any>[] = [];
    if (email && email.includes('@')) checks.push(check({ email, identifier: email }));
    if (phone && phone.length >= 10) checks.push(check({ phone, identifier: phone }));
    if (!checks.length && identifier) checks.push(check({ identifier }));
    const results = await Promise.all(checks);
    const matched = results.find((r) => r && r.found);
    return json(200, matched || { found: false });
  }

  // 4. PER-SCHOOL EMAIL DISPATCH (School's own Resend key OR HQ Master Resend fallback with school branding)
  if (action === 'dispatch-email') {
    const actor = await verifySchoolStaffAuth();
    if (!actor || actor.role === 'STU' || actor.role === 'SPON') {
      return json(403, { success: false, error: { code: 'FORBIDDEN', message: 'Staff authorization required.' } });
    }
    const to = Array.isArray(body.to)
      ? body.to.map((e: unknown) => String(e || '').trim().toLowerCase()).filter((e: string) => e.includes('@'))
      : [String(body.to || '').trim().toLowerCase()].filter((e: string) => e.includes('@'));
    const subject = String(body.subject || '').trim();
    const html = String(body.html || body.text || '').trim();
    if (!to.length || !subject || !html) {
      return json(400, { success: false, error: { code: 'PARAMS_REQUIRED', message: 'to, subject, and html/text are required.' } });
    }

    const brand = await getSchoolBranding(actor.collegeId);
    const gw = await getSchoolGateway(actor.collegeId, 'email_resend');
    const schoolApiKey = gw?.is_enabled ? String(gw?.secret_key || '').trim() : '';

    let apiKey = schoolApiKey;
    let fromHeader = '';
    let replyTo: string | undefined;

    if (apiKey && String(gw?.sender_email || '').trim()) {
      const fromEmail = String(gw.sender_email).trim();
      const fromName = String(gw.sender_name || brand.institutionName || actor.collegeId.toUpperCase()).trim();
      fromHeader = `${fromName} <${fromEmail}>`;
      replyTo = brand.officialEmail || fromEmail;
    } else {
      const platformGw = await getPlatformResendGateway();
      if (!platformGw) {
        return json(503, {
          success: false,
          error: { code: 'EMAIL_GATEWAY_NOT_CONFIGURED', message: `Email gateway is not configured for ${actor.collegeId}.` },
        });
      }
      apiKey = platformGw.apiKey;
      fromHeader = `${brand.institutionName} <${platformGw.senderEmail}>`;
      replyTo = brand.officialEmail || undefined;
    }

    const payload: Record<string, unknown> = {
      from: fromHeader,
      to,
      subject,
      html,
    };
    if (replyTo && replyTo.includes('@')) {
      payload.reply_to = replyTo;
    }

    const sendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const sendJson = await sendRes.json();
    if (!sendRes.ok) {
      await logIntegrationEvent(actor.collegeId, 'email_resend', 'email.broadcast', 'FAILED', to.slice(0, 5).join(', '), sendJson?.message || 'Rejected');
      return json(502, { success: false, error: { code: 'EMAIL_PROVIDER_ERROR', message: sendJson?.message || 'Resend rejected email.' } });
    }
    await logIntegrationEvent(actor.collegeId, 'email_resend', 'email.broadcast', 'SUCCESS', `${to.length} recipient(s)`);
    return json(200, { success: true, data: { id: sendJson.id, sentCount: to.length, collegeId: actor.collegeId } });
  }

  // 5. PER-SCHOOL SMS DISPATCH (Termii API using that school's own key & sender ID)
  if (action === 'dispatch-sms') {
    const actor = await verifySchoolStaffAuth();
    if (!actor || actor.role === 'STU' || actor.role === 'SPON') {
      return json(403, { success: false, error: { code: 'FORBIDDEN', message: 'Staff authorization required.' } });
    }
    const to = String(body.to || '').trim();
    const sms = String(body.message || '').trim();
    if (!to || !sms) {
      return json(400, { success: false, error: { code: 'PARAMS_REQUIRED', message: 'to and message are required.' } });
    }

    const gw = await getSchoolGateway(actor.collegeId, 'sms_termii');
    const apiKey = String(gw?.secret_key || '').trim();
    const senderId = String(gw?.sender_name || actor.collegeId.toUpperCase().slice(0, 11)).trim();
    if (!gw?.is_enabled || !apiKey) {
      return json(503, {
        success: false,
        error: { code: 'SMS_GATEWAY_NOT_CONFIGURED', message: `SMS gateway is not configured for ${actor.collegeId}.` },
      });
    }

    const smsRes = await fetch('https://api.ng.termii.com/api/sms/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to,
        from: senderId,
        sms,
        type: 'plain',
        channel: 'generic',
        api_key: apiKey,
      }),
    });
    const smsJson = await smsRes.json();
    if (!smsRes.ok) {
      await logIntegrationEvent(actor.collegeId, 'sms_termii', 'sms.send', 'FAILED', to, smsJson?.message || 'Rejected');
      return json(502, { success: false, error: { code: 'SMS_PROVIDER_ERROR', message: smsJson?.message || 'Termii rejected SMS.' } });
    }
    await logIntegrationEvent(actor.collegeId, 'sms_termii', 'sms.send', 'SUCCESS', to);
    return json(200, { success: true, data: { messageId: smsJson.message_id || null, collegeId: actor.collegeId } });
  }

  // 6. AUTOMATED SELF-SERVE SAAS INVOICE PAYMENT VERIFICATION (School -> OneCampusOS HQ Paystack)
  if (action === 'saas-invoice-verify') {
    const actor = await verifySchoolStaffAuth();
    if (!actor || actor.role !== 'SADMIN') {
      return json(403, { success: false, error: { code: 'FORBIDDEN', message: 'Only School Super Admins can settle SaaS subscription invoices.' } });
    }
    const invoiceId = String(body.invoiceId || '').trim();
    const reference = String(body.reference || '').trim();
    if (!invoiceId || !reference) {
      return json(400, { success: false, error: { code: 'PARAMS_REQUIRED', message: 'invoiceId and reference are required.' } });
    }

    const { data: invoice } = await admin
      .from('saas_invoices')
      .select('*')
      .eq('id', invoiceId)
      .eq('college_id', actor.collegeId)
      .maybeSingle();
    if (!invoice) {
      return json(404, { success: false, error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found for your school.' } });
    }

    const { data: hqBill } = await admin
      .from('hq_billing_settings')
      .select('paystack_secret_key, is_enabled')
      .eq('id', 'default')
      .maybeSingle();
    const secretKey = String(hqBill?.paystack_secret_key || '').trim();
    if (!hqBill?.is_enabled || !secretKey) {
      return json(503, { success: false, error: { code: 'SAAS_GATEWAY_NOT_READY', message: 'OneCampusOS online billing is not enabled.' } });
    }

    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
    });
    const result = await verifyRes.json();
    if (!verifyRes.ok || !result?.status || result?.data?.status !== 'success') {
      return json(400, { success: false, error: { code: 'SAAS_VERIFY_FAILED', message: result?.message || 'Paystack did not confirm payment.' } });
    }
    const paidKobo = Number(result.data.amount || 0);
    if (paidKobo < Number(invoice.amount_kobo || 0)) {
      return json(400, { success: false, error: { code: 'AMOUNT_MISMATCH', message: 'Paid amount is less than the invoice total.' } });
    }

    // Mark invoice PAID
    await admin
      .from('saas_invoices')
      .update({
        status: 'PAID',
        paid_at: new Date().toISOString(),
        payment_reference: reference,
      })
      .eq('id', invoiceId);

    // Activate & extend school subscription period
    const { data: sub } = await admin
      .from('school_subscriptions')
      .select('*')
      .eq('college_id', actor.collegeId)
      .maybeSingle();
    if (sub) {
      const days = sub.billing_cycle === 'ANNUAL' ? 365 : sub.billing_cycle === 'MONTHLY' ? 30 : 120;
      const baseMs = Math.max(Date.now(), new Date(sub.current_period_end || Date.now()).getTime());
      await admin
        .from('school_subscriptions')
        .update({
          status: 'ACTIVE',
          current_period_end: new Date(baseMs + days * 86400000).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', sub.id);
    }

    // Non-blocking: notify HQ (billing_email) AND the school of the paid SaaS invoice
    try {
      const amountNaira = `₦${(paidKobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const brand = await getSchoolBranding(actor.collegeId);
      const invNum = String((invoice as any).invoice_number || invoiceId);
      const paidDate = new Date().toLocaleString('en-NG');

      await sendHQAlertEmail(
        `SaaS Payment Received: ${brand.institutionName} — ${amountNaira}`,
        `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6;">
          <h2 style="margin:0 0 12px;color:#6D28D9;">School Subscription Payment Confirmed</h2>
          <p><strong>${brand.institutionName}</strong> (${actor.collegeId}) has paid a SaaS subscription invoice via Paystack.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:14px;margin:16px 0;font-size:13px;">
            <div><strong>Institution:</strong> ${brand.institutionName}</div>
            <div><strong>Invoice:</strong> ${invNum}</div>
            <div><strong>Amount Paid:</strong> ${amountNaira}</div>
            <div><strong>Paystack Ref:</strong> ${reference}</div>
            <div><strong>Date:</strong> ${paidDate}</div>
          </div>
        </div>`
      );

      if (brand.officialEmail && brand.officialEmail.includes('@')) {
        const schoolReceiptHtml = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6;">
          <h2 style="margin:0 0 12px;color:#6D28D9;">Subscription Payment Receipt</h2>
          <p>Thank you! Your OneCampusOS subscription payment for <strong>${brand.institutionName}</strong> has been confirmed.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:14px;margin:16px 0;font-size:13px;">
            <div><strong>Invoice:</strong> ${invNum}</div>
            <div><strong>Amount Paid:</strong> ${amountNaira}</div>
            <div><strong>Reference:</strong> ${reference}</div>
            <div><strong>Date:</strong> ${paidDate}</div>
          </div>
          <p style="font-size:12px;color:#64748b;">Your school portal subscription is now active. You can print this invoice anytime under Settings → Plan &amp; Billing.</p>
        </div>`;
        await sendViaSchoolResend(
          actor.collegeId,
          brand.officialEmail,
          `OneCampusOS Subscription Receipt — ${invNum}`,
          schoolReceiptHtml,
          'email.saas_receipt',
          { institutionName: 'OneCampusOS Billing', officialEmail: brand.officialEmail }
        );
      }
    } catch {
      // Non-blocking notification
    }

    return json(200, { success: true, data: { verified: true, invoiceId, reference } });
  }

  // 7. PER-SCHOOL USEONEID WEBHOOK RECEIVER (webhook.ping, identity.verified, kyc.verified, etc.)
  if (action === 'useoneid-webhook') {
    const schoolSlug = String(url.searchParams.get('school') || body.school || 'bethsaida')
      .trim()
      .toLowerCase();
    const eventName = String(body.event || body.type || body.event_type || 'webhook.ping').trim();
    const gw = await getSchoolGateway(schoolSlug, 'identity_useoneid');

    // Optional HMAC-SHA256 verification when webhook_secret is saved AND signature header is sent
    const incomingSig = (
      req.headers.get('x-useoneid-signature') ||
      req.headers.get('x-webhook-signature') ||
      ''
    )
      .trim()
      .replace(/^sha256=/i, '');
    const whSecret = String(gw?.webhook_secret || '').trim();
    if (whSecret && incomingSig && eventName !== 'webhook.ping') {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(whSecret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody));
      const expectedHex = Array.from(new Uint8Array(sigBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      if (!timingSafeEqualHex(expectedHex, incomingSig)) {
        await logIntegrationEvent(schoolSlug, 'identity_useoneid', eventName, 'FAILED', undefined, 'Invalid UseOneID webhook signature');
        return json(401, { success: false, error: { code: 'INVALID_SIGNATURE', message: 'Webhook signature mismatch.' } });
      }
    }

    const ref = String(body.data?.id || body.data?.email || body.id || eventName).slice(0, 120);
    await logIntegrationEvent(schoolSlug, 'identity_useoneid', eventName, 'SUCCESS', ref);

    return json(200, {
      success: true,
      received: true,
      school: schoolSlug,
      event: eventName,
      timestamp: new Date().toISOString(),
    });
  }

  // Helper: fetch a school's branding from tenant_settings for per-school emails
  async function getSchoolBranding(collegeId: string, originFallback?: string): Promise<SchoolEmailBranding> {
    const { data: t } = await admin
      .from('tenant_settings')
      .select('institution_name, institution_acronym, primary_color, logo_url, official_email, official_phone, campus_address, custom_domain, subdomain')
      .eq('college_id', collegeId)
      .maybeSingle();
    const portalUrl = t?.custom_domain
      ? `https://${t.custom_domain}`
      : originFallback || `https://${t?.subdomain || collegeId}.onecampusos.useoneid.com`;
    const rawLogo = String(t?.logo_url || '').trim();
    const resolvedLogoUrl = rawLogo.startsWith('http://') || rawLogo.startsWith('https://')
      ? rawLogo
      : rawLogo.startsWith('/')
      ? `${portalUrl.replace(/\/$/, '')}${rawLogo}`
      : collegeId === 'demo'
      ? `${portalUrl.replace(/\/$/, '')}/onecampusos-logo.png`
      : null;
    return {
      institutionName: t?.institution_name || collegeId.toUpperCase(),
      institutionAcronym: t?.institution_acronym || collegeId.slice(0, 4).toUpperCase(),
      primaryColor: t?.primary_color || '#0F7640',
      logoUrl: resolvedLogoUrl,
      officialEmail: t?.official_email || null,
      officialPhone: t?.official_phone || null,
      campusAddress: t?.campus_address || null,
      portalUrl,
    };
  }

  // Helper: fetch HQ platform master Resend config (hybrid default when a school hasn't connected its own Resend)
  async function getPlatformResendGateway(): Promise<{ apiKey: string; senderEmail: string; billingEmail?: string } | null> {
    const { data: hqRow } = await admin
      .from('hq_billing_settings')
      .select('resend_enabled, resend_api_key, resend_sender_email, billing_email')
      .eq('id', 'default')
      .maybeSingle();

    if (hqRow?.resend_enabled && String(hqRow.resend_api_key || '').trim()) {
      return {
        apiKey: String(hqRow.resend_api_key).trim(),
        senderEmail: String(hqRow.resend_sender_email || 'noreply@onecampusos.useoneid.com').trim(),
        billingEmail: String(hqRow.billing_email || '').trim() || undefined,
      };
    }

    const envKey = String(Deno.env.get('PLATFORM_RESEND_API_KEY') || '').trim();
    if (envKey) {
      return {
        apiKey: envKey,
        senderEmail: String(Deno.env.get('PLATFORM_RESEND_SENDER_EMAIL') || 'noreply@onecampusos.useoneid.com').trim(),
      };
    }
    return null;
  }

  // Helper: send HQ platform event alert email to HQ's configured billing_email
  async function sendHQAlertEmail(subject: string, html: string): Promise<boolean> {
    try {
      const gw = await getPlatformResendGateway();
      if (!gw || !gw.billingEmail || !gw.billingEmail.includes('@')) return false;
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${gw.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `OneCampusOS HQ <${gw.senderEmail}>`,
          to: [gw.billingEmail],
          subject,
          html,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  // Helper: send HTML email via school's own Resend key OR HQ Platform Master Resend fallback
  // (Always carries THAT school's display name, logo, colors, template, and Reply-To email)
  async function sendViaSchoolResend(
    collegeId: string,
    to: string,
    subject: string,
    html: string,
    eventType: string,
    brandOverride?: { institutionName?: string; officialEmail?: string }
  ): Promise<{ sent: boolean; configured: boolean; id?: string; error?: string; viaPlatform?: boolean }> {
    const gw = await getSchoolGateway(collegeId, 'email_resend');
    const schoolApiKey = gw?.is_enabled ? String(gw?.secret_key || '').trim() : '';

    let apiKey = schoolApiKey;
    let fromHeader = '';
    let replyTo: string | undefined;
    let viaPlatform = false;

    if (apiKey) {
      const senderEmail = String(gw.sender_email || 'noreply@resend.dev').trim();
      const senderName = String(gw.sender_name || brandOverride?.institutionName || '').trim();
      fromHeader = senderName ? `${senderName} <${senderEmail}>` : senderEmail;
      replyTo = brandOverride?.officialEmail || gw.sender_email || undefined;
    } else {
      const platformGw = await getPlatformResendGateway();
      if (!platformGw) {
        return { sent: false, configured: false };
      }
      apiKey = platformGw.apiKey;
      viaPlatform = true;
      const schoolDisplayName = String(brandOverride?.institutionName || 'OneCampusOS School Portal').trim();
      fromHeader = `${schoolDisplayName} <${platformGw.senderEmail}>`;
      replyTo = brandOverride?.officialEmail || undefined;
    }

    const payload: Record<string, any> = {
      from: fromHeader,
      to: [to],
      subject,
      html,
    };
    if (replyTo && replyTo.includes('@')) {
      payload.reply_to = replyTo;
    }

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const resendJson = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
      const errMsg = resendJson?.message || 'Resend rejected email delivery.';
      await logIntegrationEvent(collegeId, 'email_resend', eventType, 'FAILED', to, errMsg);
      return { sent: false, configured: true, error: errMsg, viaPlatform };
    }
    await logIntegrationEvent(collegeId, 'email_resend', eventType, 'SUCCESS', to);
    return { sent: true, configured: true, id: resendJson.id, viaPlatform };
  }

  // 8. PER-SCHOOL BRANDED PASSWORD RESET (generates real Supabase recovery link & sends via school's Resend)
  if (action === 'school-password-reset') {
    const email = String(body.email || '').trim().toLowerCase();
    const collegeId = String(body.collegeId || '').trim().toLowerCase();
    const redirectTo = String(body.redirectTo || '').trim();
    if (!email || !email.includes('@') || !collegeId) {
      return json(400, { success: false, error: { code: 'PARAMS_REQUIRED', message: 'Valid email and collegeId are required.' } });
    }

    // Verify user belongs to this school (prevents cross-tenant password reset probing)
    const { data: prof } = await admin
      .from('profiles')
      .select('id, full_name, college_id')
      .ilike('email', email)
      .eq('college_id', collegeId)
      .maybeSingle();

    // Check if school OR HQ Platform Master Resend is configured
    const gw = await getSchoolGateway(collegeId, 'email_resend');
    const hasSchoolResend = Boolean(gw?.is_enabled && String(gw?.secret_key || '').trim());
    const hasPlatformResend = hasSchoolResend ? false : Boolean(await getPlatformResendGateway());
    if (!hasSchoolResend && !hasPlatformResend) {
      return json(200, {
        success: true,
        data: { sentViaSchoolEmail: false, fallbackRequired: true },
      });
    }

    // Always return generic success even if email not found to prevent account enumeration
    if (!prof) {
      return json(200, {
        success: true,
        data: { sentViaSchoolEmail: true, fallbackRequired: false },
      });
    }

    const brand = await getSchoolBranding(collegeId, redirectTo ? new URL(redirectTo).origin : undefined);
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: 'recovery',
      email,
      options: { redirectTo: redirectTo || `${brand.portalUrl}/reset-password` },
    });
    if (linkErr || !linkData?.properties?.action_link) {
      return json(200, {
        success: true,
        data: { sentViaSchoolEmail: false, fallbackRequired: true },
      });
    }

    const rendered = buildSchoolEmail('PASSWORD_RESET', brand, {
      recipientName: prof.full_name || 'Portal User',
      email,
      resetUrl: linkData.properties.action_link,
    });
    const sendRes = await sendViaSchoolResend(collegeId, email, rendered.subject, rendered.html, 'email.password_reset', brand);
    if (!sendRes.sent) {
      return json(200, {
        success: true,
        data: { sentViaSchoolEmail: false, fallbackRequired: true },
      });
    }
    return json(200, {
      success: true,
      data: { sentViaSchoolEmail: true, fallbackRequired: false, emailId: sendRes.id },
    });
  }

  // 9. PER-SCHOOL BRANDED TRANSACTIONAL EMAIL ENGINE (Xiroly-style templates isolated per school)
  if (action === 'send-school-email') {
    const template = String(body.template || '').trim().toUpperCase() as SchoolEmailTemplateType;
    const to = String(body.to || '').trim().toLowerCase();
    const data = (body.data && typeof body.data === 'object' ? body.data : {}) as Record<string, any>;
    const originFallback = String(body.portalOrigin || '').trim() || undefined;

    if (!to || !to.includes('@') || !template) {
      return json(400, { success: false, error: { code: 'PARAMS_REQUIRED', message: 'Valid recipient email and template are required.' } });
    }

    // Public-safe template allowed during applicant submission; all other templates require verified school JWT
    let collegeId = '';
    if (template === 'APPLICATION_RECEIVED') {
      collegeId = String(body.collegeId || '').trim().toLowerCase();
      if (!collegeId) {
        return json(400, { success: false, error: { code: 'COLLEGE_ID_REQUIRED', message: 'collegeId is required.' } });
      }
    } else {
      const actor = await verifySchoolStaffAuth();
      if (!actor) {
        return json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Authenticated school session required.' } });
      }
      collegeId = actor.collegeId;
    }

    const brand = await getSchoolBranding(collegeId, originFallback);
    const rendered = buildSchoolEmail(template, brand, data);
    const sendRes = await sendViaSchoolResend(
      collegeId,
      to,
      rendered.subject,
      rendered.html,
      `email.${template.toLowerCase()}`,
      brand
    );

    // Non-blocking: notify the school's official email when a new admission application is received
    if (template === 'APPLICATION_RECEIVED' && brand.officialEmail && brand.officialEmail.includes('@') && brand.officialEmail.toLowerCase() !== to) {
      try {
        const escHtml = (v: unknown) =>
          String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const applicantName = String(data.recipientName || data.applicantName || 'New Applicant').trim();
        const appNum = String(data.applicationNumber || data.applicationRef || 'Pending').trim();
        const prog = String(data.programme || 'Selected Programme').trim();
        const alertHtml = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6;">
          <h2 style="margin:0 0 12px;color:${escHtml(brand.primaryColor)};">New Admission Application Received</h2>
          <p>A new candidate has submitted an online application to <strong>${escHtml(brand.institutionName)}</strong>.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:14px;margin:16px 0;font-size:13px;">
            <div><strong>Applicant:</strong> ${escHtml(applicantName)}</div>
            <div><strong>Applicant Email:</strong> ${escHtml(to)}</div>
            <div><strong>Application Ref:</strong> ${escHtml(appNum)}</div>
            <div><strong>Programme:</strong> ${escHtml(prog)}</div>
          </div>
          <p style="font-size:12px;color:#64748b;">Sign in to Admissions on ${escHtml(brand.portalUrl)} to review and screen this candidate.</p>
        </div>`;
        await sendViaSchoolResend(
          collegeId,
          brand.officialEmail,
          `New Application: ${applicantName} (${prog})`,
          alertHtml,
          'email.school_application_alert',
          brand
        );
      } catch {
        // Non-blocking school admin alert
      }
    }

    if (!sendRes.configured) {
      return json(200, {
        success: true,
        data: { sent: false, configured: false, message: 'School email gateway (Resend) is not enabled yet.' },
      });
    }
    if (!sendRes.sent) {
      return json(502, {
        success: false,
        error: { code: 'EMAIL_DISPATCH_FAILED', message: sendRes.error || 'Email delivery failed.' },
      });
    }
    return json(200, { success: true, data: { sent: true, configured: true, id: sendRes.id, collegeId } });
  }

  // 10. PUBLIC LANDING PAGE ONBOARDING LEAD CAPTURE (writes directly into HQ onboarding_leads)
  if (action === 'submit-lead') {
    const schoolName = String(body.schoolName || '').trim();
    const contactName = String(body.contactName || '').trim();
    const contactEmail = String(body.contactEmail || '').trim().toLowerCase();
    if (!schoolName || !contactName || !contactEmail || !contactEmail.includes('@')) {
      return json(400, { success: false, error: { code: 'VALIDATION_ERROR', message: 'Institution name, contact name, and valid email are required.' } });
    }
    const { data: lead, error: leadErr } = await admin
      .from('onboarding_leads')
      .insert({
        id: `lead-web-${Date.now()}`,
        school_name: schoolName,
        institution_type: String(body.institutionType || 'HEALTH_COLLEGE').toUpperCase(),
        contact_name: contactName,
        contact_email: contactEmail,
        contact_phone: String(body.contactPhone || '').trim() || null,
        estimated_students: Math.max(50, Number(body.estimatedStudents || 500)),
        stage: 'NEW',
        notes: 'Submitted via OneCampusOS public website',
      })
      .select()
      .single();
    if (leadErr) {
      return json(500, { success: false, error: { code: 'LEAD_SAVE_FAILED', message: leadErr.message } });
    }

    // Non-blocking: alert HQ billing_email of the new onboarding lead
    try {
      const escHtml = (v: unknown) =>
        String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      await sendHQAlertEmail(
        `New School Lead: ${schoolName}`,
        `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6;">
          <h2 style="margin:0 0 12px;color:#6D28D9;">New Institutional Onboarding Lead</h2>
          <p>A prospective institution submitted an inquiry on the OneCampusOS website.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:14px;margin:16px 0;font-size:13px;">
            <div><strong>School:</strong> ${escHtml(schoolName)}</div>
            <div><strong>Contact:</strong> ${escHtml(contactName)}</div>
            <div><strong>Email:</strong> ${escHtml(contactEmail)}</div>
            <div><strong>Phone:</strong> ${escHtml(body.contactPhone || 'Not provided')}</div>
            <div><strong>Estimated Students:</strong> ${escHtml(body.estimatedStudents || 500)}</div>
          </div>
        </div>`
      );
    } catch {
      // Non-blocking HQ alert
    }

    return json(201, { success: true, data: lead });
  }

  // 11. INSTANT SELF-SERVE SCHOOL ONBOARDING (Creates isolated school tenant, 14-day Trial & SADMIN login)
  if (action === 'self-onboard-school') {
    const institutionName = String(body.institutionName || '').trim();
    const rawSlug = String(body.slug || institutionName)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const reservedSlugs = new Set(['hq', 'www', 'api', 'admin', 'app', 'mail', 'auth', 'billing', 'support', 'bethsaida']);
    const institutionType = ['HEALTH_COLLEGE', 'POLYTECHNIC', 'UNIVERSITY', 'SECONDARY_SCHOOL'].includes(
      String(body.institutionType || '').toUpperCase()
    )
      ? String(body.institutionType).toUpperCase()
      : 'HEALTH_COLLEGE';
    const acronym =
      String(body.institutionAcronym || '')
        .trim()
        .toUpperCase()
        .slice(0, 8) ||
      institutionName
        .split(/\s+/)
        .map((w) => w[0] || '')
        .join('')
        .toUpperCase()
        .slice(0, 5) ||
      rawSlug.toUpperCase().slice(0, 4);
    const primaryColor = /^#[0-9a-f]{3,8}$/i.test(String(body.primaryColor || '').trim())
      ? String(body.primaryColor).trim()
      : '#0F7640';
    const sidebarColor = /^#[0-9a-f]{3,8}$/i.test(String(body.sidebarColor || '').trim())
      ? String(body.sidebarColor).trim()
      : '#093322';
    const adminName = String(body.adminName || '').trim();
    const adminEmail = String(body.adminEmail || '').trim().toLowerCase();
    const adminPassword = String(body.adminPassword || '');
    const phone = String(body.contactPhone || '').trim();

    if (!institutionName || !rawSlug || rawSlug.length < 3) {
      return json(400, { success: false, error: { code: 'VALIDATION_ERROR', message: 'Institution name and a subdomain slug (at least 3 characters) are required.' } });
    }
    if (reservedSlugs.has(rawSlug)) {
      return json(400, { success: false, error: { code: 'RESERVED_SLUG', message: `"${rawSlug}" is reserved. Please choose another subdomain.` } });
    }
    if (!adminName || !adminEmail || !adminEmail.includes('@') || adminPassword.length < 8) {
      return json(400, { success: false, error: { code: 'VALIDATION_ERROR', message: 'Admin full name, valid email, and password (minimum 8 characters) are required.' } });
    }

    // Check duplicate slug
    const { data: existingTenant } = await admin
      .from('tenant_settings')
      .select('college_id')
      .eq('college_id', rawSlug)
      .maybeSingle();
    if (existingTenant) {
      return json(409, { success: false, error: { code: 'SLUG_TAKEN', message: `The subdomain "${rawSlug}" is already taken. Please try another.` } });
    }

    const levelsMap: Record<string, string[]> = {
      HEALTH_COLLEGE: ['100 Level', '200 Level', '300 Level', '400 Level'],
      POLYTECHNIC: ['ND 1', 'ND 2', 'HND 1', 'HND 2'],
      UNIVERSITY: ['100 Level', '200 Level', '300 Level', '400 Level', '500 Level'],
      SECONDARY_SCHOOL: ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'],
    };
    const periodsMap: Record<string, string[]> = {
      HEALTH_COLLEGE: ['First Semester', 'Second Semester'],
      POLYTECHNIC: ['First Semester', 'Second Semester'],
      UNIVERSITY: ['First Semester', 'Second Semester'],
      SECONDARY_SCHOOL: ['First Term', 'Second Term', 'Third Term'],
    };
    const defaultPeriod = periodsMap[institutionType]?.[0] || 'First Semester';

    // 1. Create Supabase Auth user for the School Super Admin first so email conflicts fail cleanly
    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      user_metadata: { full_name: adminName, role: 'SADMIN', college_id: rawSlug },
    });
    if (authErr || !createdAuth?.user?.id) {
      return json(400, {
        success: false,
        error: { code: 'AUTH_CREATE_FAILED', message: authErr?.message || 'Could not create administrator account. Email may already be registered.' },
      });
    }
    const authUserId = createdAuth.user.id;

    // 2. Insert colleges & tenant_settings
    await admin.from('colleges').upsert({
      id: rawSlug,
      name: institutionName,
      short_name: acronym,
      domain: `${rawSlug}.onecampusos.useoneid.com`,
      active_session: '2026/2027',
      active_semester: defaultPeriod,
      updated_at: new Date().toISOString(),
    });

    const { error: tenantErr } = await admin.from('tenant_settings').insert({
      id: `tenant-${rawSlug}`,
      college_id: rawSlug,
      institution_name: institutionName,
      institution_acronym: acronym,
      institution_code: acronym,
      institution_type: institutionType,
      subdomain: rawSlug,
      custom_domain: null,
      primary_color: primaryColor,
      sidebar_color: sidebarColor,
      official_email: adminEmail,
      official_phone: phone || 'To be updated in School Settings',
      campus_address: 'Campus address to be updated in School Settings',
      active_session: '2026/2027',
      active_semester: defaultPeriod,
      academic_levels: levelsMap[institutionType] || levelsMap.HEALTH_COLLEGE,
      academic_semesters: periodsMap[institutionType] || periodsMap.HEALTH_COLLEGE,
      session_timeout_mins: 90,
      is_active: true,
      max_students: 500,
      updated_at: new Date().toISOString(),
    });
    if (tenantErr) {
      await admin.auth.admin.deleteUser(authUserId).catch(() => null);
      return json(500, { success: false, error: { code: 'TENANT_CREATE_FAILED', message: tenantErr.message } });
    }

    // 3. Create School Super Admin profile isolated to this school
    await admin.from('profiles').upsert({
      id: authUserId,
      college_id: rawSlug,
      email: adminEmail,
      full_name: adminName,
      role: 'SADMIN',
      status: 'ACTIVE',
    });

    // 4. Create 14-day Trial subscription & converted onboarding lead for HQ visibility
    const { data: starterPlan } = await admin
      .from('saas_plans')
      .select('id, price_kobo, billing_cycle')
      .eq('is_active', true)
      .order('price_kobo', { ascending: true })
      .limit(1)
      .maybeSingle();

    const trialEndsAt = new Date(Date.now() + 14 * 86400000);
    await admin.from('school_subscriptions').upsert({
      id: `sub-${rawSlug}`,
      college_id: rawSlug,
      plan_id: starterPlan?.id || null,
      status: 'TRIAL',
      billing_cycle: starterPlan?.billing_cycle || 'TERMLY',
      amount_kobo: starterPlan?.price_kobo || 15000000,
      current_period_end: trialEndsAt.toISOString(),
      notes: 'Self-serve 14-day trial provisioned via OneCampusOS website',
      updated_at: new Date().toISOString(),
    });

    await admin.from('onboarding_leads').insert({
      id: `lead-self-${Date.now()}`,
      school_name: institutionName,
      institution_type: institutionType,
      contact_name: adminName,
      contact_email: adminEmail,
      contact_phone: phone || null,
      estimated_students: 500,
      stage: 'CONVERTED',
      converted_college_id: rawSlug,
      notes: 'Self-onboarded directly from OneCampusOS landing page',
    });

    // 5. Send automatic branded Welcome Email + HQ Signup Alert via Master Resend (non-blocking)
    try {
      const escHtml = (v: unknown) =>
        String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const platformGw = await getPlatformResendGateway();
      const loginUrl = `https://${rawSlug}.onecampusos.useoneid.com/login`;
      if (platformGw?.apiKey) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${platformGw.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: `OneCampusOS <${platformGw.senderEmail}>`,
            to: [adminEmail],
            subject: `Welcome to OneCampusOS — ${institutionName} Portal Is Live`,
            html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6">
              <h2 style="margin:0 0 12px;color:#6D28D9">Welcome to OneCampusOS</h2>
              <p>Hello <strong>${escHtml(adminName)}</strong>,</p>
              <p>Your school portal for <strong>${escHtml(institutionName)}</strong> is now live with a <strong>14-day free trial</strong> (active through ${trialEndsAt.toISOString().slice(0, 10)}).</p>
              <p style="margin:18px 0"><a href="${loginUrl}" style="display:inline-block;padding:10px 18px;background:#6D28D9;color:#ffffff;text-decoration:none;border-radius:4px;font-weight:700">Open Your School Portal</a></p>
              <p style="font-size:13px;color:#475569"><strong>Portal URL:</strong> ${loginUrl}<br/><strong>Admin Email:</strong> ${escHtml(adminEmail)}</p>
              <p style="font-size:12px;color:#64748b">Sign in to upload your school crest, set your brand colors, add departments, and start accepting applications.</p>
            </div>`,
          }),
        });
      }

      await sendHQAlertEmail(
        `New School Signed Up: ${institutionName} (14-Day Trial)`,
        `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6;">
          <h2 style="margin:0 0 12px;color:#6D28D9;">New Self-Serve School Provisioned</h2>
          <p><strong>${escHtml(institutionName)}</strong> just launched a 14-day trial portal on OneCampusOS.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:14px;margin:16px 0;font-size:13px;">
            <div><strong>Institution:</strong> ${escHtml(institutionName)} (${escHtml(institutionType)})</div>
            <div><strong>Portal URL:</strong> ${loginUrl}</div>
            <div><strong>Admin:</strong> ${escHtml(adminName)} (${escHtml(adminEmail)})</div>
            <div><strong>Trial Ends:</strong> ${trialEndsAt.toISOString().slice(0, 10)}</div>
          </div>
        </div>`
      );
    } catch {
      // Non-blocking: school provisioning succeeds even if email gateway is not yet configured
    }

    return json(201, {
      success: true,
      data: {
        collegeId: rawSlug,
        subdomain: rawSlug,
        institutionName,
        adminEmail,
      },
    });
  }

  // 12. PUBLIC COMMERCIAL PRICING PLANS (live from saas_plans for OneCampusOS marketing website)
  if (action === 'public-plans') {
    const { data: plans, error: planErr } = await admin
      .from('saas_plans')
      .select('id, code, name, description, price_kobo, billing_cycle, max_students, max_staff, custom_domain_allowed, is_custom_pricing, sort_order, features')
      .eq('is_active', true)
      .eq('is_private', false)
      .neq('billing_cycle', 'LIFETIME')
      .order('sort_order', { ascending: true })
      .order('price_kobo', { ascending: true });
    if (planErr) {
      return json(500, { success: false, error: { code: 'PLANS_FETCH_FAILED', message: planErr.message } });
    }
    let assignedPlan: Record<string, unknown> | null = null;
    const reqCollegeId = String(body.collegeId || '').trim().toLowerCase();
    if (reqCollegeId) {
      const { data: subRow } = await admin
        .from('school_subscriptions')
        .select('plan_id')
        .eq('college_id', reqCollegeId)
        .maybeSingle();
      if (subRow?.plan_id) {
        const { data: pRow } = await admin
          .from('saas_plans')
          .select('id, code, name, description, price_kobo, billing_cycle, max_students, max_staff, custom_domain_allowed, is_custom_pricing, is_private, sort_order, features')
          .eq('id', subRow.plan_id)
          .maybeSingle();
        if (pRow) assignedPlan = pRow;
      }
    }
    return json(200, { success: true, data: plans || [], assignedPlan });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SANDBOX DEMO ONLY: 1-Click Reset of college_id = 'demo' (strictly authenticated)
  // Allowed ONLY for the 'demo' Super Admin or a OneCampusOS Platform Owner.
  // ═══════════════════════════════════════════════════════════════════════════
  if (action === 'reset-demo-sandbox') {
    const authHeader = req.headers.get('authorization') || '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) {
      return json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
    }
    const { data: userRes, error: userErr } = await admin.auth.getUser(jwt);
    if (userErr || !userRes?.user?.email) {
      return json(401, { success: false, error: { code: 'INVALID_TOKEN', message: 'Invalid or expired session.' } });
    }
    const callerEmail = userRes.user.email.toLowerCase();
    const [{ data: demoProf }, { data: ownerRow }] = await Promise.all([
      admin
        .from('profiles')
        .select('role, college_id')
        .ilike('email', callerEmail)
        .eq('college_id', 'demo')
        .maybeSingle(),
      admin
        .from('platform_owners')
        .select('id')
        .ilike('email', callerEmail)
        .maybeSingle(),
    ]);
    const isAuthorizedDemoAdmin =
      Boolean(ownerRow) || (demoProf?.college_id === 'demo' && demoProf?.role === 'SADMIN');
    if (!isAuthorizedDemoAdmin) {
      return json(403, {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only the Demo Sandbox Admin or Platform Owner can reset demo data.' },
      });
    }
    const { data: rpcRes, error: rpcErr } = await admin.rpc('reset_demo_sandbox');
    if (rpcErr) {
      return json(500, { success: false, error: { code: 'RESET_FAILED', message: rpcErr.message } });
    }
    return json(200, { success: true, data: rpcRes });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SCHOOL ADMIN USER PROVISIONING & LIFECYCLE (replaces legacy /api/admin/users)
  // Strictly isolated to the caller's own college_id (or platform owner).
  // Supports subAction: LIST | CREATE | UPDATE_STATUS
  // ═══════════════════════════════════════════════════════════════════════════
  if (action === 'manage-school-users') {
    const authHeader = req.headers.get('authorization') || '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) {
      return json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
    }
    const { data: userRes, error: userErr } = await admin.auth.getUser(jwt);
    if (userErr || !userRes?.user?.email) {
      return json(401, { success: false, error: { code: 'INVALID_TOKEN', message: 'Invalid or expired session.' } });
    }
    const callerEmail = userRes.user.email.toLowerCase();
    const [{ data: callerProf }, { data: ownerRow }] = await Promise.all([
      admin.from('profiles').select('role, college_id, status').ilike('email', callerEmail).maybeSingle(),
      admin.from('platform_owners').select('id').ilike('email', callerEmail).maybeSingle(),
    ]);

    const isOwner = Boolean(ownerRow);
    const allowedAdminRoles = new Set(['SADMIN', 'PROVOST', 'PROV', 'REG', 'REGISTRAR', 'ICT', 'ADMOFF', 'BURSAR', 'BUR']);
    if (!isOwner && (!callerProf || callerProf.status === 'SUSPENDED' || callerProf.status === 'EXITED' || !allowedAdminRoles.has(String(callerProf.role || '').toUpperCase()))) {
      return json(403, { success: false, error: { code: 'FORBIDDEN', message: 'Admin privileges required to manage school accounts.' } });
    }

    const targetCollegeId = isOwner
      ? String(body.collegeId || callerProf?.college_id || '').trim().toLowerCase()
      : String(callerProf?.college_id || '').trim().toLowerCase();

    if (!targetCollegeId) {
      return json(400, { success: false, error: { code: 'MISSING_COLLEGE', message: 'Target school collegeId is required.' } });
    }

    const subAction = String(body.subAction || 'LIST').trim().toUpperCase();

    if (subAction === 'LIST') {
      const { data: rows, error: listErr } = await admin
        .from('profiles')
        .select('id, email, full_name, role, department_code, matric_number, phone, status, offboarded_at, offboard_reason, created_at')
        .eq('college_id', targetCollegeId)
        .order('created_at', { ascending: false });
      if (listErr) {
        return json(500, { success: false, error: { code: 'LIST_FAILED', message: listErr.message } });
      }
      return json(200, { success: true, data: rows || [] });
    }

    if (subAction === 'CREATE') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '').trim();
      const fullName = String(body.fullName || '').trim();
      const role = String(body.role || 'STU').trim().toUpperCase();
      const departmentCode = String(body.departmentCode || body.department || '').trim() || null;
      const matricNumber = String(body.matricNumber || '').trim() || null;
      const phone = String(body.phone || '').trim() || null;

      if (!email || !fullName || password.length < 8) {
        return json(400, {
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Full name, email, and an 8+ character password are required.' },
        });
      }

      // Create or update Supabase Auth user so they can sign in immediately
      let authUserId: string | null = null;
      const { data: createdAuth, error: createAuthErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role, college_id: targetCollegeId },
      });

      if (!createAuthErr && createdAuth?.user?.id) {
        authUserId = createdAuth.user.id;
      } else {
        // User may already exist in Auth — look them up and update password + metadata
        const { data: existingProf } = await admin
          .from('profiles')
          .select('auth_user_id, college_id')
          .ilike('email', email)
          .maybeSingle();

        if (existingProf?.college_id && existingProf.college_id !== targetCollegeId) {
          return json(409, {
            success: false,
            error: { code: 'EMAIL_IN_USE', message: 'This email is already registered to another institution.' },
          });
        }

        if (existingProf?.auth_user_id) {
          authUserId = existingProf.auth_user_id;
          await admin.auth.admin.updateUserById(authUserId, {
            password,
            email_confirm: true,
            user_metadata: { full_name: fullName, role, college_id: targetCollegeId },
          });
        } else {
          // Search Auth users list as fallback
          const { data: listAuth } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
          const matchedAuth = (listAuth?.users || []).find((u: any) => String(u.email || '').toLowerCase() === email);
          if (matchedAuth?.id) {
            authUserId = matchedAuth.id;
            await admin.auth.admin.updateUserById(authUserId, {
              password,
              email_confirm: true,
              user_metadata: { full_name: fullName, role, college_id: targetCollegeId },
            });
          } else {
            return json(500, {
              success: false,
              error: { code: 'AUTH_CREATE_FAILED', message: createAuthErr?.message || 'Could not create auth account.' },
            });
          }
        }
      }

      // Upsert public.profiles row strictly bound to targetCollegeId
      const { data: existingByEmail } = await admin
        .from('profiles')
        .select('id')
        .ilike('email', email)
        .eq('college_id', targetCollegeId)
        .maybeSingle();

      const profileId = existingByEmail?.id || `prof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const { data: savedProf, error: profErr } = await admin
        .from('profiles')
        .upsert(
          {
            id: profileId,
            college_id: targetCollegeId,
            email,
            full_name: fullName,
            role,
            department_code: departmentCode,
            matric_number: matricNumber,
            phone,
            auth_user_id: authUserId,
            status: 'ACTIVE',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      if (profErr) {
        return json(500, { success: false, error: { code: 'PROFILE_SAVE_FAILED', message: profErr.message } });
      }
      return json(200, { success: true, data: savedProf });
    }

    if (subAction === 'UPDATE_STATUS') {
      const email = String(body.email || '').trim().toLowerCase();
      const id = String(body.id || '').trim();
      const nextStatus = String(body.status || 'EXITED').trim().toUpperCase();
      const reason = String(body.reason || '').trim() || null;

      let query = admin
        .from('profiles')
        .select('id, email, auth_user_id, college_id')
        .eq('college_id', targetCollegeId);
      if (id) query = query.eq('id', id);
      else if (email) query = query.ilike('email', email);
      else return json(400, { success: false, error: { code: 'MISSING_TARGET', message: 'User id or email is required.' } });

      const { data: targetProf } = await query.maybeSingle();
      if (!targetProf) {
        return json(404, { success: false, error: { code: 'NOT_FOUND', message: 'User not found in this school.' } });
      }

      const { error: updErr } = await admin
        .from('profiles')
        .update({
          status: nextStatus,
          offboarded_at: nextStatus === 'ACTIVE' ? null : new Date().toISOString(),
          offboard_reason: nextStatus === 'ACTIVE' ? null : reason,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetProf.id)
        .eq('college_id', targetCollegeId);

      if (updErr) {
        return json(500, { success: false, error: { code: 'UPDATE_FAILED', message: updErr.message } });
      }

      if (targetProf.auth_user_id) {
        await admin.auth.admin.updateUserById(targetProf.auth_user_id, {
          ban_duration: nextStatus === 'ACTIVE' ? 'none' : '876000h',
        }).catch(() => {});
      }

      return json(200, { success: true, data: { id: targetProf.id, status: nextStatus } });
    }

    if (subAction === 'UPDATE_ROLE') {
      const id = String(body.id || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const nextRole = String(body.role || '').trim().toUpperCase();
      const departmentCode = body.departmentCode !== undefined ? (String(body.departmentCode || '').trim() || null) : undefined;
      const reason = String(body.reason || '').trim() || 'Role promotion / reassignment';

      if (!nextRole) {
        return json(400, { success: false, error: { code: 'MISSING_ROLE', message: 'Target role is required.' } });
      }

      let query = admin
        .from('profiles')
        .select('id, email, full_name, role, department_code, auth_user_id, college_id')
        .eq('college_id', targetCollegeId);
      if (id) query = query.eq('id', id);
      else if (email) query = query.ilike('email', email);
      else return json(400, { success: false, error: { code: 'MISSING_TARGET', message: 'User id or email is required.' } });

      const { data: targetProf } = await query.maybeSingle();
      if (!targetProf) {
        return json(404, { success: false, error: { code: 'NOT_FOUND', message: 'User not found in this school.' } });
      }

      const updateFields: Record<string, any> = {
        role: nextRole,
        updated_at: new Date().toISOString(),
      };
      if (departmentCode !== undefined) {
        updateFields.department_code = departmentCode;
      }

      const { error: updErr } = await admin
        .from('profiles')
        .update(updateFields)
        .eq('id', targetProf.id)
        .eq('college_id', targetCollegeId);

      if (updErr) {
        return json(500, { success: false, error: { code: 'ROLE_UPDATE_FAILED', message: updErr.message } });
      }

      if (targetProf.auth_user_id) {
        await admin.auth.admin.updateUserById(targetProf.auth_user_id, {
          user_metadata: {
            full_name: targetProf.full_name,
            role: nextRole,
            college_id: targetCollegeId,
          },
        }).catch(() => {});
      }

      await admin.from('audit_logs').insert({
        id: `aud-role-${targetCollegeId}-${Date.now()}`,
        college_id: targetCollegeId,
        actor_id: callerEmail,
        actor_role: String(callerProf?.role || 'SADMIN'),
        action: 'USER_ROLE_CHANGED',
        entity_type: 'USER_PROFILE',
        entity_id: targetProf.email,
        before_snapshot: { role: targetProf.role, department_code: targetProf.department_code },
        after_snapshot: { role: nextRole, department_code: departmentCode ?? targetProf.department_code, reason },
        timestamp: new Date().toISOString(),
      });

      return json(200, {
        success: true,
        data: {
          id: targetProf.id,
          previousRole: targetProf.role,
          role: nextRole,
          department_code: departmentCode ?? targetProf.department_code,
        },
      });
    }

    return json(400, { success: false, error: { code: 'INVALID_SUBACTION', message: 'Supported subActions: LIST, CREATE, UPDATE_STATUS, UPDATE_ROLE.' } });
  }

  return json(400, { success: false, error: { code: 'UNKNOWN_ACTION', message: 'Supported actions: paystack-verify, paystack-webhook, useoneid-lookup, useoneid-webhook, dispatch-email, dispatch-sms, saas-invoice-verify, school-password-reset, send-school-email, submit-lead, self-onboard-school, public-plans.' } });
});

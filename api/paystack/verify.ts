interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: any;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: any) => void;
}

declare const process: { env: Record<string, string | undefined> };

async function resolveSchoolPaystackSecret(collegeId: string): Promise<string> {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (supabaseUrl && serviceRoleKey && collegeId) {
    try {
      const url = `${supabaseUrl}/rest/v1/integration_settings?college_id=eq.${encodeURIComponent(
        collegeId
      )}&gateway_type=eq.payment_paystack&select=secret_key,is_enabled&limit=1`;
      const res = await fetch(url, {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      });
      if (res.ok) {
        const rows = await res.json();
        const row = Array.isArray(rows) ? rows[0] : null;
        if (row?.secret_key && String(row.secret_key).trim()) {
          return String(row.secret_key).trim();
        }
      }
    } catch {
      // Fallback below strictly for flagship tenant only
    }
  }
  return collegeId === 'bethsaida' ? String(process.env.PAYSTACK_SECRET_KEY || '').trim() : '';
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST' } });
  }

  let body: Record<string, any> = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  } catch {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
    });
  }

  const reference = String(body.reference || '').trim();
  const collegeId = String(body.collegeId || '').trim().toLowerCase();
  const expectedAmountKobo = Number(body.expectedAmountKobo || 0);

  if (!reference || !collegeId) {
    return res.status(400).json({
      success: false,
      error: { code: 'PARAMS_REQUIRED', message: 'Payment reference and collegeId are required.' },
    });
  }

  const secretKey = await resolveSchoolPaystackSecret(collegeId);
  if (!secretKey) {
    return res.status(503).json({
      success: false,
      error: {
        code: 'PAYSTACK_SECRET_MISSING',
        message: `Paystack secret key is not configured for ${collegeId}. Configure it in Admin -> Integrations.`,
      },
    });
  }

  try {
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: 'application/json',
      },
    });

    const json = await verifyRes.json();
    if (!verifyRes.ok || !json?.status || json?.data?.status !== 'success') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'PAYSTACK_VERIFY_FAILED',
          message: json?.message || 'Transaction could not be verified as paid with Paystack.',
        },
      });
    }

    const paidAmountKobo = Number(json.data.amount || 0);
    if (expectedAmountKobo > 0 && paidAmountKobo < expectedAmountKobo) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'AMOUNT_MISMATCH',
          message: `Verified amount (${paidAmountKobo} kobo) is less than expected (${expectedAmountKobo} kobo).`,
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        verified: true,
        collegeId,
        reference: json.data.reference,
        status: json.data.status,
        amountKobo: paidAmountKobo,
        currency: json.data.currency || 'NGN',
        channel: json.data.channel || 'card',
        paidAt: json.data.paid_at || new Date().toISOString(),
        customerEmail: json.data.customer?.email || '',
        authorizationCode: json.data.authorization?.authorization_code || null,
      },
    });
  } catch {
    return res.status(502).json({
      success: false,
      error: {
        code: 'PAYSTACK_UNREACHABLE',
        message: 'Could not reach Paystack verification API.',
      },
    });
  }
}

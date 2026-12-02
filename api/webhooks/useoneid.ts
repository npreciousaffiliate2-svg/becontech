export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-useoneid-signature, x-webhook-signature');
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST' } });
  }

  const school = String(req.query?.school || 'bethsaida').trim().toLowerCase();
  const target = `https://fkurdkmokuvifgzrdlvm.supabase.co/functions/v1/tenant-integrations?action=useoneid-webhook&school=${encodeURIComponent(school)}`;
  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (req.headers?.['x-useoneid-signature']) headers['x-useoneid-signature'] = String(req.headers['x-useoneid-signature']);
  if (req.headers?.['x-webhook-signature']) headers['x-webhook-signature'] = String(req.headers['x-webhook-signature']);

  try {
    const upstream = await fetch(target, { method: 'POST', headers, body: rawBody });
    const text = await upstream.text();
    res.status(upstream.status);
    try {
      return res.json(JSON.parse(text));
    } catch {
      return res.send(text);
    }
  } catch (err: any) {
    return res.status(502).json({ success: false, error: { code: 'PROXY_FAILED', message: err?.message || 'Upstream failed' } });
  }
}

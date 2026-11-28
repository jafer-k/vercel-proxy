import { getAccounts, tokenForAccount } from './_accounts.js';

// ---- Paginate through all pages ----
async function fetchAllPages(baseUrl, token, maxPages = 20) {
  const all = [];
  let url = baseUrl;
  let page = 0;
  while (url && page < maxPages) {
    page++;
    const r = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
    });
    if (!r.ok) {
      const body = await r.text();
      throw new Error(`Vercel API ${r.status}: ${body.slice(0, 200)}`);
    }
    const json = await r.json();
    const list = Array.isArray(json.deployments) ? json.deployments : [];
    all.push(...list);
    const next = json.pagination && json.pagination.next;
    if (!next || !list.length) break;
    // Build next URL — Vercel uses `until` cursor
    const nextUrl = new URL(vercelUrl);
    nextUrl.searchParams.set('until', String(next));
    url = nextUrl.toString();
  }
  return all;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Api-Key, X-Account');
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // ---- 1. API key gate ----
  const expectedKey = process.env.API_KEY;
  if (!expectedKey) {
    return res.status(500).json({ error: 'Server misconfigured: API_KEY is not set' });
  }

  const clientKey =
    req.headers['x-api-key'] ||
    (req.headers['authorization'] && req.headers['authorization'].startsWith('ApiKey ')
      ? req.headers['authorization'].slice(7)
      : '') ||
    '';

  if (clientKey !== expectedKey) {
    return res.status(401).json({ error: 'Unauthorized: invalid API key' });
  }

  // ---- 2. Selected account from X-Account ----
  const account = String(req.headers['x-account'] || '').trim();
  if (!account) {
    return res.status(400).json({ error: 'Missing X-Account header' });
  }

  const allowed = getAccounts();
  if (!allowed.includes(account)) {
    return res.status(404).json({ error: 'account not found' });
  }

  // ---- 3. Resolve token for that account ----
  const { envName, token } = tokenForAccount(account);
  if (!token) {
    return res.status(500).json({
      error: `Server misconfigured: ${envName} is not set`
    });
  }

  // ---- 4. Forward whitelisted params ----
  const allowedParams = [
    'app', 'from', 'limit', 'projectId', 'projectIds', 'target', 'to',
    'users', 'since', 'until', 'state', 'rollbackCandidate', 'branch',
    'sha', 'teamId', 'slug'
  ];

  const params = new URLSearchParams();
  for (const key of allowedParams) {
    const value = req.query[key];
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      value.forEach((v) => params.append(key, v));
    } else {
      params.append(key, value);
    }
  }

  const queryString = params.toString();
  const vercelUrl = `https://api.vercel.com/v7/deployments${queryString ? `?${queryString}` : ''}`;

  try {
    const upstream = await fetch(vercelUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    const data = await upstream.json();

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(upstream.status).json(data);
  } catch (err) {
    console.error('Proxy error:', err);
    return res.status(500).json({
      error: 'Failed to fetch deployments',
      detail: err.message
    });
  }
}

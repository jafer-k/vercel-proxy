import { getAccounts, tokenForAccount } from './_accounts.js';

// ---- Paginate through all pages of /v10/projects ----
// The parameter is the first-page URL (including any whitelisted query params).
// Vercel returns a `pagination.next` cursor; the next page is fetched by
// setting `from=<next>` on a copy of the same URL.
async function fetchAllProjects(vercelUrl, token, maxPages = 20) {
  const all = [];
  const seenCursors = new Set();
  let url = vercelUrl;
  let page = 0;

  while (url && page < maxPages) {
    page++;
    const r = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    if (!r.ok) {
      const body = await r.text();
      throw new Error(`Vercel API ${r.status}: ${body.slice(0, 200)}`);
    }
    const json = await r.json();
    const list = Array.isArray(json.projects) ? json.projects : [];
    all.push(...list);

    const next = json.pagination && json.pagination.next;
    if (!next || !list.length) break;
    if (seenCursors.has(next)) break;   // cursor didn't advance — stop
    seenCursors.add(next);

    // Projects uses `from` as the cursor (not `until`).
    const nextUrl = new URL(vercelUrl);
    nextUrl.searchParams.set('from', String(next));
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

  // ---- 2. Selected account ----
  const account = String(req.headers['x-account'] || '').trim();
  if (!account) {
    return res.status(400).json({ error: 'Missing X-Account header' });
  }

  const allowedAccounts = getAccounts();
  if (!allowedAccounts.includes(account)) {
    return res.status(404).json({ error: 'account not found' });
  }

  // ---- 3. Token for that account ----
  const { envName, token } = tokenForAccount(account);
  if (!token) {
    return res.status(500).json({ error: `Server misconfigured: ${envName} is not set` });
  }

  // ---- 4. Build base URL from whitelisted params ----
  const allowedParams = [
    'from', 'gitForkProtection', 'limit', 'search', 'repo', 'repoId',
    'repoUrl', 'excludeRepos', 'edgeConfigId', 'edgeConfigTokenId',
    'deprecated', 'elasticConcurrencyEnabled', 'staticIpsEnabled',
    'buildMachineTypes', 'teamId', 'slug'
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
  const vercelUrl = `https://api.vercel.com/v10/projects${queryString ? `?${queryString}` : ''}`;

  // ---- 5. Fetch all pages, then return combined list ----
  try {
    const projects = await fetchAllProjects(vercelUrl, token);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      projects,
      pagination: { total: projects.length }
    });
  } catch (err) {
    console.error('Proxy error:', err);
    return res.status(500).json({
      error: 'Failed to fetch projects',
      detail: err.message
    });
  }
}

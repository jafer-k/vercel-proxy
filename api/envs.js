import { getAccounts, tokenForAccount } from './_accounts.js';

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

  const account = String(req.headers['x-account'] || '').trim();
  if (!account) {
    return res.status(400).json({ error: 'Missing X-Account header' });
  }

  const allowedAccounts = getAccounts();
  if (!allowedAccounts.includes(account)) {
    return res.status(404).json({ error: 'account not found' });
  }

  const { envName, token } = tokenForAccount(account);
  if (!token) {
    return res.status(500).json({ error: `Server misconfigured: ${envName} is not set` });
  }

  // projectId is required — it moves to the path
  const projectId = String(req.query.projectId || '').trim();
  if (!projectId) {
    return res.status(400).json({ error: 'projectId is required' });
  }

  const allowedParams = [
    'search', 'ids', 'exclude_ids',
    'exclude_projectId', 'teamId', 'slug'
  ];

  const params = new URLSearchParams();

  // Decryption is ON by default. Explicit opt-out: ?decrypt=false or ?decrypt=0
  const decryptParam = String(req.query.decrypt ?? '').trim().toLowerCase();
  const decrypt = !['false', '0'].includes(decryptParam);
  if (decrypt) {
    params.append('decrypt', 'true');
  }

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
  // v10 is the current endpoint; v9 also supports decrypt if you must pin it.
  const vercelUrl = `https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/env${queryString ? `?${queryString}` : ''}`;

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
      error: 'Failed to fetch environment variables',
      detail: err.message
    });
  }
}

export default async function handler(req, res) {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Token comes from the client via Authorization header or ?token= query param
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7)
    : (req.query.token || process.env.VERCEL_TOKEN);

  if (!token) {
    return res.status(401).json({
      error: 'Missing Vercel access token. Provide it via Authorization header or VERCEL_TOKEN env var.'
    });
  }

  // Whitelist of query params forwarded to Vercel API
  const allowed = [
    'app', 'from', 'limit', 'projectId', 'projectIds', 'target', 'to',
    'users', 'since', 'until', 'state', 'rollbackCandidate', 'branch',
    'sha', 'teamId', 'slug'
  ];

  const params = new URLSearchParams();
  for (const key of allowed) {
    const value = req.query[key];
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      // repeat array items (e.g. projectIds=a&projectIds=b)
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

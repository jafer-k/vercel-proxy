import { getAccounts } from './_accounts.js';

export default async function handler(req, res) {
  // ---- CORS first: every response carries these, including errors ----
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Api-Key, X-Account');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(200).end();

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

  try {
    return res.status(200).json({ accounts: getAccounts() });
  } catch (err) {
    console.error('accounts error:', err);
    return res.status(500).json({ error: 'Failed to list accounts' });
  }
}

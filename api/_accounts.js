// Shared helpers used by both endpoints.

export function getAccounts() {
  const raw = process.env.MY_ACCOUNTS;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch (err) {
    console.error('MY_ACCOUNTS is not valid JSON:', err.message);
    return [];
  }
}

// Derive the env var name from an account name.
//   kulex711      -> TOKEN_KULEX711
//   jaferfikadu88 -> TOKEN_JAFERFIKADU88
//   some.user-1   -> TOKEN_SOME_USER_1
export function envVarForAccount(account) {
  const safe = String(account)
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_');
  return `TOKEN_${safe}`;
}

// Resolve token for a given account. Returns null if not configured.
export function tokenForAccount(account) {
  const envName = envVarForAccount(account);
  const token = process.env[envName];
  return token ? { envName, token } : { envName, token: null };
}

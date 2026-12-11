// extractProjects.js — browser ESM. No Node dependencies.

/* ============================================================
 * 1. PURE HELPERS
 * ============================================================ */

/** Pick only the given keys from an object, skipping missing ones. */
function pick(obj, keys) {
  const out = {};
  for (const k of keys) {
    if (obj != null && Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k];
  }
  return out;
}

/** env[] -> [{ key, id }] */
function normalizeEnv(env) {
  if (!Array.isArray(env)) return [];
  const out = [];
  for (const e of env) {
    if (e && typeof e === 'object') {
      out.push({ key: e.key ?? null, id: e.id ?? null });
    }
  }
  return out;
}

/** Return the first alias, accepting either an array (raw) or a string (nested). */
function firstAlias(a) {
  if (Array.isArray(a)) return a[0] ?? null;
  return a ?? null;
}

/** link -> { org, type, repo, repoOwnerId, repoId } | null */
function normalizeLink(link) {
  if (!link || typeof link !== 'object') return null;
  return pick(link, ['org', 'type', 'repo', 'repoOwnerId', 'repoId']);
}

/** targets.production -> { production: { alias, name, creator } } | null */
function normalizeTargets(targets) {
  const prod = targets?.production;
  if (!prod || typeof prod !== 'object') return null;
  return {
    production: {
      alias: firstAlias(prod.alias), // ← was: Array.isArray(...) ? ... : null
      name: prod.name ?? null,
      creator: {
        uid: prod.creator?.uid ?? null,
        username: prod.creator?.username ?? null,
        email: prod.creator?.email ?? null,
      },
    },
  };
}

/** Transform a single project record into the nested shape. */

function transformProject(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    projectId: p.id ?? null,
    name: p.name ?? null,
    createdAt: p.createdAt ?? null,
    updatedAt: p.updatedAt ?? null,
    env: normalizeEnv(p.env),
    hasDeployments: Boolean(p.hasDeployments),
    link: normalizeLink(p.link),
    targets: normalizeTargets(p.targets),
  };
}

/* ============================================================
 * 2. NESTED PIPELINE
 * ============================================================ */

/**
 * Transform an already-parsed root.
 * Accepts { projects: [...] } or a bare array.
 * @param {unknown} root
 * @returns {Array<object>}
 */
export function extractProjects(root) {
  const list = Array.isArray(root) ? root : root?.projects;
  if (!Array.isArray(list)) {
    throw new TypeError('Expected { projects: [] } (or an array of projects)');
  }
  const out = [];
  for (const p of list) {
    const t = transformProject(p);
    if (t) out.push(t);
  }
  return out;
}

/**
 * Transform a raw JSON string.
 * @param {string} text
 */
export function extractProjectsFromText(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new SyntaxError(`Invalid JSON: ${e.message}`);
  }
  return extractProjects(parsed);
}

/* ============================================================
 * 3. I/O ADAPTERS (browser)
 * ============================================================ */

/**
 * Fetch from same path / any URL returning { projects: [] }.
 * @param {string} url
 * @param {RequestInit} [init] — e.g. { headers: { Authorization: '...' } }
 */
export async function extractProjectsFromUrl(url, init = {}) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`Fetch ${url} failed: ${res.status} ${res.statusText}`);
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ?
    await res.json() :
    await res.text().then(JSON.parse);
  return extractProjects(data);
}

/**
 * From an <input type="file"> File object.
 * @param {File} file
 */
export async function extractProjectsFromFile(file) {
  const text = await file.text();
  return extractProjectsFromText(text);
}

/**
 * From a Blob / File / DataTransfer (drag-drop helper).
 * @param {File|Blob|DataTransfer} input
 */
export async function extractProjectsFromAny(input) {
  if (input instanceof DataTransfer) {
    const file = input.files?.[0];
    if (!file) throw new Error('No file in DataTransfer');
    return extractProjectsFromFile(file);
  }
  if (input instanceof Blob) return extractProjectsFromText(await input.text());
  throw new TypeError('Unsupported input for extractProjectsFromAny');
}

/* ============================================================
 * 4. FLAT / SQLITE-READY PIPELINE
 * ============================================================ */

/**
 * Flatten one nested project into a single-level row.
 *
 * Column order is grouped logically:
 *   [project]  projectId, createdAt, updatedAt, hasDeployments, alias, name
 *   [user]     uid, username, email
 *   [repo]     org, type, repo, repoOwnerId, repoId
 *   [env]      env  (array of { key, id })
 *
 * @param {unknown} p
 * @returns {object|null}
 */
export function flattenProject(p) {
  if (!p || typeof p !== 'object') return null;
  const prod = p.targets?.production;
  return {
    // ---- project ----
    projectId: p.projectId ?? p.id ?? null, // ← tolerant: nested OR raw
    createdAt: p.createdAt ?? null,
    updatedAt: p.updatedAt ?? null,
    hasDeployments: Boolean(p.hasDeployments),
    alias: firstAlias(prod?.alias),
    name: p.name ?? null,
    
    // ---- user (creator) ----
    uid: prod?.creator?.uid ?? null,
    username: prod?.creator?.username ?? null,
    email: prod?.creator?.email ?? null,
    
    // ---- repo (link) ----
    org: p.link?.org ?? null,
    type: p.link?.type ?? null,
    repo: p.link?.repo ?? null,
    repoOwnerId: p.link?.repoOwnerId ?? null,
    repoId: p.link?.repoId ?? null,
    
    // ---- env ----
    env: normalizeEnv(p.env),
  };
}

/**
 * Flatten an already-parsed root ({ projects: [] } or bare array).
 * @param {unknown} root
 * @returns {Array<object>}
 */
export function flattenProjects(root) {
  const list = Array.isArray(root) ? root : root?.projects;
  if (!Array.isArray(list)) {
    throw new TypeError('Expected { projects: [] } (or an array of projects)');
  }
  const out = [];
  for (const p of list) {
    const f = flattenProject(p);
    if (f) out.push(f);
  }
  return out;
}

/** Alias for symmetry with extractProjects. */
export const extractProjectsFlattened = flattenProjects;

/**
 * One flat row -> SQLite-bindable row.
 * JSON-stringifies `env`, leaves everything else as-is.
 */
export function toSqliteRow(flat) {
  if (!flat || typeof flat !== 'object') return null;
  return { ...flat, env: JSON.stringify(flat.env ?? []) };
}

/** Map an array of flat rows through toSqliteRow. */
export function toSqliteRows(flats) {
  return (flats || []).map(toSqliteRow).filter(Boolean);
}

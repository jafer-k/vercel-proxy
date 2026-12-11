import {
  $, esc, setStatus, renderError, bootstrapApp, initJsonModal, runSubmit
} from './shared.js';

const form       = $('#controls');
const resultsEl  = $('#results');
const dot        = $('#dot');
const statusText = $('#statusText');
const countEl    = $('#count');
const submitBtn  = $('#submitBtn');
const submitLabel= $('#submitLabel');
const accountEl  = $('#account');
const apiKeyEl   = $('#apiKey');
const jsonBtn    = $('#jsonBtn');
const projectEl  = $('#projectId');
const decryptEl  = $('#decrypt');

const modal = initJsonModal({
  modalEl:  $('#jsonModal'),
  viewerEl: $('#jsonViewer'),
  copyBtn:  $('#jsonCopyBtn'),
  closeBtn: $('#jsonModalClose'),
  titleEl:  $('#jsonModalTitle')
});

let lastData    = null;
let currentVars = [];
let revealed    = new Set();   // set of env keys currently revealed

/* ---------- project picker ---------- */
async function loadProjects(apiKey, account) {
  if (!apiKey || !account) {
    projectEl.disabled = true;
    projectEl.innerHTML = '<option value="">Load accounts first</option>';
    return;
  }
  projectEl.disabled = true;
  projectEl.innerHTML = '<option value="">Loading…</option>';
  try {
    const res = await fetch('/api/projects', {
      headers: { 'X-Api-Key': apiKey, 'X-Account': account }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const list = Array.isArray(data.projects) ? data.projects : [];
    if (!list.length) {
      projectEl.innerHTML = '<option value="">No projects</option>';
      return;
    }
    projectEl.innerHTML =
      '<option value="">Select project…</option>' +
      list.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    projectEl.disabled = false;
  } catch (err) {
    console.error(err);
    projectEl.innerHTML = '<option value="">Failed to load projects</option>';
  }
}

bootstrapApp({
  apiKeyEl, accountEl, dot, statusText,
  onAccountsLoaded(account) {
    if (account) loadProjects(apiKeyEl.value.trim(), account);
  }
});

accountEl.addEventListener('change', () => {
  const k = apiKeyEl.value.trim();
  const a = accountEl.value.trim();
  if (k && a) loadProjects(k, a);
});

/* ---------- helpers ---------- */
function classifyVar(v) {
  const type = String(v.type || '').toLowerCase();
  if (type === 'system' || type === 'plain') return 'plain';
  if (
    type === 'encrypted' || type === 'secret' || type === 'sensitive' ||
    v.sensitive === true
  ) return 'secret';
  return 'secret';
}

function hasValue(v) {
  return typeof v.value === 'string' && v.value.length > 0;
}

/* ---------- rendering ---------- */
function renderEnvCard(v) {
  const isSecret    = classifyVar(v) === 'secret';
  const isSensitive = v.sensitive === true || String(v.type || '').toLowerCase() === 'sensitive';
  const valueKnown  = typeof v.value === 'string' && v.value.length > 0;
  const isRevealed  = revealed.has(v.key);

  let valueHtml;
  let actions = '';

  if (!valueKnown) {
    if (isSensitive) {
      // Vercel NEVER decrypts sensitive vars via API — decrypt=true is silently ignored.
      valueHtml = `<span class="env-value-empty" title="sensitive variables cannot be decrypted via the API">
        •••••••• <em>sensitive · not retrievable</em></span>`;
    } else if (isSecret) {
      // Encrypted but not sensitive — decrypt=true failed for some other reason.
      valueHtml = `<span class="env-value-empty" title="decrypt=true was requested but Vercel returned no value">
        •••••••• <em>not decrypted</em></span>`;
    } else {
      valueHtml = `<span class="env-value-empty">— <em>empty</em></span>`;
    }
  } else if (isSecret && !isRevealed) {
    valueHtml = `<span class="env-value-mask">••••••••</span>`;
    actions += `<button type="button" class="mini ghost" data-act="reveal" data-key="${esc(v.key)}">Reveal</button>`;
  } else {
    valueHtml = `<code class="env-value-code">${esc(v.value)}</code>`;
    if (isSecret) {
      actions += `<button type="button" class="mini ghost" data-act="hide" data-key="${esc(v.key)}">Hide</button>`;
    }
  }
  if (valueKnown) {
    actions += `<button type="button" class="mini ghost" data-act="copy" data-key="${esc(v.key)}" title="Copy value">Copy</button>`;
  }

  return `
    <article class="card${isSecret ? ' is-secret' : ''}" data-key="${esc(v.key)}">
      <div class="card-top">
        <span class="env-key" title="${esc(v.key)}">${esc(v.key || 'unnamed')}</span>
        ${v.type ? `<span class="env-type">${esc(v.type)}</span>` : ''}
        ${isSensitive ? `<span class="env-flag" title="Sensitive — cannot be decrypted">S</span>` : ''}
      </div>
      ${Array.isArray(v.target) && v.target.length
        ? `<div class="env-targets">${v.target.map((t) => `<span class="env-target">${esc(t)}</span>`).join('')}</div>`
        : ''}
      <div class="env-value">${valueHtml}</div>
      ${actions ? `<div class="card-foot">${actions}</div>` : ''}
    </article>
  `;
}

function renderList() {
  if (!currentVars.length) {
    resultsEl.innerHTML = '<div class="empty">No environment variables found.</div>';
    return;
  }
  resultsEl.innerHTML = currentVars.map(renderEnvCard).join('');
}

/* ---------- delegated card actions ---------- */
resultsEl.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const key = btn.dataset.key;
  const v = currentVars.find((x) => x.key === key);
  if (!v) return;

  if (act === 'reveal') {
    revealed.add(key);
    renderList();
    return;
  }
  if (act === 'hide') {
    revealed.delete(key);
    renderList();
    return;
  }
  if (act === 'copy') {
    if (!hasValue(v)) return;
    try {
      await navigator.clipboard.writeText(v.value);
      const orig = btn.textContent;
      btn.textContent = 'Copied!';
      btn.disabled = true;
      setTimeout(() => { btn.textContent = orig; btn.disabled = false; }, 1000);
    } catch (err) {
      console.error('Copy failed:', err);
      btn.textContent = 'Failed';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1000);
    }
  }
});

/* ---------- form submit ---------- */
form.addEventListener('submit', (e) => {
  runSubmit(e, {
    form, submitBtn, submitLabel, dot, statusText,
    endpoint: (params) => `/api/envs?${params}`,
    loadingText: decryptEl?.checked
      ? 'Fetching & decrypting env vars…'
      : 'Fetching env vars…',
    submitLabelIdle: 'Fetch',

    // Override default param builder so we ALWAYS send decrypt explicitly.
    // Proxy defaults to decrypt=true when the param is missing — we must
    // send decrypt=false to actually get masked values.
    buildParams: (fd) => {
      const params = new URLSearchParams();
      for (const [k, val] of fd.entries()) {
        if (k === 'apiKey' || k === 'account' || k === 'decrypt') continue;
        const s = (val ?? '').toString().trim();
        if (s) params.set(k, s);
      }
      params.set('decrypt', decryptEl?.checked ? 'true' : 'false');
      return params.toString();
    },

    onRender(data, account) {
      lastData = data;
      if (jsonBtn) jsonBtn.disabled = false;
      modal.open(data, `Response · ${account}`);

      currentVars = Array.isArray(data.envs) ? data.envs : [];
      revealed = new Set();   // collapse all on fresh load

      const decryptMode = !!decryptEl?.checked;
      const secretCount = currentVars.filter((v) => classifyVar(v) === 'secret').length;

      countEl.textContent = `${currentVars.length} var${currentVars.length === 1 ? '' : 's'}`;
      renderList();

      const suffix = secretCount
        ? ` · ${secretCount} secret${secretCount === 1 ? '' : 's'}${decryptMode ? ' (decrypted)' : ' (masked)'}`
        : '';
      setStatus('ok',
        `Fetched ${currentVars.length} variable${currentVars.length === 1 ? '' : 's'}${suffix}`,
        { dot, statusText });
    },

    onError(err) {
      currentVars = [];
      revealed = new Set();
      renderError(err.message || 'Unknown error', {
        resultsEl, countEl, countLabel: '0 vars', jsonBtn
      });
      setStatus('err', 'Request failed', { dot, statusText });
    }
  });
});

if (jsonBtn) {
  jsonBtn.addEventListener('click', () => {
    if (lastData) modal.open(lastData);
  });
}

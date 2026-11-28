import {
  $, esc, setStatus, renderError, bootstrapApp, initJsonModal, runSubmit
} from './shared.js';

const form = $('#controls');
const resultsEl = $('#results');
const dot = $('#dot');
const statusText = $('#statusText');
const countEl = $('#count');
const submitBtn = $('#submitBtn');
const submitLabel = $('#submitLabel');
const accountEl = $('#account');
const apiKeyEl = $('#apiKey');
const jsonBtn = $('#jsonBtn');
const projectEl = $('#projectId');

const modal = initJsonModal({
  modalEl: $('#jsonModal'),
  viewerEl: $('#jsonViewer'),
  copyBtn: $('#jsonCopyBtn'),
  closeBtn: $('#jsonModalClose'),
  titleEl: $('#jsonModalTitle')
});

let lastData = null;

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

// Re-load projects when the user manually changes the account
accountEl.addEventListener('change', () => {
  const k = apiKeyEl.value.trim();
  const a = accountEl.value.trim();
  if (k && a) loadProjects(k, a);
});

function renderEnvCardOLD(v) {
  const masked = v.type === 'encrypted' || v.type === 'secret' || v.type === 'sensitive';
  return `
    <article class="card">
      <div class="card-top">
        <span class="env-key" title="${esc(v.key)}">${esc(v.key || 'unnamed')}</span>
        ${v.type ? `<span class="env-type">${esc(v.type)}</span>` : ''}
      </div>
      ${Array.isArray(v.target) && v.target.length
        ? `<div class="env-targets">${v.target.map((t) => `<span class="env-target">${esc(t)}</span>`).join('')}</div>`
        : ''}
      <div class="env-value ${masked ? 'masked' : ''}">
        ${masked ? '••••••••' : esc(v.value || '—')}
      </div>
    </article>
  `;
}

function renderEnvCard(v) {
  const isEmpty = !v.value || v.value === '';
  const isSensitive = v.type === 'sensitive';
  const isDecrypted = !isEmpty && (v.type === 'encrypted' || v.type === 'plain');

  let display;
  if (isSensitive) {
    display = '<span class="env-value masked">•••••••• (sensitive)</span>';
  } else if (isEmpty) {
    display = '<span class="env-value masked">(empty)</span>';
  } else {
    display = `<span class="env-value">${esc(v.value)}</span>`;
  }

  return `
    <article class="card">
      <div class="card-top">
        <span class="env-key" title="${esc(v.key)}">${esc(v.key || 'unnamed')}</span>
        ${v.type ? `<span class="env-type ${esc(v.type)}">${esc(v.type)}</span>` : ''}
      </div>
      ${Array.isArray(v.target) && v.target.length
        ? `<div class="env-targets">${v.target.map((t) => `<span class="env-target">${esc(t)}</span>`).join('')}</div>`
        : ''}
      <div class="env-value">${display}</div>
      ${v.lastEditedByDisplayName ? `<div class="env-meta">✎ ${esc(v.lastEditedByDisplayName)} · ${v.updatedAt ? esc(new Date(v.updatedAt).toLocaleDateString()) : '—'}</div>` : ''}
    </article>
  `;
}
form.addEventListener('submit', (e) => {
  runSubmit(e, {
    form, submitBtn, submitLabel, dot, statusText,
    endpoint: (params) => `/api/env?${params}`,
    loadingText: 'Fetching env vars…',
    submitLabelIdle: 'Fetch',
    onRender(data, account) {
      lastData = data;
      if (jsonBtn) jsonBtn.disabled = false;
      modal.open(data, `Response · ${account}`);
      const list = Array.isArray(data.envs) ? data.envs : [];
      countEl.textContent = `${list.length} var${list.length === 1 ? '' : 's'}`;
      resultsEl.innerHTML = list.length
        ? list.map(renderEnvCard).join('')
        : `<div class="empty">No environment variables found.</div>`;
      setStatus('ok', `Fetched ${list.length} variable${list.length === 1 ? '' : 's'}`, { dot, statusText });
    },
    onError(err) {
      renderError(err.message || 'Unknown error', { resultsEl, countEl, countLabel: '0 vars', jsonBtn });
      setStatus('err', 'Request failed', { dot, statusText });
    }
  });
});

if (jsonBtn) {
  jsonBtn.addEventListener('click', () => {
    if (lastData) modal.open(lastData);
  });
}

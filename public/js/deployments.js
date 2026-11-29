import {
  $, esc, PROXY_BASE, setStatus, renderError, bootstrapApp, initJsonModal, runSubmit
} from './shared.js';

const form = $('#controls');
const resultsEl = $('#results');
const dot = $('#dot');
const statusText = $('#statusText');
const countEl = $('#count');
const submitBtn = $('#submitBtn');
const submitLabel = $('#submitLabel');
const clearBtn = $('#clearBtn');
const accountEl = $('#account');
const apiKeyEl = $('#apiKey');
const jsonBtn = $('#jsonBtn');

const modal = initJsonModal({
  modalEl: $('#jsonModal'),
  viewerEl: $('#jsonViewer'),
  copyBtn: $('#jsonCopyBtn'),
  closeBtn: $('#jsonModalClose'),
  titleEl: $('#jsonModalTitle')
});

let lastData = null;

function fmtTime(ms) {
  const n = Number(ms);
  if (!n || isNaN(n)) return '—';
  return new Date(n).toLocaleString(undefined, {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function renderCardOLD(d) {
  const url = d.url ? `https://${d.url}` : null;
  const commitMsg = (d.meta && typeof d.meta === 'object' && d.meta.githubCommitMessage) || null;
  return `
    <article class="card">
      <div class="card-top">
        <span class="state ${esc(d.state || '')}">${esc(d.state || 'UNKNOWN')}</span>
        <span class="card-name" title="${esc(d.name)}">${esc(d.name || 'unnamed')}</span>
        ${d.target ? `<span class="target">${esc(d.target)}</span>` : ''}
      </div>
      ${url ? `<a class="card-url" href="${esc(url)}" target="_blank" rel="noopener">${esc(d.url)} ↗</a>` : ''}
      ${commitMsg ? `<div class="branch" title="${esc(commitMsg)}">${esc(commitMsg)}</div>` : ''}
      <div class="card-meta">
        <span>🕒 ${esc(fmtTime(d.created || d.createdAt))}</span>
        ${d.creator && (d.creator.username || d.creator.email)
          ? `<span>👤 ${esc(d.creator.username || d.creator.email)}</span>` : ''}
        ${d.source ? `<span>⚡ ${esc(d.source)}</span>` : ''}
      </div>
    </article>
  `;
}

function renderCard(d) {
  const url = d.url ? `https://${d.url}` : null;
  const branchAlias = d.meta?.branchAlias ? `https://${d.meta.branchAlias}` : null;
  const commitMsg = (d.meta && typeof d.meta === 'object' && d.meta.githubCommitMessage) || null;
  const branch = d.meta?.githubCommitRef || null;
  const inspector = d.inspectorUrl || null;

  return `
    <article class="card">
      <div class="card-top">
        <span class="state ${esc(d.state || '')}">${esc(d.state || 'UNKNOWN')}</span>
        <span class="card-name" title="${esc(d.name)}">${esc(d.name || 'unnamed')}</span>
        ${d.target ? `<span class="target">${esc(d.target)}</span>` : ''}
      </div>
      ${url ? `<a class="card-url" href="${esc(url)}" target="_blank" rel="noopener">${esc(d.url)} ↗</a>` : ''}
      ${branchAlias ? `<a class="card-url branch-alias" href="${esc(branchAlias)}" target="_blank" rel="noopener" title="Stable branch URL">${esc(d.meta.branchAlias)} ↗</a>` : ''}
      ${branch ? `<div class="branch-ref">⎇ ${esc(branch)}</div>` : ''}
      ${commitMsg ? `<div class="branch" title="${esc(commitMsg)}">${esc(commitMsg)}</div>` : ''}
      <div class="card-meta">
        <span>🕒 ${esc(fmtTime(d.created || d.createdAt))}</span>
        ${d.creator && (d.creator.username || d.creator.email)
          ? `<span>👤 ${esc(d.creator.username || d.creator.email)}</span>` : ''}
        ${d.source ? `<span>⚡ ${esc(d.source)}</span>` : ''}
        ${inspector ? `<a class="inspector-link" href="${esc(inspector)}" target="_blank" rel="noopener">🔍 Inspect ↗</a>` : ''}
      </div>
    </article>
  `;
}
function dedupeByProject(list) {
  const seen = new Set();
  const out = [];
  for (const d of list) {
    const key = d.projectId || d.name || d.uid;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(d);
  }
  return out;
}

bootstrapApp({ apiKeyEl, accountEl, dot, statusText });

form.addEventListener('submit', (e) => {
  runSubmit(e, {
    form, submitBtn, submitLabel, dot, statusText,
    endpoint: (params) => `${PROXY_BASE}/api/deployments?${params}`,
    loadingText: 'Fetching…',
    submitLabelIdle: 'Fetch',
    onRender(data, account) {
      lastData = data;
      lastData = {
    deployments: latest,
    pagination: { total: latest.length, rawTotal: list.length }
  };
      if (jsonBtn) jsonBtn.disabled = false;
      // modal.open(data, `Response · ${account}`);
      const list = Array.isArray(data.deployments) ? data.deployments : [];
      const latest = dedupeByProject(list);
      countEl.textContent = `${latest.length} project${latest.length === 1 ? '' : 's'}`;
      resultsEl.innerHTML = latest.length
        ? latest.map(renderCard).join('')
        : `<div class="empty">No deployments found.</div>`;
      setStatus('ok', `Showing latest for ${latest.length} project${latest.length === 1 ? '' : 's'}`, { dot, statusText });
    },
    onError(err) {
      renderError(err.message || 'Unknown error', { resultsEl, countEl, countLabel: '0 deployments', jsonBtn });
      setStatus('err', 'Request failed', { dot, statusText });
    }
  });
});

if (jsonBtn) {
  jsonBtn.addEventListener('click', () => {
    if (lastData) modal.open(lastData);
  });
}

clearBtn.addEventListener('click', () => {
  resultsEl.innerHTML = `
    <div class="empty" id="empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
        <path d="M12 8v4l2.5 2.5" />
      </svg>
      <div>Enter your API key, select an account, and press Fetch</div>
    </div>`;
  countEl.textContent = '0 deployments';
  setStatus('', 'Ready', { dot, statusText });
  lastData = null;
  if (jsonBtn) jsonBtn.disabled = true;
});

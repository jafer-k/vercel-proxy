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

const modal = initJsonModal({
  modalEl: $('#jsonModal'),
  viewerEl: $('#jsonViewer'),
  copyBtn: $('#jsonCopyBtn'),
  closeBtn: $('#jsonModalClose'),
  titleEl: $('#jsonModalTitle')
});

let lastData = null;

function renderProjectCardOLD(p) {
  const latest = p.latestDeployments && p.latestDeployments[0];
  const badge = latest?.readyState
    ? `<span class="badge ${latest.readyState === 'READY' ? 'ready' : 'other'}">${esc(latest.readyState)}</span>`
    : '';
  return `
    <article class="card">
      <div class="card-top">
        <span class="card-name" title="${esc(p.name)}">${esc(p.name || 'unnamed')}</span>
        ${badge}
      </div>
      ${p.framework ? `<div class="framework">${esc(p.framework)}</div>` : ''}
      <div class="card-meta">
        ${p.link?.type ? `<span>🔗 ${esc(p.link.type)}</span>` : ''}
        ${p.createdAt ? `<span>🕒 ${esc(new Date(p.createdAt).toLocaleDateString())}</span>` : ''}
        ${p.id ? `<span>${esc(p.id)}</span>` : ''}
      </div>
    </article>
  `;
}
function renderProjectCardOLDONE(p) {
  const latest = p.latestDeployments && p.latestDeployments[0];
  const badge = latest?.readyState
    ? `<span class="badge ${latest.readyState === 'READY' ? 'ready' : 'other'}">${esc(latest.readyState)}</span>`
    : '';

  const commitMsg = latest?.meta?.githubCommitMessage || null;
  const branch = latest?.meta?.githubCommitRef || p.link?.productionBranch || null;
  const latestUrl = latest?.url ? `https://${latest.url}` : null;
  const repoUrl = p.link?.org && p.link?.repo
    ? `https://github.com/${p.link.org}/${p.link.repo}`
    : null;

  return `
    <article class="card">
      <div class="card-top">
        <span class="card-name" title="${esc(p.name)}">${esc(p.name || 'unnamed')}</span>
        ${badge}
        ${p.live ? `<span class="live-dot" title="Live"></span>` : ''}
      </div>

      ${commitMsg ? `<div class="branch" title="${esc(commitMsg)}">${esc(commitMsg)}</div>` : ''}

      ${latestUrl ? `<a class="card-url" href="${esc(latestUrl)}" target="_blank" rel="noopener">${esc(latest.url)} ↗</a>` : ''}

      <div class="card-meta">
        ${branch ? `<span>⎇ ${esc(branch)}</span>` : ''}
        ${latest?.createdAt ? `<span>🕒 ${esc(new Date(latest.createdAt).toLocaleDateString())}</span>` : ''}
        ${repoUrl ? `<a href="${esc(repoUrl)}" target="_blank" rel="noopener" class="repo-link">🔗 ${esc(p.link.repo)}</a>` : ''}
        ${p.nodeVersion ? `<span>Node ${esc(p.nodeVersion)}</span>` : ''}
      </div>
    </article>
  `;
}

function renderProjectCard(p) {
  const latest = p.latestDeployments && p.latestDeployments[0];
  const badge = latest?.readyState
    ? `<span class="badge ${latest.readyState === 'READY' ? 'ready' : 'other'}">${esc(latest.readyState)}</span>`
    : '';

  const repoUrl = p.link?.org && p.link?.repo
    ? `https://github.com/${p.link.org}/${p.link.repo}`
    : null;

  const commitMsg = latest?.meta?.githubCommitMessage || null;
  const branch = latest?.meta?.githubCommitRef || p.link?.productionBranch || null;
  const latestUrl = latest?.url ? `https://${latest.url}` : null;

  return `
    <article class="card">
      <div class="card-top">
        <span class="card-name" title="${esc(p.name)}">${esc(p.name || 'unnamed')}</span>
        ${badge}
      </div>
      ${commitMsg ? `<div class="branch" title="${esc(commitMsg)}">${esc(commitMsg)}</div>` : ''}
      ${latestUrl ? `<a class="card-url" href="${esc(latestUrl)}" target="_blank" rel="noopener">${esc(latest.url)} ↗</a>` : ''}
      <div class="card-meta">
        ${branch ? `<span>⎇ ${esc(branch)}</span>` : ''}
        ${latest?.createdAt ? `<span>🕒 ${esc(new Date(latest.createdAt).toLocaleDateString())}</span>` : ''}
        ${repoUrl ? `<a class="repo-link" href="${esc(repoUrl)}" target="_blank" rel="noopener">🔗 ${esc(p.link.repo)} ↗</a>` : ''}
        ${p.nodeVersion ? `<span>Node ${esc(p.nodeVersion)}</span>` : ''}
      </div>
    </article>
  `;
}
bootstrapApp({ apiKeyEl, accountEl, dot, statusText });

form.addEventListener('submit', (e) => {
  runSubmit(e, {
    form, submitBtn, submitLabel, dot, statusText,
    endpoint: (params) => `/api/projects?${params}`,
    loadingText: 'Fetching projects…',
    submitLabelIdle: 'Fetch',
    onRender(data, account) {
      lastData = data;
      jsonBtn.disabled = false;
      modal.open(data, `Response · ${account}`);
      const list = Array.isArray(data.projects) ? data.projects : [];
      countEl.textContent = `${list.length} project${list.length === 1 ? '' : 's'}`;
      resultsEl.innerHTML = list.length
        ? list.map(renderProjectCard).join('')
        : `<div class="empty">No projects found.</div>`;
      setStatus('ok', `Fetched ${list.length} project${list.length === 1 ? '' : 's'}`, { dot, statusText });
    },
    onError(err) {
      renderError(err.message || 'Unknown error', { resultsEl, countEl, countLabel: '0 projects', jsonBtn });
      setStatus('err', 'Request failed', { dot, statusText });
    }
  });
});

jsonBtn.addEventListener('click', () => {
  if (lastData) modal.open(lastData);
});

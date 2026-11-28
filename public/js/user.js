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

function renderUserCardOLD(data) {
  const u = data.user || {};
  const initial = (u.name || u.username || u.email || '?').trim().charAt(0).toUpperCase();
  return `
    <div class="user-card">
      <div class="avatar">${esc(initial)}</div>
      <dl class="kv">
        <dt>Username</dt><dd>${esc(u.username || '—')}</dd>
        <dt>Name</dt><dd>${esc(u.name || '—')}</dd>
        <dt>Email</dt><dd>${esc(u.email || '—')}</dd>
        <dt>User ID</dt><dd>${esc(u.id || '—')}</dd>
        <dt>Created</dt><dd>${u.createdAt ? esc(new Date(u.createdAt).toLocaleString()) : '—'}</dd>
      </dl>
    </div>
  `;
}
function renderUserCard(data) {
  const u = data.user || {};
  const initial = (u.name || u.username || u.email || '?').trim().charAt(0).toUpperCase();

  const avatar = u.avatar
    ? `<img class="avatar-img" src="${esc(u.avatar)}" alt="${esc(u.name || u.username || 'avatar')}" />`
    : `<div class="avatar">${esc(initial)}</div>`;

  const plan = u.billing?.plan || null;
  const status = u.billing?.status || null;
  const teamId = u.defaultTeamId || null;
  const builds = u.resourceConfig?.concurrentBuilds;
  const remoteCache = u.remoteCaching?.enabled;
  const block = u.softBlock;

  return `
    <div class="user-card">
      ${avatar}
      <dl class="kv">
        <dt>Username</dt><dd>${esc(u.username || '—')}</dd>
        <dt>Name</dt><dd>${esc(u.name || '—')}</dd>
        <dt>Email</dt><dd>${esc(u.email || '—')}</dd>
        <dt>User ID</dt><dd>${esc(u.id || '—')}</dd>
        <dt>Created</dt><dd>${u.createdAt ? esc(new Date(u.createdAt).toLocaleString()) : '—'}</dd>
        ${plan ? `<dt>Plan</dt><dd><span class="badge ${esc(plan)}">${esc(plan)}${status ? ` · ${esc(status)}` : ''}</span></dd>` : ''}
        ${teamId ? `<dt>Team ID</dt><dd>${esc(teamId)}</dd>` : ''}
        ${builds != null ? `<dt>Concurrent builds</dt><dd>${esc(builds)}</dd>` : ''}
        ${remoteCache != null ? `<dt>Remote caching</dt><dd>${remoteCache ? 'Enabled' : 'Disabled'}</dd>` : ''}
        ${block ? `<dt>Blocked</dt><dd class="error-text">${esc(block.blockCode || block)}</dd>` : ''}
      </dl>
    </div>
  `;
}
bootstrapApp({ apiKeyEl, accountEl, dot, statusText });

form.addEventListener('submit', (e) => {
  runSubmit(e, {
    form, submitBtn, submitLabel, dot, statusText,
    endpoint: () => '/api/user',
    loadingText: 'Fetching user…',
    submitLabelIdle: 'Fetch User',
    onRender(data, account) {
      lastData = data;
      jsonBtn.disabled = false;
      modal.open(data, `Response · ${account}`);
      countEl.textContent = data.user?.username || data.user?.email || 'user';
      resultsEl.innerHTML = renderUserCard(data);
      setStatus('ok', 'User loaded', { dot, statusText });
    },
    onError(err) {
      renderError(err.message || 'Unknown error', { resultsEl, countEl, countLabel: '—', jsonBtn });
      setStatus('err', 'Request failed', { dot, statusText });
    }
  });
});

jsonBtn.addEventListener('click', () => {
  if (lastData) modal.open(lastData);
});

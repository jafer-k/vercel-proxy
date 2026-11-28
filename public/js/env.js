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

function renderEnvCard(v) {
  const masked = v.type === 'encrypted' || v.type === 'secret';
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

bootstrapApp({ apiKeyEl, accountEl, dot, statusText });

form.addEventListener('submit', (e) => {
  runSubmit(e, {
    form, submitBtn, submitLabel, dot, statusText,
    endpoint: (params) => `/api/env?${params}`,
    loadingText: 'Fetching env vars…',
    submitLabelIdle: 'Fetch',
    onRender(data, account) {
      lastData = data;
      jsonBtn.disabled = false;
      modal.open(data, `Response · ${account}`);
      const list = Array.isArray(data.data) ? data.data : [];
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

jsonBtn.addEventListener('click', () => {
  if (lastData) modal.open(lastData);
});

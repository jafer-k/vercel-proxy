const $ = (s) => document.querySelector(s);
  const form = $('#controls');
  const resultsEl = $('#results');
  const emptyEl = $('#empty');
  const dot = $('#dot');
  const statusText = $('#statusText');
  const countEl = $('#count');
  const submitBtn = $('#submitBtn');
  const submitLabel = $('#submitLabel');
  const clearBtn = $('#clearBtn');
  const accountEl = $('#account');
const jsonModal = $('#jsonModal');
const jsonViewer = $('#jsonViewer');
const jsonModalClose = $('#jsonModalClose');
const jsonCopyBtn = $('#jsonCopyBtn');

function openJsonModal(data, title = 'Response JSON') {
  $('#jsonModalTitle').textContent = title;
  jsonViewer.textContent = typeof data === 'string'
    ? data
    : JSON.stringify(data, null, 2);
  jsonModal.showModal();
}

jsonCopyBtn.addEventListener('click', async () => {
  const text = jsonViewer.textContent || '';
  try {
    await navigator.clipboard.writeText(text);
    jsonCopyBtn.classList.add('copied');
    jsonCopyBtn.setAttribute('title', 'Copied!');
    setTimeout(() => {
      jsonCopyBtn.classList.remove('copied');
      jsonCopyBtn.setAttribute('title', 'Copy JSON');
    }, 1200);
  } catch (err) {
    console.error('Copy failed:', err);
    // Fallback for insecure contexts / older browsers
    const range = document.createRange();
    range.selectNodeContents(jsonViewer);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
});

jsonModalClose.addEventListener('click', () => jsonModal.close());

jsonModal.addEventListener('click', (e) => {
  if (e.target === jsonModal) jsonModal.close();
});

jsonModal.addEventListener('close', () => {
  jsonViewer.scrollTop = 0;
  jsonCopyBtn.classList.remove('copied');
  jsonCopyBtn.setAttribute('title', 'Copy JSON');
});

  const API_KEY_STORE = 'vercel_proxy_api_key';
  const ACCOUNT_STORE = 'vercel_proxy_account';

  // Restore saved values on load
  const savedApiKey = localStorage.getItem(API_KEY_STORE);
  if (savedApiKey) {
    $('#apiKey').value = savedApiKey;
    loadAccounts(savedApiKey);
  }

  // ---------- helpers ----------
  function setStatus(kind, text) {
    dot.className = 'dot ' + kind;
    statusText.textContent = text;
  }

  function fmtTime(ms) {
    const n = Number(ms);
    if (!n || isNaN(n)) return '—';
    const d = new Date(n);
    return d.toLocaleString(undefined, {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function renderCard(d) {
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

  function renderError(msg) {
    resultsEl.innerHTML = `<div class="error-msg">${esc(msg)}</div>`;
    countEl.textContent = '0 deployments';
  }

  // ---------- accounts ----------
  async function loadAccounts(apiKey) {
    accountEl.disabled = true;
    accountEl.innerHTML = '<option value="">Loading…</option>';

    try {
      const res = await fetch('/api/accounts', {
        headers: { 'X-Api-Key': apiKey }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      const accounts = Array.isArray(data.accounts) ? data.accounts : [];
      if (!accounts.length) {
        accountEl.innerHTML = '<option value="">No accounts configured</option>';
        return;
      }

      accountEl.innerHTML =
        '<option value="">Select account…</option>' +
        accounts.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
      accountEl.disabled = false;

      const savedAccount = localStorage.getItem(ACCOUNT_STORE);
      if (savedAccount && accounts.includes(savedAccount)) {
        accountEl.value = savedAccount;
      }
    } catch (err) {
      console.error(err);
      accountEl.innerHTML = '<option value="">Failed to load accounts</option>';
      setStatus('err', 'Could not load accounts');
    }
  }

  $('#apiKey').addEventListener('blur', () => {
    const k = $('#apiKey').value.trim();
    if (k) loadAccounts(k);
  });

  // ---------- fetch deployments ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const apiKey = (fd.get('apiKey') || '').toString().trim();
    const account = (fd.get('account') || '').toString().trim();

    if (!apiKey) { setStatus('err', 'API key required'); return; }
    if (!account) { setStatus('err', 'Select an account'); return; }

    localStorage.setItem(API_KEY_STORE, apiKey);
    localStorage.setItem(ACCOUNT_STORE, account);

    const params = new URLSearchParams();
    for (const [k, v] of fd.entries()) {
      if (k === 'apiKey' || k === 'account') continue;
      const val = (v ?? '').toString().trim();
      if (val) params.set(k, val);
    }

    setStatus('loading', 'Fetching…');
    submitBtn.disabled = true;
    submitLabel.innerHTML = '<span class="spinner"></span>';

    try {
      const res = await fetch(`/api/deployments?${params.toString()}`, {
        headers: {
          'X-Api-Key': apiKey,
          'X-Account': account
        }
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);

      // const list = Array.isArray(data.deployments) ? data.deployments : [];
      // countEl.textContent = `${list.length} deployment${list.length === 1 ? '' : 's'}`;

      // if (!list.length) {
      //  resultsEl.innerHTML = `<div class="empty">No deployments found.</div>`;
      // } else {
      //  resultsEl.innerHTML = list.map(renderCard).join('');
     // }
      
      // setStatus('ok', `Fetched ${list.length} deployment${list.length === 1 ? '' : 's'}`);

      openJsonModal(data, `Response · ${account}`);
      
      const list = Array.isArray(data.deployments) ? data.deployments : [];
// Keep only the latest deployment per project (Vercel returns newest-first).
const seen = new Set();
const latestPerProject = [];
for (const d of list) {
  const key = d.projectId || d.name || d.uid;
  if (seen.has(key)) continue;
  seen.add(key);
  latestPerProject.push(d);
}

countEl.textContent = `${latestPerProject.length} project${latestPerProject.length === 1 ? '' : 's'}`;

if (!latestPerProject.length) {
  resultsEl.innerHTML = `<div class="empty">No deployments found.</div>`;
} else {
  resultsEl.innerHTML = latestPerProject.map(renderCard).join('');
}
      setStatus('ok', `Showing latest for ${latestPerProject.length} project${latestPerProject.length === 1 ? '' : 's'}`);
    } catch (err) {
      console.error(err);
      renderError(err.message || 'Unknown error');
      setStatus('err', 'Request failed');
    } finally {
      submitBtn.disabled = false;
      submitLabel.textContent = 'Fetch';
    }
  });

  // ---------- clear ----------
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
    setStatus('', 'Ready');
  });

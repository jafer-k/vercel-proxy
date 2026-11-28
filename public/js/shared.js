/* ============================================================
   Shared UI + fetch logic for all four pages
   Used by: deployments.js, env.js, projects.js, user.js
   ============================================================ */

export const $ = (s) => document.querySelector(s);

export const API_KEY_STORE = 'vercel_proxy_api_key';
export const ACCOUNT_STORE = 'vercel_proxy_account';
export const PROXY_BASE = 'https://vercel-proxy-jafer10.vercel.app';

/* ---- Utilities ---- */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

export function setStatus(kind, text, { dot, statusText }) {
  dot.className = 'dot ' + kind;
  statusText.textContent = text;
}

export function renderError(msg, { resultsEl, countEl, jsonBtn, countLabel = '—' }) {
  resultsEl.innerHTML = `<div class="error-msg">${esc(msg)}</div>`;
  countEl.textContent = countLabel;
  if (jsonBtn) jsonBtn.disabled = true;
}

/* ---- Accounts ---- */
export async function loadAccounts(apiKey, { accountEl, dot, statusText }) {
  if (!apiKey) {
    accountEl.disabled = true;
    accountEl.innerHTML = '<option value="">Enter API key first</option>';
    return;
  }
  accountEl.disabled = true;
  accountEl.innerHTML = '<option value="">Loading…</option>';
  try {
    const res = await fetch('/api/accounts', { headers: { 'X-Api-Key': apiKey } });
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
    setStatus('err', 'Could not load accounts', { dot, statusText });
  }
}

/* ---- Bootstrap: restore key + wire blur listener ---- */
export function bootstrapApp({ apiKeyEl, accountEl, dot, statusText, onAccountsLoaded }) {
  const savedApiKey = localStorage.getItem(API_KEY_STORE);
  if (savedApiKey) {
    apiKeyEl.value = savedApiKey;
    loadAccounts(savedApiKey, { accountEl, dot, statusText }).then(() => {
      if (typeof onAccountsLoaded === 'function') {
        onAccountsLoaded(accountEl.value);
      }
    });
  } else {
    accountEl.innerHTML = '<option value="">Enter API key first</option>';
  }
  apiKeyEl.addEventListener('blur', () => {
    const k = apiKeyEl.value.trim();
    if (k) {
      loadAccounts(k, { accountEl, dot, statusText }).then(() => {
        if (typeof onAccountsLoaded === 'function') {
          onAccountsLoaded(accountEl.value);
        }
      });
    }
  });
}

/* ---- JSON modal ---- */
export function initJsonModal({ modalEl, viewerEl, copyBtn, closeBtn, titleEl }) {
  function open(data, title = 'Response JSON') {
    titleEl.textContent = title;
    viewerEl.textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    modalEl.showModal();
  }

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(viewerEl.textContent || '');
      copyBtn.classList.add('copied');
      copyBtn.setAttribute('title', 'Copied!');
      setTimeout(() => {
        copyBtn.classList.remove('copied');
        copyBtn.setAttribute('title', 'Copy JSON');
      }, 1200);
    } catch (err) {
      console.error('Copy failed:', err);
      const range = document.createRange();
      range.selectNodeContents(viewerEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  });

  closeBtn.addEventListener('click', () => modalEl.close());
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) modalEl.close(); });
  modalEl.addEventListener('close', () => {
    viewerEl.scrollTop = 0;
    copyBtn.classList.remove('copied');
    copyBtn.setAttribute('title', 'Copy JSON');
  });

  return { open, close: () => modalEl.close() };
}

/* ---- Submit skeleton ---- */
export async function runSubmit(e, {
  form, submitBtn, submitLabel, dot, statusText,
  endpoint,
  loadingText,
  buildParams,
  onRender,
  onError,
  submitLabelIdle
}) {
  e.preventDefault();
  const fd = new FormData(form);
  const apiKey = (fd.get('apiKey') || '').toString().trim();
  const account = (fd.get('account') || '').toString().trim();

  if (!apiKey) { setStatus('err', 'API key required', { dot, statusText }); return; }
  if (!account) { setStatus('err', 'Select an account', { dot, statusText }); return; }

  localStorage.setItem(API_KEY_STORE, apiKey);
  localStorage.setItem(ACCOUNT_STORE, account);

  const params = (buildParams || defaultBuildParams)(fd);
  const url = endpoint(params);

  setStatus('loading', loadingText, { dot, statusText });
  submitBtn.disabled = true;
  submitLabel.innerHTML = '<span class="spinner"></span>';

  try {
    const res = await fetch(url, {
      headers: { 'X-Api-Key': apiKey, 'X-Account': account }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    onRender(data, account);
  } catch (err) {
    console.error(err);
    (onError || (() => {}))(err);
  } finally {
    submitBtn.disabled = false;
    submitLabel.textContent = submitLabelIdle || 'Fetch';
  }
}

function defaultBuildParams(fd) {
  const params = new URLSearchParams();
  for (const [k, v] of fd.entries()) {
    if (k === 'apiKey' || k === 'account') continue;
    const val = (v ?? '').toString().trim();
    if (val) params.set(k, val);
  }
  return params.toString();
}

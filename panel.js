'use strict';
const $ = id => document.getElementById(id);
const apiBase = (window.INSTANTX_PANEL_API || '').replace(/\/+$/, '');
let accessToken = '', session = null, keys = [], renewId = '', noticeTimer;
function notice(message, bad = false) { $('notice').textContent = message; $('notice').classList.toggle('bad', bad); $('notice').hidden = false; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => $('notice').hidden = true, 6000); }
async function request(path, body) {
  const options = { credentials: apiBase ? 'omit' : 'same-origin', cache: 'no-store', headers: {} };
  if (accessToken) options.headers.Authorization = `Bearer ${accessToken}`;
  if (body !== undefined) { options.method = 'POST'; options.headers['Content-Type'] = 'application/json'; options.headers['X-CSRF-TOKEN'] = session?.csrfToken || ''; options.body = JSON.stringify(body); }
  const response = await fetch(apiBase + path, options);
  let value; try { value = await response.json(); } catch { value = {}; }
  if (!response.ok) { if (response.status === 401 && session?.authenticated) { accessToken = ''; session.authenticated = false; keys = []; $('keys').replaceChildren(); showSession(); } throw new Error(value.message || (response.status === 429 ? 'Too many requests. Wait a minute.' : 'The request could not be completed.')); }
  if (typeof value.accessToken === 'string') accessToken = value.accessToken;
  return value;
}
function showSession() {
  $('auth').hidden = session.authenticated; $('dashboard').hidden = !session.authenticated;
  $('logout').hidden = !session.authenticated; $('username').textContent = session.username || '';
  $('setup-label').hidden = session.configured; $('setup-code').required = !session.configured;
  $('auth-title').textContent = session.configured ? 'Welcome back.' : 'Make it yours.';
  $('auth-description').textContent = session.configured ? 'Sign in to manage your access keys.' : 'Use your private setup code and choose your owner login.';
  $('sign-in').textContent = session.configured ? 'Sign in' : 'Create administrator';
  $('login-password').minLength = session.configured ? 1 : (apiBase ? 9 : 12);
  $('login-password').autocomplete = session.configured ? 'current-password' : 'new-password';
}
async function refreshSession() { session = await request('/api/session'); showSession(); }
const date = value => value ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'No expiry';
const localDate = value => { const d = new Date(value); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
function render() {
  $('total').textContent = keys.length;
  for (const state of ['Active', 'Expired', 'Revoked']) $(state.toLowerCase()).textContent = keys.filter(x => x.status === state).length;
  const term = $('search').value.trim().toLowerCase(), status = $('status-filter').value;
  const platform = $('platform-filter').value;
  const rows = keys.filter(x => (platform === 'all' || x.platform === platform) && (x.label.toLowerCase().includes(term) || x.hint.toLowerCase().includes(term)) && (status === 'All statuses' || x.status === status));
  $('keys').replaceChildren(); $('empty').hidden = rows.length !== 0;
  $('count').textContent = `${rows.length} of ${keys.length} keys`;
  for (const key of rows) {
    const row = $('key-row').content.cloneNode(true);
    row.querySelector('.key-label').textContent = key.label;
    row.querySelector('.hint').textContent = `•••• ${key.hint}`;
    row.querySelector('.platform-badge').textContent = key.platform === 'mac' ? 'MAC' : key.platform === 'windows' ? 'WINDOWS' : 'UNASSIGNED';
    row.querySelector('.badge').textContent = key.status;
    row.querySelector('.badge').classList.add(key.status.toLowerCase());
    row.querySelector('.expires').textContent = date(key.expiresUtc);
    row.querySelector('.bindings').textContent = `${key.devices} / ${key.maxDevices}`;
    row.querySelector('.renew-button').addEventListener('click', () => {
      renewId = key.id; $('no-expiry').checked = !key.expiresUtc; $('renew-date').disabled = !key.expiresUtc;
      $('renew-date').value = localDate(key.expiresUtc || Date.now() + 30 * 86400000); $('renew').showModal();
    });
    row.querySelector('.reset-button').addEventListener('click', () => change(key, 'reset-devices', `Reset the installation bindings for “${key.label}”?`));
    const revoke = row.querySelector('.revoke-button'); revoke.textContent = key.revoked ? 'Restore' : 'Revoke';
    revoke.addEventListener('click', () => change(key, key.revoked ? 'restore' : 'revoke', `${key.revoked ? 'Restore' : 'Revoke'} “${key.label}”?`));
    $('keys').append(row);
  }
}
async function change(key, action, question) {
  if (!confirm(question)) return;
  try { const result = await request(`/api/admin/licenses/${encodeURIComponent(key.id)}/${action}`, {}); notice(result.message); await refresh(); } catch (error) { notice(error.message, true); }
}
async function refresh() {
  if (!session?.authenticated) return;
  const data = await request('/api/admin/licenses'); keys = data.licenses; render();
  const audit = await request('/api/admin/audit'); $('audit').replaceChildren();
  for (const entry of audit.entries.slice(0, 15)) {
    const line = document.createElement('div'); line.className = 'audit-entry';
    const text = document.createElement('span'); text.textContent = `${entry.action} · ${keys.find(x => x.id === entry.licenseId)?.label || entry.licenseId.slice(0, 8)}`;
    const time = document.createElement('small'); time.textContent = date(entry.atUtc); line.append(text, time); $('audit').append(line);
  }
  if (!audit.entries.length) { const empty = document.createElement('p'); empty.className = 'muted'; empty.textContent = 'New activity will appear here.'; $('audit').append(empty); }
}
$('auth-form').addEventListener('submit', async event => {
  event.preventDefault(); $('sign-in').disabled = true; $('auth-error').textContent = '';
  try {
    await request(session.configured ? '/api/login' : '/api/setup', { username: $('login-name').value.trim(), password: $('login-password').value, setupCode: $('setup-code').value.trim() });
    $('login-password').value = ''; $('setup-code').value = ''; await refreshSession(); await refresh();
  } catch (error) { $('auth-error').textContent = error.message; } finally { $('sign-in').disabled = false; }
});
$('logout').addEventListener('click', async () => { try { await request('/api/logout', {}); accessToken = ''; keys = []; $('keys').replaceChildren(); await refreshSession(); } catch (error) { notice(error.message, true); } });
$('duration').addEventListener('change', () => { $('custom-label').hidden = $('duration').value !== 'custom'; $('custom-expiry').required = $('duration').value === 'custom'; });
$('create-form').addEventListener('submit', async event => {
  event.preventDefault(); $('create').disabled = true;
  try {
    const duration = $('duration').value;
    const expiry = duration === 'lifetime' ? null : duration === 'custom' ? new Date($('custom-expiry').value).toISOString() : new Date(Date.now() + Number(duration) * 86400000).toISOString();
    const result = await request('/api/admin/licenses', { label: $('label').value, expiresUtc: expiry, maxDevices: 1, platform: $('platform').value });
    $('new-key-value').value = result.key; $('copy-key').textContent = 'Copy key'; $('new-key').showModal(); $('label').value = ''; await refresh();
  } catch (error) { notice(error.message, true); } finally { $('create').disabled = false; }
});
$('new-key').addEventListener('close', () => $('new-key-value').value = '');
$('copy-key').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('new-key-value').value); $('copy-key').textContent = 'Copied'; } catch { $('new-key-value').select(); notice('Select and copy the key with Ctrl+C.'); } });
$('cancel-renew').addEventListener('click', () => $('renew').close());
$('no-expiry').addEventListener('change', () => $('renew-date').disabled = $('no-expiry').checked);
$('renew-form').addEventListener('submit', async event => {
  event.preventDefault();
  try { const expiresUtc = $('no-expiry').checked ? null : new Date($('renew-date').value).toISOString(); await request(`/api/admin/licenses/${encodeURIComponent(renewId)}/expiry`, { expiresUtc }); $('renew').close(); await refresh(); notice('Expiry updated.'); } catch (error) { notice(error.message, true); }
});
$('refresh').addEventListener('click', () => refresh().catch(error => notice(error.message, true)));
$('search').addEventListener('input', render); $('status-filter').addEventListener('change', render); $('platform-filter').addEventListener('change', render);
refreshSession().then(refresh).catch(error => notice(error.message, true));
setInterval(() => { if (session?.authenticated && document.visibilityState === 'visible') refresh().catch(error => notice(error.message, true)); }, 60000);

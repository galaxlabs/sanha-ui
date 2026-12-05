/* ── Frappe REST API helper ── */
import { getSummaryStatus } from '../utils/statusGroups';
import { collectPages } from '../utils/pagination';
import { frappeErrorMessage } from '../utils/frappeError';
import { ensureLiveDataset, liveDataEnabled, liveRows, notifyMutation, reportDataset, stopLiveData, supportsLive } from './liveData';

// Returns subject and body text for copy-paste. Nothing is sent by this call.
export async function draftText(payload) {
  const res = await request('POST', '/api/method/sanha.api.drafts.draft_text', payload, { cache: false });
  return res.message || res;
}

// Administrator knowledge-source management (Admin and System Manager only).
export async function adminListKnowledgeSources() {
  const res = await request('GET', '/api/method/sanha.api.knowledge_admin.admin_list', null, { cache: false });
  return res.message || [];
}

export async function adminSaveKnowledgeSource(name, data) {
  const res = await request('POST', '/api/method/sanha.api.knowledge_admin.admin_save', { name: name || null, data }, { cache: false });
  return res.message;
}

// Uploads a private file attached to a Knowledge Source record and returns its file_url.
export async function uploadKnowledgeFile(file, docname) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('is_private', '1');
  fd.append('doctype', 'Knowledge Source');
  if (docname) fd.append('docname', docname);
  const headers = { Accept: 'application/json', ...authHeaders() };
  const res = await fetch(BASE + '/api/method/upload_file', { method: 'POST', headers, credentials: 'include', body: fd });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.exc) throw new Error(json._error_message || json.message || 'Upload failed');
  return json.message?.file_url;
}

// Published reference library (Active, badged, in-date sources). Clients see only Authoritative sources.
export async function listKnowledgeSources() {
  const res = await request('GET', '/api/method/sanha.api.knowledge_library.list_sources', null, { cache: false });
  return res.message || [];
}

// Team comments on a Query. Staff only; the server rejects client users.
export async function listTeamComments(query) {
  const res = await request('GET', `/api/method/sanha.api.query_comments.list_comments?query=${encodeURIComponent(query)}`, null, { cache: false });
  return res.message || [];
}

export async function addTeamComment(query, content) {
  const res = await request('POST', '/api/method/sanha.api.query_comments.add_comment', { query, content }, { cache: false });
  return res.message;
}

// Unread counts for the signed-in user. The server marks incoming messages as delivered when this is called.
// Outgoing email log (administrators only). Message bodies are never returned.
export async function getEmailLog({ status = '', search = '', kind = '', from_date = '', to_date = '', start = 0, limit = 100 } = {}) {
  const params = new URLSearchParams();
  Object.entries({ status, search, kind, from_date, to_date }).forEach(([key, value]) => { if (value) params.set(key, value); });
  params.set('start', String(start));
  params.set('limit', String(limit));
  const res = await request('GET', `/api/method/sanha.api.admin_insights.email_log?${params.toString()}`, null, { cache: false });
  return res.message;
}

// Monthly email to inactive clients (administrators only).
export async function getClientReminderOverview() {
  const res = await request('GET', '/api/method/sanha.api.client_reminder.overview', null, { cache: false });
  return res.message;
}

export async function saveClientReminderSettings(values) {
  const res = await request('POST', '/api/method/sanha.api.client_reminder.save_settings', values, { cache: false });
  return res.message;
}

export async function getClientReminderPreview(client = '') {
  const res = await request('GET', `/api/method/sanha.api.client_reminder.preview${client ? `?client=${encodeURIComponent(client)}` : ''}`, null, { cache: false });
  return res.message;
}

export async function sendClientReminderTest() {
  const res = await request('POST', '/api/method/sanha.api.client_reminder.send_test', {}, { cache: false });
  return res.message;
}

export async function sendClientReminderNow() {
  const res = await request('POST', '/api/method/sanha.api.client_reminder.send_now', {}, { cache: false });
  return res.message;
}

export async function setClientReminderExcluded(client, excluded) {
  const res = await request('POST', '/api/method/sanha.api.client_reminder.set_excluded', { client, excluded: excluded ? 1 : 0 }, { cache: false });
  return res.message;
}

// One sent email as it went out (administrators only). Reset keys and tokens are hidden by the server.
export async function getEmailMessage(name) {
  const res = await request('GET', `/api/method/sanha.api.admin_insights.email_message?name=${encodeURIComponent(name)}`, null, { cache: false });
  return res.message;
}

// Material memory (administrators): list, edit, approve or reject, and draft from one decided Query.
export async function listMaterialMemory({ status = '', search = '' } = {}) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (search) params.set('search', search);
  const res = await request('GET', `/api/method/sanha.api.material_memory.admin_list?${params.toString()}`, null, { cache: false });
  return res.message;
}

export async function saveMaterialMemory(name, values) {
  const res = await request('POST', '/api/method/sanha.api.material_memory.admin_save', { name, ...values }, { cache: false });
  return res.message;
}

export async function generateMaterialMemory(query) {
  const res = await request('POST', '/api/method/sanha.api.material_memory.admin_generate', { query }, { cache: false });
  return res.message;
}

export async function getMaterialMemoryProgress() {
  const res = await request('GET', '/api/method/sanha.api.material_memory.admin_progress', null, { cache: false });
  return res.message;
}

export async function redoMaterialMemory(name) {
  const res = await request('POST', '/api/method/sanha.api.material_memory.admin_redo', { name }, { cache: false });
  return res.message;
}

export async function redoAllMaterialMemoryDrafts() {
  const res = await request('POST', '/api/method/sanha.api.material_memory.admin_redo_all_drafts', {}, { cache: false });
  return res.message;
}

export async function startMaterialMemoryBatch(limit = 10) {
  const res = await request('POST', '/api/method/sanha.api.material_memory.admin_backfill', { limit }, { cache: false });
  return res.message;
}

// How long each client has gone without submitting a Query (staff only).
export async function getInactiveClients() {
  const res = await request('GET', '/api/method/sanha.api.admin_insights.inactive_clients', null, { cache: false });
  return res.message;
}

// Client pre-submit check: findings and supplier email drafts. Changes nothing.
export async function precheckQuery(query) {
  const res = await request('GET', `/api/method/sanha.api.client_precheck.check?query=${encodeURIComponent(query)}`, null, { cache: false });
  return res.message;
}

// Client submitted despite findings: the server records them for SANHA staff.
export async function recordPrecheckAdvice(query) {
  const res = await request('POST', '/api/method/sanha.api.client_precheck.record_advice', { query }, { cache: false });
  return res.message;
}

// In-Query staff assistant (Evaluation, Shariah Board, Admin).
export async function askQueryAssistant(query, message, web = false) {
  const res = await request('POST', '/api/method/sanha.api.query_assistant.ask', { query, message, web: web ? 1 : 0 }, { cache: false });
  return res.message;
}

export async function getWebSearchAvailable() {
  const res = await request('GET', '/api/method/sanha.api.query_assistant.web_search_available', null, { cache: false });
  return res.message;
}

// Internet search settings (administrators). The key is never returned.
export async function getWebSearchSettings() {
  const res = await request('GET', '/api/method/sanha.api.web_search.settings', null, { cache: false });
  return res.message;
}

export async function saveWebSearchSettings(values) {
  const res = await request('POST', '/api/method/sanha.api.web_search.save_settings', values, { cache: false });
  return res.message;
}

export async function getQueryAssistantHistory(query) {
  const res = await request('GET', `/api/method/sanha.api.query_assistant.history?query=${encodeURIComponent(query)}`, null, { cache: false });
  return res.message;
}

export async function getUnreadSummary() {
  return messageApi('unread_summary');
}

// Marks messages from this contact as read (blue ticks for the sender).
export async function markMessagesRead(contact) {
  return messageApi('mark_read', { contact }, true);
}

export async function messageApi(method, data = {}, write = false) {
  const params = new URLSearchParams(data);
  const res = await request(write ? 'POST' : 'GET', `/api/method/sanha.api.messaging.${method}${write ? '' : `?${params}`}`, write ? data : null, { cache: false });
  return res.message;
}

// Empty by default in every environment: API calls stay same-origin and vercel.json rewrites /api to the backend, which avoids CORS on preview deployments.
const DEFAULT_FRAPPE_URL = '';
const DEFAULT_PORTAL_URL = import.meta.env.PROD ? 'https://portal.sanha.org.pk' : window.location.origin;

// Frappe backend/API origin. In local dev this can stay empty for the Vite proxy.
export const FRAPPE_URL = (import.meta.env.VITE_FRAPPE_URL || DEFAULT_FRAPPE_URL).replace(/\/$/, '');
export const PORTAL_URL = (import.meta.env.VITE_PORTAL_URL || DEFAULT_PORTAL_URL).replace(/\/$/, '');
const BASE = FRAPPE_URL;

export function getPortalUrl(path = '/dashboard') {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${PORTAL_URL}${normalizedPath}`;
}

export function isPortalOrigin() {
  return window.location.origin === PORTAL_URL;
}

// API Token Authentication
const API_KEY = import.meta.env.VITE_API_KEY || '';
const API_SECRET = import.meta.env.VITE_API_SECRET || '';

// ── Simple Cache Layer ──
const cache = new Map();
const CACHE_TTL = 30_000; // 30 seconds
let requestSessionGeneration = 0;

// ── Track if user logged in via form (session auth) ──
let userLoggedIn = false;

function getCacheKey(method, url, data) {
  return `${method}:${url}:${data ? JSON.stringify(data) : ''}`;
}

function getCached(method, url, data) {
  const key = getCacheKey(method, url, data);
  const entry = cache.get(key);
  if (entry && Date.now() - entry.ts < CACHE_TTL) {
    return entry.data;
  }
  cache.delete(key);
  return null;
}

function setCache(method, url, data, result) {
  const key = getCacheKey(method, url, data);
  cache.set(key, { data: result, ts: Date.now() });
}

function clearRequestCache(pattern) {
  if (!pattern) {
    cache.clear();
  } else {
    for (const key of cache.keys()) {
      if (key.includes(pattern)) cache.delete(key);
    }
  }
}

export function clearCache(pattern) {
  if (!pattern) requestSessionGeneration += 1;
  clearRequestCache(pattern);
  if (pattern) notifyMutation(pattern);
}
if (typeof window !== 'undefined') window.addEventListener('portal-dataset-change', event => {
  clearRequestCache(event.detail.type.startsWith('Report:') ? undefined : event.detail.type);
});
if (typeof window !== 'undefined') window.addEventListener('portal-security-changed', () => clearCache());

// ── Request abort controller ──
let currentController = null;

function getCsrfToken() {
  return window.csrf_token || getCookie('X-Frappe-CSRF-Token') || '';
}

function getCookie(name) {
  const v = `; ${document.cookie}`;
  const parts = v.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop().split(';').shift();
  return '';
}

function authHeaders() {
  const headers = { 'X-Frappe-CSRF-Token': getCsrfToken() };
  
  // API token auth is disabled - use session-based auth only
  // This ensures client users see only their own data via Frappe permission rules
  
  return headers;
}

async function request(method, url, data = null, { cache: useCache = true, signal = null } = {}) {
  const generation = requestSessionGeneration;
  // Check cache for GET requests
  if (method === 'GET' && useCache) {
    const cached = getCached(method, url, data);
    if (cached) return cached;
  }
  
  const headers = { Accept: 'application/json', ...authHeaders() };
  const opts = {
    method,
    headers,
    credentials: 'include',
    mode: 'cors',
  };
  if (signal) opts.signal = signal;
  if (data && method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(data);
  }
  const res = await fetch(BASE + url, opts);
  const json = await res.json().catch(() => ({}));
  if (generation !== requestSessionGeneration) throw new Error('Authenticated session changed. Please retry.');
  if (!res.ok) {
    const msg = frappeErrorMessage(json, res.status);
    throw new Error(msg);
  }
  if (json.exc) throw new Error(json._error_message || String(json.exc).split('\n').pop() || 'Server error');
  
  // Cache successful GET responses
  if (method === 'GET' && useCache) {
    setCache(method, url, data, json);
  }
  
  return json;
}

/* ── Auth ── */
// Asks Frappe to email a password reset link. Frappe gives the same answer whether or not the user exists.
export async function requestPasswordReset(user) {
  const body = new URLSearchParams({ user });
  await fetch(BASE + '/api/method/frappe.core.doctype.user.user.reset_password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    credentials: 'include',
    body: body.toString(),
  });
}

export async function login(usr, pwd) {
  stopLiveData({ broadcast: true });
  clearCache();
  const body = new URLSearchParams({ usr, pwd });
  const res = await fetch(BASE + '/api/method/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    credentials: 'include',
    body: body.toString(),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || json?._error_message || `HTTP ${res.status}`);
  // Mark user as logged in via form - use session auth from now on
  userLoggedIn = true;
  // Clear cache on login to prevent stale data from other sessions
  clearCache();
  return json;
}

export async function refreshCsrfToken() {
  try {
    const res = await fetch(BASE + '/api/method/sanha.api.auth.get_csrf_token', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      mode: 'cors',
    });
    const json = await res.json().catch(() => ({}));
    const token = json?.message?.csrf_token || '';
    if (token) window.csrf_token = token;
    return token;
  } catch (error) {
    return '';
  }
}

export async function logout() {
  try {
    // Frappe's JSON logout endpoint: deletes the server session and clears cookies.
    // (web_logout returns an HTML page and frappe.auth.web_logout does not exist.)
    await request('GET', '/api/method/logout', null, { cache: false });
    // Confirm the server session really ended before the UI treats the user as signed out.
    const check = await getCurrentUser();
    if (check?.is_authenticated && check.message !== 'Guest') {
      throw new Error('Server session is still active after logout');
    }
  } finally {
    userLoggedIn = false;
    stopLiveData({ broadcast: true });
    clearCache();
  }
}

export async function getSession() {
  const res = await request('GET', '/api/method/sanha.api.auth.get_current_user', null, { cache: false });
  return res;
}

export async function getCurrentUser() {
  const res = await request('GET', '/api/method/sanha.api.auth.get_current_user', null, { cache: false });
  return res.message || res;
}

/* ── User roles — tries multiple methods, returns only portal roles ── */
export async function getUserRoles(user) {
  const SYSTEM_ROLES = ['All', 'Guest'];

  // Method 1: read User doc via REST (works for admin/privileged users)
  try {
    const res = await request('GET', `/api/resource/User/${encodeURIComponent(user)}`);
    const roles = (res.data?.roles || []).map(r => r.role).filter(r => !SYSTEM_ROLES.includes(r));
    if (roles.length) return roles;
  } catch { /* fallthrough */ }

  // Method 2: Frappe whitelisted utility method
  try {
    const res = await request('GET', `/api/method/frappe.utils.user.get_user_roles?user=${encodeURIComponent(user)}`);
    if (Array.isArray(res.message)) {
      const roles = res.message.filter(r => !SYSTEM_ROLES.includes(r));
      if (roles.length) return roles;
    }
  } catch { /* fallthrough */ }

  // Method 3: frappe.client.get (uses Frappe client permission, not direct REST)
  try {
    const params = new URLSearchParams({ doctype: 'User', name: user, fieldname: 'roles' });
    const res = await request('GET', `/api/method/frappe.client.get_value?${params}`);
    if (res.message?.roles) {
      const roles = (res.message.roles || []).map(r => r.role || r).filter(r => !SYSTEM_ROLES.includes(r));
      if (roles.length) return roles;
    }
  } catch { /* fallthrough */ }

  return [];
}

/* ── Generic DocType CRUD ── */
export async function getList(doctype, { filters = [], fields = ['name'], orderBy = 'modified desc', limit = 100, limitStart = 0, signal = null, fresh = false, server = false } = {}) {
  const options = { filters, fields, orderBy, limit, limitStart, signal };
  if (!server && supportsLive(doctype, options)) return liveRows(doctype, options);
  const params = new URLSearchParams({
    fields: JSON.stringify(fields),
    filters: JSON.stringify(filters),
    order_by: orderBy,
    limit_page_length: limit,
    limit_start: limitStart,
  });
  const res = await request('GET', `/api/resource/${encodeURIComponent(doctype)}?${params}`, null, { signal, cache: !fresh });
  return res.data || [];
}

export async function getAllList(doctype, options = {}) {
  if (supportsLive(doctype, options)) return liveRows(doctype, { ...options, limit: 0, limitStart: 0 });
  const orderBy = options.orderBy || 'modified desc';
  const stableOrder = /(^|[,\s])name\s/i.test(orderBy) ? orderBy : `${orderBy}, name asc`;
  const countQueries = async () => (await getStateCounts(options.filters || [], { fresh: true, server: true })).reduce((total, row) => total + Number(row.count), 0);
  const before = doctype === 'Query' ? await countQueries() : null;
  const rows = await collectPages((offset, limit) => getList(doctype, { ...options, fields: [...new Set(['name', ...(options.fields || [])])], orderBy: stableOrder, limit, limitStart: offset, fresh: true }), { signal: options.signal });
  if (doctype === 'Query' && (before !== rows.length || (await countQueries()) !== rows.length)) {
    throw new Error('Query totals changed while loading. Refresh before printing or exporting.');
  }
  return rows;
}

export async function getAllQueries(filters = [], signal = null, orderBy = 'modified desc') {
  return getAllList('Query', {
    filters,
    fields: ['name', 'raw_material', 'supplier', 'manufacturer', 'workflow_state', 'query_types', 'client_name', 'client_code', 'modified', 'owner', 'creation', 'is_duplicate', 'is_master'],
    signal,
    orderBy,
  });
}

export async function getDoc(doctype, name, { fresh = false } = {}) {
  const res = await request('GET', `/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, null, { cache: !fresh });
  return res.data;
}

export async function createDoc(doctype, values) {
  const res = await request('POST', `/api/resource/${encodeURIComponent(doctype)}`, { ...values, doctype });
  clearCache(doctype);
  return res.data;
}

export async function updateDoc(doctype, name, values) {
  const res = await request('PUT', `/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`, values);
  clearCache(doctype);
  return res.data;
}

export async function deleteDoc(doctype, name) {
  await request('DELETE', `/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`);
  clearCache(doctype);
}

/* ── Workflow action ── */
export async function applyWorkflow(doctype, docname, action) {
  const doc = await getDoc(doctype, docname);
  const res = await request('POST', '/api/method/frappe.model.workflow.apply_workflow', {
    doc: JSON.stringify({ ...doc, doctype }),
    action,
  });
  clearCache(doctype);
  return res.message;
}

/* ── File upload ── */
export async function uploadFile(file, doctype, docname, fieldname, isPrivate = false) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('is_private', isPrivate ? '1' : '0');
  fd.append('doctype', doctype);
  fd.append('docname', docname || 'New Query');
  fd.append('fieldname', fieldname);
  // Do NOT set Content-Type — browser sets it with boundary for FormData
  const headers = { Accept: 'application/json', ...authHeaders() };
  const res = await fetch(BASE + '/api/method/upload_file', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: fd,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.exc) throw new Error(json._error_message || json.message || 'Upload failed');
  return json.message;
}

/* ── Frappe Script Report ── */
export async function runReport(reportName, filters = {}) {
  const res = await request('POST', '/api/method/frappe.desk.query_report.run', {
    report_name: reportName,
    filters,
  });
  return res.message || { columns: [], result: [] };
}

/* ── Queries helpers ── */
export async function getQueries(filters = [], limit = 50, start = 0, signal = null, fresh = false, server = false) {
  return getList('Query', {
    filters,
    fields: ['name', 'raw_material', 'supplier', 'manufacturer', 'workflow_state', 'query_types',
             'client_name', 'client_code', 'modified', 'owner', 'creation', 'is_duplicate', 'is_master'],
    orderBy: 'modified desc',
    limit,
    limitStart: start,
    signal,
    fresh,
    server,
  });
}

export async function getQueryTypes() {
  return getAllList('Query Types', { fields: ['name', 'query_type_name', 'description'], orderBy: 'name asc' });
}

export async function getClients({ fresh = false } = {}) {
  return getAllList('Client', { fields: ['name', 'client_name', 'client_code', 'email', 'city', 'creation', 'modified'], orderBy: 'creation desc', fresh });
}

export async function getDocumentTypes() {
  return getAllList('Document Types', { fields: ['name'], orderBy: 'name asc' });
}

/* ── State counts — single grouped fetch ── */
export async function getStateCounts(extraFilters = [], { fresh = false, server = false } = {}) {
  if (!server && supportsLive('Query', { filters: extraFilters })) {
    const counts = {};
    for (const row of await liveRows('Query', { filters: extraFilters })) {
      const state = getSummaryStatus(row.workflow_state);
      counts[state] = (counts[state] || 0) + 1;
    }
    return Object.entries(counts).map(([state, count]) => ({ state, count }));
  }
  const res = await request(
    'GET',
    `/api/method/sanha.api.dashboard.state_counts?filters=${encodeURIComponent(JSON.stringify(extraFilters))}`,
    null,
    { cache: !fresh },
  );
  const rows = res.message || [];
  const counts = {};
  rows.forEach(r => {
    const s = getSummaryStatus(r.state ?? r.workflow_state);
    counts[s] = (counts[s] || 0) + Number(r.count || 0);
  });
  return Object.entries(counts).map(([state, count]) => ({ state, count }));
}

/* ── Client CRUD ── */
export async function getClientDetail(name) {
  return getDoc('Client', name);
}

export async function createClient(values) {
  const res = await request('POST', '/api/resource/Client', { ...values, doctype: 'Client' });
  return res.data;
}

export async function updateClient(name, values) {
  const res = await request('PUT', `/api/resource/Client/${encodeURIComponent(name)}`, values);
  return res.data;
}

export async function getExpiringClients(days = 65, includeExpired = 1) {
  const res = await request('GET',
    `/api/method/sanha.api.client.expiring_clients?days=${days}&include_expired=${includeExpired}&limit=500`
  );
  return res.message || [];
}

/* ── Duplicate check ── */
export async function findSimilarQuery(rawMaterial, manufacturer, excludeName = '', supplier = '') {
  const params = new URLSearchParams({
    raw_material: rawMaterial || '',
    manufacturer: manufacturer || '',
    supplier: supplier || '',
    exclude_name: excludeName || '',
  });
  const res = await request('GET', `/api/method/sanha.sanha.doctype.query.query.find_similar_query?${params}`, null, { cache: false });
  return res.message?.matches || res.matches || [];
}

export async function getOverviewMetrics(filters = []) {
  const res = await request('GET', `/api/method/sanha.api.dashboard.overview_metrics?filters=${encodeURIComponent(JSON.stringify(filters))}`, null, { cache: false });
  return res.message || {};
}

export async function getPlaylistVideos(url, start = 0) {
  const res = await request('GET', `/api/method/sanha.api.dashboard.playlist_videos?url=${encodeURIComponent(url)}&start=${start}&page_size=50`, null, { cache: false });
  return res.message || { videos: [], has_more: false };
}

export async function getClientResources(kind) {
  if (kind === 'templates' && liveDataEnabled()) return getAllList('Templates', { fields: ['name', 'title', 'text_template', 'modified'] });
  const res = await request('GET', `/api/method/sanha.api.dashboard.client_resources?kind=${encodeURIComponent(kind)}`, null, { cache: false });
  return res.message || [];
}

export async function getExpiredDocuments() {
  if (reportDataset('Expired Documents')) return (await ensureLiveDataset('Report:Expired Documents')).rows;
  const res = await request('GET', '/api/method/sanha.api.dashboard.expired_documents', null, { cache: false });
  return res.message?.data || [];
}

/* ── Multi-dimensional report: all queries with extra fields ── */
export async function getQueriesForReport(extraFilters = []) {
  return getAllList('Query', {
    filters: extraFilters,
    fields: [
      'name', 'raw_material', 'supplier', 'manufacturer', 'workflow_state',
      'query_types', 'client_name', 'client_code', 'owner', 'creation', 'modified',
    ],
    orderBy: 'creation desc',
  });
}

/* ── Batch fetch multiple queries by name list (used by PrintBulk) ── */
export async function getQueriesByNames(names) {
  if (!names.length) return [];
  if (liveDataEnabled()) {
    const snapshot = await ensureLiveDataset('Query', true);
    const unique = [...new Set(names)];
    if (unique.some(name => !snapshot.records.has(name))) throw new Error('Some selected Queries were removed or access changed. Refresh the selection before printing.');
    return unique.map(name => snapshot.records.get(name));
  }
  const FIELDS = [
    'name', 'raw_material', 'supplier', 'manufacturer', 'workflow_state',
    'query_types', 'client_name', 'client_code', 'owner', 'creation', 'modified',
  ];
  // Frappe GET URL has a ~8 KB limit — split into chunks of 100 to stay safe
  const CHUNK = 100;
  if (names.length <= CHUNK) {
    return getList('Query', {
      filters: [['name', 'in', names]],
      fields: FIELDS,
      orderBy: 'creation desc',
      limit: names.length + 20,
    });
  }
  // Multiple chunks, fetched sequentially to avoid server overload
  const results = [];
  for (let i = 0; i < names.length; i += CHUNK) {
    const chunk = names.slice(i, i + CHUNK);
    const rows = await getList('Query', {
      filters: [['name', 'in', chunk]],
      fields: FIELDS,
      orderBy: 'creation desc',
      limit: chunk.length + 5,
    });
    results.push(...rows);
  }
  return results;
}

/* ── Script report with correct endpoint ── */
export async function runScriptReport(reportName, filters = {}) {
  const live = reportDataset(reportName);
  if (live && !Object.keys(filters).length) {
    const snapshot = await ensureLiveDataset(live);
    return { columns: snapshot.meta?.columns || [], result: snapshot.rows };
  }
  const params = new URLSearchParams({
    report_name: reportName,
    filters: JSON.stringify(filters),
  });
  const res = await request('GET', `/api/method/frappe.desk.query_report.run?${params}`);
  return res.message || { columns: [], result: [] };
}

/* ── Permission list for a user ── */
export async function getUserPermissions(user) {
  const res = await getList('User Permission', {
    filters: [['user', '=', user]],
    fields: ['allow', 'for_value', 'is_default'],
    limit: 200,
  });
  return res;
}

/* ── Custom whitelisted API ── */
export async function getFilterOptions() {
  const res = await request('GET', '/api/method/sanha.api.query_report.get_filter_options');
  return res.message || { clients: [], query_types: [] };
}

/* ── Password change ── */
export async function updatePassword(oldPwd, newPwd) {
  const r = await fetch(BASE + '/api/method/frappe.core.doctype.user.user.update_password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...authHeaders() },
    credentials: 'include',
    body: JSON.stringify({ old_password: oldPwd, new_password: newPwd }),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json?.message || 'Password change failed');
  return json;
}

/* ── Admin: change any user's password ── */
export async function adminSetPassword(userName, newPwd) {
  const r = await fetch(BASE + '/api/method/frappe.core.doctype.user.user.update_password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...authHeaders() },
    credentials: 'include',
    body: JSON.stringify({ user: userName, logout_all_sessions: 0, new_password: newPwd }),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json?.message || 'Password change failed');
  return json;
}

/* ── Theme persistence (uses session cookie — server knows who's logged in) ── */
function getCurrentUserName() {
  // Try to get from Frappe session cookie or use a known endpoint
  const name = decodeURIComponent(document.cookie.match(/user_id=([^;]+)/)?.[1] || '');
  return name || '';
}

export async function saveUserTheme(theme) {
  const user = getCurrentUserName();
  if (!user || user === 'Guest') return;
  try {
    await request('PUT', `/api/resource/User/${encodeURIComponent(user)}`, { bio: `theme:${theme}` });
  } catch {}
}

export async function loadUserTheme(userName = getCurrentUserName()) {
  const user = userName;
  if (!user || user === 'Guest') return null;
  try {
    const doc = await request('GET', `/api/resource/User/${encodeURIComponent(user)}`, null, { cache: false });
    const bio = doc?.data?.bio || '';
    const match = bio.match(/theme:(\w+)/);
    return match ? match[1] : null;
  } catch { return null; }
}

/* ── Logo: upload to Site Settings (Frappe Website Settings) ── */
export async function uploadLogoFile(file) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('is_private', '0');
  fd.append('folder', 'Home');
  const headers = { Accept: 'application/json', ...authHeaders() };
  const res = await fetch(BASE + '/api/method/upload_file', {
    method: 'POST', headers,
    credentials: 'include',
    body: fd,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.exc) throw new Error(json._error_message || json.message || 'Upload failed');
  return json.message; // { file_url, name, ... }
}

export async function setPortalLogo(fileUrl) {
  // Store in a singleton settings doc or localStorage-backed system setting
  const res = await request('PUT', '/api/resource/Website Settings/Website Settings', {
    brand_html: '', // leave blank
    favicon: fileUrl.includes('favicon') ? fileUrl : undefined,
  });
  // Also try Website Settings banner_image field
  try {
    await request('PUT', '/api/resource/Website Settings/Website Settings', { banner_image: fileUrl });
  } catch {}
  // Save to localStorage as fallback
  localStorage.setItem('portal_logo_url', fileUrl);
  return fileUrl;
}

/* Default to the logo bundled in the Vite public/ folder */
const DEFAULT_LOGO = '/sanha-logo.png';

export function getPortalLogoUrl() {
  return localStorage.getItem('portal_logo_url') || DEFAULT_LOGO;
}

export function savePortalLogoUrl(url) {
  if (url) localStorage.setItem('portal_logo_url', url);
  else localStorage.removeItem('portal_logo_url');
}

/* ── Notifications: recent query activity ── */
export async function getNotifications(userEmail, isAdminUser = false, limit = 15) {
  const filters = liveDataEnabled() || isAdminUser ? [] : [['owner', '=', userEmail]];
  const rows = await getList('Query', {
    filters,
    fields: ['name', 'raw_material', 'workflow_state', 'owner', 'modified', 'client_name'],
    orderBy: 'modified desc',
    limit,
 
    server: true,
  });
  // Return as notification-style items
  return rows.map(q => ({
    id: q.name,
    title: q.raw_material || q.name,
    body: `State: ${q.workflow_state}`,
    time: q.modified,
    state: q.workflow_state,
    owner: q.owner,
    client: q.client_name,
    read: false,
  }));
}

/* ── List all users (admin only) ── */
export async function listUsers() {
  return getList('User', {
    filters: [['name', '!=', 'Guest'], ['enabled', '=', 1]],
    fields: ['name', 'full_name', 'email', 'user_type', 'last_login'],
    orderBy: 'full_name asc',
    limit: 200,
  });
}

/* ── Company Information (Custom HTML Block) ── */
export async function getCompanyInfo() {
  try {
    const res = await request('GET', "/api/resource/Custom HTML Block/Company Information");
    return res.data;
  } catch {
    // Return default if not found
    return null;
  }
}

export function parseCompanyInfo(htmlBlock) {
  if (!htmlBlock?.html) return null;
  
  // Extract data from the HTML block
  const html = htmlBlock.html;
  
  // Extract logo URL
  const logoMatch = html.match(/src="([^"]*sanha-logo[^"]*)"/i);
  const logoUrl = logoMatch ? logoMatch[1] : '/sanha-logo.png';
  
  // Extract slogan
  const sloganMatch = html.match(/<span>([^<]+)<\/span>/i);
  const slogan = sloganMatch ? sloganMatch[1] : 'Eat Halal, Be Healthy.';
  
  // Extract company name
  const nameMatch = html.match(/<h2[^>]*>([^<]+)<\/h2>/i);
  const companyName = nameMatch ? nameMatch[1] : 'Sanha Halal Associates Pakistan';
  
  // Extract subtitle
  const subtitleMatch = html.match(/<h3[^>]*>([^<]+)<\/h3>/i);
  const subtitle = subtitleMatch ? subtitleMatch[1] : 'Halal Raw Material Evaluation Portal';
  
  // Extract address
  const addressMatch = html.match(/<p>([^<]*Suite[^<]*)<\/p>/i);
  const address = addressMatch ? addressMatch[1] : '';
  
  // Extract contact
  const contactMatch = html.match(/<p><strong>([^<]+)<\/strong><\/p>/i);
  const contact = contactMatch ? contactMatch[1] : '';
  
  return {
    logoUrl,
    slogan,
    companyName,
    subtitle,
    address,
    contact,
  };
}

/* ── E-NUMBERS lookup ── */
export async function eNumbersLookup(materialName) {
  const name = (materialName || '').toLowerCase().trim();
  if (!name) return [];
  const exact = await getList('E-NUMBERS', {
    filters: { name1: name },
    fields: ['name1', 'alternative_name', 'status', 'source'],
    limit_page_length: 1,
  });
  if (exact.length) return exact.map(r => ({ ...r, match_type: 'Exact' }));
  const all = await getAllList('E-NUMBERS', {
    fields: ['name1', 'alternative_name', 'status', 'source'],
  });
  for (const row of all) {
    const alt = (row.alternative_name || '').toLowerCase();
    const altNames = alt.split(/[,;]+/).map(a => a.trim());
    if (altNames.includes(name)) {
      return [{ ...row, match_type: 'Alternative Exact' }];
    }
  }
  for (const row of all) {
    const n1 = (row.name1 || '').toLowerCase();
    if (name.includes(n1) && n1.length > 3) {
      return [{ ...row, match_type: 'Partial Match' }];
    }
  }
  return [];
}

/* ── AI Agent Config ── */
export async function getAiAgentConfig() {
  const res = await request('GET', '/api/method/sanha.api.staff_review.settings', null, { cache: false });
  return res.message || {};
}

export async function saveAiAgentConfig(data) {
  const res = await request('POST', '/api/method/sanha.api.staff_review.save_settings', { data: JSON.stringify(data) });
  return res.message;
}

export async function getProviderProfiles() {
  const res = await request('GET', '/api/method/sanha.api.ai_providers.list_profiles', null, { cache: false });
  return res.message || [];
}
export async function saveProviderProfile(data, name = null) {
  const res = await request('POST', '/api/method/sanha.api.ai_providers.save_profile', { data: JSON.stringify(data), name });
  return res.message;
}
export async function testProviderConnection(name) {
  const res = await request('POST', '/api/method/sanha.api.ai_providers.test_connection', { name });
  return res.message;
}
export async function disableProviderProfile(name) {
  const res = await request('POST', '/api/method/sanha.api.ai_providers.delete_profile', { name });
  return res.message;
}

export async function startStaffReview(query) {
  const res = await request('POST', '/api/method/sanha.api.staff_review.start', { query });
  return res.message;
}

export async function getStaffReviewQueries(search = '') {
  const res = await request('GET', `/api/method/sanha.api.staff_review.eligible_queries?search=${encodeURIComponent(search)}`, null, { cache: false });
  return res.message || [];
}

export async function getStaffReviewStatus(token) {
  const res = await request('GET', `/api/method/sanha.api.staff_review.status?token=${encodeURIComponent(token)}`, null, { cache: false });
  return res.message;
}

export async function getDashboardQuality(filters = []) {
  const res = await request('GET', `/api/method/sanha.api.dashboard.quality?filters=${encodeURIComponent(JSON.stringify(filters))}`, null, { cache: false });
  return res.message || { total: 0, duplicates: 0, masters: 0, unique: 0, materials: 0, clients: 0 };
}
export async function getDashboardBreakdowns(filters = []) {
  const res = await request('GET', `/api/method/sanha.api.dashboard.breakdowns?filters=${encodeURIComponent(JSON.stringify(filters))}`, null, { cache: false });
  return res.message || { clients: [], manufacturers: [], types: [] };
}
export async function getQuerySummary(query, language = 'ur') {
  const res = await request('GET', `/api/method/sanha.api.review_cache.latest?query=${encodeURIComponent(query)}&language=${language}`, null, { cache: false });
  return res.message;
}
export async function ensureQuerySummary(query, retry = false, language = 'ur', regenerate = false) {
  const res = await request('POST', '/api/method/sanha.api.review_cache.ensure', { query, retry: retry ? 1 : 0, language, regenerate: regenerate ? 1 : 0 });
  return res.message;
}
export async function getRelatedReviewDecisions(query) {
  const res = await request('GET', `/api/method/sanha.api.review_cache.related?query=${encodeURIComponent(query)}`, null, { cache: false });
  return res.message;
}

export async function getEntityCleanupStatus() {
  const res = await request('GET', '/api/method/sanha.api.entity_cleanup.status', null, { cache: false });
  return res.message;
}

export async function setEntityCleanupEnabled(enabled) {
  const res = await request('POST', '/api/method/sanha.api.entity_cleanup.set_enabled', { enabled: enabled ? 1 : 0 });
  return res.message;
}

// Similar manufacturer/supplier names and the administrator's choice of the correct spelling.
export async function getNameGroups(field = 'manufacturer', search = '') {
  const params = new URLSearchParams({ field });
  if (search) params.set('search', search);
  const res = await request('GET', `/api/method/sanha.api.entity_cleanup.name_groups?${params.toString()}`, null, { cache: false });
  return res.message;
}

export async function chooseCompanyName({ field, canonical, variants, applyExisting = true, note = '' }) {
  const res = await request('POST', '/api/method/sanha.api.entity_cleanup.choose_name', { field, canonical, variants: JSON.stringify(variants), apply_existing: applyExisting ? 1 : 0, note }, { cache: false });
  return res.message;
}

export async function clearCompanyNameChoice(names) {
  const res = await request('POST', '/api/method/sanha.api.entity_cleanup.clear_choice', { names: JSON.stringify(names) }, { cache: false });
  return res.message;
}

/* ── Data quality: fetch all distinct suppliers, manufacturers, raw materials ── */
export async function getAllEntities() {
  const queries = await getAllList('Query', {
    fields: ['supplier', 'manufacturer', 'raw_material', 'manufacturer_contact', 'supplier_contact', 'name'],
  });
  const seen = { suppliers: {}, manufacturers: {}, rawMaterials: {}, contacts: {} };
  for (const q of queries) {
    if (q.supplier)      seen.suppliers[q.supplier]      = (seen.suppliers[q.supplier] || 0) + 1;
    if (q.manufacturer)  seen.manufacturers[q.manufacturer] = (seen.manufacturers[q.manufacturer] || 0) + 1;
    if (q.raw_material)  seen.rawMaterials[q.raw_material] = (seen.rawMaterials[q.raw_material] || 0) + 1;
    if (q.manufacturer_contact) {
      if (!seen.contacts[q.manufacturer_contact]) seen.contacts[q.manufacturer_contact] = [];
      seen.contacts[q.manufacturer_contact].push(q.manufacturer || q.name);
    }
  }
  return {
    suppliers: Object.entries(seen.suppliers).sort((a, b) => b[1] - a[1]).map(([k]) => k),
    manufacturers: Object.entries(seen.manufacturers).sort((a, b) => b[1] - a[1]).map(([k]) => k),
    rawMaterials: Object.entries(seen.rawMaterials).sort((a, b) => b[1] - a[1]).map(([k]) => k),
    contacts: seen.contacts,
  };
}

/* ── Direct Frappe method call ── */
async function call(method, data = {}) {
  const res = await request('POST', `/api/method/${method}`, data);
  return res;
}

/* ── Chat with AI agent ── */
export async function askAgent(message, history = []) {
  const res = await call('sanha.api.chat.ask', { message, history });
  return res.message;
}

/* ── Data quality analysis (server-side, role-filtered) ── */
export async function getDataQuality(scope = 'all') {
  const res = await call('sanha.api.data_quality.analyze', { scope });
  return res.message;
}

// Templates for emails and portal messages; the portal email composer.
export async function listPortalTemplates(kind = '', includeDisabled = 0) {
  const params = new URLSearchParams({ include_disabled: String(includeDisabled) });
  if (kind) params.set('kind', kind);
  const res = await request('GET', `/api/method/sanha.api.templates.list_templates?${params.toString()}`, null, { cache: false });
  return res.message;
}

export async function savePortalTemplate(values) {
  const res = await request('POST', '/api/method/sanha.api.templates.save_template', { ...values, name: values.name || undefined }, { cache: false });
  return res.message;
}

export async function deletePortalTemplate(name) {
  const res = await request('POST', '/api/method/sanha.api.templates.delete_template', { name }, { cache: false });
  return res.message;
}

export async function renderPortalTemplate(template = '', query = '', client = '') {
  const params = new URLSearchParams();
  if (template) params.set('template', template);
  if (query) params.set('query', query);
  if (client) params.set('client', client);
  const res = await request('GET', `/api/method/sanha.api.templates.render?${params.toString()}`, null, { cache: false });
  return res.message;
}

export async function previewPortalEmail(body, isHtml = 0) {
  const res = await request('POST', '/api/method/sanha.api.templates.preview_email', { body, is_html: isHtml ? 1 : 0 }, { cache: false });
  return res.message;
}

export async function sendPortalEmail(values) {
  const res = await request('POST', '/api/method/sanha.api.templates.send_email', values, { cache: false });
  return res.message;
}

// Mailbox: emails pulled from the configured incoming account (Admin and Evaluation).
export async function getMailboxOverview() {
  const res = await request('GET', '/api/method/sanha.api.mailbox.overview', null, { cache: false });
  return res.message;
}

export async function listMailbox({ folder = 'inbox', search = '', unreadOnly = false, start = 0, limit = 50 } = {}) {
  const params = new URLSearchParams({ folder, start: String(start), limit: String(limit), unread_only: unreadOnly ? '1' : '0' });
  if (search) params.set('search', search);
  const res = await request('GET', `/api/method/sanha.api.mailbox.list_messages?${params.toString()}`, null, { cache: false });
  return res.message;
}

export async function getMailboxMessage(name, markSeen = 1) {
  const res = await request('GET', `/api/method/sanha.api.mailbox.get_message?name=${encodeURIComponent(name)}&mark_seen=${markSeen ? 1 : 0}`, null, { cache: false });
  return res.message;
}

export async function setMailboxSeen(name, seen) {
  const res = await request('POST', '/api/method/sanha.api.mailbox.set_seen', { name, seen: seen ? 1 : 0 }, { cache: false });
  return res.message;
}

export async function linkMailboxQuery(name, query) {
  const res = await request('POST', '/api/method/sanha.api.mailbox.link_query', { name, query }, { cache: false });
  return res.message;
}

export async function unlinkMailboxQuery(name) {
  const res = await request('POST', '/api/method/sanha.api.mailbox.unlink_query', { name }, { cache: false });
  return res.message;
}

export async function syncMailbox() {
  const res = await request('POST', '/api/method/sanha.api.mailbox.sync_now', {}, { cache: false });
  return res.message;
}

// Monthly email text (administrators): load, save or reset, and preview a draft before saving.
export async function getMonthlyEmailText() {
  const res = await request('GET', '/api/method/sanha.api.client_reminder.email_text', null, { cache: false });
  return res.message;
}

export async function saveMonthlyEmailText({ subject = '', body = '', reset = false } = {}) {
  const res = await request('POST', '/api/method/sanha.api.client_reminder.save_email_text', { subject, body, reset: reset ? 1 : 0 }, { cache: false });
  return res.message;
}

export async function previewMonthlyEmail({ client = '', body, subject } = {}) {
  const res = await request('POST', '/api/method/sanha.api.client_reminder.preview', { client, body, subject }, { cache: false });
  return res.message;
}

// Client portal account (administrators): state, repair, password with generator, details, enable/disable, reset link.
export async function getClientAccount(client) {
  const res = await request('GET', `/api/method/sanha.api.client_users.account?client=${encodeURIComponent(client)}`, null, { cache: false });
  return res.message;
}

export async function repairClientAccount(client) {
  const res = await request('POST', '/api/method/sanha.api.client_users.repair', { client }, { cache: false });
  return res.message;
}

export async function suggestClientPassword() {
  const res = await request('GET', '/api/method/sanha.api.client_users.suggest_password', null, { cache: false });
  return res.message;
}

export async function checkClientPassword(password, client) {
  const res = await request('POST', '/api/method/sanha.api.client_users.check_password', { password, client }, { cache: false });
  return res.message;
}

export async function setClientPassword(client, password) {
  const res = await request('POST', '/api/method/sanha.api.client_users.set_password', { client, password }, { cache: false });
  return res.message;
}

export async function updateClientUser(client, values) {
  const res = await request('POST', '/api/method/sanha.api.client_users.update_user', { client, ...values }, { cache: false });
  return res.message;
}

export async function sendClientResetLink(client) {
  const res = await request('POST', '/api/method/sanha.api.client_users.send_reset_link', { client }, { cache: false });
  return res.message;
}

// SANHA terminology used by every AI text (administrators).
export async function getAiGlossary() {
  const res = await request('GET', '/api/method/sanha.api.ai_terms.get_glossary', null, { cache: false });
  return res.message;
}

export async function saveAiGlossary(glossary, reset = false) {
  const res = await request('POST', '/api/method/sanha.api.ai_terms.save_glossary', { glossary, reset: reset ? 1 : 0 }, { cache: false });
  return res.message;
}

// Today's AI use per agent, and which connection each agent uses first (administrators).
export async function getAgentUsage() {
  const res = await request('GET', '/api/method/sanha.api.ai_providers.agent_usage', null, { cache: false });
  return res.message;
}

/* ── Bulk import of Queries from Excel/CSV ── */
// Downloads the import template (xlsx or csv) and saves it in the browser.
export async function downloadBulkTemplate(fmt = 'xlsx') {
  const res = await fetch(`${BASE}/api/method/sanha.api.bulk_import.template?fmt=${encodeURIComponent(fmt)}`, { headers: authHeaders(), credentials: 'include', mode: 'cors' });
  if (!res.ok) throw new Error(frappeErrorMessage(await res.json().catch(() => ({})), res.status));
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `SANHA-bulk-query-template.${fmt === 'csv' ? 'csv' : 'xlsx'}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function bulkImportPreview(filename, data, client) {
  return (await call('sanha.api.bulk_import.preview', { filename, data, client: client || null })).message;
}

/* ── Query checklist: documents each Query Type needs ── */
export async function checkQueryGuidance(values) {
  return (await call('sanha.api.query_guidance.check', { values })).message;
}

export async function getQueryTypeRules(queryType) {
  const res = await request('GET', `/api/method/sanha.api.query_guidance.rules?query_type=${encodeURIComponent(queryType)}`, null, { cache: false });
  return res.message;
}

export async function suggestQueryTypeDocuments(queryType) {
  const res = await request('GET', `/api/method/sanha.api.query_guidance.suggest?query_type=${encodeURIComponent(queryType)}`, null, { cache: false });
  return res.message;
}

export async function saveQueryTypeRules(queryType, documents, guidance) {
  return (await call('sanha.api.query_guidance.save_rules', { query_type: queryType, documents, guidance })).message;
}

/* ── Client-level AI check of the client's own documents ── */
export async function clientCheckLatest(query) {
  const res = await request('GET', `/api/method/sanha.api.client_check.latest?query=${encodeURIComponent(query)}`, null, { cache: false });
  return res.message;
}

export async function clientCheckStart(query, force = false) {
  return (await call('sanha.api.client_check.start', { query, force: force ? 1 : 0 })).message;
}

export async function clientCheckStatus(token) {
  const res = await request('GET', `/api/method/sanha.api.client_check.status?token=${encodeURIComponent(token)}`, null, { cache: false });
  return res.message;
}

export async function clientCheckEmail(query, recipient) {
  const res = await request('GET', `/api/method/sanha.api.client_check.draft_email?query=${encodeURIComponent(query)}&recipient=${encodeURIComponent(recipient)}`, null, { cache: false });
  return res.message;
}

export async function bulkImportCreate(filename, data, client, skipExisting) {
  return (await call('sanha.api.bulk_import.create', { filename, data, client: client || null, skip_existing: skipExisting ? 1 : 0 })).message;
}

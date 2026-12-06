// Shared HTTP client supporting both session cookies and sessionStorage API keys.

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const API_KEY_STORAGE = 'honeygrid_api_key';

export function getStoredApiKey() {
  try {
    return window.sessionStorage.getItem(API_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setStoredApiKey(key) {
  try {
    if (key) {
      window.sessionStorage.setItem(API_KEY_STORAGE, key.trim());
    } else {
      window.sessionStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export async function apiRequest(endpoint, options = {}) {
  const apiKey = options.apiKey ?? getStoredApiKey();
  const headers = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(apiKey ? { 'X-API-Key': apiKey } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      message = data.detail || data.message || message;
    } catch {
      // Non-JSON body
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  if (response.status === 204) return null;
  if (options.rawText) return response.text();
  return response.json();
}

export function buildQuery(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const authApi = {
  me: (apiKey) => apiRequest('/api/auth/me', apiKey ? { apiKey } : {}),
  login: (identifier, password) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: identifier, username: identifier, password }),
    }),
  signup: (username, email, password) =>
    apiRequest('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    }),
  logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
};

export const eventsApi = {
  list: (params) => apiRequest(`/api/events${buildQuery(params)}`),
  get: (eventId) => apiRequest(`/api/events/${encodeURIComponent(eventId)}`),
  annotate: (eventId, body) =>
    apiRequest(`/api/events/${encodeURIComponent(eventId)}/annotation`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  exportCsv: (params) =>
    apiRequest(`/api/events/export${buildQuery(params)}`, { rawText: true }),
  reportMd: (eventId) =>
    apiRequest(`/api/events/${encodeURIComponent(eventId)}/report`, { rawText: true }),
};

export const attackersApi = {
  list: (params) => apiRequest(`/api/attackers${buildQuery(params)}`),
  get: (ip) => apiRequest(`/api/attackers/${encodeURIComponent(ip)}`),
  events: (ip, params) =>
    apiRequest(`/api/attackers/${encodeURIComponent(ip)}/events${buildQuery(params)}`),
  timeline: (ip, hours = 24) =>
    apiRequest(`/api/attackers/${encodeURIComponent(ip)}/timeline${buildQuery({ hours })}`),
  flag: (ip, body) =>
    apiRequest(`/api/attackers/${encodeURIComponent(ip)}/flag`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

export const statisticsApi = {
  summary: () => apiRequest('/api/statistics'),
  timeline: (hours = 24) => apiRequest(`/api/statistics/timeline${buildQuery({ hours })}`),
  hourly: (hours = 24) => apiRequest(`/api/statistics/hourly${buildQuery({ hours })}`),
  topTargets: (limit = 10) => apiRequest(`/api/statistics/top-targets${buildQuery({ limit })}`),
  topSources: (limit = 10) => apiRequest(`/api/statistics/top-sources${buildQuery({ limit })}`),
  forensics: (limit = 250) => apiRequest(`/api/statistics/forensics${buildQuery({ limit })}`),
};

export const systemApi = {
  health: () => apiRequest('/api/health'),
  status: () => apiRequest('/api/system/status'),
  metrics: () => apiRequest('/api/system/metrics'),
  detectors: () => apiRequest('/api/detectors'),
  audit: (limit = 50) => apiRequest(`/api/system/audit${buildQuery({ limit })}`),
  simulate: (scenario = 'all') =>
    apiRequest('/api/system/simulate', {
      method: 'POST',
      body: JSON.stringify({ scenario }),
    }),
  probeCustom: (body) =>
    apiRequest('/api/system/probe-custom', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

export const defenseApi = {
  overview: () => apiRequest('/api/defense/overview'),
  evaluateQuarantine: (body) =>
    apiRequest('/api/defense/quarantine-evaluate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  firewallExport: (fmt = 'iptables', includeHighRisk = true) =>
    apiRequest(`/api/defense/firewall-export${buildQuery({ fmt, include_high_risk: includeHighRisk })}`, {
      rawText: fmt !== 'json',
    }),
  iocs: (limit = 300) => apiRequest(`/api/defense/iocs${buildQuery({ limit })}`),
};

export const honeyportsApi = {
  list: () => apiRequest('/api/honeyports'),
  add: (body) =>
    apiRequest('/api/honeyports/add', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (port, body) =>
    apiRequest(`/api/honeyports/${Number(port)}/update`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  remove: (port) =>
    apiRequest(`/api/honeyports/${Number(port)}`, {
      method: 'DELETE',
    }),
  probe: (port) =>
    apiRequest(`/api/honeyports/${Number(port)}/probe`, {
      method: 'POST',
    }),
};

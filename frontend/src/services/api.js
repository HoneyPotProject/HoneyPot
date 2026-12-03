
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export async function apiRequest(endpoint, options = {}) {
  const { signal, ...fetchOptions } = options;
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...fetchOptions,
    signal,
    credentials: 'include',
    headers: {
      ...fetchOptions.headers,
      ...(fetchOptions.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
    },
  });

  const contentType = response.headers.get('content-type');
  const rawBody = await response.text();

  let data = null;

  if (rawBody.trim()) {
    if (contentType?.includes('application/json')) {
      try {
        data = JSON.parse(rawBody);
      } catch {
        throw new Error(
          `Invalid JSON response (${response.status}): ${rawBody.slice(0, 200)}`
        );
      }
    } else {
      data = rawBody;
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.detail ||
      data?.message ||
      (typeof data === 'string' ? data : null) ||
      `Request failed (${response.status})`
    );
  }

  return data;
}

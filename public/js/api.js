/**
 * Minimal fetch wrapper for local API endpoints.
 */

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const options = {
    method,
    headers: {}
  };

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error('Could not reach the local server. Confirm `npm start` is running.');
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok || (data && data.ok === false)) {
    const err = new Error(data?.error || `Request failed with HTTP ${response.status}.`);
    err.code = data?.code;
    err.fetchErrors = data?.fetchErrors;
    throw err;
  }

  return data;
}

export async function downloadCsvFromApi(filename, headers, rows) {
  const response = await fetch('/api/export-csv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, headers, rows })
  });

  if (!response.ok) {
    throw new Error('Failed to generate CSV download.');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

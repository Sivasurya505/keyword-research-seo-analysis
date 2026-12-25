/**
 * Safe server-side webpage fetcher with SSRF protection, timeouts,
 * redirect validation, content-type enforcement, and size limits.
 */

import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB HTML cap
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

export function isPrivateOrReservedIp(ip) {
  if (!ip) return true;
  const normalized = ip.toLowerCase().trim();

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // link-local
    }
    if (normalized.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(normalized.slice('::ffff:'.length));
    }
    return false;
  }

  return true;
}

export function validateExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, code: 'INVALID_URL', message: 'Please enter a valid http:// or https:// URL.' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'The URL format is invalid. Include the full protocol, e.g. https://example.com.'
    };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_PROTOCOL',
      message: `Unsupported protocol "${parsed.protocol}". Only http:// and https:// URLs are allowed.`
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return {
      ok: false,
      code: 'BLOCKED_HOST',
      message: 'Fetching local or internal network addresses is blocked for security.'
    };
  }

  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    return {
      ok: false,
      code: 'BLOCKED_HOST',
      message: 'Fetching private or reserved IP addresses is blocked for security.'
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      code: 'BLOCKED_CREDENTIALS',
      message: 'URLs containing embedded credentials are not allowed.'
    };
  }

  return { ok: true, url: parsed };
}

async function assertPublicDns(hostname) {
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw Object.assign(new Error('Private or reserved IP addresses are blocked for security.'), {
        code: 'BLOCKED_HOST'
      });
    }
    return;
  }

  let records;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch (err) {
    throw Object.assign(
      new Error(`Could not resolve domain "${hostname}". Check spelling or your internet connection.`),
      { code: 'DNS_ERROR', cause: err }
    );
  }

  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw Object.assign(
      new Error('The target domain resolves to a private or reserved network address and was blocked.'),
      { code: 'BLOCKED_HOST' }
    );
  }
}

async function readBodyWithLimit(response, maxBytes) {
  const reader = response.body?.getReader?.();
  if (!reader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw Object.assign(new Error('The webpage HTML exceeds the 2 MB safety limit. Paste HTML instead.'), {
        code: 'TOO_LARGE'
      });
    }
    return text;
  }

  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw Object.assign(new Error('The webpage HTML exceeds the 2 MB safety limit. Paste HTML instead.'), {
        code: 'TOO_LARGE'
      });
    }
    chunks.push(Buffer.from(value));
  }

  return Buffer.concat(chunks).toString('utf8');
}

export async function fetchSafeHtml(rawUrl) {
  let currentUrl = rawUrl;
  let redirects = 0;

  while (true) {
    const validation = validateExternalUrl(currentUrl);
    if (!validation.ok) {
      return {
        ok: false,
        code: validation.code,
        error: validation.message
      };
    }

    const urlObj = validation.url;

    try {
      await assertPublicDns(urlObj.hostname);
    } catch (err) {
      return {
        ok: false,
        code: err.code || 'DNS_ERROR',
        error: err.message
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let response;
    try {
      response = await fetch(urlObj.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'KeywordResearchSEOAnalysisPortfolio/1.0 (+educational-local-tool)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1'
        }
      });
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        return {
          ok: false,
          code: 'TIMEOUT',
          error: `Request timed out after ${TIMEOUT_MS / 1000}s. The site may be slow or blocking automated requests. Try pasting the page HTML directly.`
        };
      }
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        error: 'Network request failed. Your environment may block outbound requests or the site may be unreachable. You can paste the page HTML directly to analyze it offline.'
      };
    }

    clearTimeout(timer);

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location || redirects >= MAX_REDIRECTS) {
        return {
          ok: false,
          code: 'REDIRECT_LIMIT',
          error: 'Too many redirects or invalid redirect target. Try entering the final URL or pasting HTML.'
        };
      }
      redirects += 1;
      currentUrl = new URL(location, urlObj).toString();
      continue;
    }

    if (!response.ok) {
      const statusHints = {
        401: 'The page requires authentication.',
        403: 'Access was denied (403 Forbidden). Many sites block non-browser requests — paste the page HTML manually instead.',
        404: 'Page not found (404). Verify the URL.',
        429: 'Rate-limited by the target website (429 Too Many Requests). Try again later or paste the HTML.'
      };
      return {
        ok: false,
        code: `HTTP_${response.status}`,
        status: response.status,
        error:
          statusHints[response.status] ||
          `The website returned HTTP ${response.status}. Try pasting the page HTML manually.`
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return {
        ok: false,
        code: 'NOT_HTML',
        error: `Expected an HTML page but received "${contentType || 'unknown content type'}".`
      };
    }

    const contentLength = Number(response.headers.get('content-length') || '0');
    if (contentLength > MAX_BYTES) {
      return {
        ok: false,
        code: 'TOO_LARGE',
        error: 'The webpage HTML exceeds the 2 MB safety limit. Paste HTML instead.'
      };
    }

    try {
      const html = await readBodyWithLimit(response, MAX_BYTES);
      return {
        ok: true,
        url: urlObj.toString(),
        status: response.status,
        contentType,
        html
      };
    } catch (err) {
      return {
        ok: false,
        code: err.code || 'READ_ERROR',
        error: err.message
      };
    }
  }
}

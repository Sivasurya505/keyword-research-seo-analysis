/**
 * Local HTTP server for "Keyword Research & SEO Competitor Analysis Tool".
 * Built with Node.js built-in modules + Cheerio for safe HTML parsing.
 * No external API keys required; no Google scraping performed.
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  analyzeKeywordDensity,
  analyzeOnPageSeo,
  comparePages
} from './src/seoEngine.js';
import { fetchSafeHtml } from './src/urlFetcher.js';
import { buildCsv } from './src/csvUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_JSON_BODY = 5 * 1024 * 1024; // 5 MB (supports pasting multiple HTML pages)

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function sendSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
  );
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_JSON_BODY) {
        reject(Object.assign(new Error('Request payload exceeds the 5 MB limit.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON request body.'), { statusCode: 400 }));
      }
    });

    req.on('error', reject);
  });
}

async function resolvePageHtml(entry) {
  const hasHtml = typeof entry?.html === 'string' && entry.html.trim().length > 0;
  const hasUrl = typeof entry?.url === 'string' && entry.url.trim().length > 0;

  if (hasHtml) {
    return {
      ok: true,
      source: 'pasted-html',
      url: hasUrl ? entry.url.trim() : '',
      label: entry.label || (hasUrl ? entry.url.trim() : ''),
      html: entry.html
    };
  }

  if (!hasUrl) {
    return {
      ok: false,
      error: 'Provide either a webpage URL or paste HTML content.'
    };
  }

  const fetched = await fetchSafeHtml(entry.url.trim());
  if (!fetched.ok) {
    return {
      ok: false,
      code: fetched.code,
      error: fetched.error
    };
  }

  return {
    ok: true,
    source: 'live-fetch',
    url: fetched.url,
    label: entry.label || fetched.url,
    html: fetched.html
  };
}

async function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      service: 'Keyword Research & SEO Competitor Analysis Tool',
      version: '1.0.0',
      node: process.version
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/density') {
    const body = await readJsonBody(req);
    const text = typeof body.text === 'string' ? body.text : '';
    if (!text.trim()) {
      sendJson(res, 400, { ok: false, error: 'Please paste website content or text to analyze.' });
      return;
    }
    const result = analyzeKeywordDensity(text, body.targetKeywords || []);
    sendJson(res, 200, { ok: true, result });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/onpage') {
    const body = await readJsonBody(req);
    const resolved = await resolvePageHtml(body);
    if (!resolved.ok) {
      sendJson(res, 400, { ok: false, code: resolved.code, error: resolved.error });
      return;
    }
    const result = analyzeOnPageSeo(resolved.html, {
      url: resolved.url,
      targetKeyword: body.targetKeyword || ''
    });
    sendJson(res, 200, {
      ok: true,
      source: resolved.source,
      result
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/compare') {
    const body = await readJsonBody(req);
    const pagesInput = Array.isArray(body.pages) ? body.pages : [];
    if (pagesInput.length < 2) {
      sendJson(res, 400, { ok: false, error: 'Add at least two pages (URL or pasted HTML) to run a comparison.' });
      return;
    }
    if (pagesInput.length > 5) {
      sendJson(res, 400, { ok: false, error: 'Compare up to 5 pages at a time.' });
      return;
    }

    const resolvedPages = [];
    const fetchErrors = [];

    for (let i = 0; i < pagesInput.length; i += 1) {
      const entry = pagesInput[i];
      const label = (entry?.label || '').trim() || `Page ${i + 1}`;
      const resolved = await resolvePageHtml(entry);
      if (!resolved.ok) {
        fetchErrors.push({ index: i, label, code: resolved.code, error: resolved.error });
      } else {
        resolvedPages.push({
          label: resolved.label || label,
          url: resolved.url,
          html: resolved.html,
          source: resolved.source
        });
      }
    }

    if (resolvedPages.length < 2) {
      sendJson(res, 400, {
        ok: false,
        error: 'At least two valid pages are needed for comparison. Review the errors below or paste HTML directly.',
        fetchErrors
      });
      return;
    }

    const result = comparePages(resolvedPages, body.targetKeywords || []);
    sendJson(res, 200, {
      ok: true,
      fetchErrors,
      sources: resolvedPages.map((p) => ({ label: p.label, url: p.url, source: p.source })),
      result
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/export-csv') {
    const body = await readJsonBody(req);
    const headers = Array.isArray(body.headers) ? body.headers : [];
    const rows = Array.isArray(body.rows) ? body.rows : [];
    const filename = String(body.filename || 'seo-export.csv').replace(/[^a-zA-Z0-9._-]/g, '_');
    const csv = buildCsv(headers, rows);
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename.endsWith('.csv') ? filename : `${filename}.csv`}"`,
      'Cache-Control': 'no-store'
    });
    res.end(`\uFEFF${csv}`);
    return;
  }

  sendJson(res, 404, { ok: false, error: 'API endpoint not found.' });
}

async function serveStatic(res, pathname) {
  let reqPath = pathname === '/' ? '/index.html' : pathname;
  try {
    reqPath = decodeURIComponent(reqPath);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Malformed URL path.' });
    return;
  }

  const safePath = path.normalize(path.join(PUBLIC_DIR, reqPath));
  if (!safePath.startsWith(PUBLIC_DIR + path.sep) && safePath !== path.join(PUBLIC_DIR, 'index.html')) {
    sendJson(res, 403, { ok: false, error: 'Forbidden.' });
    return;
  }

  try {
    const data = await fs.readFile(safePath);
    const ext = path.extname(safePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'max-age=300'
    });
    res.end(data);
  } catch {
    sendJson(res, 404, { ok: false, error: 'File not found.' });
  }
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    sendSecurityHeaders(res);

    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid request URL.' });
      return;
    }

    try {
      if (parsedUrl.pathname.startsWith('/api/')) {
        await handleApi(req, res, parsedUrl.pathname);
      } else if (req.method === 'GET' || req.method === 'HEAD') {
        await serveStatic(res, parsedUrl.pathname);
      } else {
        sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      }
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, {
        ok: false,
        error: status < 500 ? err.message : 'An unexpected server error occurred.'
      });
    }
  });
}

if (path.resolve(process.argv[1] || '') === __filename) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`Keyword Research & SEO Competitor Analysis Tool running at http://${HOST}:${PORT}`);
  });
}

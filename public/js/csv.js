/**
 * Browser-side CSV parsing & validation for keyword imports.
 */

const VALID_INTENTS = new Set(['Informational', 'Navigational', 'Commercial', 'Transactional']);

export function normalizeIntent(value) {
  const clean = String(value || '').trim().toLowerCase();
  for (const intent of VALID_INTENTS) {
    if (intent.toLowerCase() === clean) return intent;
  }
  if (clean.startsWith('info')) return 'Informational';
  if (clean.startsWith('nav')) return 'Navigational';
  if (clean.startsWith('comm')) return 'Commercial';
  if (clean.startsWith('trans')) return 'Transactional';
  return 'Informational';
}

export function parseCsvText(input) {
  const text = String(input || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function parseKeywordsFromCsv(text) {
  const rows = parseCsvText(text);
  if (!rows.length) return [];

  const first = rows[0].map((c) => c.trim().toLowerCase());
  const hasHeader =
    first.includes('keyword') || first.includes('topic') || first.includes('intent');

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const kwIdx = hasHeader && first.indexOf('keyword') >= 0 ? first.indexOf('keyword') : 0;
  const topicIdx = hasHeader && first.indexOf('topic') >= 0 ? first.indexOf('topic') : 1;
  const intentIdx = hasHeader && first.indexOf('intent') >= 0 ? first.indexOf('intent') : 2;
  const notesIdx = hasHeader && first.indexOf('notes') >= 0 ? first.indexOf('notes') : 3;

  return dataRows
    .map((cells) => ({
      keyword: (cells[kwIdx] || '').replace(/^'/, '').trim(),
      topic: (cells[topicIdx] || 'General').replace(/^'/, '').trim() || 'General',
      intent: normalizeIntent((cells[intentIdx] || '').replace(/^'/, '')),
      notes: (cells[notesIdx] || '').replace(/^'/, '').trim()
    }))
    .filter((item) => item.keyword.length > 0);
}

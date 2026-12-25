import test from 'node:test';
import assert from 'node:assert/strict';

import {
  analyzeKeywordDensity,
  analyzeOnPageSeo,
  comparePages,
  computeDensityPercent,
  extractTextFromHtml
} from '../src/seoEngine.js';
import { buildCsv, parseCsv } from '../src/csvUtils.js';
import { isPrivateOrReservedIp, validateExternalUrl } from '../src/urlFetcher.js';
import { buildReportRows, REPORT_CSV_HEADERS } from '../public/js/reportBuilder.js';

test('computeDensityPercent calculates single and multi-word phrase density accurately', () => {
  assert.equal(computeDensityPercent(4, 100, 1), 4);
  assert.equal(computeDensityPercent(2, 100, 3), 6);
  assert.equal(computeDensityPercent(0, 100, 1), 0);
  assert.equal(computeDensityPercent(2, 0, 1), 0);
});

test('analyzeKeywordDensity counts words, phrases, and target keyword frequency', () => {
  const text = [
    'Technical SEO helps search engines crawl websites.',
    'A technical SEO checklist improves crawl efficiency and site speed.',
    'Use internal linking alongside technical SEO audits to support readers.'
  ].join(' ');

  const result = analyzeKeywordDensity(text, ['technical seo', 'missing phrase']);
  assert.ok(result.totalWords > 20);

  const tech = result.targetResults.find((r) => r.keyword === 'technical seo');
  assert.equal(tech.count, 3);
  assert.ok(tech.density > 0);

  const missing = result.targetResults.find((r) => r.keyword === 'missing phrase');
  assert.equal(missing.count, 0);
  assert.equal(missing.status, 'missing');

  assert.ok(result.topTwoWordPhrases.some((p) => p.term === 'technical seo' && p.count === 3));
});

test('analyzeKeywordDensity flags high repetition on 50+ word content without claiming Google rule', () => {
  const repeated = Array(10).fill('widgets').join(' ');
  const filler = Array(20).fill('helpful guide content for online shoppers').join(' ');
  const result = analyzeKeywordDensity(`${repeated} ${filler}`, ['widgets']);

  const widgets = result.targetResults[0];
  assert.equal(widgets.status, 'high-repetition');
  assert.ok(result.stuffingAlerts.some((a) => a.term === 'widgets'));
  assert.match(result.methodologyNote, /no fixed/i);
});

test('analyzeOnPageSeo safely strips scripts/styles and extracts title & meta description', () => {
  const html = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <title>Practical SEO Checklist for Beginners</title>
        <meta name="description" content="Learn on-page SEO basics including title tags, meta descriptions, heading structure, and clean internal linking for beginner analysts." />
        <script>alert('should never execute');</script>
        <style>body { color: red; }</style>
      </head>
      <body>
        <h1>Practical SEO Checklist</h1>
        <p>Readable body text without script noise.</p>
        <script>window.evil = 123;</script>
      </body>
    </html>
  `;

  const text = extractTextFromHtml(html);
  assert.ok(!text.includes('should never execute'));
  assert.ok(!text.includes('color: red'));
  assert.ok(text.includes('Readable body text'));

  const audit = analyzeOnPageSeo(html, { targetKeyword: 'seo checklist' });
  assert.equal(audit.title, 'Practical SEO Checklist for Beginners');
  assert.equal(audit.titleLength, 37);
  assert.equal(audit.titleCount, 1);
  assert.equal(audit.metaDescriptionCount, 1);
  assert.equal(audit.keywordPlacement.inTitle, true);
  assert.equal(audit.keywordPlacement.inH1, true);
});

test('analyzeOnPageSeo extracts H1, H2, H3 headings and flags missing/duplicate elements', () => {
  const html = `
    <html>
      <head>
        <title>One</title>
        <title>Duplicate Title</title>
      </head>
      <body>
        <h2>Overview</h2>
        <h3>Subtopic</h3>
        <h2>Overview</h2>
        <img src="a.png" />
        <img src="b.png" alt="Valid alt" />
      </body>
    </html>
  `;

  const audit = analyzeOnPageSeo(html);
  assert.equal(audit.titleCount, 2);
  assert.equal(audit.metaDescription, '');
  assert.equal(audit.headingCounts.h1, 0);
  assert.equal(audit.headingCounts.h2, 2);
  assert.equal(audit.headingCounts.h3, 1);
  assert.equal(audit.duplicateHeadings.length, 1);
  assert.equal(audit.imagesTotal, 2);
  assert.equal(audit.imagesMissingAlt, 1);

  assert.ok(audit.findings.some((f) => f.status === 'issue' && /missing <h1>/i.test(f.detail)));
  assert.ok(audit.findings.some((f) => f.status === 'issue' && /missing meta description/i.test(f.detail)));
  assert.ok(audit.findings.some((f) => /duplicate <title>/i.test(f.detail)));
});

test('comparePages identifies keyword coverage and content gaps accurately', () => {
  const baseline = {
    label: 'My Site',
    html: `<html><head><title>SEO Tips</title></head><body><h1>SEO Tips</h1><p>Basic guide on search optimization for small sites.</p></body></html>`
  };
  const competitor = {
    label: 'Rival Site',
    html: `
      <html>
        <head><title>SEO Audit Checklist & Core Web Vitals</title></head>
        <body>
          <h1>SEO Audit Checklist</h1>
          <h2>Core Web Vitals</h2>
          <h2>Internal Linking</h2>
          <p>A thorough guide covering core web vitals, internal linking, and structured headings across your website.</p>
          <p>Core web vitals and internal linking help improve user experience and crawl clarity.</p>
        </body>
      </html>
    `
  };

  const diff = comparePages([baseline, competitor], ['core web vitals', 'internal linking']);
  assert.equal(diff.pages.length, 2);
  assert.equal(diff.pages[0].keywordCoverage[0].present, false);
  assert.equal(diff.pages[1].keywordCoverage[0].present, true);
  assert.ok(diff.contentGaps.some((g) => g.type === 'Target Keyword Gap' && g.item === 'core web vitals'));
  assert.ok(diff.contentGaps.some((g) => g.type === 'Target Keyword Gap' && g.item === 'internal linking'));
});

test('CSV helpers escape quotes and neutralize spreadsheet formula injection', () => {
  const csv = buildCsv(
    ['keyword', 'notes'],
    [
      ['=SUM(A1:A2)', 'contains "quotes", commas'],
      ['seo checklist', 'plain']
    ]
  );

  assert.ok(csv.includes("'=SUM(A1:A2)"));
  const parsed = parseCsv(csv);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[1][1], 'contains "quotes", commas');
});

test('validateExternalUrl blocks SSRF targets and non-http protocols', () => {
  assert.equal(validateExternalUrl('http://localhost:3000').ok, false);
  assert.equal(validateExternalUrl('http://127.0.0.1/secret').ok, false);
  assert.equal(validateExternalUrl('http://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateExternalUrl('file:///etc/passwd').ok, false);
  assert.equal(validateExternalUrl('not-a-url').ok, false);
  assert.equal(validateExternalUrl('https://user:pass@example.com').ok, false);
  assert.equal(validateExternalUrl('https://example.com/blog').ok, true);

  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);
});

test('buildReportRows includes all 4 modules and separates verified findings from recommendations', () => {
  const keywords = [
    { keyword: 'technical seo checklist', topic: 'Technical SEO', intent: 'Informational', notes: 'Blog idea', addedAt: '2026-12-25' },
    { keyword: 'hire seo analyst', topic: 'Services', intent: 'Transactional', notes: '', addedAt: '2026-12-25' }
  ];
  const lastDensity = analyzeKeywordDensity(
    'Technical SEO checklist improves crawl speed. Technical SEO checklist helps audits.',
    ['technical seo checklist']
  );
  const lastOnPage = {
    source: 'pasted-html',
    result: analyzeOnPageSeo(
      '<html><head><title>Short</title></head><body><h1>Main Heading</h1><p>Body text for testing.</p></body></html>',
      { url: 'https://example.com/test', targetKeyword: 'main heading' }
    )
  };
  const lastComparison = {
    fetchErrors: [{ label: 'Blocked Site', error: 'HTTP 403 Forbidden' }],
    result: comparePages(
      [
        { label: 'Your Page', html: '<html><title>A</title><body><h1>A</h1><p>Brief intro.</p></body></html>' },
        { label: 'Competitor A', html: '<html><title>Core Web Vitals Guide</title><body><h1>Core Web Vitals</h1><h2>Speed</h2><p>Core web vitals guide explains speed metrics.</p></body></html>' }
      ],
      ['core web vitals']
    )
  };

  const rows = buildReportRows({ keywords, lastDensity, lastOnPage, lastComparison });

  // Keyword Management actual entries included
  assert.ok(rows.some((r) => r.section === 'Keyword Inventory' && r.status === 'KEYWORD' && r.item === 'technical seo checklist'));
  assert.ok(rows.some((r) => r.section === 'Keyword Inventory' && r.status === 'KEYWORD' && r.item === 'hire seo analyst'));

  // Keyword Density target results and phrases included
  assert.ok(rows.some((r) => r.section === 'Keyword Density' && r.item === 'Target keyword: technical seo checklist'));
  assert.ok(rows.some((r) => r.section === 'Keyword Density' && r.item === 'Top single words'));

  // On-Page Audit summary, keyword placement, findings, and recommendations included
  assert.ok(rows.some((r) => r.section === 'On-Page Audit' && r.item.startsWith('Audited page:')));
  assert.ok(rows.some((r) => r.section === 'On-Page Audit' && r.item === 'Keyword placement: main heading'));
  assert.ok(rows.some((r) => r.section === 'On-Page Audit' && r.kind === 'Verified Finding' && r.item === 'Meta Description'));
  assert.ok(rows.some((r) => r.section === 'On-Page Audit' && r.kind === 'Recommendation'));

  // Competitor Analysis per-page summary, keyword coverage, skipped page, and gaps included
  assert.ok(rows.some((r) => r.section === 'Competitor Analysis' && r.status === 'PAGE' && r.item === 'Competitor A'));
  assert.ok(rows.some((r) => r.section === 'Competitor Analysis' && r.status === 'COVERAGE' && r.item === 'Keyword coverage: core web vitals'));
  assert.ok(rows.some((r) => r.section === 'Competitor Analysis' && r.status === 'SKIPPED' && r.item === 'Skipped page: Blocked Site'));
  assert.ok(rows.some((r) => r.section === 'Competitor Analysis' && r.kind === 'Recommendation' && r.status === 'Gap'));

  // Round-trip through CSV builder
  const csv = buildCsv(REPORT_CSV_HEADERS, rows.map((r) => [r.section, r.kind, r.status, r.item, r.detail]));
  const parsed = parseCsv(csv);
  assert.equal(parsed.length, rows.length + 1);
});

test('buildReportRows reflects the latest analysis data without stale entries', () => {
  const firstDensity = analyzeKeywordDensity('Old keyword alpha appears twice alpha.', ['alpha']);
  const secondDensity = analyzeKeywordDensity('New keyword beta appears twice beta.', ['beta']);

  const firstRows = buildReportRows({ lastDensity: firstDensity });
  const latestRows = buildReportRows({ lastDensity: secondDensity });

  assert.ok(firstRows.some((r) => r.item === 'Target keyword: alpha'));
  assert.ok(!latestRows.some((r) => r.item === 'Target keyword: alpha'));
  assert.ok(latestRows.some((r) => r.item === 'Target keyword: beta'));
});

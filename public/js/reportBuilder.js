/**
 * Pure report row builder shared by the SEO Report UI, CSV export, and unit tests.
 * Uses only actual latest analysis state — never invents missing metrics.
 * Separates "Verified Finding" rows from "Recommendation" rows.
 */

export const REPORT_CSV_HEADERS = [
  'Section',
  'Type',
  'StatusOrPriority',
  'Item',
  'Detail'
];

export function buildReportRows({
  keywords = [],
  lastDensity = null,
  lastOnPage = null,
  lastComparison = null
} = {}) {
  const rows = [];

  /* 1. Keyword Management */
  if (Array.isArray(keywords) && keywords.length > 0) {
    const topics = [...new Set(keywords.map((k) => k.topic || 'General'))];
    const intentCounts = {
      Informational: 0,
      Navigational: 0,
      Commercial: 0,
      Transactional: 0
    };
    for (const kw of keywords) {
      if (intentCounts[kw.intent] !== undefined) intentCounts[kw.intent] += 1;
    }
    const intentSummary = Object.entries(intentCounts)
      .filter(([, count]) => count > 0)
      .map(([intent, count]) => `${intent}: ${count}`)
      .join(', ');

    rows.push({
      section: 'Keyword Inventory',
      kind: 'Verified Finding',
      status: 'INFO',
      item: `${keywords.length} tracked keyword(s)`,
      detail: `Topics: ${topics.join(', ')}${intentSummary ? ` | Intents: ${intentSummary}` : ''}`
    });

    for (const kw of keywords) {
      const details = [
        `Topic: ${kw.topic || 'General'}`,
        `Intent: ${kw.intent || 'Informational'}`
      ];
      if (kw.notes) details.push(`Notes: ${kw.notes}`);
      if (kw.addedAt) details.push(`Added: ${kw.addedAt}`);

      rows.push({
        section: 'Keyword Inventory',
        kind: 'Verified Finding',
        status: 'KEYWORD',
        item: kw.keyword,
        detail: details.join(' | ')
      });
    }
  }

  /* 2. Keyword Density Analysis */
  if (lastDensity) {
    rows.push({
      section: 'Keyword Density',
      kind: 'Verified Finding',
      status: 'INFO',
      item: `Analyzed ${lastDensity.totalWords} words`,
      detail: `${lastDensity.uniqueWords} unique words; ${lastDensity.characterCount ?? 0} characters; ${(lastDensity.stuffingAlerts || []).length} repetition alert(s).`
    });

    for (const target of lastDensity.targetResults || []) {
      const statusLabel = target.status === 'high-repetition'
        ? 'HIGH-REPETITION'
        : target.status === 'watch'
          ? 'WATCH'
          : target.status === 'missing'
            ? 'MISSING'
            : 'OK';

      rows.push({
        section: 'Keyword Density',
        kind: 'Verified Finding',
        status: statusLabel,
        item: `Target keyword: ${target.keyword}`,
        detail: `Count: ${target.count} | Density: ${target.density}% | ${target.note}`
      });
    }

    if ((lastDensity.topWords || []).length > 0) {
      rows.push({
        section: 'Keyword Density',
        kind: 'Verified Finding',
        status: 'INFO',
        item: 'Top single words',
        detail: lastDensity.topWords
          .slice(0, 10)
          .map((w) => `${w.term} (${w.count}x, ${w.density}%)`)
          .join('; ')
      });
    }

    if ((lastDensity.topTwoWordPhrases || []).length > 0) {
      rows.push({
        section: 'Keyword Density',
        kind: 'Verified Finding',
        status: 'INFO',
        item: 'Top 2-word phrases',
        detail: lastDensity.topTwoWordPhrases
          .slice(0, 5)
          .map((p) => `${p.term} (${p.count}x, ${p.density}%)`)
          .join('; ')
      });
    }

    if ((lastDensity.topThreeWordPhrases || []).length > 0) {
      rows.push({
        section: 'Keyword Density',
        kind: 'Verified Finding',
        status: 'INFO',
        item: 'Top 3-word phrases',
        detail: lastDensity.topThreeWordPhrases
          .slice(0, 5)
          .map((p) => `${p.term} (${p.count}x, ${p.density}%)`)
          .join('; ')
      });
    }

    for (const alert of lastDensity.stuffingAlerts || []) {
      rows.push({
        section: 'Keyword Density',
        kind: 'Recommendation',
        status: 'Review',
        item: `Review "${alert.term}" (${alert.density}%)`,
        detail: alert.message
      });
    }
  }

  /* 3. On-Page SEO Audit */
  if (lastOnPage?.result) {
    const res = lastOnPage.result;
    const sourceLabel = lastOnPage.source === 'live-fetch' ? 'Live URL fetch' : 'Pasted HTML';
    const targetRef = res.url ? `${res.url} (${sourceLabel})` : sourceLabel;

    rows.push({
      section: 'On-Page Audit',
      kind: 'Verified Finding',
      status: 'INFO',
      item: `Audited page: ${targetRef}`,
      detail: `Title: "${res.title || '(Missing)'}" (${res.titleLength} chars) | Meta Desc: ${res.metaDescriptionLength} chars | Words: ${res.wordCount} | H1/H2/H3: ${res.headingCounts.h1}/${res.headingCounts.h2}/${res.headingCounts.h3} | Images missing alt: ${res.imagesMissingAlt}/${res.imagesTotal}`
    });

    if (res.keywordPlacement) {
      const kp = res.keywordPlacement;
      rows.push({
        section: 'On-Page Audit',
        kind: 'Verified Finding',
        status: 'INFO',
        item: `Keyword placement: ${kp.keyword}`,
        detail: `Title: ${kp.inTitle ? 'Yes' : 'No'} | Meta Desc: ${kp.inDescription ? 'Yes' : 'No'} | H1: ${kp.inH1 ? 'Yes' : 'No'} | H2/H3: ${kp.inH2OrH3 ? 'Yes' : 'No'} | Body: ${kp.bodyCount}x (${kp.bodyDensity}%)`
      });
    }

    for (const f of res.findings || []) {
      rows.push({
        section: 'On-Page Audit',
        kind: 'Verified Finding',
        status: String(f.status || 'info').toUpperCase(),
        item: f.category,
        detail: f.detail
      });
    }

    for (const rec of res.recommendations || []) {
      rows.push({
        section: 'On-Page Audit',
        kind: 'Recommendation',
        status: rec.priority,
        item: rec.area,
        detail: rec.suggestion
      });
    }
  }

  /* 4. Competitor Analysis */
  if (lastComparison?.result) {
    const comp = lastComparison.result;
    const pages = comp.pages || [];

    rows.push({
      section: 'Competitor Analysis',
      kind: 'Verified Finding',
      status: 'INFO',
      item: `Compared ${pages.length} pages`,
      detail: pages
        .map((p) => `${p.label}: ${p.wordCount} words, ${p.totalHeadings} headings`)
        .join(' | ')
    });

    for (const p of pages) {
      rows.push({
        section: 'Competitor Analysis',
        kind: 'Verified Finding',
        status: 'PAGE',
        item: p.label,
        detail: `Title: "${p.title || '(Missing)'}" (${p.titleLength} chars) | Meta Desc: ${p.metaDescriptionLength} chars | Words: ${p.wordCount} | H1/H2/H3: ${p.headingCounts.h1}/${p.headingCounts.h2}/${p.headingCounts.h3} | Images missing alt: ${p.imagesMissingAlt}/${p.imagesTotal}`
      });
    }

    for (const kw of comp.targetKeywords || []) {
      const coverage = pages
        .map((p) => {
          const hit = (p.keywordCoverage || []).find((k) => k.keyword === kw);
          if (!hit || !hit.present) return `${p.label}: Missing`;
          const tags = [];
          if (hit.inTitle) tags.push('Title');
          if (hit.inHeadings) tags.push('Heading');
          return `${p.label}: ${hit.count}x (${hit.density}%)${tags.length ? ` [${tags.join(', ')}]` : ''}`;
        })
        .join(' | ');

      rows.push({
        section: 'Competitor Analysis',
        kind: 'Verified Finding',
        status: 'COVERAGE',
        item: `Keyword coverage: ${kw}`,
        detail: coverage
      });
    }

    for (const err of lastComparison.fetchErrors || []) {
      rows.push({
        section: 'Competitor Analysis',
        kind: 'Verified Finding',
        status: 'SKIPPED',
        item: `Skipped page: ${err.label}`,
        detail: err.error
      });
    }

    for (const gap of comp.contentGaps || []) {
      rows.push({
        section: 'Competitor Analysis',
        kind: 'Recommendation',
        status: 'Gap',
        item: `${gap.type}: ${gap.item}`,
        detail: gap.detail
      });
    }
  }

  return rows;
}

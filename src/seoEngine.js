/**
 * Core SEO analysis engine.
 * - Safe HTML parsing using Cheerio (parse5) — never executes scripts.
 * - Pure, deterministic calculations with transparent heuristics.
 */

import * as cheerio from 'cheerio';

export const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'done', 'down', 'during',
  'each', 'few', 'for', 'from', 'further', 'had', 'has', 'have', 'having',
  'he', 'her', 'here', 'hers', 'herself', 'him', 'himself', 'his', 'how',
  'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'll', 'me',
  'more', 'most', 'my', 'myself', 'no', 'nor', 'not', 'now', 'of', 'off',
  'on', 'once', 'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out',
  'over', 'own', 're', 's', 'same', 'she', 'should', 'so', 'some', 'such',
  't', 'than', 'that', 'the', 'their', 'theirs', 'them', 'themselves', 'then',
  'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too', 'under',
  'until', 'up', 've', 'very', 'was', 'we', 'were', 'what', 'when', 'where',
  'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you',
  'your', 'yours', 'yourself', 'yourselves', 'also', 'may', 'might', 'must',
  'about', 'above', 'after', 'again', 'against', 'all', 'am', 'any', 'because',
  'before', 'below', 'between', 'both', 'get', 'gets', 'got', 'make', 'makes',
  'one', 'two', 'using', 'use', 'used', 'well', 'way', 'even', 'new'
]);

export function normalizeText(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeWords(text) {
  const cleaned = String(text ?? '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ');

  return cleaned
    .split(/[\s]+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length >= 2 && /[a-z0-9\p{L}]/u.test(w));
}

export function countPhraseOccurrences(words, phrase) {
  const phraseTokens = tokenizeWords(phrase);
  if (!phraseTokens.length || words.length < phraseTokens.length) return 0;

  let count = 0;
  const maxStart = words.length - phraseTokens.length;
  for (let i = 0; i <= maxStart; i += 1) {
    let match = true;
    for (let j = 0; j < phraseTokens.length; j += 1) {
      if (words[i + j] !== phraseTokens[j]) {
        match = false;
        break;
      }
    }
    if (match) count += 1;
  }
  return count;
}

export function computeDensityPercent(occurrences, totalWords, phraseLength = 1) {
  if (!totalWords || occurrences <= 0) return 0;
  const raw = ((occurrences * phraseLength) / totalWords) * 100;
  return Number(raw.toFixed(2));
}

function buildNgrams(words, n, { ignoreStopWordsEdges = true, minCount = 2 } = {}) {
  const counts = new Map();
  if (words.length < n) return [];

  for (let i = 0; i <= words.length - n; i += 1) {
    const slice = words.slice(i, i + n);
    if (n === 1 && STOP_WORDS.has(slice[0])) continue;
    if (ignoreStopWordsEdges && n > 1) {
      if (STOP_WORDS.has(slice[0]) || STOP_WORDS.has(slice[slice.length - 1])) continue;
    }
    const key = slice.join(' ');
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return [...counts.entries()]
    .filter(([, count]) => count >= minCount)
    .map(([term, count]) => ({
      term,
      count,
      density: computeDensityPercent(count, words.length, n)
    }))
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term));
}

/**
 * Analyze keyword density and term frequency on plain text.
 * Note: Flags high repetition as a readability review prompt — NOT a fixed Google ranking rule.
 */
export function analyzeKeywordDensity(text, targetKeywords = []) {
  const normalized = normalizeText(text);
  const words = tokenizeWords(normalized);
  const totalWords = words.length;
  const uniqueWords = new Set(words).size;

  const minSingleCount = totalWords >= 40 ? 2 : 1;
  const topWords = buildNgrams(words, 1, { minCount: minSingleCount }).slice(0, 15);
  const topTwoWordPhrases = buildNgrams(words, 2, { minCount: 2 }).slice(0, 12);
  const topThreeWordPhrases = buildNgrams(words, 3, { minCount: 2 }).slice(0, 10);

  const normalizedTargets = [...new Set(
    (Array.isArray(targetKeywords) ? targetKeywords : String(targetKeywords || '').split(/[,\n]/))
      .map((k) => normalizeText(k))
      .filter(Boolean)
  )];

  const targetResults = normalizedTargets.map((keyword) => {
    const phraseTokens = tokenizeWords(keyword);
    const count = countPhraseOccurrences(words, keyword);
    const density = computeDensityPercent(count, totalWords, phraseTokens.length || 1);
    const stuffingFlag = evaluateStuffingHeuristic(count, density, totalWords, phraseTokens.length || 1);
    return {
      keyword,
      wordCount: phraseTokens.length,
      count,
      density,
      status: stuffingFlag.level,
      note: stuffingFlag.note
    };
  });

  const stuffingAlerts = [];

  for (const item of targetResults) {
    if (item.status === 'high-repetition') {
      stuffingAlerts.push({
        term: item.keyword,
        type: 'target',
        count: item.count,
        density: item.density,
        message: item.note
      });
    }
  }

  for (const word of topWords) {
    const check = evaluateStuffingHeuristic(word.count, word.density, totalWords, 1);
    if (check.level === 'high-repetition' && !stuffingAlerts.some((a) => a.term.toLowerCase() === word.term)) {
      stuffingAlerts.push({
        term: word.term,
        type: 'word',
        count: word.count,
        density: word.density,
        message: check.note
      });
    }
  }

  for (const phrase of [...topTwoWordPhrases, ...topThreeWordPhrases]) {
    const check = evaluateStuffingHeuristic(phrase.count, phrase.density, totalWords, phrase.term.split(' ').length);
    if (check.level === 'high-repetition' && !stuffingAlerts.some((a) => a.term.toLowerCase() === phrase.term)) {
      stuffingAlerts.push({
        term: phrase.term,
        type: 'phrase',
        count: phrase.count,
        density: phrase.density,
        message: check.note
      });
    }
  }

  return {
    totalWords,
    uniqueWords,
    characterCount: normalized.length,
    targetResults,
    topWords,
    topTwoWordPhrases,
    topThreeWordPhrases,
    stuffingAlerts,
    methodologyNote:
      'There is no fixed "ideal" keyword density rule in Google Search. High-repetition flags (>4% for single words or >3% for phrases in texts of 50+ words, minimum 4 occurrences) are editorial prompts to check readability and avoid unnatural keyword stuffing.'
  };
}

function evaluateStuffingHeuristic(count, density, totalWords, phraseLength) {
  if (count === 0) {
    return {
      level: 'missing',
      note: 'Not found in the analyzed text.'
    };
  }
  if (totalWords < 50) {
    return {
      level: 'ok',
      note: 'Sample text is short (<50 words); repetition checks are informational only.'
    };
  }
  const threshold = phraseLength === 1 ? 4.0 : 3.0;
  if (density > threshold && count >= 4) {
    return {
      level: 'high-repetition',
      note: `Repeats ${count} times (${density}% of words). Review for natural phrasing and possible over-optimization — not a strict Google penalty threshold.`
    };
  }
  if (density > (phraseLength === 1 ? 2.5 : 2.0) && count >= 3) {
    return {
      level: 'watch',
      note: `Moderately frequent (${count} times, ${density}%). Ensure it reads naturally for users.`
    };
  }
  return {
    level: 'ok',
    note: 'Frequency looks natural for the length of the content.'
  };
}

function stripNonContentElements($) {
  $('script, style, noscript, template, iframe, svg, canvas, head').remove();
}

export function extractTextFromHtml(html) {
  const $ = cheerio.load(String(html ?? ''));
  stripNonContentElements($);
  const bodyRoot = $('body').length ? $('body') : $.root();
  return normalizeText(bodyRoot.text());
}

/**
 * Safely parse HTML and audit on-page SEO signals.
 */
export function analyzeOnPageSeo(html, { url = '', targetKeyword = '' } = {}) {
  const rawHtml = String(html ?? '');
  const $ = cheerio.load(rawHtml);

  const titles = $('title')
    .map((_, el) => normalizeText($(el).text()))
    .get();
  const title = titles[0] || '';
  const titleLength = title.length;

  const metaDescriptions = $('meta')
    .filter((_, el) => ($(el).attr('name') || '').toLowerCase().trim() === 'description')
    .map((_, el) => normalizeText($(el).attr('content') || ''))
    .get();
  const metaDescription = metaDescriptions[0] || '';
  const metaDescriptionLength = metaDescription.length;

  const canonical = normalizeText($('link[rel="canonical"]').first().attr('href') || '');
  const robotsMeta = normalizeText($('meta[name="robots"]').first().attr('content') || '');
  const lang = normalizeText($('html').attr('lang') || '');

  const extractHeadings = (tag) =>
    $(tag)
      .map((_, el) => normalizeText($(el).text()))
      .get()
      .filter(Boolean);

  const h1 = extractHeadings('h1');
  const h2 = extractHeadings('h2');
  const h3 = extractHeadings('h3');

  const headingCounts = { h1: h1.length, h2: h2.length, h3: h3.length };
  const allHeadings = [...h1, ...h2, ...h3];
  const seenHeadings = new Map();
  const duplicateHeadings = [];

  for (const h of allHeadings) {
    const key = h.toLowerCase();
    seenHeadings.set(key, (seenHeadings.get(key) || 0) + 1);
  }
  for (const [text, count] of seenHeadings.entries()) {
    if (count > 1) {
      duplicateHeadings.push({ text, count });
    }
  }

  const imagesTotal = $('img').length;
  const imagesMissingAlt = $('img').filter((_, el) => {
    const alt = $(el).attr('alt');
    return alt === undefined || normalizeText(alt) === '';
  }).length;

  const bodyText = extractTextFromHtml(rawHtml);
  const words = tokenizeWords(bodyText);
  const wordCount = words.length;

  const normalizedKeyword = normalizeText(targetKeyword);
  let keywordPlacement = null;
  if (normalizedKeyword) {
    const kwLower = normalizedKeyword.toLowerCase();
    const inTitle = title.toLowerCase().includes(kwLower);
    const inDescription = metaDescription.toLowerCase().includes(kwLower);
    const inH1 = h1.some((text) => text.toLowerCase().includes(kwLower));
    const inH2OrH3 = [...h2, ...h3].some((text) => text.toLowerCase().includes(kwLower));
    const bodyCount = countPhraseOccurrences(words, normalizedKeyword);
    const bodyDensity = computeDensityPercent(bodyCount, wordCount, tokenizeWords(normalizedKeyword).length || 1);

    keywordPlacement = {
      keyword: normalizedKeyword,
      inTitle,
      inDescription,
      inH1,
      inH2OrH3,
      bodyCount,
      bodyDensity
    };
  }

  const findings = [];
  const recommendations = [];

  // Title checks
  if (!title) {
    findings.push({ category: 'Title Tag', status: 'issue', detail: 'Missing <title> tag.' });
    recommendations.push({
      priority: 'High',
      area: 'Title Tag',
      suggestion: 'Add a unique, descriptive <title> tag (roughly 50–60 characters) summarizing the page topic and user intent.'
    });
  } else {
    if (titles.length > 1) {
      findings.push({
        category: 'Title Tag',
        status: 'warning',
        detail: `Duplicate <title> tags detected (${titles.length} tags found).`
      });
      recommendations.push({
        priority: 'High',
        area: 'Title Tag',
        suggestion: 'Keep only one <title> tag inside <head> so search engines receive an unambiguous page title.'
      });
    }
    if (titleLength < 30) {
      findings.push({ category: 'Title Tag', status: 'warning', detail: `Title is short (${titleLength} characters).` });
      recommendations.push({
        priority: 'Medium',
        area: 'Title Tag',
        suggestion: 'Expand the title with useful context (target topic, value proposition, or brand) so it stands out in search results.'
      });
    } else if (titleLength > 60) {
      findings.push({
        category: 'Title Tag',
        status: 'warning',
        detail: `Title is long (${titleLength} characters) and may truncate in search snippets.`
      });
      recommendations.push({
        priority: 'Medium',
        area: 'Title Tag',
        suggestion: 'Tighten the title closer to 50–60 characters and put the main topic near the start to minimize snippet truncation.'
      });
    } else {
      findings.push({ category: 'Title Tag', status: 'pass', detail: `Single <title> tag found (${titleLength} characters).` });
    }
  }

  // Meta description checks
  if (!metaDescription) {
    findings.push({ category: 'Meta Description', status: 'issue', detail: 'Missing meta description tag.' });
    recommendations.push({
      priority: 'High',
      area: 'Meta Description',
      suggestion: 'Add a concise meta description (roughly 120–160 characters) explaining what readers will gain from the page.'
    });
  } else {
    if (metaDescriptions.length > 1) {
      findings.push({
        category: 'Meta Description',
        status: 'warning',
        detail: `Duplicate meta description tags detected (${metaDescriptions.length} tags found).`
      });
      recommendations.push({
        priority: 'Medium',
        area: 'Meta Description',
        suggestion: 'Consolidate duplicate meta description tags into a single accurate summary.'
      });
    }
    if (metaDescriptionLength < 70) {
      findings.push({
        category: 'Meta Description',
        status: 'warning',
        detail: `Meta description is short (${metaDescriptionLength} characters).`
      });
      recommendations.push({
        priority: 'Low',
        area: 'Meta Description',
        suggestion: 'Consider writing a fuller description (120–160 characters) to better communicate relevance and improve click-through rate.'
      });
    } else if (metaDescriptionLength > 160) {
      findings.push({
        category: 'Meta Description',
        status: 'warning',
        detail: `Meta description is long (${metaDescriptionLength} characters) and may truncate in SERPs.`
      });
      recommendations.push({
        priority: 'Low',
        area: 'Meta Description',
        suggestion: 'Trim the meta description toward 120–160 characters so key details remain visible.'
      });
    } else {
      findings.push({
        category: 'Meta Description',
        status: 'pass',
        detail: `Single meta description found (${metaDescriptionLength} characters).`
      });
    }
  }

  // Heading checks
  if (h1.length === 0) {
    findings.push({ category: 'Headings', status: 'issue', detail: 'Missing <h1> heading.' });
    recommendations.push({
      priority: 'High',
      area: 'Heading Structure',
      suggestion: 'Add one clear <h1> heading describing the primary subject of the page.'
    });
  } else if (h1.length > 1) {
    findings.push({ category: 'Headings', status: 'warning', detail: `Multiple <h1> headings found (${h1.length}).` });
    recommendations.push({
      priority: 'Medium',
      area: 'Heading Structure',
      suggestion: 'Use a single primary <h1> where practical and organize supporting sections under <h2> and <h3>.'
    });
  } else {
    findings.push({ category: 'Headings', status: 'pass', detail: 'Single <h1> heading found.' });
  }

  if (h2.length === 0 && wordCount >= 150) {
    findings.push({ category: 'Headings', status: 'warning', detail: 'No <h2> subheadings found on a multi-paragraph page.' });
    recommendations.push({
      priority: 'Medium',
      area: 'Heading Structure',
      suggestion: 'Break long content into scannable sections using descriptive <h2> and <h3> subheadings.'
    });
  }

  if (h3.length > 0 && h2.length === 0) {
    findings.push({ category: 'Headings', status: 'warning', detail: '<h3> headings appear without any <h2> headings.' });
    recommendations.push({
      priority: 'Low',
      area: 'Heading Structure',
      suggestion: 'Maintain logical heading hierarchy (H1 → H2 → H3) for accessibility and clear document structure.'
    });
  }

  if (duplicateHeadings.length > 0) {
    const dupSummary = duplicateHeadings.map((d) => `"${d.text}" (${d.count}x)`).join(', ');
    findings.push({ category: 'Headings', status: 'warning', detail: `Duplicate heading text found: ${dupSummary}.` });
    recommendations.push({
      priority: 'Low',
      area: 'Heading Structure',
      suggestion: 'Make heading labels distinct so readers and search engines can tell each section apart.'
    });
  }

  // Image alt check
  if (imagesTotal > 0) {
    if (imagesMissingAlt > 0) {
      findings.push({
        category: 'Images',
        status: 'warning',
        detail: `${imagesMissingAlt} of ${imagesTotal} <img> element(s) are missing descriptive alt text.`
      });
      recommendations.push({
        priority: 'Medium',
        area: 'Image Accessibility & SEO',
        suggestion: 'Add concise, descriptive alt text to informative images (leave alt="" only for purely decorative images).'
      });
    } else {
      findings.push({ category: 'Images', status: 'pass', detail: `All ${imagesTotal} <img> element(s) include alt text.` });
    }
  }

  // Word count check
  if (wordCount < 100) {
    findings.push({
      category: 'Content Length',
      status: 'warning',
      detail: `Extracted visible text is thin (${wordCount} words).`
    });
    recommendations.push({
      priority: 'Medium',
      area: 'Content Depth',
      suggestion: 'Verify whether the page is client-rendered (JavaScript-only) or genuinely short; expand content only if needed to answer user intent.'
    });
  } else {
    findings.push({ category: 'Content Length', status: 'pass', detail: `${wordCount} visible body words extracted.` });
  }

  // Canonical check
  if (canonical) {
    findings.push({ category: 'Technical', status: 'pass', detail: `Canonical link specified: ${canonical}` });
  } else {
    findings.push({ category: 'Technical', status: 'info', detail: 'No canonical link tag detected.' });
  }

  // Keyword placement suggestions
  if (keywordPlacement) {
    if (!keywordPlacement.inTitle) {
      recommendations.push({
        priority: 'Medium',
        area: 'Target Keyword',
        suggestion: `Consider naturally including "${keywordPlacement.keyword}" (or a close variant) in the <title> tag.`
      });
    }
    if (!keywordPlacement.inH1) {
      recommendations.push({
        priority: 'Medium',
        area: 'Target Keyword',
        suggestion: `Consider reflecting "${keywordPlacement.keyword}" (or a close synonym) in the main <h1> heading.`
      });
    }
    if (!keywordPlacement.inDescription) {
      recommendations.push({
        priority: 'Low',
        area: 'Target Keyword',
        suggestion: `Consider mentioning "${keywordPlacement.keyword}" naturally in the meta description to align with searcher queries.`
      });
    }
  }

  return {
    url,
    title,
    titleCount: titles.length,
    titleLength,
    metaDescription,
    metaDescriptionCount: metaDescriptions.length,
    metaDescriptionLength,
    canonical,
    robotsMeta,
    lang,
    h1,
    h2,
    h3,
    headingCounts,
    duplicateHeadings,
    imagesTotal,
    imagesMissingAlt,
    wordCount,
    keywordPlacement,
    findings,
    recommendations
  };
}

/**
 * Compare two or more parsed pages side-by-side.
 * Never fabricates missing competitor data — compares only extracted content.
 */
export function comparePages(pagesInput, targetKeywords = []) {
  const normalizedTargets = [...new Set(
    (Array.isArray(targetKeywords) ? targetKeywords : String(targetKeywords || '').split(/[,\n]/))
      .map((k) => normalizeText(k))
      .filter(Boolean)
  )];

  const pages = pagesInput.map((item, idx) => {
    const label = normalizeText(item.label) || item.url || `Page ${idx + 1}`;
    const audit = analyzeOnPageSeo(item.html, { url: item.url || '' });
    const bodyText = extractTextFromHtml(item.html);
    const words = tokenizeWords(bodyText);

    const keywordCoverage = normalizedTargets.map((keyword) => {
      const count = countPhraseOccurrences(words, keyword);
      const density = computeDensityPercent(count, words.length, tokenizeWords(keyword).length || 1);
      const inTitle = audit.title.toLowerCase().includes(keyword.toLowerCase());
      const inHeadings = [...audit.h1, ...audit.h2, ...audit.h3].some((h) =>
        h.toLowerCase().includes(keyword.toLowerCase())
      );
      return {
        keyword,
        count,
        density,
        inTitle,
        inHeadings,
        present: count > 0 || inTitle || inHeadings
      };
    });

    const topTerms = buildNgrams(words, 1, { minCount: words.length >= 40 ? 2 : 1 }).slice(0, 20);
    const topPhrases = buildNgrams(words, 2, { minCount: 2 }).slice(0, 10);

    return {
      label,
      url: item.url || '',
      title: audit.title,
      titleLength: audit.titleLength,
      metaDescription: audit.metaDescription,
      metaDescriptionLength: audit.metaDescriptionLength,
      wordCount: audit.wordCount,
      headingCounts: audit.headingCounts,
      totalHeadings: audit.headingCounts.h1 + audit.headingCounts.h2 + audit.headingCounts.h3,
      h1: audit.h1,
      h2: audit.h2,
      h3: audit.h3,
      imagesTotal: audit.imagesTotal,
      imagesMissingAlt: audit.imagesMissingAlt,
      keywordCoverage,
      topTerms,
      topPhrases
    };
  });

  // Identify content gaps relative to the first page ("Your Page") if 2+ pages exist
  const contentGaps = [];
  const primary = pages[0];
  const competitors = pages.slice(1);

  if (primary && competitors.length > 0) {
    // 1. Missing target keywords covered by competitors
    for (const kw of normalizedTargets) {
      const primaryCov = primary.keywordCoverage.find((k) => k.keyword === kw);
      const compHits = competitors.filter((c) => {
        const hit = c.keywordCoverage.find((k) => k.keyword === kw);
        return hit && hit.present;
      });
      if ((!primaryCov || !primaryCov.present) && compHits.length > 0) {
        contentGaps.push({
          type: 'Target Keyword Gap',
          item: kw,
          detail: `Covered by ${compHits.map((c) => c.label).join(', ')} but missing from ${primary.label}.`
        });
      }
    }

    // 2. Recurring terms in competitors absent from primary page
    const primaryTermSet = new Set(primary.topTerms.map((t) => t.term));
    const primaryBodyLower = [...primary.h1, ...primary.h2, ...primary.h3, primary.title].join(' ').toLowerCase();
    const competitorTermPresence = new Map();

    for (const comp of competitors) {
      for (const t of comp.topTerms.slice(0, 12)) {
        if (!primaryTermSet.has(t.term) && !primaryBodyLower.includes(t.term)) {
          if (!competitorTermPresence.has(t.term)) {
            competitorTermPresence.set(t.term, new Set());
          }
          competitorTermPresence.get(t.term).add(comp.label);
        }
      }
    }

    const termGaps = [...competitorTermPresence.entries()]
      .sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))
      .slice(0, 8);

    for (const [term, labels] of termGaps) {
      contentGaps.push({
        type: 'Topic / Term Difference',
        item: term,
        detail: `Frequent term in ${[...labels].join(', ')} that does not prominently appear in ${primary.label}.`
      });
    }

    // 3. Heading & word count differences
    const avgCompWords = Math.round(
      competitors.reduce((sum, c) => sum + c.wordCount, 0) / competitors.length
    );
    const avgCompHeadings = Number(
      (competitors.reduce((sum, c) => sum + c.totalHeadings, 0) / competitors.length).toFixed(1)
    );

    if (avgCompWords > 0 && primary.wordCount < avgCompWords * 0.7) {
      contentGaps.push({
        type: 'Content Depth Difference',
        item: `${primary.wordCount} vs ${avgCompWords} avg words`,
        detail: `${primary.label} is shorter than the competitor average (${avgCompWords} words). Check whether important subtopics are missing rather than adding filler.`
      });
    }

    if (avgCompHeadings > 0 && primary.totalHeadings < avgCompHeadings) {
      contentGaps.push({
        type: 'Structure Difference',
        item: `${primary.totalHeadings} vs ${avgCompHeadings} avg headings`,
        detail: `${primary.label} has fewer H1–H3 headings than the competitor average (${avgCompHeadings}).`
      });
    }
  }

  return {
    pages,
    targetKeywords: normalizedTargets,
    contentGaps
  };
}

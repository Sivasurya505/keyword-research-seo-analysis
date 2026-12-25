/**
 * Keyword Research & Competitor SEO Analysis — Frontend Controller.
 * All user-supplied text is rendered with textContent (no raw HTML injection).
 */

import { apiRequest, downloadCsvFromApi } from './api.js';
import { parseKeywordsFromCsv, normalizeIntent } from './csv.js';
import { renderHorizontalBarChart } from './charts.js';
import {
  SAMPLE_KEYWORDS,
  SAMPLE_DENSITY_TEXT,
  SAMPLE_ONPAGE_HTML,
  SAMPLE_COMPARISON_PAGES
} from './samples.js';
import { buildReportRows, REPORT_CSV_HEADERS } from './reportBuilder.js';

const STORAGE_KEY = 'seo_analyst_portfolio_keywords_v1';

const TAB_META = {
  keywords: {
    title: 'Keyword Management',
    subtitle: 'Organize target keywords by topic cluster and search intent, with CSV import/export.'
  },
  density: {
    title: 'Keyword Density Analyzer',
    subtitle: 'Measure term frequency, recurring phrases, and review potential over-optimization.'
  },
  onpage: {
    title: 'On-Page SEO Analyzer',
    subtitle: 'Safely parse a webpage URL or pasted HTML to inspect title, meta description, and headings.'
  },
  competitors: {
    title: 'Competitor Analysis',
    subtitle: 'Compare titles, headings, word counts, and keyword coverage side by side.'
  },
  report: {
    title: 'SEO Report',
    subtitle: 'Consolidated findings separating verified measurements from analyst recommendations.'
  }
};

const state = {
  keywords: loadKeywords(),
  lastDensity: null,
  lastOnPage: null,
  lastComparison: null,
  compSlots: [
    { label: 'Your Page', url: '', html: '' },
    { label: 'Competitor 1', url: '', html: '' }
  ]
};

/* ---------- DOM Helpers ---------- */

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === null || val === undefined || val === false) continue;
    if (key === 'className') node.className = val;
    else if (key === 'textContent') node.textContent = String(val);
    else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (val === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(val));
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

let toastTimer = null;
function showToast(message) {
  const banner = document.getElementById('toastBanner');
  banner.textContent = message;
  banner.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => banner.classList.add('hidden'), 3800);
}

function showError(id, message, extraErrors = []) {
  const box = document.getElementById(id);
  clear(box);
  box.appendChild(el('strong', { textContent: message }));
  if (extraErrors.length) {
    const list = el('ul', { className: 'clean-list' });
    for (const err of extraErrors) {
      list.appendChild(el('li', { textContent: `${err.label}: ${err.error}` }));
    }
    box.appendChild(list);
  }
  box.classList.remove('hidden');
}

function hideError(id) {
  const box = document.getElementById(id);
  clear(box);
  box.classList.add('hidden');
}

function intentBadgeClass(intent) {
  switch (intent) {
    case 'Informational': return 'badge badge-info';
    case 'Navigational': return 'badge badge-nav';
    case 'Commercial': return 'badge badge-comm';
    case 'Transactional': return 'badge badge-trans';
    default: return 'badge badge-neutral';
  }
}

function statusBadge(status) {
  const map = {
    pass: ['badge badge-pass', 'Pass'],
    warning: ['badge badge-warning', 'Review'],
    issue: ['badge badge-issue', 'Issue'],
    info: ['badge badge-neutral', 'Info'],
    ok: ['badge badge-pass', 'Natural'],
    watch: ['badge badge-warning', 'Watch'],
    'high-repetition': ['badge badge-issue', 'High Repetition'],
    missing: ['badge badge-neutral', 'Not Found']
  };
  const [cls, label] = map[status] || ['badge badge-neutral', status];
  return el('span', { className: cls, textContent: label });
}

function metricCard(label, value, sub = '') {
  return el('div', { className: 'metric-card' }, [
    el('div', { className: 'metric-label', textContent: label }),
    el('div', { className: 'metric-value', textContent: value }),
    sub ? el('div', { className: 'metric-sub', textContent: sub }) : null
  ]);
}

/* ---------- Persistence ---------- */

function loadKeywords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveKeywords() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.keywords));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/* ---------- Navigation ---------- */

function switchTab(tabId) {
  if (!TAB_META[tabId]) return;

  document.querySelectorAll('.nav-item').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  document.querySelectorAll('.panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabId}`);
  });

  document.getElementById('pageTitle').textContent = TAB_META[tabId].title;
  document.getElementById('pageSubtitle').textContent = TAB_META[tabId].subtitle;
  document.getElementById('sidebar').classList.remove('open');

  if (tabId === 'report') {
    renderReport();
  }
}

/* ---------- Module 1: Keyword Management ---------- */

function renderKeywordModule() {
  const metricsEl = document.getElementById('keywordMetrics');
  clear(metricsEl);

  const counts = {
    Informational: 0,
    Navigational: 0,
    Commercial: 0,
    Transactional: 0
  };
  const topicsMap = new Map();

  for (const item of state.keywords) {
    if (counts[item.intent] !== undefined) counts[item.intent] += 1;
    if (!topicsMap.has(item.topic)) topicsMap.set(item.topic, []);
    topicsMap.get(item.topic).push(item);
  }

  metricsEl.appendChild(metricCard('Total Keywords', state.keywords.length, `${topicsMap.size} topic group(s)`));
  metricsEl.appendChild(metricCard('Informational', counts.Informational, 'Learn / research queries'));
  metricsEl.appendChild(metricCard('Commercial', counts.Commercial, 'Compare / evaluate queries'));
  metricsEl.appendChild(metricCard('Transactional', counts.Transactional, 'Action / purchase queries'));
  metricsEl.appendChild(metricCard('Navigational', counts.Navigational, 'Brand / destination queries'));

  // Populate topic filter
  const topicFilter = document.getElementById('kwFilterTopic');
  const prevTopic = topicFilter.value;
  clear(topicFilter);
  topicFilter.appendChild(el('option', { value: '', textContent: 'All Topics' }));
  for (const topic of [...topicsMap.keys()].sort((a, b) => a.localeCompare(b))) {
    topicFilter.appendChild(el('option', { value: topic, textContent: topic }));
  }
  topicFilter.value = topicsMap.has(prevTopic) ? prevTopic : '';

  // Filter rows
  const search = document.getElementById('kwSearch').value.trim().toLowerCase();
  const intentFilter = document.getElementById('kwFilterIntent').value;
  const selectedTopic = topicFilter.value;

  const filtered = state.keywords.filter((item) => {
    if (selectedTopic && item.topic !== selectedTopic) return false;
    if (intentFilter && item.intent !== intentFilter) return false;
    if (
      search &&
      !item.keyword.toLowerCase().includes(search) &&
      !item.topic.toLowerCase().includes(search) &&
      !(item.notes || '').toLowerCase().includes(search)
    ) {
      return false;
    }
    return true;
  });

  const tbody = document.getElementById('keywordTableBody');
  clear(tbody);

  if (!filtered.length) {
    tbody.appendChild(
      el('tr', {}, [
        el('td', {
          colSpan: 6,
          className: 'empty-cell',
          textContent: state.keywords.length
            ? 'No keywords match your current filter.'
            : 'No keywords yet. Add one above or click "Load Sample Data" for a demo.'
        })
      ])
    );
  } else {
    for (const item of filtered) {
      tbody.appendChild(
        el('tr', {}, [
          el('td', {}, [el('strong', { textContent: item.keyword })]),
          el('td', { textContent: item.topic }),
          el('td', {}, [el('span', { className: intentBadgeClass(item.intent), textContent: item.intent })]),
          el('td', { textContent: item.notes || '—' }),
          el('td', { textContent: item.addedAt || '—' }),
          el('td', { className: 'col-actions' }, [
            el('button', {
              type: 'button',
              className: 'btn btn-danger-outline btn-sm',
              textContent: 'Delete',
              onClick: () => deleteKeyword(item.id)
            })
          ])
        ])
      );
    }
  }

  // Grouped topic cards
  const groupContainer = document.getElementById('topicGroupsContainer');
  clear(groupContainer);
  if (!topicsMap.size) {
    groupContainer.appendChild(el('p', { className: 'helper-text', textContent: 'Topic groups will appear once keywords are added.' }));
  } else {
    for (const [topic, items] of [...topicsMap.entries()].sort((a, b) => b[1].length - a[1].length)) {
      groupContainer.appendChild(
        el('div', { className: 'topic-card' }, [
          el('h3', {}, [
            el('span', { textContent: topic }),
            el('span', { className: 'badge badge-neutral', textContent: `${items.length}` })
          ]),
          el('div', { className: 'chip-list' }, items.map((i) => el('span', { className: 'chip', textContent: i.keyword })))
        ])
      );
    }
  }
}

function addKeywordEntry({ keyword, topic, intent, notes = '' }) {
  const cleanKw = String(keyword || '').trim();
  const cleanTopic = String(topic || '').trim() || 'General';
  if (!cleanKw) return false;

  const exists = state.keywords.some(
    (item) => item.keyword.toLowerCase() === cleanKw.toLowerCase()
  );
  if (exists) return false;

  state.keywords.unshift({
    id: makeId(),
    keyword: cleanKw,
    topic: cleanTopic,
    intent: normalizeIntent(intent),
    notes: String(notes || '').trim(),
    addedAt: new Date().toISOString().slice(0, 10)
  });
  return true;
}

function deleteKeyword(id) {
  state.keywords = state.keywords.filter((item) => item.id !== id);
  saveKeywords();
  renderKeywordModule();
  showToast('Keyword removed.');
}

/* ---------- Module 2: Keyword Density ---------- */

function renderDensityResults(data) {
  const container = document.getElementById('densityResults');
  clear(container);

  const metrics = el('div', { className: 'metrics-grid' }, [
    metricCard('Total Words', data.totalWords, 'Tokenized words analyzed'),
    metricCard('Unique Words', data.uniqueWords, 'Vocabulary diversity'),
    metricCard('Characters', data.characterCount, 'Normalized text length'),
    metricCard(
      'Repetition Flags',
      data.stuffingAlerts.length,
      data.stuffingAlerts.length ? 'Review readability below' : 'No high-repetition flags'
    )
  ]);
  container.appendChild(metrics);

  container.appendChild(
    el('div', { className: 'alert alert-info', textContent: data.methodologyNote })
  );

  if (data.stuffingAlerts.length) {
    const alertCard = el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Possible Keyword Stuffing / High Repetition Alerts' })]),
      el(
        'ul',
        { className: 'finding-list' },
        data.stuffingAlerts.map((alert) =>
          el('li', { className: 'finding-item' }, [
            statusBadge('high-repetition'),
            el('div', {}, [
              el('strong', { textContent: `${alert.term} (${alert.count}x, ${alert.density}%)` }),
              el('p', { className: 'helper-text', textContent: alert.message })
            ])
          ])
        )
      )
    ]);
    container.appendChild(alertCard);
  }

  if (data.targetResults.length) {
    container.appendChild(
      el('div', { className: 'card' }, [
        el('div', { className: 'card-header' }, [el('h2', { textContent: 'Target Keyword Density' })]),
        buildDensityTable(
          data.targetResults.map((r) => [
            el('strong', { textContent: r.keyword }),
            String(r.count),
            `${r.density}%`,
            statusBadge(r.status),
            r.note
          ]),
          ['Target Keyword', 'Count', 'Density', 'Status', 'Editorial Note']
        )
      ])
    );
  }

  const grid = el('div', { className: 'grid-2' });

  // Top single words chart + table
  grid.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Top Single Words (Stop Words Filtered)' })]),
      renderHorizontalBarChart(
        data.topWords.slice(0, 8).map((w) => ({ label: w.term, value: w.count })),
        { valueSuffix: 'x' }
      ),
      buildDensityTable(
        data.topWords.map((w) => [w.term, String(w.count), `${w.density}%`]),
        ['Word', 'Count', 'Density']
      )
    ])
  );

  // Phrases
  const phraseCard = el('div', { className: 'card' }, [
    el('div', { className: 'card-header' }, [el('h2', { textContent: 'Frequent 2-Word & 3-Word Phrases' })]),
    el('h3', { textContent: '2-Word Phrases', className: 'helper-text' }),
    buildDensityTable(
      data.topTwoWordPhrases.map((p) => [p.term, String(p.count), `${p.density}%`]),
      ['Phrase', 'Count', 'Density'],
      'No repeated 2-word phrases found.'
    ),
    el('h3', { textContent: '3-Word Phrases', className: 'helper-text' }),
    buildDensityTable(
      data.topThreeWordPhrases.map((p) => [p.term, String(p.count), `${p.density}%`]),
      ['Phrase', 'Count', 'Density'],
      'No repeated 3-word phrases found.'
    )
  ]);
  grid.appendChild(phraseCard);

  container.appendChild(grid);
  container.classList.remove('hidden');
}

function buildDensityTable(rows, headers, emptyText = 'No terms detected.') {
  const table = el('table', {}, [
    el('thead', {}, [el('tr', {}, headers.map((h) => el('th', { textContent: h })))]),
    el(
      'tbody',
      {},
      rows.length
        ? rows.map((r) => el('tr', {}, r.map((cell) => el('td', {}, [cell]))))
        : [el('tr', {}, [el('td', { colSpan: headers.length, className: 'empty-cell', textContent: emptyText })])]
    )
  ]);
  return el('div', { className: 'table-wrap' }, [table]);
}

/* ---------- Module 3: On-Page SEO ---------- */

function renderOnPageResults(data, source) {
  const container = document.getElementById('onPageResults');
  clear(container);

  const sourceLabel = source === 'live-fetch' ? 'Fetched Live URL' : 'Pasted HTML';
  const metrics = el('div', { className: 'metrics-grid' }, [
    metricCard('Title Length', `${data.titleLength} chars`, data.titleCount > 1 ? `Duplicate (${data.titleCount})` : `${data.titleCount} tag found`),
    metricCard('Meta Desc Length', `${data.metaDescriptionLength} chars`, data.metaDescriptionCount > 1 ? `Duplicate (${data.metaDescriptionCount})` : `${data.metaDescriptionCount} tag found`),
    metricCard('Word Count', data.wordCount, `Source: ${sourceLabel}`),
    metricCard('Headings (H1–H3)', `${data.headingCounts.h1} / ${data.headingCounts.h2} / ${data.headingCounts.h3}`, `${data.duplicateHeadings.length} duplicate label(s)`),
    metricCard('Images Missing Alt', `${data.imagesMissingAlt}/${data.imagesTotal}`, 'Alt attribute check')
  ]);
  container.appendChild(metrics);

  // SERP-style preview
  container.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Search Snippet Preview (Extracted Metadata)' })]),
      el('div', { className: 'meta-preview' }, [
        el('div', { className: 'serp-url', textContent: data.url || 'https://example.com (pasted HTML)' }),
        el('div', { className: 'serp-title', textContent: data.title || '(Missing <title> tag)' }),
        el('div', { className: 'serp-desc', textContent: data.metaDescription || '(Missing meta description)' })
      ]),
      el('p', {
        className: 'helper-text',
        textContent: `Canonical: ${data.canonical || 'Not specified'}  |  Meta Robots: ${data.robotsMeta || 'Not specified'}  |  HTML lang: ${data.lang || 'Not specified'}`
      })
    ])
  );

  // Keyword placement if provided
  if (data.keywordPlacement) {
    const kp = data.keywordPlacement;
    container.appendChild(
      el('div', { className: 'card' }, [
        el('div', { className: 'card-header' }, [el('h2', { textContent: `Target Keyword Check: "${kp.keyword}"` })]),
        buildDensityTable(
          [[
            kp.inTitle ? statusBadge('pass') : statusBadge('warning'),
            kp.inDescription ? statusBadge('pass') : statusBadge('warning'),
            kp.inH1 ? statusBadge('pass') : statusBadge('warning'),
            kp.inH2OrH3 ? statusBadge('pass') : statusBadge('info'),
            `${kp.bodyCount}x (${kp.bodyDensity}%)`
          ]],
          ['In Title', 'In Meta Desc', 'In H1', 'In H2/H3', 'Body Frequency']
        )
      ])
    );
  }

  // Verified findings vs Recommendations
  const split = el('div', { className: 'grid-2' }, [
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Verified Findings' })]),
      el(
        'ul',
        { className: 'finding-list' },
        data.findings.map((f) =>
          el('li', { className: 'finding-item' }, [
            statusBadge(f.status),
            el('div', {}, [
              el('strong', { textContent: f.category }),
              el('p', { className: 'helper-text', textContent: f.detail })
            ])
          ])
        )
      )
    ]),
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Optimization Recommendations' })]),
      data.recommendations.length
        ? el(
            'ul',
            { className: 'rec-list' },
            data.recommendations.map((rec) =>
              el('li', { className: 'rec-item' }, [
                el('span', {
                  className: `badge ${rec.priority === 'High' ? 'badge-issue' : rec.priority === 'Medium' ? 'badge-warning' : 'badge-neutral'}`,
                  textContent: rec.priority
                }),
                el('div', {}, [
                  el('strong', { textContent: rec.area }),
                  el('p', { className: 'helper-text', textContent: rec.suggestion })
                ])
              ])
            )
          )
        : el('p', { className: 'helper-text', textContent: 'No major on-page issues detected in the provided HTML.' })
    ])
  ]);
  container.appendChild(split);

  // Headings outline
  const headingItems = [
    ...data.h1.map((t) => ({ tag: 'H1', text: t })),
    ...data.h2.map((t) => ({ tag: 'H2', text: t })),
    ...data.h3.map((t) => ({ tag: 'H3', text: t }))
  ];
  container.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Extracted Heading Outline (H1, H2, H3)' })]),
      headingItems.length
        ? el(
            'ul',
            { className: 'heading-list' },
            headingItems.map((h) =>
              el('li', { className: 'heading-item' }, [
                el('span', { className: 'heading-tag', textContent: h.tag }),
                el('span', { textContent: h.text })
              ])
            )
          )
        : el('p', { className: 'helper-text', textContent: 'No H1, H2, or H3 headings found.' })
    ])
  );

  container.classList.remove('hidden');
}

/* ---------- Module 4: Competitor Analysis ---------- */

function renderCompetitorSlots() {
  const wrap = document.getElementById('competitorSlots');
  clear(wrap);

  state.compSlots.forEach((slot, index) => {
    const labelInput = el('input', {
      type: 'text',
      value: slot.label,
      placeholder: index === 0 ? 'Your Page' : `Competitor ${index}`,
      onInput: (e) => { state.compSlots[index].label = e.target.value; }
    });
    const urlInput = el('input', {
      type: 'url',
      value: slot.url,
      placeholder: 'https://example.com/page',
      onInput: (e) => { state.compSlots[index].url = e.target.value; }
    });
    const htmlInput = el('textarea', {
      rows: 5,
      placeholder: 'Or paste HTML here (safe, works offline)...',
      onInput: (e) => { state.compSlots[index].html = e.target.value; }
    });
    htmlInput.value = slot.html;

    const card = el('div', { className: 'slot-card' }, [
      el('div', { className: 'slot-head' }, [
        el('strong', { textContent: index === 0 ? 'Page 1 (Baseline / Your Page)' : `Page ${index + 1} (Competitor)` }),
        state.compSlots.length > 2
          ? el('button', {
              type: 'button',
              className: 'btn btn-danger-outline btn-sm',
              textContent: 'Remove',
              onClick: () => {
                state.compSlots.splice(index, 1);
                renderCompetitorSlots();
              }
            })
          : null
      ]),
      el('div', { className: 'field' }, [el('label', { textContent: 'Label' }), labelInput]),
      el('div', { className: 'field' }, [el('label', { textContent: 'URL (optional if HTML pasted)' }), urlInput]),
      el('div', { className: 'field' }, [el('label', { textContent: 'Pasted HTML' }), htmlInput])
    ]);

    wrap.appendChild(card);
  });
}

function renderComparisonResults(data, fetchErrors = []) {
  const container = document.getElementById('compareResults');
  clear(container);

  if (fetchErrors.length) {
    const warn = el('div', { className: 'alert alert-warning' }, [
      el('strong', { textContent: 'Some pages could not be fetched and were skipped:' }),
      el(
        'ul',
        { className: 'clean-list' },
        fetchErrors.map((e) => el('li', { textContent: `${e.label}: ${e.error}` }))
      )
    ]);
    container.appendChild(warn);
  }

  // Side-by-side summary table
  const summaryHeaders = ['Metric', ...data.pages.map((p) => p.label)];
  const summaryRows = [
    ['Title Tag', ...data.pages.map((p) => p.title || '(Missing)')],
    ['Title Length', ...data.pages.map((p) => `${p.titleLength} chars`)],
    ['Meta Desc Length', ...data.pages.map((p) => `${p.metaDescriptionLength} chars`)],
    ['Word Count', ...data.pages.map((p) => String(p.wordCount))],
    ['H1 / H2 / H3', ...data.pages.map((p) => `${p.headingCounts.h1} / ${p.headingCounts.h2} / ${p.headingCounts.h3}`)],
    ['Images Missing Alt', ...data.pages.map((p) => `${p.imagesMissingAlt}/${p.imagesTotal}`)]
  ];

  container.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Side-by-Side Comparison' })]),
      buildDensityTable(summaryRows, summaryHeaders)
    ])
  );

  // Charts
  const chartsGrid = el('div', { className: 'grid-2' }, [
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Word Count Comparison' })]),
      renderHorizontalBarChart(
        data.pages.map((p, idx) => ({
          label: p.label,
          value: p.wordCount,
          color: idx === 0 ? '#1d4ed8' : '#0ea5e9'
        })),
        { valueSuffix: ' w' }
      )
    ]),
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Heading Count (H1–H3)' })]),
      renderHorizontalBarChart(
        data.pages.map((p, idx) => ({
          label: p.label,
          value: p.totalHeadings,
          color: idx === 0 ? '#047857' : '#10b981'
        }))
      )
    ])
  ]);
  container.appendChild(chartsGrid);

  // Keyword coverage matrix
  if (data.targetKeywords.length) {
    const kwHeaders = ['Target Keyword', ...data.pages.map((p) => p.label)];
    const kwRows = data.targetKeywords.map((kw) => [
      el('strong', { textContent: kw }),
      ...data.pages.map((p) => {
        const cov = p.keywordCoverage.find((k) => k.keyword === kw);
        if (!cov || !cov.present) return statusBadge('missing');
        const parts = [`${cov.count}x (${cov.density}%)`];
        if (cov.inTitle) parts.push('Title');
        if (cov.inHeadings) parts.push('Heading');
        return parts.join(' · ');
      })
    ]);
    container.appendChild(
      el('div', { className: 'card' }, [
        el('div', { className: 'card-header' }, [el('h2', { textContent: 'Keyword Coverage Matrix' })]),
        buildDensityTable(kwRows, kwHeaders)
      ])
    );
  }

  // Content gaps
  container.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Content Gaps & Differences' })]),
      data.contentGaps.length
        ? el(
            'div',
            {},
            data.contentGaps.map((gap) =>
              el('div', { className: 'gap-card' }, [
                el('span', { className: 'badge badge-warning', textContent: gap.type }),
                el('strong', { textContent: ` ${gap.item}` }),
                el('p', { textContent: gap.detail })
              ])
            )
          )
        : el('p', { className: 'helper-text', textContent: 'No significant gaps detected between the baseline page and competitors.' })
    ])
  );

  // Headings per page
  const headingGrid = el('div', { className: 'slots-grid' });
  for (const p of data.pages) {
    const list = [
      ...p.h1.map((t) => ({ tag: 'H1', text: t })),
      ...p.h2.map((t) => ({ tag: 'H2', text: t })),
      ...p.h3.map((t) => ({ tag: 'H3', text: t }))
    ];
    headingGrid.appendChild(
      el('div', { className: 'slot-card' }, [
        el('strong', { textContent: `${p.label} — Headings (${list.length})` }),
        list.length
          ? el(
              'ul',
              { className: 'heading-list' },
              list.slice(0, 12).map((h) =>
                el('li', { className: 'heading-item' }, [
                  el('span', { className: 'heading-tag', textContent: h.tag }),
                  el('span', { textContent: h.text })
                ])
              )
            )
          : el('p', { className: 'helper-text', textContent: 'No H1–H3 headings extracted.' })
      ])
    );
  }
  container.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: 'Heading Structure by Page' })]),
      headingGrid
    ])
  );

  container.classList.remove('hidden');
}

/* ---------- Module 5: Consolidated SEO Report ---------- */

function getCurrentReportRows() {
  return buildReportRows({
    keywords: state.keywords,
    lastDensity: state.lastDensity,
    lastOnPage: state.lastOnPage,
    lastComparison: state.lastComparison
  });
}

function renderReport() {
  const container = document.getElementById('reportContainer');
  clear(container);

  const rows = getCurrentReportRows();
  const verified = rows.filter((r) => r.kind === 'Verified Finding');
  const recs = rows.filter((r) => r.kind === 'Recommendation');

  container.appendChild(
    el('div', { className: 'metrics-grid' }, [
      metricCard('Saved Keywords', state.keywords.length, 'In Module 01'),
      metricCard('Density Run', state.lastDensity ? 'Ready' : 'Pending', state.lastDensity ? `${state.lastDensity.totalWords} words` : 'Run Module 02'),
      metricCard('On-Page Audit', state.lastOnPage ? 'Ready' : 'Pending', state.lastOnPage ? `${state.lastOnPage.result.findings.length} findings` : 'Run Module 03'),
      metricCard('Competitor Diff', state.lastComparison ? 'Ready' : 'Pending', state.lastComparison ? `${state.lastComparison.result.contentGaps.length} gap(s)` : 'Run Module 04')
    ])
  );

  if (!rows.length) {
    container.appendChild(
      el('div', { className: 'card' }, [
        el('p', {
          className: 'helper-text',
          textContent: 'No analysis data yet. Add keywords or run the Density, On-Page, or Competitor modules to populate this report automatically.'
        })
      ])
    );
    return;
  }

  container.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: `Verified Findings (${verified.length})` })]),
      buildDensityTable(
        verified.map((r) => [r.section, r.status, el('strong', { textContent: r.item }), r.detail]),
        ['Module', 'Status', 'Item', 'Measured Result'],
        'No verified findings recorded yet.'
      )
    ])
  );

  container.appendChild(
    el('div', { className: 'card' }, [
      el('div', { className: 'card-header' }, [el('h2', { textContent: `Recommendations & Content Gaps (${recs.length})` })]),
      buildDensityTable(
        recs.map((r) => [r.section, r.status, el('strong', { textContent: r.item }), r.detail]),
        ['Module', 'Priority / Type', 'Topic', 'Suggested Action'],
        'No recommendations triggered from current inputs.'
      )
    ])
  );
}

/* ---------- Event Wiring ---------- */

function initEvents() {
  // Navigation
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Module 1: Keyword Management
  document.getElementById('addKeywordForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const keyword = document.getElementById('kwInput').value;
    const topic = document.getElementById('kwTopic').value;
    const intent = document.getElementById('kwIntent').value;
    const notes = document.getElementById('kwNotes').value;
    const added = addKeywordEntry({ keyword, topic, intent, notes });
    if (!added) {
      showToast('That keyword already exists or is empty.');
      return;
    }
    saveKeywords();
    renderKeywordModule();
    e.target.reset();
    showToast(`Added "${keyword.trim()}".`);
  });

  document.getElementById('loadSampleKeywordsBtn').addEventListener('click', () => {
    let added = 0;
    for (const sample of SAMPLE_KEYWORDS) {
      if (addKeywordEntry(sample)) added += 1;
    }
    saveKeywords();
    renderKeywordModule();
    showToast(added ? `Loaded ${added} sample keyword(s) (clearly labeled editable demo data).` : 'Sample keywords are already loaded.');
  });

  document.getElementById('clearKeywordsBtn').addEventListener('click', () => {
    if (!state.keywords.length) return;
    state.keywords = [];
    saveKeywords();
    renderKeywordModule();
    showToast('Cleared keyword list.');
  });

  document.getElementById('importCsvInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseKeywordsFromCsv(text);
      let added = 0;
      for (const row of imported) {
        if (addKeywordEntry(row)) added += 1;
      }
      saveKeywords();
      renderKeywordModule();
      showToast(`Imported ${added} new keyword(s) from ${file.name}.`);
    } catch {
      showToast('Failed to parse CSV file. Verify UTF-8 CSV format.');
    }
    e.target.value = '';
  });

  document.getElementById('exportKeywordsCsvBtn').addEventListener('click', async () => {
    if (!state.keywords.length) {
      showToast('Add or load keywords before exporting CSV.');
      return;
    }
    try {
      await downloadCsvFromApi(
        'keywords-export.csv',
        ['keyword', 'topic', 'intent', 'notes', 'addedAt'],
        state.keywords.map((k) => [k.keyword, k.topic, k.intent, k.notes || '', k.addedAt || ''])
      );
      showToast('Exported keywords-export.csv.');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('kwSearch').addEventListener('input', renderKeywordModule);
  document.getElementById('kwFilterTopic').addEventListener('change', renderKeywordModule);
  document.getElementById('kwFilterIntent').addEventListener('change', renderKeywordModule);

  // Module 2: Density
  document.getElementById('loadSampleDensityBtn').addEventListener('click', () => {
    document.getElementById('densityTargets').value = 'on-page seo checklist, title tag, internal linking';
    document.getElementById('densityText').value = SAMPLE_DENSITY_TEXT;
    showToast('Loaded editable sample text.');
  });

  document.getElementById('useSavedKeywordsBtn').addEventListener('click', () => {
    if (!state.keywords.length) {
      showToast('No saved keywords yet in Module 01.');
      return;
    }
    document.getElementById('densityTargets').value = state.keywords.map((k) => k.keyword).join(', ');
    showToast('Populated target keywords from Module 01.');
  });

  document.getElementById('densityForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError('densityError');
    const btn = document.getElementById('runDensityBtn');
    btn.disabled = true;
    try {
      const targets = document.getElementById('densityTargets').value;
      const text = document.getElementById('densityText').value;
      const res = await apiRequest('/api/density', {
        method: 'POST',
        body: { text, targetKeywords: targets }
      });
      state.lastDensity = res.result;
      renderDensityResults(res.result);
    } catch (err) {
      showError('densityError', err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Module 3: On-Page SEO
  document.getElementById('loadSampleOnPageBtn').addEventListener('click', () => {
    document.getElementById('onPageUrl').value = 'https://example.com/seo-audit-checklist';
    document.getElementById('onPageKeyword').value = 'seo audit checklist';
    document.getElementById('onPageHtml').value = SAMPLE_ONPAGE_HTML;
    showToast('Loaded editable sample HTML.');
  });

  document.getElementById('onPageForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError('onPageError');
    const btn = document.getElementById('runOnPageBtn');
    btn.disabled = true;
    try {
      const url = document.getElementById('onPageUrl').value;
      const html = document.getElementById('onPageHtml').value;
      const targetKeyword = document.getElementById('onPageKeyword').value;
      const res = await apiRequest('/api/onpage', {
        method: 'POST',
        body: { url, html, targetKeyword }
      });
      state.lastOnPage = res;
      renderOnPageResults(res.result, res.source);
    } catch (err) {
      showError('onPageError', err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Module 4: Competitor Analysis
  document.getElementById('loadSampleCompBtn').addEventListener('click', () => {
    document.getElementById('compKeywords').value = 'seo audit checklist, core web vitals, internal linking, canonical tags';
    state.compSlots = SAMPLE_COMPARISON_PAGES.map((p) => ({ ...p }));
    renderCompetitorSlots();
    showToast('Loaded 3 clearly labeled sample HTML pages.');
  });

  document.getElementById('addCompetitorSlotBtn').addEventListener('click', () => {
    if (state.compSlots.length >= 5) {
      showToast('Maximum of 5 pages per comparison.');
      return;
    }
    state.compSlots.push({ label: `Competitor ${state.compSlots.length}`, url: '', html: '' });
    renderCompetitorSlots();
  });

  document.getElementById('compareForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError('compareError');
    const btn = document.getElementById('runCompareBtn');
    btn.disabled = true;
    try {
      const targetKeywords = document.getElementById('compKeywords').value;
      const res = await apiRequest('/api/compare', {
        method: 'POST',
        body: { pages: state.compSlots, targetKeywords }
      });
      state.lastComparison = res;
      renderComparisonResults(res.result, res.fetchErrors || []);
    } catch (err) {
      showError('compareError', err.message, err.fetchErrors || []);
    } finally {
      btn.disabled = false;
    }
  });

  // Module 5: Report
  document.getElementById('exportReportCsvBtn').addEventListener('click', async () => {
    const rows = getCurrentReportRows();
    if (!rows.length) {
      showToast('Run at least one analysis module before exporting the report.');
      return;
    }
    try {
      await downloadCsvFromApi(
        'seo-analysis-report.csv',
        REPORT_CSV_HEADERS,
        rows.map((r) => [r.section, r.kind, r.status, r.item, r.detail])
      );
      showToast('Exported seo-analysis-report.csv.');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('printReportBtn').addEventListener('click', () => {
    window.print();
  });
}

/* ---------- Boot ---------- */

async function checkServer() {
  const pill = document.getElementById('serverStatus');
  try {
    const data = await apiRequest('/api/health');
    pill.textContent = `Server Online (${data.node})`;
    pill.classList.add('online');
  } catch {
    pill.textContent = 'Server Offline';
    pill.classList.add('offline');
  }
}

initEvents();
renderKeywordModule();
renderCompetitorSlots();
renderReport();
checkServer();

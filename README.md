# Keyword Research & SEO Competitor Analysis Tool

A clean, local, browser-based web application designed as a **Junior SEO Analyst portfolio project**. It brings together five practical SEO analysis workflows—keyword organization, keyword density checking, on-page HTML auditing, side-by-side competitor comparison, and CSV reporting—in one safe, transparent dashboard.

> **Transparency:** This tool analyzes only text, HTML, and keywords you supply (or publicly accessible static HTML fetched on request). It does **not** scrape Google search results, bypass CAPTCHAs, track live Google rankings, or display fabricated search volume, CPC, or backlink metrics.

---

## 1. Project Title

**Keyword Research & SEO Competitor Analysis Tool**

---

## 2. Project Overview

SEO analysts regularly audit titles, meta descriptions, heading hierarchies, keyword usage, and competitor content depth before updating or creating web pages. Doing those checks manually across tabs and spreadsheets is slow and easy to miss details in.

This application runs locally using **Node.js** and **Cheerio** to parse content safely, compute objective on-page metrics, highlight content gaps across competing pages, and export consolidated findings into a spreadsheet-ready CSV report.

---

## 3. Project Objective

- Demonstrate practical, repeatable **on-page SEO**, **keyword research**, and **competitor analysis** workflows in an interview-ready tool.
- Separate **Verified Findings** (objective facts extracted from the actual input) from **Recommendations** (suggested editorial or technical actions).
- Handle real-world safety concerns properly: non-executing HTML parsing, SSRF protection for URL fetching, XSS-safe rendering, and CSV formula-injection neutralization.
- Keep setup simple and reproducible with zero required API keys, zero database setup, and zero frontend build steps.

---

## 4. Key Features

### Keyword Management
- Add and delete keywords with optional analyst notes and added dates.
- Automatically group keywords by **topic cluster**.
- Categorize search intent into **Informational**, **Navigational**, **Commercial**, and **Transactional**.
- Search and filter keywords by text, topic, or search intent.
- Import and export keyword lists as **RFC 4180 CSV** (`keyword,topic,intent,notes`) with formula-injection protection.
- Stores keywords locally in browser `localStorage` so your list stays available between page refreshes.

### Keyword Density Analyzer
- Analyze pasted website copy, blog drafts, or product descriptions.
- Calculate **total words**, **unique words**, **character count**, and target keyword counts/percentages.
- Identify recurring **single words** (with common stop words filtered), **2-word phrases**, and **3-word phrases**, visualized with an inline SVG bar chart.
- Flag high repetition (`>4%` single words or `>3%` phrases in texts of 50+ words, minimum 4 occurrences) **strictly as a readability review prompt**, never as a fixed Google ranking rule.

### On-Page SEO Analyzer
- Accept either a **public webpage URL** (`http://` or `https://`) or **pasted raw HTML**.
- Safely parse HTML using **Cheerio (`parse5`)** without executing `<script>` tags.
- Extract `<title>`, meta description, canonical link, meta robots, `html lang`, `H1`–`H3` headings, visible body word count, and image `alt` coverage.
- Display character counts and a SERP-style metadata snippet preview.
- Detect missing or duplicate `<title>` tags, missing/duplicate meta descriptions, missing or multiple `<h1>` tags, duplicate heading labels, skipped heading levels (`H3` without `H2`), and images missing `alt` attributes.
- Optionally verify target keyword placement across title, meta description, `H1`, `H2`/`H3`, and body copy.

### Competitor Analysis
- Compare **2 to 5 pages** side by side (URL or pasted HTML), using Page 1 as your baseline.
- Compare title tags, title/description lengths, word counts, `H1`–`H3` heading counts, and missing image `alt` counts.
- Render inline SVG bar charts for **word count** and **heading count**.
- Build a **Keyword Coverage Matrix** showing which pages include each target keyword (count, density, title, and heading presence).
- Highlight **Content Gaps & Differences** (missing target keywords, frequent competitor terms absent from the baseline page, and word-count/heading depth differences) using only extracted content.
- Gracefully report any skipped/unreachable pages without breaking the comparison.

### SEO Report and CSV Export
- Automatically compiles the latest state from **all four analysis modules** into one consolidated view:
  - **Keyword Inventory:** summary counts + every saved keyword, topic, intent, notes, and added date.
  - **Keyword Density:** summary metrics + every target keyword result + top single words, 2-word phrases, and 3-word phrases + any repetition alerts.
  - **On-Page Audit:** audited source metadata snapshot + keyword placement check + all findings and recommendations.
  - **Competitor Analysis:** comparison summary + per-page metrics + keyword coverage per target keyword + skipped pages (if any) + all content gaps.
- Explicitly separates **`Verified Finding`** rows from **`Recommendation`** rows.
- Supports **Export Report CSV** (formula-injection safe) and **Print / Save PDF**.

---

## 5. Technology Stack

Only technologies actually present and verified in the source code are listed below:

| Layer | Technology | Role |
| --- | --- | --- |
| Runtime | **Node.js** (`>=18.0.0`, tested on `v23.7.0`) | Runs the local server, safe URL fetcher, and test runner |
| Backend Server | Built-in **`node:http`**, **`node:dns/promises`**, **`node:net`**, **`fetch`** | Serves static files, JSON API endpoints, SSRF checks, and CSV downloads |
| HTML Parsing | **Cheerio** (`^1.0.0`, backed by `parse5`) | Safe, non-executing HTML5 parsing (the project's sole runtime dependency) |
| Frontend | **HTML5, CSS3, Vanilla JavaScript (ES Modules)** | Responsive 5-module dashboard, `localStorage` persistence, and inline SVG charts (zero external CDNs, zero build step) |
| Automated Testing | Built-in **`node:test`** & **`node:assert/strict`** | Unit tests for density math, HTML parsing, competitor diffing, CSV safety, URL validation, and report building |

---

## 6. How the Application Works

```text
Browser UI (public/index.html + public/js/*.js)
   │
   ├── Module 01: Keyword Management (localStorage + CSV import/export)
   ├── Module 02: POST /api/density     ──► src/seoEngine.js (tokenizing, n-grams, heuristics)
   ├── Module 03: POST /api/onpage      ──► src/urlFetcher.js (safe fetch) + Cheerio audit
   ├── Module 04: POST /api/compare     ──► parallel page extraction + gap comparison
   └── Module 05: public/js/reportBuilder.js + POST /api/export-csv (src/csvUtils.js)
```

### Project Structure

```text
keyword-research-seo-analysis/
├── package.json
├── package-lock.json
├── .gitignore
├── LICENSE
├── README.md
├── server.js                  # Local HTTP server, security headers, and REST API
├── src/
│   ├── seoEngine.js           # Density analysis, on-page audit, competitor comparison
│   ├── urlFetcher.js          # SSRF-protected HTML fetcher with timeouts & size caps
│   └── csvUtils.js            # RFC 4180 CSV parser & formula-injection-safe builder
├── public/
│   ├── index.html             # Responsive 5-module dashboard
│   ├── css/
│   │   └── styles.css         # Design system + print/PDF stylesheet
│   └── js/
│       ├── app.js             # UI controller, state, and XSS-safe DOM rendering
│       ├── api.js             # API wrapper and CSV download helper
│       ├── charts.js          # Inline SVG horizontal bar charts
│       ├── csv.js             # Browser-side CSV import & intent normalization
│       ├── reportBuilder.js   # Shared pure report row builder (UI + CSV + tests)
│       └── samples.js         # Clearly labeled editable sample inputs
└── tests/
    └── seoEngine.test.js      # Automated unit test suite (10 tests)
```

---

## 7. SEO Concepts Covered

- **Search Intent:** Classifying queries as Informational, Navigational, Commercial, or Transactional so content matches user goals.
- **Topic Clustering:** Grouping related keywords to structure pillar pages and supporting articles.
- **Keyword Density & Readability:** Calculating term distribution `(occurrences × phrase length / total words) × 100` to spot unnatural repetition without chasing a mythical "perfect percentage."
- **On-Page SEO Elements:** Reviewing `<title>` tags, meta descriptions, canonical links, `H1`–`H3` hierarchy, duplicate headings, content length, and image `alt` attributes.
- **Competitor Content Gap Analysis:** Benchmarking word count, headings, metadata, and keyword coverage to find missing subtopics objectively.
- **Evidence-Based SEO Reporting:** Distinguishing objectively measured data from editorial or technical recommendations.

---

## 8. Installation and Setup Instructions

1. **Install Node.js** v18 or newer from [nodejs.org](https://nodejs.org/).
2. **Clone or open the repository folder:**
   ```powershell
   cd keyword-research-seo-analysis
   ```
3. **Install the dependency (`cheerio`):**
   ```powershell
   npm install
   ```

No API keys, `.env` files, or database setup are required to run this application locally.

---

## 9. Commands to Run the Project

| Command | Purpose |
| --- | --- |
| `npm start` | Start the local server at **`http://127.0.0.1:3000`** |
| `npm run dev` | Start the server in watch mode (`node --watch server.js`) |
| `npm test` | Run all 10 automated unit tests (`node --test`) |

To use a different port in PowerShell:

```powershell
$env:PORT=4000; npm start
```

---

## 10. How to Use Each Module

1. **Keyword Management (`01`):** Add keywords manually or click **Load Sample Data**. Filter by search text, topic, or intent; import a CSV (`keyword,topic,intent,notes`); or click **Export CSV**.
2. **Keyword Density (`02`):** Paste page copy or click **Load Sample Text**. Enter optional target keywords (or click **Use Saved Keywords** from Module 01), then click **Analyze Density**.
3. **On-Page SEO Audit (`03`):** Enter a public `https://` URL **or** paste raw HTML (click **Load Sample HTML** for an offline demo), optionally add a target keyword, and click **Run On-Page Audit**.
4. **Competitor Analysis (`04`):** Provide 2–5 pages via URL or pasted HTML (click **Load Sample Comparison** to test 3 labeled sample pages), enter target keywords, and click **Compare Pages**.
5. **SEO Report (`05`):** Switch to this tab after running any modules to review consolidated **Verified Findings** and **Recommendations & Content Gaps**, then click **Export Report CSV** or **Print / Save PDF**.

---

## 11. Sample Testing Instructions

Follow this quick 2-minute walkthrough (ideal for interviews or recruiter demos):

1. Start the app with `npm start` and open **`http://127.0.0.1:3000`**.
2. Confirm the top-right badge reads **`Server Online`**.
3. In **Keyword Management**, click **Load Sample Data** (6 labeled sample keywords load across 4 intents).
4. In **Keyword Density**, click **Load Sample Text** → **Analyze Density** (verifies `141` words, target densities, bar chart, and recurring phrases).
5. In **On-Page SEO Audit**, click **Load Sample HTML** → **Run On-Page Audit** (verifies `49`-char title, `137`-char meta description, `1/3/1` headings, `1/2` missing image `alt`, findings, and recommendation).
6. In **Competitor Analysis**, click **Load Sample Comparison** → **Compare Pages** (compares 3 sample pages and surfaces `14` content gaps/differences).
7. In **SEO Report**, verify all 4 modules appear under **Verified Findings** and **Recommendations**, then click **Export Report CSV** (produces 45 data rows plus the header row).
8. In your terminal, run `npm test` to confirm all **10 / 10** automated unit tests pass.

---

## 12. Screenshots Section

> *Screenshots have not been added yet.*

To add screenshots before sharing your portfolio:
1. Capture PNG screenshots of the running dashboard (`http://127.0.0.1:3000`) and save them in a `docs/screenshots/` folder (for example: `keyword-management.png`, `on-page-audit.png`, `competitor-analysis.png`, `seo-report.png`).
2. Embed them here with Markdown, e.g.:
   ```markdown
   ![Competitor Analysis](docs/screenshots/competitor-analysis.png)
   ```

---

## 13. Limitations

- **No live Google SERP ranking tracking:** This tool does not scrape Google or bypass anti-bot/CAPTCHA checks.
- **No keyword search volume, CPC, or backlink metrics:** Live market data requires connecting official or licensed APIs server-side (e.g., **Google Search Console API**, **Google PageSpeed Insights API**, DataForSEO, SerpAPI, Semrush, or Ahrefs).
- **Static HTML fetching only:** Live URL requests inspect server-returned HTML and do not execute client-side JavaScript (SPAs). Websites that block automated HTTP requests (`403`, rate limits, or bot challenges) can still be audited by pasting the rendered HTML from browser DevTools (`Elements → Copy outerHTML`).
- **Browser-local keyword persistence:** Saved keywords live in `localStorage` inside your browser profile. Export CSV to back up or transfer lists.
- **In-memory analysis state:** Density, On-Page, and Competitor results reflect the latest runs in the current browser tab session.
- **Transitive npm audit advisory note:** `npm audit` reports advisories in transitive CSS-selector dependencies under `cheerio` (`css-select` / `css-what`). This app only evaluates fixed hardcoded CSS selectors (never untrusted user CSS selectors), and running `npm audit fix --force` proposes downgrading to legacy `cheerio@0.22.0`.

---

## 14. Future Improvements

- Import **Google Search Console CSV** exports to analyze real clicks, impressions, CTR, and average positions.
- Add **internal/external link counts**, anchor text analysis, and **`H4`–`H6`** heading checks.
- Validate **Open Graph**, **Twitter Card**, and **JSON-LD structured data** markup.
- Add optional server-side `.env` adapters for **Google PageSpeed Insights API** (Core Web Vitals).
- Persist audit history in a local JSON or SQLite store to track changes over time.
- Add Playwright or browser-based end-to-end UI tests.

---

## 15. Author and Project Credits

- **License:** [MIT License](LICENSE)
- **Built with:** [Node.js](https://nodejs.org/) and [Cheerio](https://cheerio.js.org/).
- **Portfolio Author:** *[Replace with your name, GitHub profile link, and LinkedIn link before publishing.]*
- **Note:** All sample datasets in `public/js/samples.js` are synthetic, clearly labeled practice inputs created solely for offline demonstration and testing.

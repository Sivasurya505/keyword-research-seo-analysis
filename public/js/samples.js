/**
 * Clearly labeled editable sample datasets for offline demonstrations and interviews.
 * These are synthetic practice inputs — NOT live crawled competitor metrics or Google rankings.
 */

export const SAMPLE_KEYWORDS = [
  {
    keyword: 'on-page seo checklist',
    topic: 'On-Page SEO',
    intent: 'Informational',
    notes: 'Sample input: step-by-step blog guide idea'
  },
  {
    keyword: 'how to write a meta description',
    topic: 'On-Page SEO',
    intent: 'Informational',
    notes: 'Sample input: snippet optimization tutorial'
  },
  {
    keyword: 'best seo audit tools for beginners',
    topic: 'SEO Tools',
    intent: 'Commercial',
    notes: 'Sample input: comparison article idea'
  },
  {
    keyword: 'technical seo checklist',
    topic: 'Technical SEO',
    intent: 'Informational',
    notes: 'Sample input: crawlability and indexing audit'
  },
  {
    keyword: 'google search console login',
    topic: 'SEO Tools',
    intent: 'Navigational',
    notes: 'Sample input: branded navigational query'
  },
  {
    keyword: 'hire freelance seo analyst',
    topic: 'SEO Services',
    intent: 'Transactional',
    notes: 'Sample input: service landing page query'
  }
];

export const SAMPLE_DENSITY_TEXT = `An effective on-page seo checklist helps beginners structure content for both readers and search engines. Start by matching the page topic to search intent so visitors immediately find the answer they expected.

Write a clear title tag that summarizes the primary topic without truncation, and pair it with a concise meta description explaining why the page is worth clicking. Use one descriptive H1 heading for the main subject, followed by logical H2 and H3 subheadings that break long paragraphs into scannable sections.

Internal linking connects related articles across your website, helping users discover deeper guides while passing contextual signals to search engines. Review image alt text so informative visuals remain accessible and understandable. Finally, read your draft aloud: natural writing outperforms repetitive keyword stuffing every time.

This sample on-page seo checklist can be updated quarterly as user questions, products, and content standards evolve.`;

export const SAMPLE_ONPAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>SEO Audit Checklist for Beginners | Example Guide</title>
  <meta name="description" content="A practical beginner SEO audit checklist covering title tags, meta descriptions, heading structure, image alt text, and internal linking." />
  <link rel="canonical" href="https://example.com/seo-audit-checklist" />
</head>
<body>
  <h1>SEO Audit Checklist for Beginners</h1>
  <p>Running a structured SEO audit helps website owners catch missing metadata, weak heading hierarchy, and broken internal links before publishing new campaigns. This sample HTML demonstrates realistic on-page elements for practicing an SEO analysis workflow.</p>
  <h2>Optimize Title Tags and Meta Descriptions</h2>
  <p>Every indexable page should have a unique title tag and a clear meta description that accurately summarizes the content and aligns with search intent.</p>
  <h2>Review Heading Hierarchy</h2>
  <p>Use one clear H1 heading for the page topic, then organize supporting concepts under descriptive H2 and H3 headings so both readers and crawlers can scan the page easily.</p>
  <h3>Common Heading Mistakes</h3>
  <p>Avoid skipping from H1 straight to H3 or duplicating identical headings across multiple sections.</p>
  <h2>Check Image Alt Text and Internal Linking</h2>
  <img src="checklist-diagram.png" alt="On-page SEO audit flowchart" />
  <img src="sample-banner.png" />
  <p>Add descriptive alt text to meaningful images and link related guides together to strengthen topical organization and user navigation across your site.</p>
</body>
</html>`;

export const SAMPLE_COMPARISON_PAGES = [
  {
    label: 'Sample: Your Page',
    url: 'https://your-sample-site.example/seo-checklist',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <title>SEO Checklist</title>
  <meta name="description" content="Short checklist for basic SEO tasks." />
</head>
<body>
  <h1>SEO Checklist</h1>
  <p>This short sample page introduces basic search engine optimization. Update your title tags, write clear meta descriptions, and make sure pages are easy to read. Check your headings and add helpful links between related pages so readers stay engaged.</p>
  <h2>Title Tags</h2>
  <p>Write unique titles for each page.</p>
</body>
</html>`
  },
  {
    label: 'Sample: Competitor A',
    url: 'https://competitor-a.example/complete-seo-audit-checklist',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <title>Complete SEO Audit Checklist: On-Page &amp; Core Web Vitals</title>
  <meta name="description" content="Follow this complete SEO audit checklist covering title tags, heading hierarchy, internal linking, image alt text, and Core Web Vitals." />
</head>
<body>
  <h1>Complete SEO Audit Checklist</h1>
  <p>A thorough SEO audit checklist evaluates both on-page relevance and technical performance. Start by verifying every page has a descriptive title tag, compelling meta description, and a single H1 heading aligned with search intent.</p>
  <h2>On-Page SEO and Heading Structure</h2>
  <p>Organize sections with logical H2 and H3 headings. Include related subtopics naturally so your guide answers beginner questions without repetitive keyword stuffing.</p>
  <h2>Internal Linking Strategy</h2>
  <p>Strategic internal linking connects pillar guides with supporting tutorials, improves crawlability, and helps visitors navigate deeper into your topic cluster.</p>
  <h2>Core Web Vitals and Page Experience</h2>
  <p>Measure loading speed, visual stability, and interactivity using Core Web Vitals reports in Google Search Console and PageSpeed Insights.</p>
  <h3>Image Optimization</h3>
  <p>Compress large images and supply descriptive alt text for accessibility and image search visibility.</p>
</body>
</html>`
  },
  {
    label: 'Sample: Competitor B',
    url: 'https://competitor-b.example/beginner-seo-checklist',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <title>Beginner SEO Audit Checklist for Higher Organic Visibility</title>
  <meta name="description" content="Step-by-step beginner SEO audit checklist covering keyword intent, internal linking, canonical tags, and content readability." />
</head>
<body>
  <h1>Beginner SEO Audit Checklist</h1>
  <p>Before changing technical settings, review whether each page matches the exact search intent behind its target query. An effective SEO audit checklist balances clarity, helpful structure, and clean HTML metadata.</p>
  <h2>Keyword Intent and Content Depth</h2>
  <p>Group informational, commercial, and transactional queries onto separate pages so each article serves one clear goal.</p>
  <h2>Canonical Tags and Indexing Basics</h2>
  <p>Check canonical tags to avoid duplicate URL confusion and review robots directives so important pages remain indexable.</p>
  <h2>Internal Linking and Anchor Text</h2>
  <p>Use descriptive internal linking anchor text that tells readers what to expect on the destination page.</p>
</body>
</html>`
  }
];

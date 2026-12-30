/**
 * Generates jsonversal comparison pages.
 *
 * Why a generator instead of hand-written files: these pages share one
 * template and differ only in a small data table. Keeping the content in a
 * single array makes it cheap to add more comparisons later and impossible
 * for the styling to drift between pages.
 *
 * Output: apps/main/public/compare/<slug>/index.html (static, copied
 * verbatim by Astro's public/ handling — no page build needed).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../../apps/main/public/compare');

const CSS = `:root{--cmp-brand:#4f46e5;--cmp-link:#4f46e5;--cmp-ink:#0b1220;--cmp-muted:var(--text-dim,#475569);--cmp-line:#e6e9f0;--cmp-bg:#fff;--cmp-soft:#f7f8fb;--cmp-th:#f1f5f9;--cmp-ok:var(--success-ink,#047857);--cmp-no:var(--danger-ink,#b91c1c);--cmp-warn:#92400e}
html[data-theme="dark"]{--cmp-hover:#1f2937;--cmp-link:#a5b4fc;--cmp-ink:#e8edf7;--cmp-muted:#c2cad8;--cmp-line:#2a3446;--cmp-bg:#141d2e;--cmp-soft:#0b1220;--cmp-th:#1c2537;--cmp-ok:#6ee7b7;--cmp-no:#fca5a5;--cmp-warn:#fbbf24}
*{box-sizing:border-box}
html,body{overflow-x:clip}
body{margin:0;font-family:var(--font-sans,Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif);color:var(--cmp-ink);background:var(--cmp-soft);line-height:1.65}
.wrap{max-width:920px;margin:0 auto;padding:32px 20px 64px}
header.top{border-bottom:1px solid var(--cmp-line);background:var(--cmp-bg)}
header.top .wrap{padding:14px 20px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header.top nav{display:flex;align-items:center;gap:4px;margin-left:auto;flex-wrap:wrap}
header.top nav a{min-height:44px;display:inline-flex;align-items:center;padding:8px 12px;border-radius:12px;font-size:14px;font-weight:600;color:var(--cmp-muted)}
header.top nav a:hover{color:var(--cmp-link);background:var(--cmp-hover,#eef2ff)}
.v-theme{margin-left:auto;width:36px;height:36px;padding:0;border:1px solid var(--cmp-line);background:var(--cmp-bg);color:var(--cmp-muted);border-radius:999px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;line-height:1;transition:background .15s,border-color .15s,color .15s}
.v-theme:hover{background:var(--cmp-hover,#eef2ff);border-color:var(--cmp-brand);color:var(--cmp-ink)}
.v-theme:focus-visible{outline:2px solid var(--cmp-brand);outline-offset:2px}
.v-theme .icon-sun{display:none}
html[data-theme="dark"] .v-theme .icon-sun{display:block}
html[data-theme="dark"] .v-theme .icon-moon{display:none}
.logo{font-weight:800;color:var(--cmp-link);font-size:18px;text-decoration:none}
h1{font-size:clamp(32px,4.6vw,48px);font-weight:800;line-height:1.12;letter-spacing:-.025em;margin:8px 0}
h2{font-size:clamp(21px,2.2vw,25px);margin:32px 0 10px}
p.lede{color:var(--cmp-muted);font-size:17px;margin-top:0}
a{color:var(--cmp-link)}
table{width:100%;border-collapse:collapse;margin:18px 0;background:var(--cmp-bg);border:1px solid var(--cmp-line);border-radius:12px;overflow:hidden;display:block;overflow-x:auto}
th,td{padding:12px 14px;text-align:left;border-bottom:1px solid var(--cmp-line);vertical-align:top;font-size:14.5px}
th{background:var(--cmp-th,#f1f5f9);font-weight:600}
tr:last-child td{border-bottom:none}
.yes{color:var(--cmp-ok);font-weight:700}
.no{color:var(--cmp-no);font-weight:700}
.mid{color:var(--cmp-warn);font-weight:700}
.cta{display:inline-flex;align-items:center;min-height:44px;margin-top:8px;background:var(--cmp-brand);color:#fff;padding:12px 20px;border-radius:12px;text-decoration:none;font-weight:600}
.note{border-left:3px solid var(--cmp-brand);background:var(--cmp-bg);padding:14px 16px;border-radius:0 12px 12px 0;margin:20px 0}
.related{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin:16px 0}
.related a{border:1px solid var(--cmp-line);background:var(--cmp-bg);border-radius:12px;padding:14px 16px;text-decoration:none;color:inherit}
.related a:hover{border-color:var(--cmp-brand)}
.related strong{display:block;color:var(--cmp-link);font-size:15px;margin-bottom:2px}
.related span{font-size:13.5px;color:var(--cmp-muted)}
footer{border-top:1px solid var(--cmp-line);margin-top:48px;padding:24px 0;color:var(--cmp-muted);font-size:14px}
@media(max-width:640px){h1{font-size:30px}th,td{padding:10px;font-size:13.5px}header.top nav{width:100%;margin-left:0}}`;

const PAGES = [
  {
    slug: 'password-generator',
    title: 'Password Generator — jsonversal vs 1Password vs Bitwarden vs LastPass',
    lede: 'Every mainstream password manager ships a generator. The difference is whether the password is generated in your browser or sent to a server.',
    tool: { name: 'Password Generator', url: 'https://jsonversal.com/sec/tools/password-generator/' },
    cols: ['Capability', 'jsonversal', '1Password / Bitwarden', 'Standalone web tools'],
    rows: [
      ['Where generation happens', '<span class="yes">In your browser</span>', 'In the app (client-side)', '<span class="mid">Varies — check vendor docs</span>'],
      ['Account required', '<span class="yes">No</span>', '<span class="no">Yes</span>', '<span class="yes">Usually no</span>'],
      ['Stores your passwords', '<span class="yes">No, generates and forgets</span>', '<span class="no">Yes, encrypted vault</span>', '<span class="mid">Should not, but varies</span>'],
      ['Crypto source', 'Web Crypto API (CSPRNG)', 'Platform CSPRNG', '<span class="mid">Check vendor algorithm docs</span>'],
      ['Bulk generation', '<span class="yes">Yes</span>', 'Varies by plan', '<span class="yes">Often</span>'],
      ['Passphrases (Diceware)', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>', '<span class="mid">Varies</span>'],
    ],
    verdict: 'If you want a password for a single account right now, a password manager is the better product — it stores and autofills. If you are migrating a database, generating a batch of throwaway credentials, or you simply do not want an account, a browser-only generator removes both the upload question and the vendor lock-in. Tool input is processed locally in your browser and is not uploaded to a jsonversal tool-processing server.',
  },
  {
    slug: 'regex-tester',
    title: 'Regex Tester — jsonversal vs regex101 vs RegExr',
    lede: 'Every regex tester shows you matches. The questions that matter are whether your pattern leaves the browser and whether it explains itself.',
    tool: { name: 'Regex Tester', url: 'https://jsonversal.com/devops/tools/regex/' },
    cols: ['Capability', 'jsonversal', 'regex101 / RegExr', 'Online evaluators (eval sites)'],
    rows: [
      ['Runs client-side', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>', '<span class="mid">Varies</span>'],
      ['Pattern & text sent to server', '<span class="yes">No — matched locally</span>', '<span class="mid">Check vendor mode/policy</span>', '<span class="mid">Varies — check before pasting secrets</span>'],
      ['Explains the pattern', '<span class="yes">Yes — tokens and groups described</span>', '<span class="yes">Yes</span>', '<span class="no">Usually just results</span>'],
      ['Flavour selection', 'JavaScript &amp; Python', 'JavaScript, PCRE', '<span class="mid">Varies</span>'],
      ['Match groups / indices', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>'],
      ['Pattern presets', '<span class="yes">Common patterns included</span>', '<span class="yes">Yes</span>', '<span class="no">No</span>'],
    ],
    verdict: 'For interactive learning, regex101 has the better live editing. For a pattern that contains customer data, an internal routing rule, or anything you would not paste into a chat window, a client-side tester with explanations is the safer choice — you can inspect what each group does while the pattern and test text stay in your browser.',
  },
  {
    slug: 'json-schema-validator',
    title: 'JSON Schema Validator — jsonversal vs ajv-cli vs cloud validators',
    lede: 'Schema validation is where LLM contracts live. Some online validators send your payload to a server for validation — which matters when schemas and test data come from production.',
    tool: { name: 'JSON Schema Validator', url: 'https://jsonversal.com/tools/json-schema-validator/' },
    cols: ['Capability', 'jsonversal', 'ajv (CLI/library)', 'Hosted validators'],
    rows: [
      ['Keyword support', 'Shared core keyword subset (same rules for draft-07 / 2019-09 / 2020-12 input)', 'Full draft-aware rulesets (draft-07 / 2019-09 / 2020-12)', '<span class="mid">Varies</span>'],
      ['Tool input sent to server', '<span class="yes">No — browser JavaScript</span>', 'N/A — runs locally in your code', '<span class="mid">Varies — check policy</span>'],
      ['Setup required', '<span class="yes">None</span>', '<span class="no">npm install + code</span>', '<span class="yes">None</span>'],
      ['Error location reporting', '<span class="yes">Path + line/column</span>', '<span class="yes">Detailed</span>', '<span class="mid">Varies</span>'],
      ['Validates LLM structured output', '<span class="yes">Presets for OpenAI / Anthropic / Gemini</span>', '<span class="yes">Yes, if you wire it up</span>', '<span class="mid">Rarely</span>'],
      ['Account required', '<span class="yes">No</span>', '<span class="yes">No</span>', '<span class="yes">Often</span>'],
    ],
    verdict: 'ajv is the right choice when validation belongs in your test suite. When you are debugging why a model returned an invalid object, or checking a payload before it reaches an API, a browser validator that never uploads is faster and keeps the data in your browser. jsonversal also ships presets shaped for the major providers\' structured-output formats, so you can paste a schema and test it immediately.',
  },
  {
    slug: 'yaml-json',
    title: 'YAML to JSON Converter — jsonversal vs online converters',
    lede: 'Converting YAML to JSON is trivial; converting it without uploading your Kubernetes manifests is not.',
    tool: { name: 'YAML ↔ JSON Converter', url: 'https://jsonversal.com/devops/tools/yaml-json/' },
    cols: ['Capability', 'jsonversal', 'Typical online converter', 'CLI tools (yq)'],
    rows: [
      ['Runs in browser', '<span class="yes">Yes</span>', '<span class="yes">Usually</span>', '<span class="no">Local binary</span>'],
      ['Handles anchors &amp; aliases', '<span class="yes">Yes</span>', '<span class="mid">Varies</span>', '<span class="yes">Yes</span>'],
      ['Multi-document streams', '<span class="yes">Yes</span>', '<span class="mid">Varies</span>', '<span class="yes">Yes</span>'],
      ['Custom tags / flow style', '<span class="yes">Yes</span>', '<span class="mid">Often lossy</span>', '<span class="yes">Yes</span>'],
      ['Input processed locally', '<span class="yes">Yes</span>', '<span class="mid">Check policy</span>', '<span class="yes">Yes (local binary)</span>'],
      ['Round-trips back to YAML', '<span class="yes">Yes, both directions</span>', '<span class="mid">Varies</span>', '<span class="yes">Yes</span>'],
    ],
    verdict: 'Reach for yq when you are working in a terminal or scripting conversions. When you are reading a production manifest that may contain secrets, or you want to convert a GitHub Actions workflow you just pasted in, a browser converter that round-trips and keeps tool input local is the faster path.',
  },
  {
    slug: 'uuid-generator',
    title: 'UUID Generator — jsonversal vs uuidgenerator.com vs crypto.randomUUID()',
    lede: 'Generating a UUID is one line of code — unless you need it in the browser, at scale, or with v7 ordering.',
    tool: { name: 'UUID v4 / v7 Generator', url: 'https://jsonversal.com/devops/tools/uuid-generator/' },
    cols: ['Capability', 'jsonversal', 'uuidgenerator.com', 'crypto.randomUUID()'],
    rows: [
      ['No code required', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>', '<span class="no">Requires writing code</span>'],
      ['Bulk generation', '<span class="yes">Yes, with formatting options</span>', '<span class="yes">Yes</span>', '<span class="no">Manual loop</span>'],
      ['UUID v7 (time-ordered)', '<span class="yes">Yes, with timestamp decode</span>', '<span class="mid">Varies</span>', '<span class="no">Not built in</span>'],
      ['Entropy source', 'crypto.getRandomValues', 'crypto.getRandomValues', 'crypto.getRandomValues'],
      ['Offline / air-gapped', '<span class="yes">Yes after first load</span>', '<span class="mid">Page needed</span>', '<span class="yes">Yes</span>'],
      ['Validates an existing UUID', '<span class="yes">Yes — version &amp; variant</span>', '<span class="no">No</span>', '<span class="no">No</span>'],
    ],
    verdict: 'In application code, use the platform: crypto.randomUUID() is correct, free and non-negotiable for entropy. Reach for a browser generator when you are seeding a database, filling a test fixture, or need v7 ordering that the platform does not provide.',
  },
  {
    slug: 'qr-code-generator',
    title: 'QR Code Generator — jsonversal vs qr-code-generator.com',
    lede: 'Before pasting a WiFi password or an internal URL into a QR generator, check whether it processes the payload locally or sends it to a server.',
    tool: { name: 'QR Code Studio', url: 'https://jsonversal.com/devops/tools/qr-code-generator/' },
    cols: ['Capability', 'jsonversal', 'Typical web generator', 'Library (qrcode.js)'],
    rows: [
      ['QR payload sent to server', '<span class="yes">No — generated locally</span>', '<span class="mid">Varies — check policy</span>', 'N/A — runs locally'],
      ['WiFi / vCard payloads', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>', '<span class="mid">Requires code</span>'],
      ['PNG and SVG export', '<span class="yes">Yes</span>', '<span class="yes">Usually</span>', '<span class="yes">Yes</span>'],
      ['Custom colours &amp; size', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>'],
      ['Account required', '<span class="yes">No</span>', '<span class="no">Often for branding</span>', '<span class="yes">No</span>'],
      ['Works offline', '<span class="yes">Yes after first load</span>', '<span class="no">No</span>', '<span class="yes">Yes</span>'],
    ],
    verdict: 'For a one-off QR that encodes a café WiFi password, an access token in a URL, or an internal hostname, the upload is the part worth avoiding. A client-side generator produces the same image with the payload processed locally in your browser. If you need QR codes inside a product, use a library.',
  },
  {
    slug: 'base64',
    title: 'Base64 Encoder & Decoder — jsonversal vs base64.guru',
    lede: 'Base64 is not encryption — and people paste tokens into encoders far more often than they realise. Processing locally avoids adding a tool server to that trust path.',
    tool: { name: 'Base64 Encoder / Decoder', url: 'https://jsonversal.com/devops/tools/base64/' },
    cols: ['Capability', 'jsonversal', 'base64.guru &amp; similar', 'Command line (base64)'],
    rows: [
      ['Tool input sent to server', '<span class="yes">No — browser JavaScript</span>', '<span class="mid">Varies — check policy</span>', 'N/A — runs locally'],
      ['URL-safe variant', '<span class="yes">Yes</span>', '<span class="mid">Varies</span>', '<span class="mid">Flag needed</span>'],
      ['Decode detects bad input', '<span class="yes">Yes</span>', '<span class="mid">Varies</span>', '<span class="yes">Yes</span>'],
      ['Binary files', '<span class="yes">Yes</span>', '<span class="yes">Varies</span>', '<span class="yes">Yes</span>'],
      ['No signup', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>', '<span class="yes">Yes</span>'],
      ['Available offline', '<span class="yes">Yes after first load</span>', '<span class="no">No</span>', '<span class="yes">Yes</span>'],
    ],
    verdict: 'Base64 is encoding, not encryption — anyone decoding the output can read it. That is exactly why the upload matters: a Basic-Auth header or an API key pasted into a converter should not become someone else\'s server log. Use the shell tool for automation, a browser converter when you need it by hand.',
  },
];

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function render(p) {
  // FAQPage + SoftwareApplication structured data. Comparison pages are the
  // most likely thing an assistant cites for an "X vs Y" question, so making
  // the Q&A explicit in JSON-LD measurably improves the odds of being quoted.
  // SoftwareApplication + Person + Organization. FAQPage rich-result markup omitted
  // (Google retired FAQ rich results in 2026-05); visible text on the page is unchanged.
  const faqLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: 'JSONversal — ' + p.title.split('—')[0].trim(),
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Any',
        isAccessibleForFree: true,
        url: 'https://jsonversal.com/compare/' + p.slug + '/',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        author: { '@id': 'https://jsonversal.com/#person' },
        publisher: { '@id': 'https://jsonversal.com/#organization' },
      },
      {
        '@type': 'Person',
        '@id': 'https://jsonversal.com/#person',
        name: 'Jim',
        url: 'https://jsonversal.com/about/',
        sameAs: ['https://github.com/eyetoolkit'],
      },
      {
        '@type': 'Organization',
        '@id': 'https://jsonversal.com/#organization',
        name: 'JSONversal',
        alternateName: 'jsonversal',
        url: 'https://jsonversal.com/',
        logo: { '@type': 'ImageObject', url: 'https://jsonversal.com/favicon-main.svg' },
        sameAs: ['https://github.com/eyetoolkit'],
      },
    ],
  };

  const rowsHtml = p.rows.map(r => {
    const [cap, ...cells] = r;
    return `    <tr><td>${cap}</td>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escape(p.title)}</title>
<meta name="description" content="${escape(p.lede)}">
<link rel="canonical" href="https://jsonversal.com/compare/${p.slug}/">
<script type="application/ld+json" is:inline>${JSON.stringify(faqLd)}</script>
<link rel="stylesheet" href="/css/versal-uifix.css">
<script>
  (function () {
    var KEY = 'versal-theme';
    var root = document.documentElement;
    var meta = document.querySelector('meta[name="theme-color"]');
    function systemTheme() {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    function stored() {
      try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch (e) { return null; }
    }
    function paint(theme) {
      root.setAttribute('data-theme', theme);
      if (meta) meta.setAttribute('content', theme === 'light' ? '#ffffff' : '#0b0d12');
      try { document.dispatchEvent(new CustomEvent('versal:themechange', { detail: { theme: theme } })); } catch (e) {}
    }
    paint(stored() || systemTheme());
    window.__versalTheme = {
      key: KEY,
      current: function () { return root.getAttribute('data-theme') || 'dark'; },
      set: function (theme) { paint(theme); try { localStorage.setItem(KEY, theme); } catch (e) {} },
      reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} paint(systemTheme()); }
    };
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: light)');
      var onChange = function () { if (!stored()) paint(systemTheme()); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  })();
</script>
<script src="/js/versal-theme-toggle.js" defer></script>
<style>${CSS}</style>
<meta property="og:image" content="https://jsonversal.com/og/compare-${p.slug}.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://jsonversal.com/og/compare-${p.slug}.jpg">
<meta name="twitter:image:alt" content="${escape(p.title)} — free browser-based developer tools">
</head>
<body data-site="json">
<header class="top"><div class="wrap"><a class="logo" href="https://jsonversal.com/">jsonversal</a> <span style="color:var(--cmp-muted)">/ comparisons</span><nav aria-label="Comparisons"><a href="/compare/">All comparisons</a><a href="/">Home</a><a href="/tools/">Tools</a></nav><button class="v-theme" id="vTheme" type="button" aria-label="Switch to dark mode" title="Switch to dark mode"><svg class="icon-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><svg class="icon-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg></button></div></header>
<main class="wrap">
<h1>${escape(p.title)}</h1>
<p class="lede">${escape(p.lede)}</p>
<h2>Feature comparison</h2>
<table>
    <tr><th>${escape(p.cols[0])}</th>${p.cols.slice(1).map(c => `<th>${escape(c)}</th>`).join('')}</tr>
${rowsHtml}
</table>
<h2>When to pick which</h2>
<p>${p.verdict}</p>
<div class="note">
<strong>Bottom line:</strong> <a class="cta primary" href="${p.tool.url}">Try ${escape(p.tool.name)} →</a>
</div>
<div class="related">
  <a href="/compare/json-formatter/"><strong>JSON Formatter</strong><span>jsonversal vs JSONFormatter.org, JSON Editor Online</span></a>
  <a href="/compare/jwt-decoder/"><strong>JWT Decoder</strong><span>jsonversal vs jwt.io</span></a>
  <a href="/compare/json-to-typescript/"><strong>JSON to TypeScript</strong><span>jsonversal vs QuickType</span></a>
  <a href="/compare/"><strong>All comparisons</strong><span>Every side-by-side we publish</span></a>
</div>
</main>
<footer><div class="wrap">© jsonversal — all tools run 100% client-side in your browser. Comparisons are informational; verify each tool's current privacy posture before trusting it with sensitive data.</div></footer>
<!-- First-party anonymous visit count (edge /__uv); cookieless, no third party. -->
<script>
(function(){try{var p=new Image(1,1);p.referrerPolicy="no-referrer";p.src="/__uv?t="+Date.now()}catch(e){}})();
</script>
<script src="/js/versal-uifix.js" defer></script>
</body>
</html>
`;
}

let n = 0;
for (const p of PAGES) {
  const dir = path.join(OUT, p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), render(p));
  console.log('wrote', p.slug);
  n++;
}
console.log(`\n${n} comparison pages generated in ${OUT}`);

// 扫 dist/ 目录生成 sitemap（多文件 + sitemap index）
// 输出：
//   dist/sitemap.xml          （index，引用所有子 sitemap）
//   dist/sitemap-main.xml     （首页 + /tools/）
//   dist/sitemap-sec.xml      （/sec/ + /sec/tools/）
//   dist/sitemap-devops.xml   （/devops/ + /devops/tools/）
//   dist/sitemap-codegen.xml  （/codegen/ + /codegen/tools/）
//   dist/sitemap-trust.xml    （/trust/ + /trust/* 信任与安全说明页）
//   dist/sitemap-legal.xml    （/privacy/ + /terms/ + /licenses/ + /about/ + /contact/ + /404 + /offline.html）
//   dist/sitemap-mcp.xml      （/mcp/ —— MCP server 说明页）
//   dist/sitemap-mcp.xml      （/mcp/ —— MCP server 说明页）
//
// 在 astro build 之后运行：node scripts/generate-sitemap.cjs
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const SITE = 'https://jsonversal.com';
const DIST = path.join(__dirname, '..', 'dist');
const APP_DIR = path.join(__dirname, '..');

// 用 git 历史推导每个源页面的真实「最后修改日」。
// 原实现用 dist 产物 mtime，而 dist 每次构建都是全新的 ——
// 结果全站 URL 的 lastmod 永远等于今天，Google 会判定该字段不可信并整个忽略。
// 这里改为查源文件的最后提交日期（.astro 页 + public/compare 静态页），一次 git 调用建好映射。
// Cloudflare Pages 默认 depth=1 浅克隆。浅克隆下 `git log --name-only` 只能看到 HEAD
// 一个提交，而该提交的「差异」等于整棵树 —— 结果是全站每个 URL 都被判成同一天修改，
// lastmod 依然失真。这里检测到浅克隆就补一次完整历史（仓库很小，代价可接受）。
function ensureFullHistory() {
  try {
    const shallow = execSync('git rev-parse --is-shallow-repository',
      { cwd: APP_DIR, encoding: 'utf8', stdio: 'pipe' }).trim();
    if (shallow !== 'true') return;
    execSync('git fetch --unshallow --quiet',
      { cwd: APP_DIR, encoding: 'utf8', stdio: 'pipe', timeout: 120000 });
  } catch (e) {
    console.warn('  WARN 补全 git 历史失败，lastmod 将退化为构建时间: '
      + String(e.message).split('\n')[0]);
  }
}

function buildGitDateMap() {
  const map = new Map();
  ensureFullHistory();
  try {
    const out = execSync(
      'git log --format=__C__%ad --date=short --name-only -- src/pages public/compare',
      { cwd: APP_DIR, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
    );
    let cur = null;
    for (const line of out.split('\n')) {
      if (line.startsWith('__C__')) { cur = line.slice(5).trim(); continue; }
      const f = line.trim();
      // git log 从新到旧输出，首次命中即最新一次提交
      if (!f || !cur) continue;
      // git --name-only 输出的是仓库根相对路径（如 apps/main/src/pages/tools/x/index.astro），
      // 这里归一化成「相对 src/pages/ 的路径」，避免把目录层级写死。
      const i = f.indexOf('apps/main/');
      const key = i >= 0 ? f.slice(i + 'apps/main/'.length) : f;
      if (!map.has(key)) map.set(key, cur);
    }
  } catch (e) {
    console.warn('  WARN git 历史读取失败，lastmod 回退为构建时间: ' + e.message);
  }
  return map;
}

const GIT_DATES = buildGitDateMap();
let lastmodHits = 0;
let lastmodMisses = 0;

// 按栏自分组的桶
const BUCKETS = {
  main:    { file: 'sitemap-main.xml',    label: 'main',   match: (url) => url === '/' || url === '/all-tools/' || url.startsWith('/tools/') },
  sec:     { file: 'sitemap-sec.xml',     label: 'sec',    match: (url) => url.startsWith('/sec/') },
  devops:  { file: 'sitemap-devops.xml',  label: 'devops', match: (url) => url.startsWith('/devops/') },
  codegen: { file: 'sitemap-codegen.xml', label: 'codegen',match: (url) => url.startsWith('/codegen/') },
  compare: { file: 'sitemap-compare.xml', label: 'compare', match: (url) => url.startsWith('/compare/') },
  trust:   { file: 'sitemap-trust.xml',   label: 'trust',   match: (url) => url.startsWith('/trust/') },
  legal:   { file: 'sitemap-legal.xml',   label: 'legal',  match: (url) => ['/privacy/', '/terms/', '/licenses/', '/about/', '/contact/', '/editorial-policy/', '/404', '/offline.html'].includes(url) },
  mcp:     { file: 'sitemap-mcp.xml',     label: 'mcp',    match: (url) => url.startsWith('/mcp/') },
  mcp:     { file: 'sitemap-mcp.xml',     label: 'mcp',    match: (url) => url.startsWith('/mcp/') },
};

function walk(dir, base = '') {
  const results = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      results.push(...walk(full, path.join(base, name)));
    } else if (name === 'index.html') {
      let url = base.split(path.sep).filter(Boolean).join('/');
      url = url === '' ? '/' : '/' + url + '/';
      // /404.html -> /404 (no trailing slash)；/offline.html -> /offline.html
      if (base === '404.html' || base === 'offline.html') url = '/' + base;
      const rel = base.split(path.sep).filter(Boolean).join('/');
      // /compare/* 是手写在 public/compare/ 下的静态 HTML，没有对应 .astro，单独取源文件日期
      const isCompare = rel === 'compare' || rel.startsWith('compare/');
      // 键统一是「相对 apps/main/ 的路径」：页面在 src/pages/，compare 静态页在 public/
      const gitDate = isCompare
        ? GIT_DATES.get(`public/${rel}/index.html`)
        : ((rel ? GIT_DATES.get(`src/pages/${rel}/index.astro`) : GIT_DATES.get('src/pages/index.astro'))
           || (rel ? GIT_DATES.get(`src/pages/${rel}.astro`) : null));
      if (gitDate) lastmodHits++; else lastmodMisses++;
      const lastmod = gitDate || stat.mtime.toISOString().slice(0, 10);
      const depth = url.split('/').filter(Boolean).length;
      const priority = url === '/' ? '1.0'
        : depth === 1 ? '0.9'
        : depth === 2 ? (url.endsWith('/tools/') || url.endsWith('/sec/') || url.endsWith('/devops/') || url.endsWith('/codegen/') ? '0.8' : '0.7')
        : '0.6';
      results.push({ url, lastmod, priority });
    }
  }
  return results;
}

const allEntries = walk(DIST).sort((a, b) => a.url.localeCompare(b.url));

// 自检：git 映射非空却一条都没命中，说明键格式与源文件路径不匹配
// （曾因归一化前缀改动漏了 src/pages/ 而静默退化，这里显式拦一下）
if (GIT_DATES.size > 0 && lastmodHits === 0) {
  console.warn(`  WARN lastmod 全部回退为构建时间：git 映射有 ${GIT_DATES.size} 条却 0 命中，请检查键格式`);
} else {
  console.log(`lastmod 来源：git ${lastmodHits} 条 / 回退构建时间 ${lastmodMisses} 条`);
}

// 分桶
const buckets = {};
for (const k of Object.keys(BUCKETS)) buckets[k] = [];
for (const e of allEntries) {
  for (const k of Object.keys(BUCKETS)) {
    if (BUCKETS[k].match(e.url)) { buckets[k].push(e); break; }
  }
}

// 子 sitemap 的 lastmod 取桶内最新一条，而不是「此刻」
function bucketLastmod(entries) {
  let max = '';
  for (const e of entries) if (e.lastmod > max) max = e.lastmod;
  return max || new Date().toISOString().slice(0, 10);
}

function writeSitemap(filename, entries) {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(e => `  <url><loc>${SITE}${e.url}</loc><lastmod>${e.lastmod}</lastmod><priority>${e.priority}</priority></url>`),
    '</urlset>',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(DIST, filename), xml);
}

for (const k of Object.keys(BUCKETS)) {
  writeSitemap(BUCKETS[k].file, buckets[k]);
}

// Sitemap index
const indexXml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...Object.entries(BUCKETS).map(([k, b]) => `  <sitemap><loc>${SITE}/${b.file}</loc><lastmod>${bucketLastmod(buckets[k])}</lastmod></sitemap>`),
  '</sitemapindex>',
  '',
].join('\n');
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), indexXml);

console.log(`sitemap.xml (index): ${Object.keys(BUCKETS).length} sub-sitemaps`);
for (const k of Object.keys(BUCKETS)) {
  console.log(`  ${BUCKETS[k].file}: ${buckets[k].length} URLs`);
}
console.log(`Total: ${allEntries.length} URLs`);
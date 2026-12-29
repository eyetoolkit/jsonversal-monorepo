#!/usr/bin/env node
/**
 * Gate — 性能预算。防止体积无声膨胀。
 *
 * 阈值基于 2026-12-08 实测基线设定，留约 40% 余量：
 *   HTML 原始   max 69.6KB  → 预算 100KB
 *   HTML gzip   max 18.1KB  → 预算  25KB
 *   CSS 总量    66.9KB      → 预算 120KB
 *   JS 总量     205.2KB     → 预算 300KB
 *   字体总量    286.1KB     → 预算 350KB
 *   单个 JS     max 124.5KB → 预算 150KB
 *   单张 OG 图  max 71.0KB  → 预算 120KB
 *   单页阻塞资源 max 7       → 预算   8
 *
 * 注意：og/ 下的图只被社交爬虫抓取，不计入页面权重预算，但单独限单张体积
 * （分享卡片加载延迟）。
 *
 * 用法：node tools/check-perf-budget.mjs [distDir]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.resolve(process.argv[2] || path.join(ROOT, 'apps/main/dist'));

const BUDGET = {
  htmlRawMax: 68 * 1024,   // 2026-12-29 外链化后实测 max 60.1KB(all-tools);旧预算 100
  htmlGzipMax: 19 * 1024,   // 实测 gzip max 16.5KB;旧预算 25
  cssTotalMax: 120 * 1024,
  jsPerPageMax: 64 * 1024,  // 单页全部 JS(含 defer/module)实测 worst 45.6KB + 40%
  fontTotalMax: 350 * 1024,
  singleJsMax: 150 * 1024,
  singleOgMax: 120 * 1024,
  blockingRefsMax: 8,
};

const problems = [];
const warnings = [];
const html = [];
const js = [];
const css = [];
const font = [];
const og = [];

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else {
      const rel = path.relative(DIST, p);
      const size = fs.statSync(p).size;
      if (e.name.endsWith('.html')) html.push({ rel, size, p });
      else if (e.name.endsWith('.js')) js.push({ rel, size });
      else if (e.name.endsWith('.css')) css.push({ rel, size });
      else if (/\.(woff2?|ttf|otf)$/i.test(e.name)) font.push({ rel, size });
      else if (rel.startsWith('og' + path.sep) && /\.jpe?g$/i.test(e.name)) og.push({ rel, size });
    }
  }
}

if (!fs.existsSync(DIST)) {
  console.error('❌ dist 不存在：' + DIST + '（请先构建）');
  process.exit(1);
}
walk(DIST);

const kb = (n) => (n / 1024).toFixed(1) + 'KB';
const sum = (a) => a.reduce((x, y) => x + y.size, 0);

// ---- 单页 HTML ----
let worstRaw = { rel: '-', size: 0 };
let worstGz = { rel: '-', size: 0 };
let worstRefs = { rel: '-', n: 0 };

for (const h of html) {
  const buf = fs.readFileSync(h.p);
  if (buf.length > BUDGET.htmlRawMax) {
    problems.push('HTML 原始体积超预算 ' + h.rel + ' ' + kb(buf.length) + ' > ' + kb(BUDGET.htmlRawMax));
  }
  if (buf.length > worstRaw.size) worstRaw = { rel: h.rel, size: buf.length };

  const gz = zlib.gzipSync(buf, { level: 9 }).length;
  if (gz > BUDGET.htmlGzipMax) {
    problems.push('HTML gzip 体积超预算 ' + h.rel + ' ' + kb(gz) + ' > ' + kb(BUDGET.htmlGzipMax));
  }
  if (gz > worstGz.size) worstGz = { rel: h.rel, size: gz };

  const text = buf.toString('utf8');
  // 阻塞口径:defer/async/type=module 的脚本不阻塞渲染,不计入;
  // CSS 与 head 内同步脚本计入。
  const cssRefs = [...text.matchAll(/<link\b[^>]*href="(\/[^"]+\.css)(?:\?[^"]*)?"/g)].map((m) => m[1]);
  const syncJs = [...text.matchAll(/<script\b[^>]*src="(\/[^"]+\.js)(?:\?[^"]*)?"[^>]*>/g)]
    .filter((m) => !/\b(defer|async)\b/.test(m[0]) && !/type="module"/.test(m[0]))
    .map((m) => m[1]);
  const uniq = new Set([...cssRefs, ...syncJs]);
  if (uniq.size > BUDGET.blockingRefsMax) {
    problems.push('单页阻塞资源数超预算 ' + h.rel + ' ' + uniq.size + ' > ' + BUDGET.blockingRefsMax);
  }
  if (uniq.size > worstRefs.n) worstRefs = { rel: h.rel, n: uniq.size };
}

// ---- 总量 ----
const cssTotal = sum(css);
// JS 预算口径(2026-12-29):单页加载的全部 JS 之和(含 defer/module/src 脚本)。
// 全站磁盘总量已无意义(每页只加载自己的 slug 脚本 + 共享文件)。
const pageJs = new Map();
for (const h of html) {
  const text = fs.readFileSync(path.join(DIST, h.rel), 'utf8');
  const refs = new Set();
  for (const m of text.matchAll(/<script\b[^>]*src="(\/[^"]+\.js)(?:\?[^"]*)?"[^>]*>/g)) refs.add(m[1]);
  let total = 0;
  for (const r of refs) {
    const fp = path.join(DIST, r.slice(1));
    if (fs.existsSync(fp)) total += fs.statSync(fp).size;
  }
  pageJs.set(h.rel, total);
}
const jsWorst = [...pageJs.entries()].sort((a, b) => b[1] - a[1])[0] || ['', 0];
const jsTotal = jsWorst[1];
if (jsTotal > BUDGET.jsPerPageMax) problems.push('单页 JS 加载量超预算 ' + jsWorst[0] + ' ' + kb(jsTotal) + ' > ' + kb(BUDGET.jsPerPageMax));
const fontTotal = sum(font);
if (fontTotal > BUDGET.fontTotalMax) problems.push('字体总量超预算 ' + kb(fontTotal) + ' > ' + kb(BUDGET.fontTotalMax));

for (const f of js) {
  if (f.size > BUDGET.singleJsMax) {
    problems.push('单个 JS 超预算 ' + f.rel + ' ' + kb(f.size) + ' > ' + kb(BUDGET.singleJsMax));
  }
}
for (const f of og) {
  if (f.size > BUDGET.singleOgMax) {
    problems.push('单张 OG 图超预算 ' + f.rel + ' ' + kb(f.size) + ' > ' + kb(BUDGET.singleOgMax));
  }
}

// ---- 预警（80% 水位，不阻塞）----
const soft = (label, val, max) => {
  if (val > max * 0.8) warnings.push(label + ' 已达预算 ' + Math.round((val / max) * 100) + '%（' + kb(val) + ' / ' + kb(max) + '）');
};
soft('CSS 总量', cssTotal, BUDGET.cssTotalMax);
soft('单页 JS', jsTotal, BUDGET.jsPerPageMax);
soft('字体总量', fontTotal, BUDGET.fontTotalMax);
soft('最大 HTML', worstRaw.size, BUDGET.htmlRawMax);
soft('最大 HTML gzip', worstGz.size, BUDGET.htmlGzipMax);
if (worstRefs.n > BUDGET.blockingRefsMax * 0.8) {
  warnings.push('单页阻塞资源数已达预算 ' + Math.round((worstRefs.n / BUDGET.blockingRefsMax) * 100) + '%（' + worstRefs.n + ' / ' + BUDGET.blockingRefsMax + '）');
}

console.log('=== 性能预算 ===');
console.log('  HTML          n=' + html.length + '  最大原始 ' + kb(worstRaw.size) + '（' + worstRaw.rel + '）');
console.log('                最大 gzip ' + kb(worstGz.size) + '（' + worstGz.rel + '）');
console.log('  CSS           n=' + css.length + '  合计 ' + kb(cssTotal) + ' / ' + kb(BUDGET.cssTotalMax));
console.log('  JS  单页最重  ' + jsWorst[0] + ' ' + kb(jsTotal) + ' / ' + kb(BUDGET.jsPerPageMax));
console.log('  字体          n=' + font.length + '  合计 ' + kb(fontTotal) + ' / ' + kb(BUDGET.fontTotalMax));
console.log('  OG 图         n=' + og.length + '  最大 ' + kb(Math.max(0, ...og.map((o) => o.size))) + ' / ' + kb(BUDGET.singleOgMax));
console.log('  单页阻塞资源  最大 ' + worstRefs.n + ' / ' + BUDGET.blockingRefsMax + '（' + worstRefs.rel + '）');

if (warnings.length) {
  console.log('\n⚠️ 接近预算（不阻塞）：');
  for (const w of warnings) console.log('  - ' + w);
}

if (problems.length) {
  console.error('\n❌ 性能预算超限（' + problems.length + ' 项）：');
  for (const p of problems.slice(0, 40)) console.error('  - ' + p);
  if (problems.length > 40) console.error('  … 其余 ' + (problems.length - 40) + ' 项');
  process.exit(1);
}
console.log('\n✅ 全部在预算内');

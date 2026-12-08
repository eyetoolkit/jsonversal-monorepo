#!/usr/bin/env node
/**
 * Gate — 每页 OG 图必须存在、唯一、尺寸正确。
 *
 * 背景：改造前 99/114 页共用一张 og-image.png，15 页完全没有 og:image。
 * 社交分享时所有页面看起来一模一样，且 15 页分享时无图（2026-12-08 实测）。
 *
 * 检查项（针对构建产物 dist，不是仓库源码 —— 注入器只在产物里生效）：
 *   1. 每个 HTML 页面都有 og:image 与 twitter:image
 *   2. URL 形如 https://jsonversal.com/og/<slug>.jpg，且 <slug> 与页面路径推导一致
 *   3. 对应文件在 dist/og/ 中真实存在
 *   4. 文件是合法 JPEG，尺寸 1200x630
 *   5. 不同页面不得共用同一张图（home/404 等允许显式豁免）
 *   6. dist/og/ 中不得有未被任何页面引用的孤儿图
 *
 * 用法：node tools/check-og-images.mjs [distDir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.resolve(process.argv[2] || path.join(ROOT, 'apps/main/dist'));

// 允许共用同一张图的页面（无独立内容可展示）
const SHARED_OK = new Set(['/404', '/offline']);

const problems = [];
const pages = [];

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) pages.push(p);
  }
}

function slugOf(urlPath) {
  const segs = urlPath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  return segs.length ? segs.join('-') : 'home';
}

/** 读 JPEG SOF 段拿尺寸；非 JPEG 返回 null */
function jpegSize(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    // SOF0..SOF15，跳过 DHT(C4)/JPG(C8)/DAC(CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2) return null;
    i += 2 + len;
  }
  return null;
}

if (!fs.existsSync(DIST)) {
  console.error('❌ dist 不存在：' + DIST + '（请先构建）');
  process.exit(1);
}
walk(DIST);
pages.sort();

const ogByUrl = new Map(); // og URL -> [urlPath]
const usedFiles = new Set();
let checked = 0;

for (const file of pages) {
  const rel = path.relative(DIST, file);
  const urlPath = '/' + rel.replace(/index\.html$/, '').replace(/\.html$/, '');
  const html = fs.readFileSync(file, 'utf8');
  const tag = rel + ' (' + urlPath + ')';

  const og = (html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/) || [])[1];
  const tw = (html.match(/<meta[^>]+name="twitter:image"[^>]+content="([^"]+)"/) || [])[1];

  if (!og) { problems.push(tag + ' 缺少 og:image'); continue; }
  if (!tw) { problems.push(tag + ' 缺少 twitter:image'); continue; }
  if (og !== tw) { problems.push(tag + ' og:image 与 twitter:image 不一致：' + og + ' / ' + tw); }

  const expected = 'https://jsonversal.com/og/' + slugOf(urlPath) + '.jpg';
  if (og !== expected) {
    problems.push(tag + ' og:image 应为 ' + expected + '，实际 ' + og);
  }

  const m = og.match(/^https:\/\/jsonversal\.com\/og\/([A-Za-z0-9._-]+\.jpg)$/);
  if (!m) { problems.push(tag + ' og:image URL 格式非法：' + og); continue; }

  const imgFile = path.join(DIST, 'og', m[1]);
  if (!fs.existsSync(imgFile)) { problems.push(tag + ' 引用的图片不存在：og/' + m[1]); continue; }
  usedFiles.add(m[1]);

  const buf = fs.readFileSync(imgFile);
  const sz = jpegSize(buf);
  if (!sz) { problems.push(tag + ' og/' + m[1] + ' 不是合法 JPEG'); }
  else if (sz.w !== 1200 || sz.h !== 630) {
    problems.push(tag + ' og/' + m[1] + ' 尺寸应为 1200x630，实际 ' + sz.w + 'x' + sz.h);
  }

  if (!ogByUrl.has(og)) ogByUrl.set(og, []);
  ogByUrl.get(og).push(urlPath);
  checked++;
}

// 共用检查
for (const [og, urls] of ogByUrl) {
  if (urls.length <= 1) continue;
  const exempt = urls.every((u) => SHARED_OK.has(u));
  if (!exempt) {
    problems.push('以下页面共用同一张 OG 图 ' + og + '：' + urls.join(', '));
  }
}

// 孤儿图检查
const ogDir = path.join(DIST, 'og');
let orphans = [];
if (fs.existsSync(ogDir)) {
  orphans = fs.readdirSync(ogDir)
    .filter((f) => f.endsWith('.jpg') && !usedFiles.has(f));
  if (orphans.length) {
    problems.push('dist/og/ 中有 ' + orphans.length + ' 张未被任何页面引用的图：' + orphans.slice(0, 5).join(', ') + (orphans.length > 5 ? ' …' : ''));
  }
}

console.log('扫描 ' + pages.length + ' 个 HTML，校验 ' + checked + ' 个 og:image');
console.log('唯一 OG 图 ' + ogByUrl.size + ' 张，dist/og/ 实有 ' + (fs.existsSync(ogDir) ? fs.readdirSync(ogDir).filter((f) => f.endsWith('.jpg')).length : 0) + ' 张');

if (problems.length) {
  console.error('\n❌ OG 图检查失败（' + problems.length + ' 项）：');
  for (const p of problems.slice(0, 40)) console.error('  - ' + p);
  if (problems.length > 40) console.error('  … 其余 ' + (problems.length - 40) + ' 项');
  process.exit(1);
}
console.log('✅ 每页 OG 图存在、唯一、1200x630');

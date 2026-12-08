#!/usr/bin/env node
/**
 * 全站工具目录一致性校验（全量，非增量）。
 *
 * 背景：tools/check-tool-config.cjs 只校验命令行传入的 slug，
 *       main-gate 也只从本次 git diff 提取新增工具页 —— 历史遗留缺口永久逃逸。
 *       2026-12-08 实测发现四类问题，靠人工逐条比对才挖出来：
 *         1. section 标错（/tools/regex-explainer/ 被标成 devops）
 *         2. 10 个已注册工具未出现在所属栏目落地页（无内链、ItemList 也缺）
 *         3. 12 个工具缺 emoji 图标，ToolCard 落到 '🧰' fallback
 *         4. 栏目页 hero 的「N tools」硬编码数字全部过期
 *
 * 本脚本对 all-tools.js 的**每一个**条目做四项校验，并检查栏目页计数是否硬编码。
 * 任一不通过即 exit 1。
 *
 * 用法：node tools/check-catalog.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGES = path.join(ROOT, 'apps/main/src/pages');
const CONFIG = path.join(ROOT, 'packages/config');

const allToolsSrc = fs.readFileSync(path.join(CONFIG, 'all-tools.js'), 'utf8');
const iconsSrc = fs.readFileSync(path.join(CONFIG, 'tools-icons.js'), 'utf8');

const SECTIONS = ['tools', 'sec', 'devops', 'codegen'];

// all-tools.js 条目：{ title, description, href, section, keywords }
const entries = [];
const re = /\{\s*title:\s*'((?:[^'\\]|\\.)*)',\s*description:\s*'((?:[^'\\]|\\.)*)',\s*href:\s*'(\/[^']+)',\s*section:\s*'([^']+)'/g;
let m;
while ((m = re.exec(allToolsSrc))) {
  entries.push({ title: m[1], description: m[2], href: m[3], section: m[4] });
}

if (!entries.length) {
  console.error('✗ 未能从 all-tools.js 解析出任何条目 —— 脚本与配置格式已脱节，请修脚本');
  process.exit(1);
}

// tools-icons.js 的 ICONS 键（形如 'json-diff': '🧰'）
const iconSlugs = new Set(
  [...iconsSrc.matchAll(/^\s*'([a-z0-9][a-z0-9-]*)'\s*:/gm)].map(x => x[1])
);

// 栏目落地页源码（用于校验内链与计数）
const sectionPages = {};
for (const s of SECTIONS) {
  const f = path.join(PAGES, s, 'index.astro');
  sectionPages[s] = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
}

const problems = [];
const seenHref = new Set();
const seenSlug = new Map();

for (const e of entries) {
  const slug = e.href.split('/').filter(Boolean).pop();
  const urlSeg = e.href.split('/')[1];

  // 0. href 重复
  if (seenHref.has(e.href)) {
    problems.push(`${e.href}  重复注册（all-tools.js 中出现多次）`);
  }
  seenHref.add(e.href);

  // 0b. slug 跨栏目重名会让 toolIcon() 按 slug 查表时取错图标
  if (seenSlug.has(slug) && seenSlug.get(slug) !== e.href) {
    problems.push(`${e.href}  slug "${slug}" 与 ${seenSlug.get(slug)} 重名，图标会互相覆盖`);
  }
  seenSlug.set(slug, e.href);

  // 1. section 字段必须与 URL 第一段一致
  if (urlSeg !== e.section) {
    problems.push(`${e.href}  section 标错：声明为 '${e.section}'，但 URL 前缀是 '${urlSeg}'`);
  }

  // 2. 页面文件必须存在
  const pageFile = path.join(PAGES, e.href, 'index.astro');
  if (!fs.existsSync(pageFile)) {
    problems.push(`${e.href}  页面文件不存在（期望 ${path.relative(ROOT, pageFile)}）`);
  }

  // 3. 必须出现在所属栏目落地页的 tools 数组里（内链 + ItemList 结构化数据）
  const secSrc = sectionPages[e.section];
  if (secSrc === null) {
    problems.push(`${e.href}  所属栏目页 ${e.section}/index.astro 不存在`);
  } else if (!secSrc.includes(`'${e.href}'`)) {
    problems.push(`${e.href}  未出现在 ${e.section}/index.astro 的 tools 数组里（无内链，ItemList 也缺）`);
  }

  // 4. 必须有图标注册，否则 ToolCard 落到 '🧰' fallback
  if (!iconSlugs.has(slug)) {
    problems.push(`${e.href}  tools-icons.js 缺少 '${slug}' 键（磁贴会显示默认图标 🧰）`);
  }
}

// 5. 栏目页 hero 计数不得硬编码（必须从 allTools 派生）
for (const s of SECTIONS) {
  const src = sectionPages[s];
  if (src === null) continue;
  const hardcoded = src.match(/v-hero__kicker">\s*(\d+)\s+(?:tools|DevOps tools|generators)/);
  if (hardcoded) {
    problems.push(`${s}/index.astro  hero 计数硬编码为 ${hardcoded[1]}，应改为从 allTools 实时派生`);
  }
}

console.log(`校验 ${entries.length} 个注册工具，栏目页 ${SECTIONS.length} 个`);

if (problems.length) {
  console.error(`\n✗ 发现 ${problems.length} 个目录一致性问题：\n`);
  for (const p of problems) console.error('  - ' + p);
  console.error('\n修复建议：');
  console.error('  section 标错        → 改 all-tools.js 里该条目的 section 字段');
  console.error('  未出现在栏目页      → 把该条目补进对应 <section>/index.astro 的 tools 数组');
  console.error('  缺图标              → 在 packages/config/tools-icons.js 的 ICONS 里加该 slug');
  console.error('  计数硬编码          → 改为 allTools.filter(t => t.section === X).length');
  process.exit(1);
}

console.log('✓ 目录一致性校验通过');

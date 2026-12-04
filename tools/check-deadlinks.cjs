#!/usr/bin/env node
/**
 * 死链检查（上线前门禁）
 *
 * 校验 all-tools.js 里每个 href 是否都有对应的页面文件存在。
 * 11-27 的「首页 4 处死链」正是此类问题：config 指向了不存在的路径。
 *
 * 用法：node tools/check-deadlinks.cjs
 * 退出码：0 = 全部存在；1 = 存在死链
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGES = path.join(ROOT, 'apps', 'main', 'src', 'pages');
const CONFIG = path.join(ROOT, 'packages', 'config', 'all-tools.js');

const src = fs.readFileSync(CONFIG, 'utf8');

// href 形如 '/tools/json-diff/'、'/sec/tools/aes/'
const hrefs = [...src.matchAll(/href:\s*['"](\/[^'"]*)['"]/g)].map(m => m[1]);

if (!hrefs.length) {
  console.error('✗ 未从 all-tools.js 解析到任何 href，配置格式可能已变更');
  process.exit(2);
}

const dead = [];
for (const href of hrefs) {
  // 去掉首尾斜杠，按 Astro 路由规则映射到文件
  const rel = href.replace(/^\/+|\/+$/g, '');
  if (!rel) continue;
  const candidates = [
    path.join(PAGES, rel, 'index.astro'),
    path.join(PAGES, rel + '.astro'),
  ];
  if (!candidates.some(f => fs.existsSync(f))) {
    dead.push(href);
  }
}

console.log(`检查 ${hrefs.length} 个 href，页面目录：${PAGES}`);

if (dead.length) {
  console.log(`\n✗ 发现 ${dead.length} 个死链（config 有记录但页面文件不存在）：`);
  for (const d of dead) console.log('  - ' + d);
  process.exit(1);
}

console.log('\n✓ 无死链');
process.exit(0);

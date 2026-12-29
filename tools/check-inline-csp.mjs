#!/usr/bin/env node
/**
 * CSP 内联脚本白名单校验:
 *   1. dist 所有 HTML 的可执行内联脚本(<script> 无 src、非 ld+json)的 sha256
 *      必须全部出现在 public/_headers 的 script-src 'sha256-...' 白名单中;
 *   2. 白名单不得有多余 hash(死条目),防止 theme 脚本改了白名单没跟。
 * 防止:改了内联脚本却忘记同步 CSP hash → 上线后脚本被 CSP 拦截整站瘫痪。
 * 用 jsdom 解析(placeholder 等属性值不会被误判为脚本)。
 * 用法:node tools/check-inline-csp.mjs [distDir]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = process.argv[2] || path.join(appRoot, 'apps/main/dist');
const headersFile = path.join(appRoot, 'apps/main/public/_headers');

function walk(d, out = []) {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.html')) out.push(p);
  }
  return out;
}

const used = new Map(); // hash -> count
for (const f of walk(distDir)) {
  const dom = new JSDOM(fs.readFileSync(f, 'utf8'));
  for (const s of dom.window.document.querySelectorAll('script')) {
    if (s.getAttribute('src')) continue;
    const type = (s.getAttribute('type') || '').toLowerCase();
    if (type && !type.includes('javascript')) continue; // ld+json 等 data block
    const code = s.textContent;
    if (!code.trim()) continue;
    const h = 'sha256-' + crypto.createHash('sha256').update(code).digest('base64');
    used.set(h, (used.get(h) || 0) + 1);
  }
  dom.window.close();
}

const headers = fs.readFileSync(headersFile, 'utf8');
const cspLine = headers.split('\n').find((l) => l.includes('script-src'));
if (!cspLine) { console.error('❌ _headers 里找不到 script-src'); process.exit(1); }
const allowed = new Set([...cspLine.matchAll(/sha256-([^']+)/g)].map((m) => 'sha256-' + m[1]));

let bad = 0;
for (const [h, n] of used) {
  if (!allowed.has(h)) { console.error(`❌ 内联脚本未在 CSP 白名单: ${h} (${n} 页)`); bad++; }
}
for (const h of allowed) {
  if (!used.has(h)) { console.error(`❌ CSP 白名单死条目(无页使用): ${h}`); bad++; }
}
if (bad) process.exit(1);
console.log(`✅ CSP 内联白名单一致: ${used.size} 个 hash 全站匹配,无死条目`);

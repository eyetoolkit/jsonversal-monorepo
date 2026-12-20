#!/usr/bin/env node
/**
 * gen-deep-content.mjs — 把 tools/geo-gen/deep/**.md 编译成
 * packages/config/deep-content.js，供 ToolPage.astro 追加渲染到 about 区块之后。
 *
 * 为什么单独一层：
 *   1. 不想再动 20 个 Astro 页面里的 about={} 字面量（容易被注入脚本覆盖、也难以 diff）。
 *   2. 深度正文（规范条款、worked example、边界表）用 Markdown 写最顺手，
 *      由本脚本转成受控 HTML 子集（p / ul / table / code / strong），在页面里用 set:html 渲染。
 *   3. 生成物是 JS 模块（packages/config/deep-content.js），Astro 直接 import，无运行时依赖。
 *
 * Markdown 约定（刻意只支持这几样，避免引入依赖）：
 *   ## 标题            → 一个新 section（标题由 ToolPage 渲染成 h2，带锚点）
 *   普通段落（空行分隔）
 *   - 列表项 / 1. 有序列表项
 *   | a | b | 表格（第二行必须是 |---| 分隔）
 *   行内 `code` 与 **bold**
 *
 * 路由由文件相对路径推出：tools/json-formatter.md → /tools/json-formatter/
 *                          devops/tools/regex.md   → /devops/tools/regex/
 *
 * 用法：node tools/geo-gen/gen-deep-content.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SRC_DIR = path.join(__dirname, 'deep');
const OUT = path.join(ROOT, 'packages/config/deep-content.js');
const CHECK = process.argv.includes('--check');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 行内标记：`code` → <code>…</code>，**bold** → <strong>…</strong>，[text](url) → 链接。 */
function inline(src) {
  return esc(src)
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

/** 表格：| a | b | 形式；第一行表头，第二行必须匹配 |---|---| */
function table(rows) {
  const cells = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const head = cells(rows[0]);
  const body = rows.slice(2).map(cells);
  const th = head.map((c) => `<th>${inline(c)}</th>`).join('');
  const tb = body
    .map((r) => `<tr>${head.map((_, i) => `<td>${inline(r[i] ?? '')}</td>`).join('')}</tr>`)
    .join('');
  return `<div class="table-wrap"><table class="deep-table"><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table></div>`;
}

/** 把一个 section 的正文行编译成 HTML（段落 / 列表 / 表格）。 */
function body(lines) {
  const out = [];
  let para = [];
  let list = null; // { tag: 'ul'|'ol', items: [] }
  let tbl = [];
  let fence = null; // { lang, lines: [] }

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${inline(para.join(' '))}</p>`);
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
      list = null;
    }
  };
  const flushTable = () => {
    if (tbl.length) {
      out.push(table(tbl));
      tbl = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (fence) {
      if (line.startsWith('```')) {
        out.push(`<pre class="deep-code"><code class="lang-${esc(fence.lang || 'text')}">${esc(fence.lines.join('\n'))}</code></pre>`);
        fence = null;
      } else {
        fence.lines.push(raw.replace(/\s+$/, ''));
      }
      continue;
    }
    if (line.startsWith('```')) {
      flushPara(); flushList(); flushTable();
      fence = { lang: line.slice(3).trim(), lines: [] };
      continue;
    }
    if (!line) {
      flushPara(); flushList(); flushTable();
      continue;
    }
    if (line.startsWith('|')) {
      flushPara(); flushList();
      tbl.push(line);
      continue;
    }
    flushTable();
    const ul = /^[-*]\s+(.*)$/.exec(line);
    const ol = /^\d+[.)]\s+(.*)$/.exec(line);
    if (ul || ol) {
      flushPara();
      const tag = ul ? 'ul' : 'ol';
      if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
      list.items.push((ul || ol)[1]);
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara(); flushList(); flushTable();
  return out.join('\n');
}

function parseMd(text, file) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  let cur = null;
  for (const line of lines) {
    const h = /^##\s+(.*)$/.exec(line);
    if (h) {
      if (cur) sections.push(cur);
      cur = { heading: h[1].trim(), lines: [] };
    } else if (cur) {
      cur.lines.push(line);
    } else if (line.trim() && !line.startsWith('<!--')) {
      throw new Error(`${file}: 正文出现在第一个 "## 标题" 之前（会被忽略），请把它放到某个标题下`);
    }
  }
  if (cur) sections.push(cur);
  return sections
    .map((s) => ({ heading: s.heading, html: body(s.lines) }))
    .filter((s) => s.html.trim().length > 0);
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith('.md')) acc.push(p);
  }
  return acc;
}

const map = {};
let totalWords = 0;
for (const file of walk(SRC_DIR).sort()) {
  const rel = path.relative(SRC_DIR, file).replace(/\\/g, '/').replace(/\.md$/, '');
  const route = `/${rel}/`;
  const sections = parseMd(fs.readFileSync(file, 'utf8'), rel);
  if (!sections.length) { console.warn(`  ! ${rel}: 无有效小节，跳过`); continue; }
  map[route] = sections;
  totalWords += sections.reduce((n, s) => n + s.html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length, 0);
}

const js = `/**
 * AUTO-GENERATED by tools/geo-gen/gen-deep-content.mjs — do not edit by hand.
 * Source: tools/geo-gen/deep/**.md
 * Routes: ${Object.keys(map).length} · words: ${totalWords}
 */
export const DEEP_CONTENT = ${JSON.stringify(map, null, 2)};
`;
if (CHECK) {
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (old !== js) { console.error('deep-content.js 与 md 源不一致，请运行 node tools/geo-gen/gen-deep-content.mjs'); process.exit(1); }
  console.log(`OK ${Object.keys(map).length} routes, ${totalWords} words`);
} else {
  fs.writeFileSync(OUT, js);
  console.log(`生成 ${path.relative(ROOT, OUT)}: ${Object.keys(map).length} routes, ${totalWords} words`);
  for (const [r, s] of Object.entries(map)) console.log(`  ${r} — ${s.length} sections`);
}

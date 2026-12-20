// jsonversal MCP Server — dev / security / text tools (batch 2, #41-#50).
// Pure, deterministic (except optional timestamps in jwt_sign), no network.

import { createHmac } from 'node:crypto';

function ok(data: any) { return { success: true, data }; }
function err(code: string, message: string) { return { error: { code, message } }; }

// ─── Text diff (line based, LCS) ────────────────────────────
type DiffOp = { type: 'equal' | 'add' | 'remove'; aLine: number | null; bLine: number | null; text: string };
function computeLineDiff(a: string[], b: string[]): DiffOp[] {
  const n = a.length, m = b.length;
  // dp[i][j] = LCS length of a[i:] and b[j:]
  const dp: Uint32Array[] = [];
  for (let i = 0; i <= n; i++) dp.push(new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: DiffOp[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { ops.push({ type: 'equal', aLine: i + 1, bLine: j + 1, text: a[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ type: 'remove', aLine: i + 1, bLine: null, text: a[i] }); i++; }
    else { ops.push({ type: 'add', aLine: null, bLine: j + 1, text: b[j] }); j++; }
  }
  while (i < n) { ops.push({ type: 'remove', aLine: i + 1, bLine: null, text: a[i] }); i++; }
  while (j < m) { ops.push({ type: 'add', aLine: null, bLine: j + 1, text: b[j] }); j++; }
  return ops;
}
function text_diff(body: any) {
  const { a, b } = body;
  if (typeof a !== 'string' || typeof b !== 'string') return err('INVALID_INPUT', 'Missing "a" or "b" string field');
  if (a === b) return ok({ equal: true, additions: 0, deletions: 0, changes: [], unified: '' });
  const al = a.split(/\r?\n/), bl = b.split(/\r?\n/);
  if (al.length > 3000 || bl.length > 3000) return err('INPUT_TOO_LARGE', 'Each input is limited to 3000 lines for the LCS diff');
  const ops = computeLineDiff(al, bl);
  const additions = ops.filter(o => o.type === 'add').length;
  const deletions = ops.filter(o => o.type === 'remove').length;
  const unified = [
    '--- a', '+++ b', `@@ -1,${al.length} +1,${bl.length} @@`,
    ...ops.map(o => (o.type === 'equal' ? ' ' : o.type === 'add' ? '+' : '-') + o.text),
  ].join('\n');
  const changes = ops.filter(o => o.type !== 'equal');
  return ok({ equal: false, additions, deletions, changes, changeCount: changes.length, unified });
}

// ─── Case conversion ────────────────────────────────────────
function splitWords(s: string): string[] {
  return String(s)
    .replace(/['\u2019]/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
}
const CASE_MODES = ['camel', 'pascal', 'snake', 'kebab', 'constant', 'dot', 'title', 'sentence', 'lower', 'upper'] as const;
function case_convert(body: any) {
  const { text, mode = 'camel', target } = body;
  if (typeof text !== 'string') return err('INVALID_INPUT', 'Missing "text" string field');
  const m = String(mode || target || 'camel').toLowerCase();
  if (!CASE_MODES.includes(m as any)) return err('INVALID_CONFIG', 'Supported modes: ' + CASE_MODES.join(', '));
  const words = splitWords(text);
  if (!words.length) return ok({ result: '', words: [], mode: m });
  const lower = words.map(w => w.toLowerCase());
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  let result: string;
  switch (m) {
    case 'camel': result = lower[0] + lower.slice(1).map(cap).join(''); break;
    case 'pascal': result = lower.map(cap).join(''); break;
    case 'snake': result = lower.join('_'); break;
    case 'kebab': result = lower.join('-'); break;
    case 'constant': result = lower.map(w => w.toUpperCase()).join('_'); break;
    case 'dot': result = lower.join('.'); break;
    case 'title': result = words.map(cap).join(' '); break;
    case 'sentence': result = lower.map((w, i) => i ? w : cap(w)).join(' '); break;
    case 'lower': result = text.toLowerCase(); break;
    case 'upper': result = text.toUpperCase(); break;
    default: result = text;
  }
  return ok({ result, words, mode: m, wordCount: words.length });
}

// ─── HTML escape / unescape ─────────────────────────────────
function html_escape(body: any) {
  const { text, mode = 'escape' } = body;
  if (text === undefined) return err('INVALID_INPUT', 'Missing "text" field');
  const s = String(text);
  if (mode === 'unescape') {
    const result = s
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(parseInt(d, 10)))
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
    return ok({ result, mode: 'unescape' });
  }
  const result = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  return ok({ result, mode: 'escape' });
}

// ─── SQL formatter ──────────────────────────────────────────
const FUNC_LIKE = new Set(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE', 'CAST', 'EXISTS', 'ALL']);
const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'ILIKE', 'BETWEEN', 'EXISTS', 'AS', 'ON', 'USING',
  'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS', 'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'UNION', 'ALL',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'VIEW', 'INDEX', 'ALTER', 'DROP', 'ADD', 'COLUMN',
  'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'UNIQUE', 'DEFAULT', 'CHECK', 'CONSTRAINT', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'DISTINCT', 'ASC', 'DESC', 'WITH', 'RETURNING', 'CONFLICT', 'DO', 'NOTHING', 'EXCEPT', 'INTERSECT', 'CAST', 'COUNT', 'SUM',
  'AVG', 'MIN', 'MAX', 'COALESCE', 'NULLS', 'FIRST', 'LAST', 'EXPLAIN', 'ANALYZE', 'BEGIN', 'COMMIT', 'ROLLBACK', 'TRUNCATE',
]);
type SqlTok = { t: 'ws' | 'comment' | 'string' | 'ident' | 'number' | 'word' | 'punct'; v: string };
function tokenizeSql(input: string): SqlTok[] {
  const src = input;
  const out: SqlTok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { let j = i; while (j < src.length && /\s/.test(src[j])) j++; out.push({ t: 'ws', v: src.slice(i, j) }); i = j; continue; }
    if (c === '-' && src[i + 1] === '-') { let j = src.indexOf('\n', i); if (j === -1) j = src.length; out.push({ t: 'comment', v: src.slice(i, j).replace(/\s+$/, '') }); i = j; continue; }
    if (c === '/' && src[i + 1] === '*') { const j = src.indexOf('*/', i + 2); const end = j === -1 ? src.length : j + 2; out.push({ t: 'comment', v: src.slice(i, end) }); i = end; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === c) { if (src[j + 1] === c) { j += 2; continue; } break; }
        if (c === "'" && src[j] === '\\') { j += 2; continue; }
        j++;
      }
      j = Math.min(src.length, j + 1);
      out.push({ t: c === "'" ? 'string' : 'ident', v: src.slice(i, j) }); i = j; continue;
    }
    const wm = /^[A-Za-z_][A-Za-z0-9_$]*/.exec(src.slice(i));
    if (wm) { out.push({ t: 'word', v: wm[0] }); i += wm[0].length; continue; }
    const nm = /^(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(src.slice(i));
    if (nm) { out.push({ t: 'number', v: nm[0] }); i += nm[0].length; continue; }
    const pm = /^(<=|>=|<>|!=|\|\||::|[(),;.*=<>+\-%])/.exec(src.slice(i));
    if (pm) { out.push({ t: 'punct', v: pm[0] }); i += pm[0].length; continue; }
    out.push({ t: 'punct', v: c }); i++;
  }
  return out;
}
function sql_format(body: any) {
  const { sql, uppercase = true, indent: indOpt = 2 } = body;
  if (typeof sql !== 'string') return err('INVALID_INPUT', 'Missing "sql" string field');
  const indent = ' '.repeat(Math.min(Math.max(+indOpt || 2, 0), 8));
  const toks = tokenizeSql(sql);
  // drop pure whitespace tokens; we re-insert spacing ourselves
  const t: SqlTok[] = [];
  for (const tk of toks) {
    if (tk.t === 'ws') continue;
    if (tk.t === 'word' || tk.t === 'number' || tk.t === 'punct' || tk.t === 'comment' || tk.t === 'string' || tk.t === 'ident') t.push(tk);
  }
  const isKw = (tk: SqlTok | undefined, k: string) => !!tk && tk.t === 'word' && tk.v.toUpperCase() === k;
  // mark tokens that are keywords (single-word)
  const up = (tk: SqlTok) => (tk.t === 'word' && SQL_KEYWORDS.has(tk.v.toUpperCase())) ? tk.v.toUpperCase() : tk.v;

  const lines: string[] = [];
  let cur = '';
  let depth = 0;
  let clause = '';        // current top-level clause keyword e.g. SELECT, WHERE
  let selectList = false;
  const newline = () => { if (cur.trim()) lines.push(cur.replace(/\s+$/, '')); cur = ''; };
  const push = (s: string) => { cur += s; };
  const clauseStarts: string[][] = [
    ['SELECT'], ['FROM'], ['WHERE'], ['GROUP', 'BY'], ['ORDER', 'BY'], ['HAVING'], ['LIMIT'], ['OFFSET'],
    ['UNION'], ['UNION', 'ALL'], ['INSERT', 'INTO'], ['INSERT'], ['VALUES'], ['UPDATE'], ['DELETE', 'FROM'], ['DELETE'],
    ['SET'], ['RETURNING'], ['WITH'], ['LEFT', 'JOIN'], ['LEFT', 'OUTER', 'JOIN'], ['RIGHT', 'JOIN'], ['RIGHT', 'OUTER', 'JOIN'],
    ['INNER', 'JOIN'], ['FULL', 'JOIN'], ['FULL', 'OUTER', 'JOIN'], ['CROSS', 'JOIN'], ['JOIN'], ['CREATE', 'TABLE'],
    ['ALTER', 'TABLE'], ['DROP', 'TABLE'], ['ON', 'CONFLICT'],
  ];
  // tokens consumed as a single phrase are marked here
  const consumed = new Set<number>();
  for (let i = 0; i < t.length; i++) {
    if (consumed.has(i)) continue;
    const tk = t[i];
    // statement separator
    if (tk.t === 'punct' && tk.v === ';') {
      cur = cur.replace(/\s+$/, '') + ';'; newline(); if (lines.length) lines.push(''); clause = ''; depth = 0; selectList = false; continue;
    }
    if (tk.t === 'punct' && tk.v === '(') {
      const prev = t[i - 1];
      const prevWord = prev && (prev.t === 'word' || prev.t === 'ident') ? prev.v.toUpperCase() : '';
      const fnLike = FUNC_LIKE.has(prevWord);
      const needSpace = cur && !cur.endsWith(' ') && !cur.endsWith('(') && !cur.endsWith('.') && !fnLike;
      cur = cur.replace(/\s+$/, '') + (needSpace ? ' ' : '') + '(';
      depth++; continue;
    }
    if (tk.t === 'punct' && tk.v === ')') { cur = cur.replace(/\s+$/, ''); push(')'); depth = Math.max(0, depth - 1); continue; }
    if (tk.t === 'punct' && tk.v === ',') {
      cur = cur.replace(/\s+$/, '') + ',';
      if (depth === 0 && selectList) { newline(); cur = indent; } else push(' ');
      continue;
    }
    if (tk.t === 'punct' && tk.v === '.') { cur = cur.replace(/\s+$/, ''); push('.'); continue; }
    if (tk.t === 'comment') { if (cur && !cur.endsWith(' ') && !cur.endsWith('\n')) push(' '); push(tk.v); newline(); continue; }
    // clause phrase detection at paren depth 0 only
    if (depth === 0 && tk.t === 'word') {
      const phrase = clauseStarts.find(ph => ph.every((w, k) => isKw(t[i + k], w)) && ph.length <= 3 && t.slice(i, i + ph.length).every(x => x && x.t === 'word'));
      if (phrase) {
        const words = t.slice(i, i + phrase.length).map(up).join(' ');
        newline();
        cur = words + ' ';
        for (let k = 0; k < phrase.length; k++) consumed.add(i + k);
        i += phrase.length - 1;
        clause = phrase[0];
        selectList = phrase[0] === 'SELECT';
        continue;
      }
    }
    // generic token
    const v = uppercase ? up(tk) : tk.v;
    let pre = '';
    if (cur && !cur.endsWith(' ') && !cur.endsWith('(') && !cur.endsWith('.') && !(tk.t === 'punct' && (tk.v === ')' || tk.v === ',' || tk.v === '.'))) pre = ' ';
    if (cur === '' && !(tk.t === 'punct' && tk.v === ')')) { /* start of line: no leading space */ }
    push(pre + v);
    if (uppercase && tk.t === 'word' && SQL_KEYWORDS.has(tk.v.toUpperCase()) && depth === 0) {
      // keywords other than clause starters just keep a trailing space; nothing else to do
    }
  }
  newline();
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  const result = lines.join('\n') + '\n';
  return ok({ result, lineCount: lines.length, tokens: t.length });
}

// ─── Cron parser ────────────────────────────────────────────
const CRON_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const CRON_DOWS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
function cronValues(expr: string, min: number, max: number, names?: string[]): number[] | null {
  const out = new Set<number>();
  for (const part of expr.split(',')) {
    if (!part) return null;
    let rangePart = part, step = 1;
    const slash = part.split('/');
    if (slash.length === 2) {
      rangePart = slash[0];
      if (!/^\d+$/.test(slash[1]) || +slash[1] < 1) return null;
      step = +slash[1];
    } else if (slash.length > 2) return null;
    let lo: number, hi: number;
    if (rangePart === '*') { lo = min; hi = max; }
    else if (rangePart.includes('-')) {
      const [a, b] = rangePart.split('-');
      const pa = parseCronAtom(a, min, max, names), pb = parseCronAtom(b, min, max, names);
      if (pa === null || pb === null || pa > pb) return null;
      lo = pa; hi = pb;
    } else {
      const pa = parseCronAtom(rangePart, min, max, names);
      if (pa === null) return null;
      // a single value with a step has no meaning beyond that value
      if (slash.length === 2) { lo = pa; hi = max; } else { lo = pa; hi = pa; }
    }
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return [...out].sort((a, b) => a - b);
}
function parseCronAtom(a: string, min: number, max: number, names?: string[]): number | null {
  if (/^\d+$/.test(a)) { const n = +a; return n >= min && n <= max ? n : null; }
  if (names) {
    const idx = names.indexOf(a.toUpperCase());
    if (idx !== -1) return min + idx;
  }
  return null;
}
function describeCron(min: number[], hr: number[], dom: number[], mon: number[], dow: number[], domStar: boolean, dowStar: boolean): string {
  const list = (xs: number[], labels?: string[]) => xs.length <= 3 ? xs.map(x => labels ? labels[x] ?? String(x) : String(x)).join(', ') : `every ... (${xs.length} values)`;
  const fmtTime = () => {
    const pad = (x: number) => String(x).padStart(2, '0');
    if (hr.length === 24) {
      if (min.length === 1) return `At minute ${min[0]} past every hour`;
      if (min.length === 60) return 'Every minute';
      return `At minutes ${list(min)} past every hour`;
    }
    if (min.length === 1 && hr.length === 1) return `At ${pad(hr[0])}:${pad(min[0])}`;
    return `At minute ${list(min)} past hour ${list(hr)}`;
  };
  let d = fmtTime();
  if (!domStar || !dowStar) {
    const parts: string[] = [];
    if (!domStar) parts.push(`on day-of-month ${list(dom)}`);
    if (!dowStar) parts.push(`on ${dow.map(x => CRON_DOWS[x]).join(', ')}`);
    d += ' ' + parts.join(' and ');
  }
  if (mon.length !== 12) d += ` in ${mon.map(x => CRON_MONTHS[x - 1]).join(', ')}`;
  return d;
}
function cron_parse(body: any) {
  const { expression, count = 5, from } = body;
  if (typeof expression !== 'string') return err('INVALID_INPUT', 'Missing "expression" string field');
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return err('INVALID_INPUT', 'Expected 5 fields (minute hour day-of-month month day-of-week); got ' + parts.length);
  if (parts.some(p => p.includes('?'))) return err('UNSUPPORTED_FIELD', 'The "?" wildcard (Quartz style) is not supported in 5-field cron');
  const minute = cronValues(parts[0], 0, 59);
  const hour = cronValues(parts[1], 0, 23);
  const dom = cronValues(parts[2], 1, 31);
  const month = cronValues(parts[3], 1, 12, CRON_MONTHS);
  const dow = cronValues(parts[4], 0, 6, CRON_DOWS);
  if (!minute || !hour || !dom || !month || !dow) return err('INVALID_SCHEDULE', 'One of the cron fields is out of range or malformed');
  const domStar = parts[2] === '*';
  const dowStar = parts[4] === '*';
  const start = from ? new Date(from) : new Date();
  if (isNaN(start.getTime())) return err('INVALID_INPUT', '"from" must be an ISO-8601 date/time');
  const n = Math.min(Math.max(+count || 5, 1), 25);
  const runs: string[] = [];
  const t0 = start.getTime();
  const startSec = Math.floor(t0 / 1000) - Math.floor(t0 / 1000) % 60;
  let day = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const limit = start.getTime() + 5 * 366 * 86400 * 1000;
  for (let d = 0; d < 1900 && runs.length < n; d++) {
    const y = day.getUTCFullYear(), mo = day.getUTCMonth() + 1, da = day.getUTCDate(), dw = day.getUTCDay();
    if (month.includes(mo)) {
      const domOk = dom.includes(da);
      const dowOk = dow.includes(dw);
      const dayOk = domStar && dowStar ? true : domStar ? dowOk : dowStar ? domOk : (domOk || dowOk);
      if (dayOk) {
        for (const h of hour) {
          for (const mi of minute) {
            const ts = Date.UTC(y, mo - 1, da, h, mi, 0);
            if (ts > Math.max(startSec, t0) && ts <= limit) {
              if (ts <= t0) continue;
              runs.push(new Date(ts).toISOString());
              if (runs.length >= n) break;
            }
          }
          if (runs.length >= n) break;
        }
      }
    }
    day = new Date(day.getTime() + 86400 * 1000);
  }
  const nextRuns = [...new Set(runs)].slice(0, n);
  return ok({
    valid: true, description: describeCron(minute, hour, dom, month, dow, domStar, dowStar),
    fields: { minute, hour, dayOfMonth: dom, month, dayOfWeek: dow },
    domOrDowNote: (!domStar && !dowStar) ? 'Both day-of-month and day-of-week are restricted: a day matches if EITHER matches (classic cron behavior).' : undefined,
    nextRuns, nextRunsUtc: true, referenceTime: start.toISOString(),
  });
}

// ─── CIDR calculator (IPv4) ─────────────────────────────────
function ipv4ToInt(ip: string): number | null {
  const p = ip.split('.');
  if (p.length !== 4) return null;
  let n = 0;
  for (const seg of p) {
    if (!/^\d{1,3}$/.test(seg)) return null;
    const v = +seg;
    if (v > 255) return null;
    n = (n * 256 + v) >>> 0;
  }
  return n >>> 0;
}
function intToIpv4(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}
function cidr_calc(body: any) {
  const { cidr, ip: ipOpt, prefix: prefixOpt, check = [] } = body;
  let ipStr = ipOpt, prefix = prefixOpt;
  if (typeof cidr === 'string') {
    const m = /^(.+?)\/(\d{1,2})$/.exec(cidr.trim());
    if (!m) return err('INVALID_INPUT', 'cidr must look like 192.168.1.0/24');
    ipStr = m[1]; prefix = +m[2];
  }
  if (!ipStr || prefix === undefined) return err('INVALID_INPUT', 'Provide "cidr" (x.x.x.x/nn) or both "ip" and "prefix"');
  if (String(ipStr).includes(':')) return err('UNSUPPORTED_FAMILY', 'IPv6 is not supported by this tool (IPv4 only)');
  const ipNum = ipv4ToInt(String(ipStr));
  const p = +prefix;
  if (ipNum === null) return err('INVALID_INPUT', 'Invalid IPv4 address');
  if (!Number.isInteger(p) || p < 0 || p > 32) return err('INVALID_INPUT', 'Prefix must be an integer between 0 and 32');
  const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
  const network = (ipNum & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const total = p === 0 ? 0x100000000 : Math.pow(2, 32 - p);
  const usable = p >= 31 ? (p === 32 ? 1 : 2) : total - 2;
  const firstUsable = p >= 31 ? network : (network + 1) >>> 0;
  const lastUsable = p >= 31 ? broadcast : (broadcast - 1) >>> 0;
  const ipInRange = (ipNum & mask) >>> 0 === network;
  const contains: Record<string, boolean> = {};
  if (Array.isArray(check)) {
    for (const c of check) {
      const cn = ipv4ToInt(String(c));
      contains[String(c)] = cn === null ? false : ((cn & mask) >>> 0 === network);
    }
  }
  return ok({
    input: intToIpv4(ipNum) + '/' + p, ip: intToIpv4(ipNum), prefix: p,
    network: intToIpv4(network), broadcast: intToIpv4(broadcast),
    netmask: intToIpv4(mask), wildcard: intToIpv4(~mask >>> 0), cidrNotation: intToIpv4(network) + '/' + p,
    totalAddresses: total, usableHosts: usable, firstUsable: intToIpv4(firstUsable), lastUsable: intToIpv4(lastUsable),
    ipInRange, contains: Object.keys(contains).length ? contains : undefined,
    note: p === 31 ? '/31 is a point-to-point link (RFC 3021): 2 usable addresses.' : p === 32 ? '/32 is a single host address.' : p === 0 ? '/0 covers the entire IPv4 space; 0 usable host addresses in the host-count sense.' : undefined,
  });
}

// ─── HTTP Basic auth ────────────────────────────────────────
function basic_auth(body: any) {
  const { username, password = '' } = body;
  if (typeof username !== 'string' || username === '') return err('INVALID_INPUT', 'Missing "username" string field');
  if (username.includes(':')) return err('INVALID_INPUT', 'RFC 7617 forbids colons in the username');
  if (typeof password !== 'string') return err('INVALID_INPUT', '"password" must be a string');
  const encoded = Buffer.from(username + ':' + password, 'utf8').toString('base64');
  return ok({ encoded, header: 'Basic ' + encoded, headerName: 'Authorization', note: 'Basic auth only hides credentials from casual reading; always use HTTPS.' });
}

// ─── HMAC ───────────────────────────────────────────────────
function hmac_generate(body: any) {
  const { text, message, secret, key, algorithm = 'sha256' } = body;
  const msg = text !== undefined ? text : message;
  const sec = secret !== undefined ? secret : key;
  if (msg === undefined) return err('INVALID_INPUT', 'Missing "text" (message) field');
  if (sec === undefined) return err('INVALID_INPUT', 'Missing "secret" field');
  const alg = String(algorithm).toLowerCase().replace('-', '');
  const supported = ['sha256', 'sha1', 'sha384', 'sha512', 'md5'];
  if (!supported.includes(alg)) return err('UNKNOWN_ALGORITHM', 'Supported: ' + supported.join(', '));
  const hex = createHmac(alg, String(sec)).update(String(msg), 'utf8').digest('hex');
  const b64 = createHmac(alg, String(sec)).update(String(msg), 'utf8').digest('base64');
  return ok({ algorithm: 'HMAC-' + alg.toUpperCase(), hex, base64: b64, inputBytes: Buffer.byteLength(String(msg)), secretBytes: Buffer.byteLength(String(sec)) });
}

// ─── Hash identifier ────────────────────────────────────────
function hash_identify(body: any) {
  const { hash } = body;
  if (typeof hash !== 'string' || !hash.trim()) return err('INVALID_INPUT', 'Missing "hash" string field');
  const h = hash.trim();
  const candidates: { name: string; confidence: string }[] = [];
  const hexOnly = /^[0-9a-fA-F]+$/;
  if (/^\$2[abxy]?\$\d{2}\$[./A-Za-z0-9]{53}$/.test(h)) candidates.push({ name: 'bcrypt', confidence: 'high' });
  else if (/^\$argon2(id|i|d)\$/.test(h)) candidates.push({ name: 'Argon2 (' + h.slice(1, h.indexOf('$', 1)) + ')', confidence: 'high' });
  else if (/^\$1\$/.test(h)) candidates.push({ name: 'MD5-crypt (glibc $1$)', confidence: 'high' });
  else if (/^\$5\$/.test(h)) candidates.push({ name: 'SHA-256-crypt (glibc $5$)', confidence: 'high' });
  else if (/^\$6\$/.test(h)) candidates.push({ name: 'SHA-512-crypt (glibc $6$)', confidence: 'high' });
  else if (/^pbkdf2_sha(256|512)\$/.test(h)) candidates.push({ name: 'Django PBKDF2-SHA' + h.slice(11, 14), confidence: 'high' });
  else if (hexOnly.test(h)) {
    switch (h.length) {
      case 16: candidates.push({ name: 'MySQL 323 / DES (half)', confidence: 'low' }); break;
      case 32: candidates.push({ name: 'MD5', confidence: 'high' }, { name: 'NTLM', confidence: 'medium' }, { name: 'MD4', confidence: 'medium' }, { name: 'LM (half)', confidence: 'low' }); break;
      case 40: candidates.push({ name: 'SHA-1', confidence: 'high' }, { name: 'RIPEMD-160', confidence: 'low' }, { name: 'MySQL 4.1+ (with * prefix normally)', confidence: 'low' }); break;
      case 48: candidates.push({ name: 'SHA-384', confidence: 'medium' }, { name: 'SHA3-384', confidence: 'medium' }); break;
      case 56: candidates.push({ name: 'SHA-224', confidence: 'medium' }); break;
      case 64: candidates.push({ name: 'SHA-256', confidence: 'high' }, { name: 'SHA3-256', confidence: 'medium' }, { name: 'BLAKE2s-256', confidence: 'low' }, { name: 'Keccak-256', confidence: 'low' }); break;
      case 96: candidates.push({ name: 'SHA-384 (hex)', confidence: 'high' }, { name: 'SHA3-384', confidence: 'low' }); break;
      case 128: candidates.push({ name: 'SHA-512', confidence: 'high' }, { name: 'SHA3-512', confidence: 'medium' }, { name: 'Whirlpool', confidence: 'low' }, { name: 'BLAKE2b-512', confidence: 'low' }); break;
      default: break;
    }
  } else if (/^[A-Za-z0-9+/]+=*$/.test(h)) {
    const bytes = Math.floor(h.replace(/=+$/, '').length * 3 / 4);
    if (bytes === 16) candidates.push({ name: 'Base64-encoded MD5 (16 bytes)', confidence: 'medium' });
    else if (bytes === 20) candidates.push({ name: 'Base64-encoded SHA-1 (20 bytes)', confidence: 'medium' });
    else if (bytes === 32) candidates.push({ name: 'Base64-encoded SHA-256 (32 bytes)', confidence: 'medium' });
    else if (bytes === 64) candidates.push({ name: 'Base64-encoded SHA-512 (64 bytes)', confidence: 'medium' });
  } else if (/^[0-9a-fA-F]{32}:[^:]+$/.test(h)) {
    candidates.push({ name: 'Salted format (hash:salt) — identify the hex part', confidence: 'low' });
  }
  return ok({
    input: h, length: h.length, candidates,
    identified: candidates.length === 1 ? candidates[0].name : null,
    note: candidates.length === 0 ? 'No common hash format matches this string.' : 'Length and character set narrow the algorithm; only a known plaintext can confirm it.',
  });
}

// ─── JWT sign (HS256/384/512) ───────────────────────────────
function b64url(input: string | Buffer): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function jwt_sign(body: any) {
  const { payload, secret, algorithm = 'HS256', expiresIn, header: extraHeader } = body;
  if (payload === undefined) return err('INVALID_INPUT', 'Missing "payload" field (object or JSON string)');
  if (secret === undefined || secret === '') return err('INVALID_INPUT', 'Missing "secret" field');
  const alg = String(algorithm).toUpperCase();
  const hashMap: Record<string, string> = { HS256: 'sha256', HS384: 'sha384', HS512: 'sha512' };
  if (!hashMap[alg]) return err('UNSUPPORTED_ALGORITHM', 'Supported algorithms: HS256, HS384, HS512 (symmetric only)');
  let pl: any;
  if (typeof payload === 'string') {
    try { pl = JSON.parse(payload); } catch { return err('PARSE_ERROR', 'payload is not valid JSON'); }
  } else pl = payload;
  if (!pl || typeof pl !== 'object' || Array.isArray(pl)) return err('INVALID_INPUT', 'payload must be a JSON object');
  const now = Math.floor(Date.now() / 1000);
  const claims = { ...pl };
  if (expiresIn !== undefined) {
    if (!Number.isFinite(+expiresIn)) return err('INVALID_INPUT', 'expiresIn must be a number of seconds');
    claims.iat = claims.iat ?? now;
    claims.exp = Math.floor(now + +expiresIn);
  }
  const header = { alg, typ: 'JWT', ...(extraHeader && typeof extraHeader === 'object' ? extraHeader : {}) };
  header.alg = alg; // never let caller silently override the declared alg
  const signingInput = b64url(JSON.stringify(header)) + '.' + b64url(JSON.stringify(claims));
  const sig = createHmac(hashMap[alg], String(secret)).update(signingInput).digest();
  const token = signingInput + '.' + b64url(sig);
  return ok({ token, header, payload: claims, signature: b64url(sig), note: 'Signed locally with the provided secret; never share test tokens that use production keys.' });
}

export const devHandlers: Record<string, (body: any) => any> = {
  text_diff, case_convert, html_escape, sql_format, cron_parse, cidr_calc, basic_auth, hmac_generate, hash_identify, jwt_sign,
};

export const devTools = [
  { name: 'text_diff', description: 'Line-based diff of two texts (LCS): added/removed lines plus a unified-diff string', inputSchema: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, required: ['a', 'b'] } },
  { name: 'case_convert', description: 'Convert identifier text between camel, pascal, snake, kebab, constant, dot, title, sentence, lower, upper', inputSchema: { type: 'object', properties: { text: { type: 'string' }, mode: { type: 'string' } }, required: ['text'] } },
  { name: 'html_escape', description: 'Escape or unescape HTML special characters (& < > " \') including numeric entities', inputSchema: { type: 'object', properties: { text: { type: 'string' }, mode: { type: 'string' } }, required: ['text'] } },
  { name: 'sql_format', description: 'Format SQL: uppercase keywords, one top-level clause per line, SELECT list columns on separate lines, strings/comments preserved', inputSchema: { type: 'object', properties: { sql: { type: 'string' }, uppercase: { type: 'boolean' }, indent: { type: 'number' } }, required: ['sql'] } },
  { name: 'cron_parse', description: 'Validate a 5-field cron expression and compute the next N run times (UTC), with a plain-English description', inputSchema: { type: 'object', properties: { expression: { type: 'string' }, count: { type: 'number' }, from: { type: 'string' } }, required: ['expression'] } },
  { name: 'cidr_calc', description: 'IPv4 CIDR calculator: network/broadcast/netmask/wildcard, host range, usable host count, containment checks', inputSchema: { type: 'object', properties: { cidr: { type: 'string' }, ip: { type: 'string' }, prefix: { type: 'number' }, check: { type: 'array', items: { type: 'string' } } } } },
  { name: 'basic_auth', description: 'Build an HTTP Basic Authorization header (RFC 7617) from username and password', inputSchema: { type: 'object', properties: { username: { type: 'string' }, password: { type: 'string' } }, required: ['username'] } },
  { name: 'hmac_generate', description: 'Compute an HMAC (sha256/sha1/sha384/sha512/md5) over a message, output hex and base64', inputSchema: { type: 'object', properties: { text: { type: 'string' }, secret: { type: 'string' }, algorithm: { type: 'string' } }, required: ['text', 'secret'] } },
  { name: 'hash_identify', description: 'Identify likely hash algorithms from a hash string (length, charset, crypt prefixes like $2b$, $argon2id$, $6$)', inputSchema: { type: 'object', properties: { hash: { type: 'string' } }, required: ['hash'] } },
  { name: 'jwt_sign', description: 'Sign a JWT with HMAC (HS256/HS384/HS512); optional expiresIn seconds adds iat/exp', inputSchema: { type: 'object', properties: { payload: {}, secret: { type: 'string' }, algorithm: { type: 'string' }, expiresIn: { type: 'number' }, header: {} }, required: ['payload', 'secret'] } },
];

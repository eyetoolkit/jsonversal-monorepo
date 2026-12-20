// jsonversal MCP Server — data & format tools (batch 2, #26-#40).
// Pure, deterministic, side-effect free. No network, no filesystem.
//
// JSON repair / sort / stats / escape / JSONL / schema inference,
// JSON -> Go / Java / C# / Rust / Kotlin / YAML, XML <-> JSON, XML format.

function ok(data: any) { return { success: true, data }; }
function err(code: string, message: string) { return { error: { code, message } }; }

function toParsed(json: any): { value?: any; error?: string } {
  if (typeof json === 'string') {
    try { return { value: JSON.parse(json) }; }
    catch (e: any) { return { error: e.message }; }
  }
  if (json === undefined) return { error: 'Missing "json" field' };
  return { value: json };
}

// ─── JSON repair ────────────────────────────────────────────
// Scanner based so it never touches the inside of string literals.
function repairJson(text: string): { out: string; changes: string[] } {
  const changes: string[] = [];
  let s = String(text);
  if (s.charCodeAt(0) === 0xfeff) { s = s.slice(1); changes.push('bom_removed'); }
  const src = s;
  let out = '';
  let i = 0;
  const n = src.length;
  const isIdentStart = (c: string) => /[A-Za-z_$]/.test(c);
  const isIdentChar = (c: string) => /[A-Za-z0-9_$]/.test(c);
  const skipWs = (j: number) => { while (j < n && /\s/.test(src[j])) j++; return j; };

  while (i < n) {
    const c = src[i];
    // comments outside strings
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      if (!changes.includes('comments_removed')) changes.push('comments_removed');
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
      if (!changes.includes('comments_removed')) changes.push('comments_removed');
      continue;
    }
    // strings
    if (c === '"' || c === "'") {
      const quote = c;
      if (quote === "'" && !changes.includes('single_quotes_converted')) changes.push('single_quotes_converted');
      out += '"';
      i++;
      while (i < n) {
        const ch = src[i];
        if (ch === '\\') {
          const nx = src[i + 1];
          if (nx === undefined) { i++; break; }
          if (quote === "'" && nx === "'") { out += "'"; i += 2; continue; }
          if (quote === "'" && nx === '"') { out += '\\"'; i += 2; continue; }
          // keep escape pairs as-is, except line continuations in single-quoted strings
          if (nx === '\n') { i += 2; continue; }
          if (nx === '\r') { i += src[i + 2] === '\n' ? 3 : 2; continue; }
          out += ch + nx; i += 2; continue;
        }
        if (ch === quote) { out += '"'; i++; break; }
        if (quote === "'" && ch === '"') { out += '\\"'; i++; continue; }
        if (ch === '\n') { out += '\\n'; i++; continue; }
        if (ch === '\r') { out += '\\r'; i++; continue; }
        if (ch === '\t') { out += '\\t'; i++; continue; }
        if (ch === '\u2028' || ch === '\u2029') { out += '\\u' + ch.charCodeAt(0).toString(16); i++; continue; }
        out += ch; i++;
      }
      continue;
    }
    // trailing comma before } or ] (outside strings)
    if (c === ',') {
      let j = skipWs(i + 1);
      if (src[j] === '}' || src[j] === ']') {
        if (!changes.includes('trailing_commas_removed')) changes.push('trailing_commas_removed');
        i++;
        continue;
      }
      out += c; i++; continue;
    }
    // identifiers: unquoted keys, Python/JS literals
    if (isIdentStart(c)) {
      let j = i;
      while (j < n && isIdentChar(src[j])) j++;
      const word = src.slice(i, j);
      const k = skipWs(j);
      if (src[k] === ':') {
        // only a key when we are right after { or a comma — checked loosely: next non-ws is ':' and prev non-ws is { or ,
        let p = out.length - 1;
        while (p >= 0 && /\s/.test(out[p])) p--;
        if (p >= 0 && (out[p] === '{' || out[p] === ',')) {
          out += JSON.stringify(word);
          if (!changes.includes('unquoted_keys_quoted')) changes.push('unquoted_keys_quoted');
          i = j; continue;
        }
      }
      if (word === 'True' || word === 'TRUE' || word === 'true') { out += 'true'; if (word !== 'true' && !changes.includes('literals_normalized')) changes.push('literals_normalized'); i = j; continue; }
      if (word === 'False' || word === 'FALSE' || word === 'false') { out += 'false'; if (word !== 'false' && !changes.includes('literals_normalized')) changes.push('literals_normalized'); i = j; continue; }
      if (word === 'None' || word === 'NULL' || word === 'null' || word === 'undefined' || word === 'NaN') {
        out += 'null';
        if (word !== 'null' && !changes.includes('literals_normalized')) changes.push('literals_normalized');
        i = j; continue;
      }
      out += word; i = j; continue;
    }
    out += c; i++;
  }

  // close unbalanced containers (only when the first parse still fails)
  const tryParse = (t: string) => { try { JSON.parse(t); return true; } catch { return false; } };
  let candidate = out;
  if (!tryParse(candidate)) {
    const stack: string[] = [];
    let inStr = false;
    for (let p = 0; p < candidate.length; p++) {
      const ch = candidate[p];
      if (inStr) {
        if (ch === '\\') { p++; continue; }
        if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{' || ch === '[') stack.push(ch);
      else if (ch === '}' || ch === ']') stack.pop();
    }
    let trimmed = candidate.replace(/[\s,]+$/, '');
    while (stack.length) {
      const top = stack.pop();
      trimmed += top === '{' ? '}' : ']';
    }
    if (trimmed !== candidate && tryParse(trimmed)) {
      candidate = trimmed;
      changes.push('closing_brackets_added');
    }
  }
  return { out: candidate, changes };
}

function json_repair(body: any) {
  const { json, indent = 2 } = body;
  if (typeof json !== 'string') return err('INVALID_INPUT', 'Missing "json" string field');
  if (!json.trim()) return err('INVALID_INPUT', 'Input is empty');
  let alreadyValid = false;
  try { JSON.parse(json); alreadyValid = true; } catch { /* needs repair */ }
  const { out, changes } = repairJson(json);
  let parsed: any;
  try { parsed = JSON.parse(out); }
  catch (e: any) { return err('UNREPAIRABLE', 'Could not repair JSON: ' + e.message); }
  const step = Math.min(Math.max(+indent || 2, 0), 8);
  const result = JSON.stringify(parsed, null, step);
  return ok({ result, repaired: !alreadyValid, changes, inputBytes: Buffer.byteLength(json), outputBytes: Buffer.byteLength(result) });
}

// ─── JSON sort keys ─────────────────────────────────────────
function sortValue(v: any, order: 'asc' | 'desc'): any {
  if (Array.isArray(v)) return v.map(x => sortValue(x, order));
  if (v && typeof v === 'object') {
    const keys = Object.keys(v).sort((a, b) => {
      const c = a < b ? -1 : a > b ? 1 : 0;
      return order === 'desc' ? -c : c;
    });
    const out: any = {};
    for (const k of keys) out[k] = sortValue(v[k], order);
    return out;
  }
  return v;
}
function json_sort_keys(body: any) {
  const { json, order = 'asc', indent = 2 } = body;
  const p = toParsed(json);
  if (p.error) return err(p.error.startsWith('Missing') ? 'INVALID_INPUT' : 'PARSE_ERROR', p.error);
  const ord = order === 'desc' ? 'desc' : 'asc';
  const sorted = sortValue(p.value, ord);
  const step = Math.min(Math.max(+indent || 2, 0), 8);
  const result = JSON.stringify(sorted, null, step);
  return ok({ result, order: ord, keyCount: countKeys(p.value) });
}
function countKeys(v: any): number {
  if (Array.isArray(v)) return v.reduce<number>((a, x) => a + countKeys(x), 0);
  if (v && typeof v === 'object') return Object.keys(v).length + (Object.values(v) as any[]).reduce<number>((a, x) => a + countKeys(x), 0);
  return 0;
}

// ─── JSON statistics ────────────────────────────────────────
function json_stats(body: any) {
  const { json } = body;
  const p = toParsed(json);
  if (p.error) return err(p.error.startsWith('Missing') ? 'INVALID_INPUT' : 'PARSE_ERROR', p.error);
  const stats = { nodes: 0, objects: 0, arrays: 0, keys: 0, strings: 0, numbers: 0, integers: 0, booleans: 0, nulls: 0, maxDepth: 0, maxArrayLength: 0, maxObjectKeys: 0, uniqueKeys: new Set<string>(), topKeys: [] as string[] };
  const walk = (v: any, depth: number) => {
    stats.nodes++;
    if (depth > stats.maxDepth) stats.maxDepth = depth;
    if (v === null) { stats.nulls++; return; }
    if (Array.isArray(v)) {
      stats.arrays++;
      if (v.length > stats.maxArrayLength) stats.maxArrayLength = v.length;
      for (const item of v) walk(item, depth + 1);
      return;
    }
    const t = typeof v;
    if (t === 'string') { stats.strings++; return; }
    if (t === 'number') { stats.numbers++; if (Number.isInteger(v)) stats.integers++; return; }
    if (t === 'boolean') { stats.booleans++; return; }
    if (t === 'object') {
      stats.objects++;
      const ks = Object.keys(v);
      stats.keys += ks.length;
      if (ks.length > stats.maxObjectKeys) stats.maxObjectKeys = ks.length;
      if (depth === 0) stats.topKeys = ks.slice(0, 20);
      for (const k of ks) { stats.uniqueKeys.add(k); walk(v[k], depth + 1); }
    }
  };
  walk(p.value, 0);
  const minified = JSON.stringify(p.value);
  const raw = typeof json === 'string' ? json : minified;
  return ok({
    rootType: p.value === null ? 'null' : Array.isArray(p.value) ? 'array' : typeof p.value,
    nodes: stats.nodes, objects: stats.objects, arrays: stats.arrays, keys: stats.keys,
    strings: stats.strings, numbers: stats.numbers, integers: stats.integers,
    booleans: stats.booleans, nulls: stats.nulls, maxDepth: stats.maxDepth,
    maxArrayLength: stats.maxArrayLength, maxObjectKeys: stats.maxObjectKeys,
    uniqueKeyCount: stats.uniqueKeys.size, topKeys: stats.topKeys,
    inputBytes: Buffer.byteLength(raw), minifiedBytes: Buffer.byteLength(minified),
  });
}

// ─── JSON string escape / unescape ──────────────────────────
function json_escape(body: any) {
  const { text, mode = 'escape' } = body;
  if (text === undefined) return err('INVALID_INPUT', 'Missing "text" field');
  const s = String(text);
  if (mode === 'unescape') {
    const t = s.trim();
    if (t.startsWith('"') && t.endsWith('"')) {
      try { return ok({ result: JSON.parse(t), mode: 'unescape' }); }
      catch { return err('DECODE_ERROR', 'Not a valid JSON string literal'); }
    }
    try { return ok({ result: JSON.parse('"' + t + '"'), mode: 'unescape' }); }
    catch { return err('DECODE_ERROR', 'Not a valid JSON-escaped string'); }
  }
  const quoted = JSON.stringify(s); // includes surrounding quotes
  return ok({ result: quoted.slice(1, -1), quoted, escapedChars: quoted.length - 2 - s.length, mode: 'escape' });
}

// ─── JSONL format / validate ────────────────────────────────
function jsonl_format(body: any) {
  const { jsonl, dropInvalid = false } = body;
  if (typeof jsonl !== 'string') return err('INVALID_INPUT', 'Missing "jsonl" string field');
  const lines = jsonl.split(/\r?\n/);
  const invalid: { line: number; error: string; text: string }[] = [];
  const out: string[] = [];
  let valid = 0;
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    try {
      const v = JSON.parse(line);
      valid++;
      out.push(JSON.stringify(v));
    } catch (e: any) {
      invalid.push({ line: idx + 1, error: e.message.replace(/^.*?:\s*/, ''), text: line.slice(0, 120) });
    }
  });
  if (invalid.length && !dropInvalid) {
    return ok({ valid: false, lineCount: lines.filter(l => l.trim()).length, validLines: valid, invalidLines: invalid, result: null, note: 'Fix or remove invalid lines, or pass dropInvalid: true to skip them.' });
  }
  const result = out.join('\n');
  return ok({ valid: invalid.length === 0, lineCount: lines.filter(l => l.trim()).length, validLines: valid, invalidLines: invalid, result, bytes: Buffer.byteLength(result) });
}

// ─── JSON Schema inference (draft-07) ───────────────────────
type JSchema = any;
function mergeSchema(a: JSchema, b: JSchema): JSchema {
  if (!a) return b;
  if (!b) return a;
  const eq = (x: any, y: any) => JSON.stringify(x) === JSON.stringify(y);
  if (eq(a, b)) return a;
  const types = (s: JSchema): string[] => (Array.isArray(s.type) ? s.type : s.type ? [s.type] : []);
  // objects: merge properties, required is the intersection
  if (a.type === 'object' && b.type === 'object') {
    const props: Record<string, JSchema> = {};
    const aKeys = Object.keys(a.properties || {});
    const bKeys = Object.keys(b.properties || {});
    for (const k of aKeys) props[k] = b.properties && k in b.properties ? mergeSchema(a.properties[k], b.properties[k]) : a.properties[k];
    for (const k of bKeys) if (!(k in props)) props[k] = b.properties[k];
    const reqA = Array.isArray(a.required) ? a.required : [];
    const reqB = Array.isArray(b.required) ? b.required : [];
    const required = reqA.filter((k: string) => reqB.includes(k));
    return { type: 'object', properties: props, ...(required.length ? { required } : {}) };
  }
  if (a.type === 'array' && b.type === 'array') {
    return { type: 'array', items: a.items && b.items ? mergeSchema(a.items, b.items) : (a.items || b.items || {}) };
  }
  // numeric widening
  if (types(a).every(t => t === 'integer' || t === 'number') && types(b).every(t => t === 'integer' || t === 'number')) {
    return { type: 'number' };
  }
  const union = [...new Set([...types(a), ...types(b)])];
  if (union.length === 1) return { type: union[0] };
  const keep: JSchema = { type: union };
  return keep;
}
function schemaFor(v: any): JSchema {
  if (v === null) return { type: 'null' };
  if (Array.isArray(v)) {
    if (!v.length) return { type: 'array' };
    const items = v.map(schemaFor).reduce((a, b) => mergeSchema(a, b));
    return { type: 'array', items };
  }
  const t = typeof v;
  if (t === 'string') return { type: 'string' };
  if (t === 'number') return { type: Number.isInteger(v) ? 'integer' : 'number' };
  if (t === 'boolean') return { type: 'boolean' };
  if (t === 'object') {
    const properties: Record<string, JSchema> = {};
    const keys = Object.keys(v);
    for (const k of keys) properties[k] = schemaFor(v[k]);
    return { type: 'object', properties, ...(keys.length ? { required: keys } : {}) };
  }
  return {};
}
function json_schema_generate(body: any) {
  const { json, title = 'GeneratedSchema', indent = 2 } = body;
  const p = toParsed(json);
  if (p.error) return err(p.error.startsWith('Missing') ? 'INVALID_INPUT' : 'PARSE_ERROR', p.error);
  const schema = { $schema: 'http://json-schema.org/draft-07/schema#', title, ...schemaFor(p.value) };
  const step = Math.min(Math.max(+indent || 2, 0), 8);
  const result = JSON.stringify(schema, null, step);
  const count = (s: JSchema): number => s && s.type === 'object' ? Object.keys(s.properties || {}).length + (Object.values(s.properties || {}) as any[]).reduce<number>((a, x) => a + count(x), 0) : s && s.type === 'array' && s.items ? count(s.items) : 0;
  return ok({ result, propertyCount: count(schema), rootType: schema.type || 'any' });
}

// ─── Shared JSON -> typed-language inference ────────────────
type Desc =
  | { k: 'string' | 'int' | 'float' | 'bool' | 'null' | 'any' }
  | { k: 'list'; elem: Desc }
  | { k: 'struct'; name: string };
type Field = { key: string; desc: Desc };
type StructDef = { name: string; fields: Field[] };

function pascal(s: string): string {
  const parts = String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (!parts.length) return 'Field';
  let out = parts.map(p => p[0].toUpperCase() + p.slice(1)).join('');
  if (/^\d/.test(out)) out = 'N' + out;
  return out;
}
function camel(s: string, upperFirst = false): string {
  const p = pascal(s);
  if (!p) return 'field';
  const first = upperFirst ? p[0].toUpperCase() : p[0].toLowerCase();
  return first + p.slice(1);
}
function snakeCase(s: string): string {
  const parts = String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map(p => p.toLowerCase());
  let out = parts.join('_');
  if (/^\d/.test(out)) out = 'n_' + out;
  if (!out) out = 'field';
  if (RUST_KEYWORDS.has(out)) out += '_';
  return out;
}
const RUST_KEYWORDS = new Set(['type', 'match', 'self', 'super', 'crate', 'mod', 'fn', 'let', 'mut', 'ref', 'move', 'impl', 'trait', 'struct', 'enum', 'pub', 'use', 'where', 'async', 'await', 'loop', 'while', 'for', 'in', 'if', 'else', 'return', 'break', 'continue', 'const', 'static', 'unsafe', 'extern', 'true', 'false', 'as', 'box', 'dyn', 'abstract', 'become', 'do', 'final', 'macro', 'override', 'priv', 'typeof', 'unsized', 'virtual', 'yield', 'try']);
const JAVA_KEYWORDS = new Set(['class', 'interface', 'enum', 'extends', 'implements', 'public', 'private', 'protected', 'static', 'final', 'abstract', 'synchronized', 'volatile', 'transient', 'native', 'strictfp', 'default', 'package', 'import', 'int', 'long', 'short', 'byte', 'float', 'double', 'boolean', 'char', 'void', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return', 'new', 'this', 'super', 'try', 'catch', 'finally', 'throw', 'throws', 'null', 'true', 'false', 'instanceof', 'assert', 'var', 'record', 'sealed', 'permits', 'yield']);
const KOTLIN_KEYWORDS = new Set(['package', 'import', 'class', 'interface', 'object', 'fun', 'val', 'var', 'if', 'else', 'when', 'for', 'while', 'do', 'return', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'in', 'is', 'as', 'typealias', 'constructor', 'init', 'this', 'super', 'null', 'true', 'false', 'data', 'sealed', 'enum', 'annotation', 'companion', 'const', 'lateinit', 'override', 'open', 'abstract', 'internal', 'private', 'protected', 'public', 'by', 'where', 'out', 'reified', 'vararg', 'suspend', 'inline', 'noinline', 'crossinline', 'tailrec', 'operator', 'infix', 'external', 'expect', 'actual']);

function descKey(d: Desc): string {
  if (d.k === 'list') return 'list<' + descKey(d.elem) + '>';
  if (d.k === 'struct') return 'struct:' + d.name;
  return d.k;
}
function uniqueStructName(base: string, structs: StructDef[]): string {
  let name = base || 'Type';
  if (!structs.some(s => s.name === name)) return name;
  let idx = 2;
  while (structs.some(s => s.name === name + idx)) idx++;
  return name + idx;
}
function findStruct(structs: StructDef[], name: string): StructDef | undefined {
  return structs.find(s => s.name === name);
}
function mergeDescs(a: Desc, b: Desc, structs: StructDef[]): Desc {
  if (descKey(a) === descKey(b)) return a;
  if (a.k === 'null') return b;
  if (b.k === 'null') return a;
  if ((a.k === 'int' && b.k === 'float') || (a.k === 'float' && b.k === 'int')) return { k: 'float' };
  if (a.k === 'list' && b.k === 'list') return { k: 'list', elem: mergeDescs(a.elem, b.elem, structs) };
  if (a.k === 'struct' && b.k === 'struct') {
    const da = findStruct(structs, a.name);
    const db = findStruct(structs, b.name);
    if (!da || !db) return { k: 'any' };
    const merged: Field[] = da.fields.map(f => ({ ...f }));
    for (const fb of db.fields) {
      const existing = merged.find(f => f.key === fb.key);
      if (existing) existing.desc = mergeDescs(existing.desc, fb.desc, structs);
      else merged.push({ ...fb });
    }
    da.fields = merged;
    return a;
  }
  return { k: 'any' };
}

function inferValue(v: any, hint: string, structs: StructDef[], parentName: string, rootName: string): Desc {
  if (v === null) return { k: 'null' };
  if (Array.isArray(v)) {
    if (!v.length) return { k: 'list', elem: { k: 'any' } };
    const allObj = v.every(x => x && typeof x === 'object' && !Array.isArray(x));
    if (allObj) {
      const base = (parentName === rootName ? hint : parentName + hint) + 'Item';
      const name = uniqueStructName(base, structs);
      const def: StructDef = { name, fields: [] };
      structs.push(def); // register first so recursion can find it
      for (const item of v) {
        for (const [k, val] of Object.entries(item)) {
          const d = inferValue(val, pascal(k), structs, name, rootName);
          const existing = def.fields.find(f => f.key === k);
          if (existing) existing.desc = mergeDescs(existing.desc, d, structs);
          else def.fields.push({ key: k, desc: d });
        }
      }
      return { k: 'list', elem: { k: 'struct', name } };
    }
    if (v.some(x => x && typeof x === 'object')) return { k: 'list', elem: { k: 'any' } };
    const ds = v.map(x => inferValue(x, hint, structs, parentName, rootName));
    return { k: 'list', elem: ds.reduce((a, b) => mergeDescs(a, b, structs)) };
  }
  if (typeof v === 'object') {
    const base = parentName === rootName ? hint : parentName + hint;
    const name = uniqueStructName(base, structs);
    const def: StructDef = { name, fields: [] };
    structs.push(def);
    for (const [k, val] of Object.entries(v)) {
      def.fields.push({ key: k, desc: inferValue(val, pascal(k), structs, name, rootName) });
    }
    return { k: 'struct', name };
  }
  if (typeof v === 'string') return { k: 'string' };
  if (typeof v === 'boolean') return { k: 'bool' };
  if (typeof v === 'number') return Number.isInteger(v) ? { k: 'int' } : { k: 'float' };
  return { k: 'any' };
}

// Order structs so nested definitions come before the structs that use them, root last.
function orderedStructs(structs: StructDef[], rootName: string): StructDef[] {
  const byName = new Map(structs.map(s => [s.name, s]));
  const seen = new Set<string>();
  const out: StructDef[] = [];
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const def = byName.get(name);
    if (!def) return;
    for (const f of def.fields) visitRefs(f.desc, visit);
    out.push(def);
  };
  for (const s of structs) if (s.name !== rootName) visit(s.name);
  if (byName.has(rootName)) visit(rootName);
  return out;
}
function visitRefs(d: Desc, cb: (name: string) => void) {
  if (d.k === 'struct') cb(d.name);
  else if (d.k === 'list') visitRefs(d.elem, cb);
}

function buildModel(body: any): { structs: StructDef[]; rootName: string; error?: any } {
  const { json, name } = body;
  const p = toParsed(json);
  if (p.error) return { structs: [], rootName: '', error: err(p.error.startsWith('Missing') ? 'INVALID_INPUT' : 'PARSE_ERROR', p.error) };
  if (!p.value || typeof p.value !== 'object' || Array.isArray(p.value)) {
    return { structs: [], rootName: '', error: err('INVALID_INPUT', 'Top-level value must be a JSON object') };
  }
  const rootName = /^[A-Z][A-Za-z0-9]*$/.test(name || '') ? name : 'Root';
  const structs: StructDef[] = [];
  const def: StructDef = { name: rootName, fields: [] };
  structs.push(def);
  for (const [k, v] of Object.entries(p.value)) {
    def.fields.push({ key: k, desc: inferValue(v, pascal(k), structs, rootName, rootName) });
  }
  return { structs, rootName };
}

// ─── Go ─────────────────────────────────────────────────────
function goType(d: Desc): string {
  switch (d.k) {
    case 'string': return 'string';
    case 'int': return 'int';
    case 'float': return 'float64';
    case 'bool': return 'bool';
    case 'null':
    case 'any': return 'interface{}';
    case 'list': return '[]' + goType(d.elem);
    case 'struct': return d.name;
  }
}
function json_to_go(body: any) {
  const m = buildModel(body);
  if (m.error) return m.error;
  const ordered = orderedStructs(m.structs, m.rootName);
  const blocks = ordered.map(def => {
    const width = Math.max(...def.fields.map(f => pascal(f.key).length), 0);
    const lines = def.fields.map(f => {
      const fname = pascal(f.key);
      return `\t${fname.padEnd(width)} ${goType(f.desc)} \`json:"${f.key.replace(/`/g, '')}"\``;
    });
    return `type ${def.name} struct {\n${lines.join('\n')}\n}`;
  });
  return ok({ code: blocks.join('\n\n') + '\n', structCount: ordered.length, rootType: m.rootName });
}

// ─── Java ───────────────────────────────────────────────────
function javaType(d: Desc): string {
  switch (d.k) {
    case 'string': return 'String';
    case 'int': return 'int';
    case 'float': return 'double';
    case 'bool': return 'boolean';
    case 'null':
    case 'any': return 'Object';
    case 'list': return 'List<' + javaType(d.elem) + '>';
    case 'struct': return d.name;
  }
}
function javaFieldName(key: string): string {
  let n = String(key).replace(/[^A-Za-z0-9_$]/g, '_');
  if (/^\d/.test(n)) n = '_' + n;
  if (JAVA_KEYWORDS.has(n)) n += '_';
  return n || 'field';
}
function structsUseList(structs: StructDef[]): boolean {
  return structs.some(s => s.fields.some(f => descHasList(f.desc)));
}
function descHasList(d: Desc): boolean {
  if (d.k === 'list') return true;
  return false;
}
function json_to_java(body: any) {
  const m = buildModel(body);
  if (m.error) return m.error;
  const ordered = orderedStructs(m.structs, m.rootName);
  const rootType = m.structs.find(s => s.name === m.rootName)!;
  const lines: string[] = [];
  if (structsUseList(m.structs)) lines.push('import java.util.List;', '');
  lines.push(`public class ${m.rootName} {`);
  for (const f of rootType.fields) lines.push(`    public ${javaType(f.desc)} ${javaFieldName(f.key)};`);
  for (const s of ordered) {
    if (s.name === m.rootName) continue;
    lines.push('');
    lines.push(`    public static class ${s.name} {`);
    for (const f of s.fields) lines.push(`        public ${javaType(f.desc)} ${javaFieldName(f.key)};`);
    lines.push('    }');
  }
  lines.push('}');
  return ok({ code: lines.join('\n') + '\n', structCount: ordered.length, rootType: m.rootName });
}

// ─── C# ─────────────────────────────────────────────────────
function csharpType(d: Desc): string {
  switch (d.k) {
    case 'string': return 'string';
    case 'int': return 'int';
    case 'float': return 'double';
    case 'bool': return 'bool';
    case 'null':
    case 'any': return 'object';
    case 'list': return 'List<' + csharpType(d.elem) + '>';
    case 'struct': return d.name;
  }
}
function csharpName(key: string): string {
  let n = pascal(key);
  if (!/^[A-Za-z_]/.test(n)) n = 'P' + n;
  return n;
}
function json_to_csharp(body: any) {
  const m = buildModel(body);
  if (m.error) return m.error;
  const ordered = orderedStructs(m.structs, m.rootName);
  const usesList = structsUseList(m.structs);
  const lines: string[] = ['using System.Text.Json.Serialization;', ...(usesList ? ['using System.Collections.Generic;'] : []), ''];
  const rootType = m.structs.find(s => s.name === m.rootName)!;
  const emitBody = (s: StructDef, indent: string) => {
    for (const f of s.fields) {
      lines.push(`${indent}[JsonPropertyName("${f.key.replace(/"/g, '\\"')}")]`);
      lines.push(`${indent}public ${csharpType(f.desc)} ${csharpName(f.key)} { get; set; }`);
      lines.push('');
    }
  };
  lines.push(`public class ${m.rootName}`, '{');
  emitBody(rootType, '    ');
  for (const s of ordered) {
    if (s.name === m.rootName) continue;
    lines.push(`    public class ${s.name}`, '    {');
    emitBody(s, '        ');
    lines.push('    }', '');
  }
  // remove trailing blank lines then close root
  while (lines[lines.length - 1] === '') lines.pop();
  lines.push('}');
  return ok({ code: lines.join('\n') + '\n', structCount: ordered.length, rootType: m.rootName });
}

// ─── Rust ───────────────────────────────────────────────────
function rustType(d: Desc): string {
  switch (d.k) {
    case 'string': return 'String';
    case 'int': return 'i64';
    case 'float': return 'f64';
    case 'bool': return 'bool';
    case 'null':
    case 'any': return 'serde_json::Value';
    case 'list': return 'Vec<' + rustType(d.elem) + '>';
    case 'struct': return d.name;
  }
}
function json_to_rust(body: any) {
  const m = buildModel(body);
  if (m.error) return m.error;
  const ordered = orderedStructs(m.structs, m.rootName);
  const blocks = ['use serde::{Deserialize, Serialize};', ''];
  for (const s of ordered) {
    blocks.push('#[derive(Debug, Clone, Serialize, Deserialize)]');
    blocks.push(`pub struct ${s.name} {`);
    for (const f of s.fields) {
      const rn = snakeCase(f.key);
      const ty = rustType(f.desc);
      const needsOption = f.desc.k === 'null' || f.desc.k === 'any';
      if (rn !== f.key) blocks.push(`    #[serde(rename = "${f.key.replace(/"/g, '\\"')}")]`);
      blocks.push(`    pub ${rn}: ${needsOption ? 'Option<' + ty + '>' : ty},`);
    }
    blocks.push('}', '');
  }
  while (blocks[blocks.length - 1] === '') blocks.pop();
  return ok({ code: blocks.join('\n') + '\n', structCount: ordered.length, rootType: m.rootName });
}

// ─── Kotlin ─────────────────────────────────────────────────
function kotlinType(d: Desc): string {
  switch (d.k) {
    case 'string': return 'String';
    case 'int': return 'Int';
    case 'float': return 'Double';
    case 'bool': return 'Boolean';
    case 'null':
    case 'any': return 'Any?';
    case 'list': return 'List<' + kotlinType(d.elem) + '>';
    case 'struct': return d.name;
  }
}
function kotlinName(key: string): string {
  let n = camel(key);
  if (!/^[A-Za-z_]/.test(n)) n = '`' + key + '`';
  else if (KOTLIN_KEYWORDS.has(n)) n = '`' + n + '`';
  return n;
}
function json_to_kotlin(body: any) {
  const m = buildModel(body);
  if (m.error) return m.error;
  const ordered = orderedStructs(m.structs, m.rootName);
  const lines: string[] = ['import com.google.gson.annotations.SerializedName', ''];
  for (const s of ordered) {
    lines.push(`data class ${s.name}(`);
    const rows = s.fields.map(f => `    @SerializedName("${f.key.replace(/"/g, '\\"')}") val ${kotlinName(f.key)}: ${kotlinType(f.desc)}`);
    lines.push(rows.join(',\n'));
    lines.push(')', '');
  }
  while (lines[lines.length - 1] === '') lines.pop();
  return ok({ code: lines.join('\n') + '\n', structCount: ordered.length, rootType: m.rootName });
}

// ─── JSON -> YAML ───────────────────────────────────────────
const YAML_SPECIAL = /^[\s\-?:,\[\]{}#&*!|>'"%@`]|[:#]\s|[\n\r\t]|^\s*$|^(true|false|null|~|yes|no|on|off)$|^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/i;
function yamlScalar(v: any): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
  const s = String(v);
  if (s === '' || YAML_SPECIAL.test(s) || /: | #|\s$/.test(s) || /^[-+]?\.?\d/.test(s)) return JSON.stringify(s);
  return s;
}
function yamlKey(k: string): string {
  return (k === '' || YAML_SPECIAL.test(k) || /[:\s#\[\]{},]/.test(k)) ? JSON.stringify(k) : k;
}
function yamlBlock(v: any, indent: number, step: number): string {
  const pad = ' '.repeat(indent);
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    const lines: string[] = [];
    for (const item of v) {
      if (item !== null && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).length) {
        const entries = Object.entries(item);
        const [fk, fv] = entries[0];
        const firstVal = fv !== null && typeof fv === 'object' ? '\n' + yamlBlock(fv, indent + step * 2, step) : ' ' + yamlScalar(fv);
        lines.push(`${pad}- ${yamlKey(fk)}:${firstVal}`);
        for (const [k, val] of entries.slice(1)) {
          if (val !== null && typeof val === 'object') lines.push(`${pad}${' '.repeat(step)}${yamlKey(k)}:\n${yamlBlock(val, indent + step * 2, step)}`);
          else lines.push(`${pad}${' '.repeat(step)}${yamlKey(k)}: ${yamlScalar(val)}`);
        }
      } else if (Array.isArray(item)) {
        if (!item.length) lines.push(`${pad}- []`);
        else lines.push(`${pad}-\n${yamlBlock(item, indent + step, step)}`);
      } else if (item !== null && typeof item === 'object') {
        lines.push(`${pad}- {}`);
      } else {
        lines.push(`${pad}- ${yamlScalar(item)}`);
      }
    }
    return lines.join('\n');
  }
  const entries = Object.entries(v);
  if (!entries.length) return '{}';
  const lines: string[] = [];
  for (const [k, val] of entries) {
    if (val !== null && typeof val === 'object') {
      const inner = yamlBlock(val, indent + step, step);
      if (inner === '{}' || inner === '[]') lines.push(`${pad}${yamlKey(k)}: ${inner}`);
      else lines.push(`${pad}${yamlKey(k)}:\n${inner}`);
    } else {
      lines.push(`${pad}${yamlKey(k)}: ${yamlScalar(val)}`);
    }
  }
  return lines.join('\n');
}
function json_to_yaml(body: any) {
  const { json, indent = 2 } = body;
  const p = toParsed(json);
  if (p.error) return err(p.error.startsWith('Missing') ? 'INVALID_INPUT' : 'PARSE_ERROR', p.error);
  const step = Math.min(Math.max(+indent || 2, 1), 8);
  const root = p.value;
  let result: string;
  if (root !== null && typeof root === 'object') {
    const block = root === null ? '' : Array.isArray(root) ? yamlBlock(root, 0, step) : yamlBlock(root, 0, step);
    result = (block === '{}' || block === '[]' || block === '' ? (Array.isArray(root) ? '[]\n' : '{}\n') : block + '\n');
  } else {
    result = yamlScalar(root) + '\n';
  }
  return ok({ result, lineCount: result.trimEnd().split('\n').length, note: 'Scalars are emitted plain unless quoting is required; strings are never folded.' });
}

// ─── XML parser (well-formed subset, no DTD) ────────────────
type XmlNode =
  | { type: 'element'; name: string; attrs: { name: string; value: string }[]; children: XmlNode[] }
  | { type: 'text'; value: string; raw?: boolean }
  | { type: 'comment'; value: string }
  | { type: 'pi'; value: string };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, g) => {
    if (g === 'amp') return '&';
    if (g === 'lt') return '<';
    if (g === 'gt') return '>';
    if (g === 'quot') return '"';
    if (g === 'apos') return "'";
    if (g.startsWith('#x')) return String.fromCodePoint(parseInt(g.slice(2), 16));
    if (g.startsWith('#')) return String.fromCodePoint(parseInt(g.slice(1), 10));
    return m;
  });
}
function escapeXmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeXmlAttr(s: string): string {
  return escapeXmlText(s).replace(/"/g, '&quot;');
}
function parseXml(input: string): { root?: XmlNode; prolog?: XmlNode[]; error?: string } {
  const src = String(input);
  let i = 0;
  const n = src.length;
  const prolog: XmlNode[] = [];
  const fail = (msg: string) => { throw new Error(msg + ' at offset ' + i); };
  const skipWs = () => { while (i < n && /\s/.test(src[i])) i++; };
  const nameRe = /^[A-Za-z_:][A-Za-z0-9_.:-]*/;

  const parseMisc = (): XmlNode | null => {
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end === -1) fail('Unterminated comment');
      const value = src.slice(i + 4, end); i = end + 3;
      return { type: 'comment', value };
    }
    if (src.startsWith('<?', i)) {
      const end = src.indexOf('?>', i + 2);
      if (end === -1) fail('Unterminated processing instruction');
      const value = src.slice(i + 2, end); i = end + 2;
      return { type: 'pi', value };
    }
    if (src.startsWith('<!DOCTYPE', i) || src.startsWith('<!doctype', i)) fail('DOCTYPE is not supported by this parser');
    if (src.startsWith('<![CDATA[', i)) return null;
    return null;
  };

  const parseElement = (): XmlNode => {
    if (src[i] !== '<') fail('Expected "<"');
    i++;
    const nm = nameRe.exec(src.slice(i));
    if (!nm) fail('Invalid element name');
    const name = nm[0]; i += name.length;
    const attrs: { name: string; value: string }[] = [];
    while (true) {
      skipWs();
      if (src.startsWith('/>', i)) { i += 2; return { type: 'element', name, attrs, children: [] }; }
      if (src[i] === '>') { i++; break; }
      const an = nameRe.exec(src.slice(i));
      if (!an) fail('Expected attribute name or ">"');
      const aname = an[0]; i += aname.length;
      skipWs();
      if (src[i] !== '=') fail('Expected "=" after attribute name');
      i++; skipWs();
      const q = src[i];
      if (q !== '"' && q !== "'") fail('Expected quoted attribute value');
      i++;
      const end = src.indexOf(q, i);
      if (end === -1) fail('Unterminated attribute value');
      const raw = src.slice(i, end);
      i = end + 1;
      if (attrs.some(a => a.name === aname)) fail('Duplicate attribute: ' + aname);
      attrs.push({ name: aname, value: decodeEntities(raw) });
    }
    const children: XmlNode[] = [];
    while (true) {
      if (i >= n) fail('Unexpected end of input, expected </' + name + '>');
      if (src.startsWith('</', i)) {
        const end = src.indexOf('>', i);
        if (end === -1) fail('Unterminated closing tag');
        const cname = src.slice(i + 2, end).trim();
        if (cname !== name) fail('Mismatched closing tag </' + cname + '>, expected </' + name + '>');
        i = end + 1;
        return { type: 'element', name, attrs, children };
      }
      if (src[i] === '<') {
        const misc = parseMisc();
        if (misc) { children.push(misc); continue; }
        if (src.startsWith('<![CDATA[', i)) {
          const end = src.indexOf(']]>', i + 9);
          if (end === -1) fail('Unterminated CDATA section');
          children.push({ type: 'text', value: src.slice(i + 9, end), raw: true });
          i = end + 3; continue;
        }
        children.push(parseElement());
        continue;
      }
      const next = src.indexOf('<', i);
      const endText = next === -1 ? n : next;
      children.push({ type: 'text', value: decodeEntities(src.slice(i, endText)) });
      i = endText;
    }
  };

  try {
    while (i < n) {
      skipWs();
      if (i >= n) break;
      if (src[i] === '<') {
        const misc = parseMisc();
        if (misc) { prolog.push(misc); continue; }
        if (src.startsWith('<!DOCTYPE', i) || src.startsWith('<!doctype', i)) fail('DOCTYPE is not supported by this parser');
        if (!nameRe.test(src.slice(i + 1))) fail('Unexpected markup');
        const root = parseElement();
        skipWs();
        while (i < n && src.startsWith('<', i)) {
          const m2 = parseMisc();
          if (!m2) fail('Unexpected content after root element');
          prolog.push(m2); skipWs();
        }
        skipWs();
        if (i < n) fail('Unexpected content after root element');
        return { root, prolog };
      }
      fail('Unexpected text before root element');
    }
    return { error: 'No root element found' };
  } catch (e: any) {
    return { error: e.message };
  }
}

// ─── XML -> JSON ────────────────────────────────────────────
function xmlElementToJson(el: Extract<XmlNode, { type: 'element' }>, attrPrefix: string, textKey: string): any {
  const out: any = {};
  let structured = false;
  for (const a of el.attrs) { out[attrPrefix + a.name] = a.value; structured = true; }
  let text = '';
  for (const c of el.children) {
    if (c.type === 'text') { text += c.value; continue; }
    if (c.type === 'element') {
      structured = true;
      const v = xmlElementToJson(c, attrPrefix, textKey);
      if (c.name in out) { if (Array.isArray(out[c.name])) out[c.name].push(v); else out[c.name] = [out[c.name], v]; }
      else out[c.name] = v;
    }
  }
  const trimmed = text.trim();
  if (!structured) return trimmed === '' ? null : trimmed;
  if (trimmed !== '') out[textKey] = trimmed;
  return Object.keys(out).length ? out : null;
}
function xml_to_json(body: any) {
  const { xml, attrPrefix = '@', textKey = '#text', unwrapRoot = false } = body;
  if (typeof xml !== 'string' || !xml.trim()) return err('INVALID_INPUT', 'Missing "xml" string field');
  const parsed = parseXml(xml);
  if (parsed.error || !parsed.root || parsed.root.type !== 'element') return err('XML_PARSE_ERROR', parsed.error || 'No root element');
  const root = parsed.root;
  const value = xmlElementToJson(root, attrPrefix, textKey);
  const data = unwrapRoot ? value : { [root.name]: value };
  return ok({ result: data, resultText: JSON.stringify(data, null, 2), rootTag: root.name });
}

// ─── JSON -> XML ────────────────────────────────────────────
function jsonValueToXml(name: string, value: any, indent: number, step: number, attrPrefix: string, textKey: string): string {
  const pad = ' '.repeat(indent);
  if (value === null || value === undefined) return `${pad}<${name}/>`;
  if (Array.isArray(value)) return value.map(item => jsonValueToXml(name, item, indent, step, attrPrefix, textKey)).join('\n');
  if (typeof value !== 'object') return `${pad}<${name}>${escapeXmlText(String(value))}</${name}>`;
  const attrs: string[] = [];
  let text: string | null = null;
  const children: [string, any][] = [];
  for (const [k, v] of Object.entries(value)) {
    if (k.startsWith(attrPrefix)) {
      if (v !== null && typeof v === 'object') return ''; // silently skipped, handled below by caller check
      attrs.push(`${k.slice(attrPrefix.length)}="${escapeXmlAttr(String(v))}"`);
    } else if (k === textKey) {
      text = v === null || v === undefined ? '' : String(v);
    } else {
      children.push([k, v]);
    }
  }
  const attrStr = attrs.length ? ' ' + attrs.join(' ') : '';
  if (!children.length) {
    if (text === null) return `${pad}<${name}${attrStr}/>`;
    return `${pad}<${name}${attrStr}>${escapeXmlText(text)}</${name}>`;
  }
  const inner = children.map(([k, v]) => jsonValueToXml(k, v, indent + step, step, attrPrefix, textKey)).filter(Boolean).join('\n');
  const textLine = text !== null && text !== '' ? `${' '.repeat(indent + step)}${escapeXmlText(text)}\n` : '';
  return `${pad}<${name}${attrStr}>\n${textLine}${inner}\n${pad}</${name}>`;
}
function json_to_xml(body: any) {
  const { json, rootName = 'root', indent = 2, declaration = true, attrPrefix = '@', textKey = '#text' } = body;
  const p = toParsed(json);
  if (p.error) return err(p.error.startsWith('Missing') ? 'INVALID_INPUT' : 'PARSE_ERROR', p.error);
  if (!/^[A-Za-z_:][A-Za-z0-9_.:-]*$/.test(rootName)) return err('INVALID_INPUT', 'rootName must be a valid XML element name');
  const step = Math.min(Math.max(+indent || 2, 0), 8);
  // If the input has exactly one top-level key, treat it as the root element name.
  let value = p.value;
  let tag = rootName;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value);
    if (keys.length === 1 && !keys[0].startsWith(attrPrefix) && keys[0] !== textKey) {
      tag = keys[0];
      value = value[keys[0]];
    }
  }
  if (Array.isArray(value)) return err('INVALID_INPUT', 'Top-level array cannot be mapped to a single XML root; wrap it under a key');
  // attribute values must be scalars; catch that before emitting anything
  const badAttr = (function find(v: any): boolean {
    if (v === null || typeof v !== 'object') return false;
    if (Array.isArray(v)) return v.some(find);
    for (const [k, x] of Object.entries(v)) {
      if (k.startsWith(attrPrefix)) { if (x !== null && typeof x === 'object') return true; }
      else if (find(x)) return true;
    }
    return false;
  })(value);
  if (badAttr) return err('INVALID_INPUT', 'Values under "' + attrPrefix + '" must be scalars (string, number, boolean, null)');
  const bodyXml = jsonValueToXml(tag, value, 0, step, attrPrefix, textKey);
  if (!bodyXml) return err('INVALID_INPUT', 'Attribute values must be scalars');
  const result = (declaration ? '<?xml version="1.0" encoding="UTF-8"?>\n' : '') + bodyXml;
  return ok({ result, rootTag: tag, lineCount: result.split('\n').length });
}

// ─── XML formatter ──────────────────────────────────────────
function xmlNodeToString(node: XmlNode, indent: number, step: number): string {
  const pad = ' '.repeat(indent);
  if (node.type === 'comment') return `${pad}<!--${node.value}-->`;
  if (node.type === 'pi') return `${pad}<?${node.value}?>`;
  if (node.type === 'text') return `${pad}${escapeXmlText(node.value)}`;
  const attrs = node.attrs.map(a => ` ${a.name}="${escapeXmlAttr(a.value)}"`).join('');
  const elemChildren = node.children.filter(c => c.type !== 'text');
  const text = node.children.filter(c => c.type === 'text').map(c => (c as any).value).join('');
  if (!node.children.length) return `${pad}<${node.name}${attrs}/>`;
  if (!elemChildren.length) return `${pad}<${node.name}${attrs}>${escapeXmlText(text.trim())}</${node.name}>`;
  const inner: string[] = [];
  if (text.trim()) inner.push(`${' '.repeat(indent + step)}${escapeXmlText(text.trim())}`);
  for (const c of elemChildren) inner.push(xmlNodeToString(c, indent + step, step));
  return `${pad}<${node.name}${attrs}>\n${inner.join('\n')}\n${pad}</${node.name}>`;
}
function xml_format(body: any) {
  const { xml, indent = 2 } = body;
  if (typeof xml !== 'string' || !xml.trim()) return err('INVALID_INPUT', 'Missing "xml" string field');
  const parsed = parseXml(xml);
  if (parsed.error || !parsed.root) return err('XML_PARSE_ERROR', parsed.error || 'No root element');
  const step = Math.min(Math.max(+indent || 2, 0), 8);
  const parts: string[] = [];
  for (const p of parsed.prolog || []) {
    if (p.type === 'pi') parts.push(`<?${p.value}?>`);
    else if (p.type === 'comment') parts.push(`<!--${p.value}-->`);
  }
  parts.push(xmlNodeToString(parsed.root, 0, step));
  const result = parts.join('\n') + '\n';
  return ok({ result, rootTag: parsed.root.type === 'element' ? parsed.root.name : '' });
}

export const dataHandlers: Record<string, (body: any) => any> = {
  json_repair, json_sort_keys, json_stats, json_escape, jsonl_format, json_schema_generate,
  json_to_go, json_to_java, json_to_csharp, json_to_rust, json_to_kotlin, json_to_yaml,
  xml_to_json, json_to_xml, xml_format,
};

export const dataTools = [
  { name: 'json_repair', description: 'Repair broken JSON (comments, single quotes, unquoted keys, trailing commas, Python literals, unbalanced brackets) and return formatted output', inputSchema: { type: 'object', properties: { json: { type: 'string' }, indent: { type: 'number' } }, required: ['json'] } },
  { name: 'json_sort_keys', description: 'Recursively sort JSON object keys alphabetically (asc or desc) at every nesting level', inputSchema: { type: 'object', properties: { json: {}, order: { type: 'string' }, indent: { type: 'number' } }, required: ['json'] } },
  { name: 'json_stats', description: 'Analyze JSON structure: node counts, depth, max array/object sizes, unique keys, byte sizes', inputSchema: { type: 'object', properties: { json: {} }, required: ['json'] } },
  { name: 'json_escape', description: 'Escape or unescape a string for embedding inside a JSON string literal', inputSchema: { type: 'object', properties: { text: { type: 'string' }, mode: { type: 'string' } }, required: ['text'] } },
  { name: 'jsonl_format', description: 'Validate and normalize newline-delimited JSON (JSONL): reports per-line errors, compacts valid lines', inputSchema: { type: 'object', properties: { jsonl: { type: 'string' }, dropInvalid: { type: 'boolean' } }, required: ['jsonl'] } },
  { name: 'json_schema_generate', description: 'Infer a JSON Schema (draft-07) from a sample JSON value, merging object shapes found in arrays', inputSchema: { type: 'object', properties: { json: {}, title: { type: 'string' }, indent: { type: 'number' } }, required: ['json'] } },
  { name: 'json_to_go', description: 'Convert sample JSON into Go struct definitions with json tags (nested structs, slices, root last)', inputSchema: { type: 'object', properties: { json: {}, name: { type: 'string' } }, required: ['json'] } },
  { name: 'json_to_java', description: 'Convert sample JSON into Java classes with public fields and static nested classes', inputSchema: { type: 'object', properties: { json: {}, name: { type: 'string' } }, required: ['json'] } },
  { name: 'json_to_csharp', description: 'Convert sample JSON into C# classes with [JsonPropertyName] attributes (System.Text.Json)', inputSchema: { type: 'object', properties: { json: {}, name: { type: 'string' } }, required: ['json'] } },
  { name: 'json_to_rust', description: 'Convert sample JSON into Rust structs with serde derives and rename attributes', inputSchema: { type: 'object', properties: { json: {}, name: { type: 'string' } }, required: ['json'] } },
  { name: 'json_to_kotlin', description: 'Convert sample JSON into Kotlin data classes with Gson @SerializedName annotations', inputSchema: { type: 'object', properties: { json: {}, name: { type: 'string' } }, required: ['json'] } },
  { name: 'json_to_yaml', description: 'Convert JSON to YAML (block style, quoting only when the scalar requires it)', inputSchema: { type: 'object', properties: { json: {}, indent: { type: 'number' } }, required: ['json'] } },
  { name: 'xml_to_json', description: 'Convert well-formed XML to JSON: attributes as @attr, text as #text, repeated tags as arrays', inputSchema: { type: 'object', properties: { xml: { type: 'string' }, attrPrefix: { type: 'string' }, textKey: { type: 'string' }, unwrapRoot: { type: 'boolean' } }, required: ['xml'] } },
  { name: 'json_to_xml', description: 'Convert JSON to XML using the @attr / #text / repeated-tag conventions (inverse of xml_to_json)', inputSchema: { type: 'object', properties: { json: {}, rootName: { type: 'string' }, indent: { type: 'number' }, declaration: { type: 'boolean' }, attrPrefix: { type: 'string' }, textKey: { type: 'string' } }, required: ['json'] } },
  { name: 'xml_format', description: 'Pretty-print XML with consistent indentation; validates tag nesting and reports malformed input', inputSchema: { type: 'object', properties: { xml: { type: 'string' }, indent: { type: 'number' } }, required: ['xml'] } },
];

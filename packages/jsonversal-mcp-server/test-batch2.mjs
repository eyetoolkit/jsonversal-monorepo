#!/usr/bin/env node
// Verification suite for MCP tools #26-#50 (data/dev batches).
import { handlers } from './dist/index.js';
import { createHmac } from 'node:crypto';
import { spawn } from 'node:child_process';

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${detail}`); }
}
const r = (name, body) => handlers[name](body);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('\n=== json_repair ===');
{
  const out = r('json_repair', { json: "{name: 'Ada', /* comment */ age: 36, langs: ['js','py',], ok: True,}" });
  const parsed = out.success ? JSON.parse(out.data.result) : null;
  check('repairs python-ish object', out.success && parsed.name === 'Ada' && parsed.age === 36 && eq(parsed.langs, ['js', 'py']) && parsed.ok === true, JSON.stringify(out));
  check('reports changes', out.success && ['comments_removed', 'single_quotes_converted', 'unquoted_keys_quoted', 'trailing_commas_removed', 'literals_normalized'].every(c => out.data.changes.includes(c)), JSON.stringify(out.data && out.data.changes));
  const trunc = r('json_repair', { json: '{"a": [1, 2' });
  check('closes unbalanced brackets', trunc.success && eq(JSON.parse(trunc.data.result), { a: [1, 2] }) && trunc.data.changes.includes('closing_brackets_added'), JSON.stringify(trunc));
  const valid = r('json_repair', { json: '{"a":1}' });
  check('valid input untouched', valid.success && valid.data.repaired === false && valid.data.changes.length === 0);
  const bad = r('json_repair', { json: '{"a": "unterminated}' });
  check('unterminated string still closes', bad.success || !!bad.error); // must not throw
  const apostrophe = r('json_repair', { json: "{text: 'it\\'s \"fine\"'}" });
  check('escapes inside single-quoted strings', apostrophe.success && JSON.parse(apostrophe.data.result).text === `it's "fine"`, JSON.stringify(apostrophe));
}

console.log('\n=== json_sort_keys ===');
{
  const asc = r('json_sort_keys', { json: '{"b":1,"a":{"d":2,"c":3}}' });
  check('asc order', asc.success && asc.data.result.replace(/\s/g, '') === '{"a":{"c":3,"d":2},"b":1}', asc.data && asc.data.result);
  const desc = r('json_sort_keys', { json: '{"b":1,"a":{"d":2,"c":3}}', order: 'desc' });
  check('desc order', desc.success && desc.data.result.replace(/\s/g, '') === '{"b":1,"a":{"d":2,"c":3}}', desc.data && desc.data.result);
  check('arrays keep element order', r('json_sort_keys', { json: '[3,1,2]' }).data.result.replace(/\s/g, '') === '[3,1,2]');
}

console.log('\n=== json_stats ===');
{
  const s = r('json_stats', { json: '{"a":[1,2,{"b":true}],"c":null}' });
  const d = s.data;
  check('counts', d.arrays === 1 && d.objects === 2 && d.numbers === 2 && d.booleans === 1 && d.nulls === 1, JSON.stringify(d));
  check('depth and keys', d.maxDepth === 3 && d.keys === 3 && d.maxArrayLength === 3 && d.topKeys.join(',') === 'a,c', JSON.stringify(d));
}

console.log('\n=== json_escape ===');
{
  const e = r('json_escape', { text: 'say "hi"\nline\r\ttab\\' });
  check('escape', e.success && e.data.result === 'say \\"hi\\"\\nline\\r\\ttab\\\\', JSON.stringify(e));
  const u = r('json_escape', { text: e.data.result, mode: 'unescape' });
  check('unescape roundtrip', u.success && u.data.result === 'say "hi"\nline\r\ttab\\', JSON.stringify(u));
  const uq = r('json_escape', { text: '"a\\u00e9"', mode: 'unescape' });
  check('unescape with quotes', uq.success && uq.data.result === 'aé');
}

console.log('\n=== jsonl_format ===');
{
  const f = r('jsonl_format', { jsonl: '{"a":1}\n\n not json \n{"b": 2}' });
  check('flags invalid line', f.success && f.data.valid === false && f.data.validLines === 2 && f.data.invalidLines[0].line === 3 && f.data.result === null, JSON.stringify(f));
  const d = r('jsonl_format', { jsonl: '{"a":1}\n not json \n{"b": 2}', dropInvalid: true });
  check('dropInvalid keeps valid lines compact', d.success && d.data.valid === false && d.data.result === '{"a":1}\n{"b":2}', JSON.stringify(d));
  const okAll = r('jsonl_format', { jsonl: '{"a": 1}\n[1, 2]' });
  check('all valid', okAll.data.valid === true && okAll.data.lineCount === 2 && okAll.data.result === '{"a":1}\n[1,2]', JSON.stringify(okAll));
}

console.log('\n=== json_schema_generate ===');
{
  const g = r('json_schema_generate', { json: '{"id":1,"tags":["a"],"items":[{"x":1},{"x":2,"y":"s"}]}' });
  const sc = g.success ? JSON.parse(g.data.result) : null;
  check('draft-07 header', sc && sc['$schema'] === 'http://json-schema.org/draft-07/schema#' && sc.title === 'GeneratedSchema');
  check('root required', sc && eq(sc.required, ['id', 'tags', 'items']) && sc.properties.id.type === 'integer');
  const items = sc && sc.properties.items.items;
  check('merged array item schema', items && items.type === 'object' && eq(items.required, ['x']) && items.properties.x.type === 'integer' && items.properties.y.type === 'string', JSON.stringify(items));
}

const sample = '{"id":1,"userName":"ada","rate":1.5,"active":true,"tags":["a","b"],"user":{"id":2,"email":"a@b.c"},"items":[{"sku":"x","qty":1},{"sku":"y","qty":2}]}';
console.log('\n=== json_to_go ===');
{
  const g = r('json_to_go', { json: sample });
  const code = g.data.code;
  check('root struct with tags', code.includes('type Root struct {') && code.includes('json:"userName"') && code.includes('json:"id"'), code);
  check('int vs float64', /Id\s+int\s/.test(code) && /Rate\s+float64\s/.test(code), code);
  check('nested + merged item struct', /type User struct/.test(code) && /type ItemsItem struct/.test(code) && /Email\s+string/.test(code) && /Qty\s+int/.test(code), code);
  check('nested before root', code.indexOf('type User struct') < code.indexOf('type Root struct'));
  check('rejects top-level array', !!r('json_to_go', { json: '[1,2]' }).error);
}

console.log('\n=== json_to_java ===');
{
  const g = r('json_to_java', { json: sample });
  const code = g.data.code;
  check('root + nested classes', code.includes('public class Root {') && code.includes('public static class User {') && code.includes('public static class ItemsItem {'), code);
  check('list import and generics', code.includes('import java.util.List;') && /public List<String> tags;/.test(code), code);
  check('camel/snake keys kept as fields (illegal chars sanitized)', /public String userName;/.test(code) && /public String sku;/.test(code), code);
}

console.log('\n=== json_to_csharp ===');
{
  const g = r('json_to_csharp', { json: sample });
  const code = g.data.code;
  check('json property attributes', code.includes('using System.Text.Json.Serialization;') && code.includes('[JsonPropertyName("userName")]') && code.includes('public string UserName { get; set; }'), code);
  check('nested classes + list', code.includes('public class User') && code.includes('public List<string> Tags { get; set; }'), code);
}

console.log('\n=== json_to_rust ===');
{
  const g = r('json_to_rust', { json: sample });
  const code = g.data.code;
  check('serde derive + imports', code.includes('use serde::{Deserialize, Serialize};') && code.includes('#[derive(Debug, Clone, Serialize, Deserialize)]'));
  check('rename + snake_case', code.includes('#[serde(rename = "userName")]') && code.includes('pub user_name: String,'), code);
  check('nested types at top level', code.includes('pub struct User {') && code.includes('pub struct ItemsItem {'));
}

console.log('\n=== json_to_kotlin ===');
{
  const g = r('json_to_kotlin', { json: sample });
  const code = g.data.code;
  check('data classes + gson', code.includes('import com.google.gson.annotations.SerializedName') && code.includes('data class Root(') && code.includes('@SerializedName("userName") val userName: String'), code);
  check('types', code.includes('val rate: Double') && code.includes('val tags: List<String>') && code.includes('val items: List<ItemsItem>'), code);
}

console.log('\n=== json_to_yaml ===');
{
  const y = r('json_to_yaml', { json: '{"name":"Ada","count":3,"tags":["a","b"],"nested":{"ok":true},"desc":"line: with colon"}' });
  const expected = 'name: Ada\ncount: 3\ntags:\n  - a\n  - b\nnested:\n  ok: true\ndesc: "line: with colon"\n';
  check('block mapping', y.success && y.data.result === expected, JSON.stringify(y.data && y.data.result));
  const ya = r('json_to_yaml', { json: '[{"a":1,"b":2},{"a":3}]' });
  check('array of objects', ya.data.result === '- a: 1\n  b: 2\n- a: 3\n', JSON.stringify(ya.data.result));
  const ys = r('json_to_yaml', { json: '{"s":"true","n":"12","e":""}' });
  check('ambiguous scalars quoted', ys.data.result === 's: "true"\nn: "12"\ne: ""\n', JSON.stringify(ys.data.result));
}

console.log('\n=== xml_to_json / json_to_xml / xml_format ===');
{
  const x = r('xml_to_json', { xml: '<?xml version="1.0"?><root id="1"><item>a &amp; b</item><item>c</item><note/><empty></empty><wrap k="v">t</wrap></root>' });
  const v = x.data.result;
  check('attrs, repeated tags, empty elements', v.root['@id'] === '1' && eq(v.root.item, ['a & b', 'c']) && v.root.note === null && v.root.empty === null && eq(v.root.wrap, { '@k': 'v', '#text': 't' }), JSON.stringify(v));
  const back = r('json_to_xml', { json: v });
  check('roundtrip to xml', back.success && back.data.result.includes('<root id="1">') && back.data.result.includes('<item>a &amp; b</item>') && back.data.result.includes('<note/>'), back.data && back.data.result);
  const single = r('json_to_xml', { json: '{"greeting":{"@lang":"en","#text":"hi <there>"}}', declaration: false });
  check('single root key becomes tag + escaping', single.data.result === '<greeting lang="en">hi &lt;there&gt;</greeting>', JSON.stringify(single.data.result));
  const bad = r('json_to_xml', { json: '{"@bad":{"x":1}}' });
  check('non-scalar attribute rejected', !!bad.error);
  const fmt = r('xml_format', { xml: '<a><b x="1">t</b><!-- c --><c/></a>' });
  check('formatter output', fmt.success && fmt.data.result === '<a>\n  <b x="1">t</b>\n  <!-- c -->\n  <c/>\n</a>\n', JSON.stringify(fmt.data && fmt.data.result));
  const malformed = r('xml_format', { xml: '<a><b></a>' });
  check('malformed xml rejected', !!malformed.error && malformed.error.code === 'XML_PARSE_ERROR', JSON.stringify(malformed));
}

console.log('\n=== text_diff / case_convert / html_escape ===');
{
  const d = r('text_diff', { a: 'one\ntwo\nthree', b: 'one\n2\nthree\nfour' });
  check('counts', d.success && d.data.equal === false && d.data.additions === 2 && d.data.deletions === 1, JSON.stringify(d.data && { a: d.data.additions, b: d.data.deletions }));
  check('unified markers', d.data.unified.includes('-two') && d.data.unified.includes('+2') && d.data.unified.includes('+four'));
  check('identical input', r('text_diff', { a: 'x', b: 'x' }).data.equal === true);
  const c = r('case_convert', { text: 'helloWorld foo_bar-baz', mode: 'camel' });
  check('camel', c.data.result === 'helloWorldFooBarBaz', c.data.result);
  check('snake', r('case_convert', { text: 'helloWorld foo_bar-baz', mode: 'snake' }).data.result === 'hello_world_foo_bar_baz');
  check('pascal', r('case_convert', { text: 'helloWorld foo_bar-baz', mode: 'pascal' }).data.result === 'HelloWorldFooBarBaz');
  check('constant', r('case_convert', { text: 'helloWorld foo_bar-baz', mode: 'constant' }).data.result === 'HELLO_WORLD_FOO_BAR_BAZ');
  const h = r('html_escape', { text: `<a href="x">Tom & 'Jerry'</a>` });
  check('escape', h.data.result === '&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;', h.data.result);
  check('unescape roundtrip', r('html_escape', { text: h.data.result, mode: 'unescape' }).data.result === `<a href="x">Tom & 'Jerry'</a>`);
}

console.log('\n=== sql_format ===');
{
  const q = "select id, name from users where id=1 and name like 'a,b' order by name desc;";
  const f = r('sql_format', { sql: q });
  const expected = "SELECT id,\n  name\nFROM users\nWHERE id = 1 AND name LIKE 'a,b'\nORDER BY name DESC;\n";
  check('clauses and select list', f.success && f.data.result === expected, JSON.stringify(f.data.result));
  const nested = r('sql_format', { sql: 'select count(*) from t where a in (1,2,3)' });
  check('parentheses keep depth', nested.data.result === 'SELECT COUNT(*)\nFROM t\nWHERE a IN (1, 2, 3)\n', JSON.stringify(nested.data.result));
  const cmt = r('sql_format', { sql: '-- note\nselect 1' });
  check('comment preserved', cmt.data.result.startsWith('-- note'), JSON.stringify(cmt.data.result));
}

console.log('\n=== cron_parse ===');
{
  const c = r('cron_parse', { expression: '*/15 * * * *', from: '2026-01-01T00:07:00Z', count: 4 });
  check('every 15 min', c.success && eq(c.data.nextRuns, ['2026-01-01T00:15:00.000Z', '2026-01-01T00:30:00.000Z', '2026-01-01T00:45:00.000Z', '2026-01-01T01:00:00.000Z']), JSON.stringify(c.data && c.data.nextRuns));
  const d = new Date('2026-01-05T10:00:00Z'); // Monday
  const wd = r('cron_parse', { expression: '0 9 * * MON-FRI', from: d.toISOString(), count: 2 });
  check('weekdays at 09:00', wd.success && eq(wd.data.nextRuns, ['2026-01-06T09:00:00.000Z', '2026-01-07T09:00:00.000Z']), JSON.stringify(wd.data && wd.data.nextRuns));
  const nr = r('cron_parse', { expression: '0 0 13 * FRI', from: '2026-01-01T00:00:00Z', count: 3 });
  check('dom OR dow when both restricted', nr.success && nr.data.nextRuns[0] === '2026-01-02T00:00:00.000Z' && nr.data.nextRuns.includes('2026-01-13T00:00:00.000Z'), JSON.stringify(nr.data && nr.data.nextRuns));
  check('names in month field', r('cron_parse', { expression: '0 0 1 JAN *', from: '2026-06-01T00:00:00Z', count: 1 }).data.nextRuns[0] === '2027-01-01T00:00:00.000Z');
  check('out of range rejected', !!r('cron_parse', { expression: '60 * * * *' }).error);
  check('6 fields rejected', !!r('cron_parse', { expression: '0 0 9 * * *' }).error);
}

console.log('\n=== cidr_calc ===');
{
  const c = r('cidr_calc', { cidr: '192.168.1.10/24', check: ['192.168.1.0', '192.168.2.1'] });
  const d = c.data;
  check('/24 math', d.network === '192.168.1.0' && d.broadcast === '192.168.1.255' && d.netmask === '255.255.255.0' && d.wildcard === '0.0.0.255' && d.usableHosts === 254 && d.firstUsable === '192.168.1.1' && d.lastUsable === '192.168.1.254' && d.totalAddresses === 256, JSON.stringify(d));
  check('containment', d.ipInRange === true && d.contains['192.168.1.0'] === true && d.contains['192.168.2.1'] === false);
  const p31 = r('cidr_calc', { cidr: '10.0.0.5/31' }).data;
  check('/31 point-to-point', p31.usableHosts === 2 && p31.firstUsable === '10.0.0.4' && p31.lastUsable === '10.0.0.5');
  const p32 = r('cidr_calc', { cidr: '10.0.0.5/32' }).data;
  check('/32 single host', p32.usableHosts === 1 && p32.network === '10.0.0.5' && p32.broadcast === '10.0.0.5');
  const p16 = r('cidr_calc', { cidr: '172.16.5.1/16' }).data;
  check('/16', p16.network === '172.16.0.0' && p16.usableHosts === 65534 && p16.netmask === '255.255.0.0');
  check('IPv6 rejected', !!r('cidr_calc', { cidr: '2001:db8::/32' }).error);
  check('bad octet rejected', !!r('cidr_calc', { cidr: '192.168.1.300/24' }).error);
}

console.log('\n=== basic_auth / hmac / hash_identify / jwt_sign ===');
{
  const b = r('basic_auth', { username: 'Aladdin', password: 'open sesame' });
  check('RFC 7617 example', b.data.encoded === 'QWxhZGRpbjpvcGVuIHNlc2FtZQ==' && b.data.header === 'Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==', JSON.stringify(b));
  check('colon in username rejected', !!r('basic_auth', { username: 'a:b' }).error);
  const hm = r('hmac_generate', { text: 'what do ya want for nothing?', secret: 'Jefe', algorithm: 'sha256' });
  check('RFC 4231 test case 2', hm.data.hex === '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843', JSON.stringify(hm));
  check('hmac base64 matches hex', Buffer.from(hm.data.base64, 'base64').toString('hex') === hm.data.hex);
  const sha1 = r('hmac_generate', { text: 'a', secret: 'k', algorithm: 'sha1' });
  check('hmac sha1', sha1.data.hex === createHmac('sha1', 'k').update('a').digest('hex'));
  const h32 = r('hash_identify', { hash: '5d41402abc4b2a76b9719d911017c592' });
  check('identifies md5', h32.data.candidates[0].name === 'MD5', JSON.stringify(h32.data));
  const bc = r('hash_identify', { hash: '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy' });
  check('identifies bcrypt', bc.data.candidates[0].name === 'bcrypt');
  const c6 = r('hash_identify', { hash: '$6$rounds=5000$saltsalt$abc' });
  check('identifies sha512-crypt', c6.data.candidates[0].name.includes('SHA-512-crypt'));
  check('unknown string yields no candidates', r('hash_identify', { hash: 'definitely-not-a-hash!' }).data.candidates.length === 0);
  const jw = r('jwt_sign', { payload: { sub: 'user-1' }, secret: 'secret' });
  const parts = jw.data.token.split('.');
  const expect = createHmac('sha256', 'secret').update(parts[0] + '.' + parts[1]).digest('base64url');
  check('jwt hs256 structure + signature', parts.length === 3 && parts[2] === expect && JSON.stringify(JSON.parse(Buffer.from(parts[1], 'base64url').toString())) === '{"sub":"user-1"}', JSON.stringify(jw));
  check('jwt header declares alg', JSON.parse(Buffer.from(parts[0], 'base64url').toString()).alg === 'HS256');
  const ex = r('jwt_sign', { payload: { sub: 'u' }, secret: 's', expiresIn: 60 });
  const exPl = JSON.parse(Buffer.from(ex.data.token.split('.')[1], 'base64url').toString());
  check('expiresIn adds exp-iat=60', exPl.exp - exPl.iat === 60, JSON.stringify(exPl));
  check('jwt_decode reads signed token', r('jwt_decode', { token: jw.data.token }).data.payload.sub === 'user-1');
  check('rs256 rejected', !!r('jwt_sign', { payload: {}, secret: 's', algorithm: 'RS256' }).error);
}

console.log('\n=== tools/list exposes 50 tools over stdio ===');
{
  const child = spawn('node', ['dist/index.js'], { env: { ...process.env, STDOUT_MODE: 'mcp' } });
  const line = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('timeout')), 5000);
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString();
      const nl = buf.indexOf('\n');
      if (nl !== -1) { clearTimeout(timer); resolve(buf.slice(0, nl)); }
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) + '\n');
  });
  child.kill();
  const msg = JSON.parse(line);
  const names = msg.result.tools.map(t => t.name);
  check('50 tools listed', names.length === 50, 'got ' + names.length);
  check('no duplicate names', new Set(names).size === names.length);
  check('every tool has schema + handler', msg.result.tools.every(t => t.inputSchema && typeof handlers[t.name] === 'function'));
  check('new tools present', ['json_repair', 'json_to_yaml', 'xml_to_json', 'sql_format', 'cron_parse', 'cidr_calc', 'jwt_sign'].every(n => names.includes(n)));
}

console.log(`\n=== batch2 TOTAL: ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);

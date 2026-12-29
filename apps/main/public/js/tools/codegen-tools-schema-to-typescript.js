(function () {
  const $ = id => document.getElementById(id);

  const SAMPLE = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "User",
  "type": "object",
  "properties": {
    "id": { "type": "integer" },
    "name": { "type": "string" },
    "email": { "type": "string", "format": "email" },
    "age": { "type": "integer", "minimum": 0 },
    "isActive": { "type": "boolean", "default": true },
    "tags": { "type": "array", "items": { "type": "string" } },
    "role": { "enum": ["admin", "editor", "viewer"] },
    "score": { "anyOf": [{ "type": "number" }, { "type": "null" }] },
    "address": { "$ref": "#/$defs/Address" },
    "contacts": { "type": "array", "items": { "$ref": "#/$defs/Contact" } },
    "metadata": { "type": "object", "additionalProperties": { "type": "string" } }
  },
  "required": ["id", "name", "email", "role"],
  "$defs": {
    "Address": {
      "type": "object",
      "properties": {
        "street": { "type": "string" },
        "city": { "type": "string" },
        "zip": { "type": "string", "x-nullable": true }
      },
      "required": ["street", "city"]
    },
    "Contact": {
      "type": "object",
      "properties": {
        "type": { "enum": ["email", "phone"] },
        "value": { "type": "string" }
      },
      "required": ["type", "value"]
    }
  }
}`;

  function capitalize(s) {
    return s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : 'Schema';
  }

  function generate(schemaStr, opts) {
    const schema = JSON.parse(schemaStr);
    if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) {
      throw new Error('The schema must be a JSON object.');
    }

    const interfaces = [];   // { name, lines }
    const aliases = [];      // { name, type }
    const usedNames = new Set();
    const interfaceCache = new Map();  // schema obj -> interface name
    const aliasCache = new Map();      // ref string -> alias name
    const IND = '  ';

    function unique(name) {
      let base = String(name).replace(/[^A-Za-z0-9_$]/g, '');
      if (!base) base = 'Schema';
      if (/^[0-9]/.test(base)) base = 'S' + base;
      base = base.charAt(0).toUpperCase() + base.slice(1);
      let out = base, n = 2;
      while (usedNames.has(out)) out = base + n++;
      usedNames.add(out);
      return out;
    }

    function resolveRef(ref) {
      if (typeof ref !== 'string' || !ref.startsWith('#/')) return null;
      let node = schema;
      for (const part of ref.slice(2).split('/')) {
        let key = part;
        try { key = decodeURIComponent(part); } catch (e) {}
        if (node && typeof node === 'object') node = node[key];
        else return null;
      }
      return (node && typeof node === 'object') ? node : null;
    }

    function looksObject(s) {
      return !!s && typeof s === 'object' &&
        (s.type === 'object' || s.properties || s.additionalProperties !== undefined);
    }

    function buildObject(s, name) {
      if (interfaceCache.has(s)) return interfaceCache.get(s);
      const n = unique(name);
      interfaceCache.set(s, n);
      const lines = [];
      const required = new Set(Array.isArray(s.required) ? s.required : []);
      const props = s.properties || {};
      for (const key of Object.keys(props)) {
        const ps = props[key];
        const propName = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
        const opt = opts.strict ? (required.has(key) ? '' : '?') : '?';
        const t = typeOf(ps, n + capitalize(key), 0);
        lines.push(IND + propName + opt + ': ' + t + ';');
      }
      if (s.additionalProperties && typeof s.additionalProperties === 'object') {
        const t = typeOf(s.additionalProperties, n + 'AdditionalProperty', 0);
        lines.push(IND + '[key: string]: ' + t + ';');
      }
      interfaces.push({ name: n, lines });
      return n;
    }

    function enumType(values) {
      const parts = values.map(v => {
        if (v === null) return 'null';
        const t = typeof v;
        if (t === 'string') return JSON.stringify(v);
        if (t === 'number' || t === 'boolean') return String(v);
        return 'unknown';
      });
      return parts.length ? parts.join(' | ') : 'any';
    }

    function addNullable(s, base) {
      const nullable = s.nullable === true || (Array.isArray(s.type) && s.type.indexOf('null') !== -1);
      return nullable && base !== 'any' && base !== 'never' && base !== 'null' ? base + ' | null' : base;
    }

    function typeOf(s, fallbackName, depth) {
      if (depth > 60) return 'any';
      if (s === true) return 'any';
      if (s === false) return 'never';
      if (typeof s !== 'object' || s === null) return 'any';

      if (s.$ref) {
        const target = resolveRef(s.$ref);
        const seg = String(s.$ref).split('/').pop();
        const baseName = opts.prefix + capitalize(seg.replace(/[^A-Za-z0-9_$]/g, ''));
        let name;
        if (target && looksObject(target) && !target.$ref) {
          name = buildObject(target, baseName);
        } else if (target && !aliasCache.has(s.$ref)) {
          name = unique(baseName);
          aliasCache.set(s.$ref, name);
          const t = typeOf(target, name, depth + 1);
          if (t !== name) aliases.push({ name, type: t });
        } else if (aliasCache.has(s.$ref)) {
          name = aliasCache.get(s.$ref);
        } else {
          name = unique(baseName);
        }
        return addNullable(s, name);
      }

      let base;
      if (s.enum) {
        base = enumType(s.enum);
      } else if (Array.isArray(s.type)) {
        const types = s.type.filter(t => t !== 'null');
        base = types.length
          ? types.map(t => typeOf(Object.assign({}, s, { type: t }), fallbackName + capitalize(t), depth + 1)).join(' | ')
          : 'any';
      } else if (s.anyOf || s.oneOf) {
        const list = s.anyOf || s.oneOf;
        base = list.map((x, i) => typeOf(x, fallbackName + 'Option' + i, depth + 1)).join(' | ') || 'any';
      } else {
        const t = s.type || 'any';
        if (t === 'string') base = 'string';
        else if (t === 'number' || t === 'integer') base = 'number';
        else if (t === 'boolean') base = 'boolean';
        else if (t === 'null') base = 'null';
        else if (t === 'array') {
          if (Array.isArray(s.items)) {
            base = '[' + s.items.map((x, i) => typeOf(x, fallbackName + 'Item' + i, depth + 1)).join(', ') + ']';
          } else if (s.items && typeof s.items === 'object') {
            const it = typeOf(s.items, fallbackName + 'Item', depth + 1);
            base = it === 'any' ? 'any[]' : it + '[]';
          } else {
            base = 'any[]';
          }
        } else if (t === 'object') {
          base = buildObject(s, fallbackName);
        } else {
          base = 'any';
        }
      }
      return addNullable(s, base);
    }

    const rootName = opts.prefix + (schema.title ? capitalize(String(schema.title)) : 'Root');
    if (looksObject(schema) && !schema.$ref) {
      typeOf(schema, rootName, 0);
    } else {
      const n = unique(rootName);
      aliases.push({ name: n, type: typeOf(schema, n, 0) });
    }

    const out = [];
    for (const itf of interfaces) {
      const head = (opts.export ? 'export ' : '') + 'interface ' + itf.name + ' {';
      if (itf.lines.length) {
        out.push(head, ...itf.lines, '}');
      } else {
        out.push(head + ' }');
      }
      out.push('');
    }
    for (const al of aliases) {
      out.push((opts.export ? 'export ' : '') + 'type ' + al.name + ' = ' + al.type + ';');
      out.push('');
    }
    const text = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return { text, interfaces: interfaces.length, aliases: aliases.length };
  }

  $('gen').addEventListener('click', () => {
    const raw = $('input').value.trim();
    $('err-section').style.display = 'none';
    if (!raw) { showToast('Paste a JSON Schema first.'); return; }
    try {
      const opts = {
        strict: $('strict').checked,
        export: $('export').checked,
        prefix: $('prefix').value.trim() || '',
      };
      const res = generate(raw, opts);
      $('output').textContent = res.text;
      $('meta').textContent = res.interfaces + ' interface' + (res.interfaces === 1 ? '' : 's') +
        (res.aliases ? ' · ' + res.aliases + ' type alias' + (res.aliases === 1 ? '' : 'es') : '');
      $('out-section').style.display = 'block';
    } catch (e) {
      $('err-out').textContent = e.message;
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
    }
  });

  $('sample').addEventListener('click', () => { $('input').value = SAMPLE; });

  $('clear').addEventListener('click', () => {
    $('input').value = '';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });

  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('output').textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(() => { $('copy').textContent = 'Copy'; }, 1200);
    } catch {}
  });
})();

(function () {
  const $ = (id) => document.getElementById(id);
  const MAX_DEPTH = 6;

  const FORMATS = {
    'email': 'alice@example.com',
    'date-time': '2026-09-09T08:30:00Z',
    'date': '2026-09-09',
    'time': '08:30:00',
    'duration': 'P3D',
    'uri': 'https://example.com/resource',
    'url': 'https://example.com/resource',
    'uuid': '8f1d3c2a-5b47-4e6c-9a1d-2e3f4a5b6c7d',
    'hostname': 'api.example.com',
    'ipv4': '192.168.1.10',
    'ipv6': '2001:db8::8a2e:370:7334',
    'password': 'S3cure-Passw0rd!',
    'binary': 'U3RyaW5n',
    'byte': 'U3RyaW5n',
  };

  function pickString(s) {
    if (s.format && FORMATS[s.format]) return FORMATS[s.format];
    if (s.pattern) {
      // produce a simple string that satisfies common patterns
      if (s.pattern.startsWith('^') && s.pattern.endsWith('$')) {
        const inner = s.pattern.slice(1, -1);
        const m = /^\[a-zA-Z0-9_-\]\+$/.test(inner) ? 'abc123' :
                 /^\[0-9\]\+$/.test(inner) ? '123456' :
                 /^\\d\+$/.test(inner) ? '123456' : 'value123';
        return m;
      }
      return 'value123';
    }
    let s2 = 'sample string';
    const min = s.minLength || 0;
    const max = s.maxLength || 40;
    if (min > s2.length) s2 = s2.repeat(Math.ceil(min / s2.length)).slice(0, Math.max(min, 1));
    if (s2.length > max) s2 = s2.slice(0, max);
    return s2;
  }

  function pickNumber(s) {
    let min = (typeof s.minimum === 'number') ? s.minimum : (typeof s.exclusiveMinimum === 'number' ? s.exclusiveMinimum + 1 : 0);
    let max = (typeof s.maximum === 'number') ? s.maximum : (typeof s.exclusiveMaximum === 'number' ? s.exclusiveMaximum - 1 : min + 100);
    if (s.multipleOf) {
      const base = Math.max(min, s.multipleOf);
      const v = base;
      return s.type === 'integer' || Number.isInteger(s.multipleOf) ? Math.round(v) : v;
    }
    if (min > max) [min, max] = [max, min];
    if (s.type === 'integer') return Math.floor(min) + 1;
    return Math.round((min + 1 + Math.random() * Math.max(0, max - min - 1)) * 100) / 100;
  }

  function generate(schema, depth) {
    if (depth > MAX_DEPTH) return null;

    if (schema.const !== undefined) return schema.const;
    if (schema.enum && schema.enum.length) return schema.enum[0];
    if (schema.example !== undefined) return schema.example;
    if (schema.default !== undefined) return schema.default;

    if (schema.oneOf && schema.oneOf.length) return generate(schema.oneOf[0], depth + 1);
    if (schema.anyOf && schema.anyOf.length) return generate(schema.anyOf[0], depth + 1);
    if (schema.allOf && schema.allOf.length) {
      const merged = {};
      for (const sub of schema.allOf) Object.assign(merged, sub);
      return generate(merged, depth + 1);
    }

    let types = schema.type ? (Array.isArray(schema.type) ? schema.type : [schema.type]) : [];
    if (types.includes('null')) types = types.filter((t) => t !== 'null');

    if (types.length === 0) {
      if (schema.properties || schema.additionalProperties !== undefined) types = ['object'];
      else if (schema.items) types = ['array'];
      else types = ['string'];
    }

    const t = types[0];
    switch (t) {
      case 'string': return pickString(schema);
      case 'number':
      case 'integer': return pickNumber({ ...schema, type: t });
      case 'boolean': return true;
      case 'null': return null;
      case 'array': {
        if (!schema.items) return [];
        const min = schema.minItems || 1;
        const max = Math.min(schema.maxItems || 3, min + 2);
        const n = Math.max(1, min);
        const out = [];
        for (let i = 0; i < n && i < max; i++) out.push(generate(schema.items, depth + 1));
        return out;
      }
      case 'object': {
        const out = {};
        if (schema.properties) {
          for (const [k, sub] of Object.entries(schema.properties)) {
            out[k] = generate(sub, depth + 1);
          }
        }
        if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
          out['extra'] = generate(schema.additionalProperties, depth + 1);
        }
        return out;
      }
      default: return null;
    }
  }

  const input = $('input');
  const outputSection = $('output-section');
  const errorSection = $('error-section');
  const output = $('output');
  const errorOut = $('error-out');

  $('generate').addEventListener('click', function () {
    const raw = input.value.trim();
    if (!raw) { showToast('Please paste a JSON Schema first.'); return; }
    try {
      const schema = JSON.parse(raw);
      const sample = generate(schema, 0);
      output.textContent = JSON.stringify(sample, null, 2);
      outputSection.style.display = 'block';
      errorSection.style.display = 'none';
    } catch (e) {
      errorOut.textContent = e.message;
      errorSection.style.display = 'block';
      outputSection.style.display = 'none';
    }
  });

  $('sample').addEventListener('click', function () {
    input.value = JSON.stringify({
      type: 'object',
      required: ['id', 'name', 'email', 'created_at', 'roles'],
      properties: {
        id: { type: 'integer', minimum: 1 },
        name: { type: 'string', minLength: 3, maxLength: 50 },
        email: { type: 'string', format: 'email' },
        active: { type: 'boolean' },
        score: { type: 'number', minimum: 0, maximum: 100 },
        created_at: { type: 'string', format: 'date-time' },
        roles: { type: 'array', items: { type: 'string', enum: ['admin', 'editor', 'viewer'] }, minItems: 1, maxItems: 3 },
        address: {
          type: 'object',
          properties: {
            city: { type: 'string' },
            zip: { type: 'string', pattern: '^[0-9]{5}$' },
          },
          required: ['city'],
        },
      },
    }, null, 2);
  });

  $('clear').addEventListener('click', function () {
    input.value = '';
    outputSection.style.display = 'none';
    errorSection.style.display = 'none';
  });

  $('copy').addEventListener('click', async function () {
    try {
      await navigator.clipboard.writeText(output.textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(() => $('copy').textContent = 'Copy', 1200);
    } catch {
      $('copy').textContent = 'Failed';
      setTimeout(() => $('copy').textContent = 'Copy', 1200);
    }
  });
})();

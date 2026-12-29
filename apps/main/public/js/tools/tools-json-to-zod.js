(function () {
  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // Returns a schema expression for `value`. Any `const XSchema = ...` it needs
  // is appended to `decls`, children before parents, so every identifier the
  // output references is also declared above it.
  function jsonToZod(root, rootName) {
    rootName = rootName || 'Root';
    const decls = [];
    const used = new Set();

    function isPlainObject(v) {
      return v !== null && typeof v === 'object' && !Array.isArray(v);
    }

    function ensureUnique(base) {
      let candidate = base, i = 2;
      while (used.has(candidate)) candidate = base + (i++);
      used.add(candidate);
      return candidate;
    }

    function unique(base) {
      let n = String(base == null ? '' : base).replace(/[^A-Za-z0-9_$]/g, '');
      if (!n || !/^[A-Za-z_$]/.test(n)) n = 'Item' + n;
      n = n.charAt(0).toUpperCase() + n.slice(1);
      if (!/Schema$/.test(n)) n += 'Schema';
      return ensureUnique(n);
    }

    function mergeObjects(objs) {
      const merged = {};
      for (const item of objs) {
        for (const [k, v] of Object.entries(item)) {
          if (!(k in merged)) merged[k] = v;
        }
      }
      return merged;
    }

    function stringSchema(value) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'z.string().date()';
      if (/^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}/.test(value)) return 'z.string().datetime({ offset: true })';
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'z.string().email()';
      if (/^https?:\/\//.test(value)) return 'z.string().url()';
      return 'z.string()';
    }

    function schemaExpr(value, name) {
      if (value === null) return 'z.null()';
      if (typeof value === 'boolean') return 'z.boolean()';
      if (typeof value === 'number') return Number.isInteger(value) ? 'z.number().int()' : 'z.number()';
      if (typeof value === 'string') return stringSchema(value);
      if (Array.isArray(value)) {
        if (value.length === 0) return 'z.array(z.unknown())';
        const seen = [];
        const objects = [];
        for (const item of value) {
          if (isPlainObject(item)) {
            objects.push(item);
          } else {
            const t = schemaExpr(item, '');
            if (seen.indexOf(t) === -1) seen.push(t);
          }
        }
        if (objects.length > 0) {
          const inner = schemaExpr(mergeObjects(objects), name);
          if (seen.indexOf(inner) === -1) seen.push(inner);
        }
        const joined = seen.length === 1 ? seen[0] : 'z.union([' + seen.join(', ') + '])';
        return 'z.array(' + joined + ')';
      }
      if (isPlainObject(value)) {
        const schemaName = unique(name);
        decls.push('const ' + schemaName + ' = ' + objectSchema(value) + ';');
        return schemaName;
      }
      return 'z.unknown()';
    }

    function objectSchema(obj) {
      const entries = Object.entries(obj);
      if (entries.length === 0) return 'z.record(z.unknown())';
      let s = 'z.object({\n';
      for (const [k, v] of entries) {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        const isNull = v === null;
        const t = isNull ? 'z.null()' : schemaExpr(v, capitalize(k));
        s += '  ' + safeKey + ': ' + t + (isNull ? '.nullable()' : '') + ',\n';
      }
      return s + '})';
    }

    const rootSchema = schemaExpr(root, isPlainObject(root) ? rootName : 'Item');
    let out = decls.join('\n\n');
    if (!isPlainObject(root)) {
      // A scalar or array root has no object of its own; emit a named const so
      // the output is a complete, importable schema.
      out = (out ? out + '\n\n' : '') + 'const ' + unique(rootName) + ' = ' + rootSchema + ';';
    }
    return out;
  }

  const $ = (id) => document.getElementById(id);
  const input = $('input');
  const outputSection = $('output-section');
  const errorSection = $('error-section');
  const output = $('output');
  const errorOut = $('error-out');

  $('convert').addEventListener('click', function () {
    const raw = input.value.trim();
    if (!raw) { showToast('Please paste some JSON first.'); return; }
    try {
      const obj = JSON.parse(raw);
      const schema = jsonToZod(obj, 'Root');
      output.textContent = schema;
      outputSection.style.display = 'block';
      errorSection.style.display = 'none';
      $('strict').textContent = 'Make strict';
    } catch (e) {
      errorOut.textContent = e.message;
      errorSection.style.display = 'block';
      outputSection.style.display = 'none';
    }
  });

  $('sample').addEventListener('click', function () {
    input.value = JSON.stringify({
      id: 1,
      name: "Bob",
      email: "bob@example.com",
      age: null,
      scores: [98, 87, 95],
      address: {
        street: "123 Main St",
        city: "New York",
        zip: 10001
      },
      active: true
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

  let isStrict = false;
  $('strict').addEventListener('click', function () {
    if (!output.textContent || output.textContent === '—') return;
    if (isStrict) {
      output.textContent = output.textContent.replace(/\.strict\(\)/g, '');
      $('strict').textContent = 'Make strict';
    } else {
      output.textContent = output.textContent.replace(/\)\s*;?\s*$/, '.strict());');
      $('strict').textContent = 'Undo strict';
    }
    isStrict = !isStrict;
  });
})();

(function () {
  // Returns a type expression for `value`. Any named interface it needs is
  // appended to `decls`, children before parents, so every name it references
  // is also declared.
  function jsonToTs(root, rootName) {
    rootName = rootName || 'RootObject';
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

    // Interface names come from key names, so collisions are possible
    // (`items` and `Items` both capitalise to `Items`). Suffix instead of
    // emitting two declarations with the same identifier.
    function unique(base) {
      let n = String(base == null ? '' : base).replace(/[^A-Za-z0-9_$]/g, '');
      if (!n || !/^[A-Za-z_$]/.test(n)) n = 'Item' + n;
      return ensureUnique(n.charAt(0).toUpperCase() + n.slice(1));
    }

    function mergeObjects(objs) {
      const result = {};
      for (const obj of objs) {
        for (const [k, v] of Object.entries(obj)) {
          if (!(k in result)) result[k] = v;
        }
      }
      return result;
    }

    function typeExpr(value, name) {
      if (value === null) return 'null';
      if (typeof value === 'boolean') return 'boolean';
      if (typeof value === 'number') return 'number';
      if (typeof value === 'string') return 'string';
      if (Array.isArray(value)) {
        if (value.length === 0) return 'unknown[]';
        const seen = [];
        const objects = [];
        for (const item of value) {
          if (isPlainObject(item)) {
            objects.push(item);
          } else {
            const t = typeExpr(item, '');
            if (seen.indexOf(t) === -1) seen.push(t);
          }
        }
        if (objects.length > 0) {
          const inner = typeExpr(mergeObjects(objects), name);
          if (seen.indexOf(inner) === -1) seen.push(inner);
        }
        const joined = seen.length === 1 ? seen[0] : '(' + seen.join(' | ') + ')';
        return joined + '[]';
      }
      if (isPlainObject(value)) {
        const typeName = unique(name);
        decls.push(objectDecl(value, typeName));
        return typeName;
      }
      return 'unknown';
    }

    function objectDecl(obj, typeName) {
      const entries = Object.entries(obj);
      if (entries.length === 0) return 'type ' + typeName + ' = Record<string, unknown>;';
      let s = 'interface ' + typeName + ' {\n';
      for (const [k, v] of entries) {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        const isOpt = v === null;
        const t = isOpt ? 'null' : typeExpr(v, capitalize(k));
        s += '  ' + safeKey + (isOpt ? '?: ' : ': ') + t + ';\n';
      }
      return s + '}';
    }

    const rootType = typeExpr(root, isPlainObject(root) ? rootName : rootName + 'Item');
    let out = decls.join('\n\n');
    if (!isPlainObject(root)) {
      // A scalar or array root has no interface of its own; emit a named alias
      // so the output is a complete, usable declaration set.
      out = (out ? out + '\n\n' : '') + 'type ' + ensureUnique(rootName) + ' = ' + rootType + ';';
    }
    return out;
  }

  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function makeAllOptional(code) {
    return code.replace(/^(\s*)(\w[\w\d]*)\s*:/gm, '$1$2?:');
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
      const ts = jsonToTs(obj, 'RootObject');
      output.textContent = ts;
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
      id: 42,
      name: "Alice",
      email: "alice@example.com",
      active: true,
      age: null,
      scores: [98, 87, 95],
      address: {
        street: "123 Main St",
        city: "New York",
        zip: 10001
      },
      tags: ["premium", "beta-tester"]
    }, null, 2);
  });

  $('clear').addEventListener('click', function () {
    input.value = '';
    outputSection.style.display = 'none';
    errorSection.style.display = 'none';
  });

  $('copy-ts').addEventListener('click', async function () {
    try {
      await navigator.clipboard.writeText(output.textContent);
      $('copy-ts').textContent = 'Copied!';
      setTimeout(() => $('copy-ts').textContent = 'Copy', 1200);
    } catch {
      $('copy-ts').textContent = 'Failed';
      setTimeout(() => $('copy-ts').textContent = 'Copy', 1200);
    }
  });

  $('toggle-optional').addEventListener('click', function () {
    const original = output.textContent;
    if (original.includes('?:')) {
      output.textContent = original.replace(/^(\s*)(\w[\w\d]*)\?:/gm, '$1$2:');
      $('toggle-optional').textContent = 'Make all optional';
    } else {
      output.textContent = makeAllOptional(original);
      $('toggle-optional').textContent = 'Undo optional';
    }
  });
})();

(function () {
  const $ = id => document.getElementById(id);

  const defs = [];
  const usedNames = new Set();

  // Two keys can pascal-case to the same Go type name (`a` at two depths, or
  // `user_id` and `userId`). Suffix rather than declare the type twice.
  function uniqueName(base) {
    let n = base, i = 2;
    while (usedNames.has(n)) n = base + (i++);
    usedNames.add(n);
    return n;
  }

  function pascal(s) {
    return s.replace(/[^a-zA-Z0-9]+/g, ' ').split(' ')
      .filter(Boolean)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join('');
  }

  function fieldName(key) {
    let n = pascal(key);
    if (!n) n = 'Field';
    // avoid Go builtins that make the field unusable
    return n;
  }

  function goType(v, key, parent) {
    if (v === null) return 'interface{}';
    if (typeof v === 'boolean') return 'bool';
    if (typeof v === 'number') return Number.isInteger(v) ? 'int64' : 'float64';
    if (typeof v === 'string') return 'string';
    if (Array.isArray(v)) {
      if (v.length === 0) return '[]interface{}';
      const merged = {};
      let hasObj = false;
      const scalarTypes = new Set();
      for (const item of v) {
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          hasObj = true;
          for (const [k, val] of Object.entries(item)) {
            if (!(k in merged)) merged[k] = val;
          }
        } else {
          scalarTypes.add(goType(item, key, parent));
        }
      }
      if (hasObj) {
        const t = uniqueName(fieldName(key) + 'Item');
        defs.push([t, merged]);
        const inner = '[]' + t;
        return scalarTypes.size ? '[]interface{}' : inner;
      }
      if (scalarTypes.size === 1) return '[]' + [...scalarTypes][0];
      return '[]interface{}';
    }
    if (typeof v === 'object') {
      const t = uniqueName(fieldName(key));
      defs.push([t, v]);
      return t;
    }
    return 'interface{}';
  }

  function renderDef(name, obj) {
    const lines = [`type ${name} struct {`];
    for (const [k, v] of Object.entries(obj)) {
      lines.push(`\t${fieldName(k)} ${goType(v, k, name)} \`json:"${k}"\``);
    }
    lines.push('}');
    return lines.join('\n');
  }

  function convert(raw) {
    defs.length = 0;
    usedNames.clear();
    const obj = JSON.parse(raw);
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('Top-level value must be a JSON object.');
    }
    defs.push(['Root', obj]);
    usedNames.add('Root');
    const out = [];
    // Nested types are discovered while their parent is being rendered, so the
    // root is rendered first to populate `defs` and placed last in the output.
    // Draining with a `for` that re-reads `defs.length` also picks up types
    // discovered while rendering those nested types.
    const rootDef = renderDef(defs[0][0], defs[0][1]);
    for (let i = 1; i < defs.length; i++) out.push(renderDef(defs[i][0], defs[i][1]));
    out.push(rootDef);
    return out.join('\n\n');
  }

  $('convert').addEventListener('click', () => {
    const raw = $('input').value.trim();
    if (!raw) { showToast('Please paste some JSON first.'); return; }
    try {
      $('output').textContent = convert(raw);
      $('out-section').style.display = 'block';
      $('err-section').style.display = 'none';
    } catch (e) {
      $('err-out').textContent = e.message;
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
    }
  });

  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('output').textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(() => { $('copy').textContent = 'Copy'; }, 1200);
    } catch {}
  });

  $('sample').addEventListener('click', () => {
    $('input').value = JSON.stringify({
      id: 42,
      name: 'Alice',
      email: 'alice@example.com',
      active: true,
      balance: 99.5,
      score: null,
      roles: ['admin', 'editor'],
      address: { street: '123 Main St', city: 'New York', zip: 10001 },
      orders: [
        { id: 9001, total: 12.5, items: ['widget'] },
        { id: 9002, total: 3.0, items: [] }
      ]
    }, null, 2);
  });

  $('clear').addEventListener('click', () => {
    $('input').value = '';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });
})();

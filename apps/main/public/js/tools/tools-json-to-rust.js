(function () {
  const $ = (id) => document.getElementById(id);
  function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function snake(s) {
    return String(s)
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
  }
  function sanitize(raw, prefix) {
    let n = String(raw == null ? '' : raw).replace(/[^A-Za-z0-9_]/g, '_').replace(/^_+/, '');
    if (!n) n = prefix;
    return n;
  }

  function buildRust(root) {
    const decls = [];
    const used = new Set();
    let usesValue = false;
    let usesSerde = false;

    function unique(base) {
      let n = sanitize(base, 'Item');
      n = n.charAt(0).toUpperCase() + n.slice(1);
      let c = n, i = 2; while (used.has(c)) c = n + (i++); used.add(c); return c;
    }
    function mergeObjects(objs) {
      const r = {}; for (const o of objs) for (const [k, v] of Object.entries(o)) if (!(k in r)) r[k] = v; return r;
    }
    function elementType(arr, name) {
      const objs = []; const prims = new Set();
      for (const it of arr) {
        if (isPlainObject(it)) objs.push(it);
        else if (it !== null) { const t = scalar(it); if (t) prims.add(t); }
      }
      if (objs.length && prims.size === 0) return typeExpr(mergeObjects(objs), name);
      if (!objs.length && prims.size) return prims.size === 1 ? [...prims][0] : 'Value';
      usesValue = true; return 'Value';
    }
    function scalar(v) {
      if (v === null) return null;
      if (typeof v === 'boolean') return 'bool';
      if (typeof v === 'number') return Number.isInteger(v) ? 'i64' : 'f64';
      if (typeof v === 'string') return 'String';
      return null;
    }
    function typeExpr(value, name) {
      if (value === null) { usesValue = true; return 'Value'; }
      if (typeof value === 'boolean') return 'bool';
      if (typeof value === 'number') return Number.isInteger(value) ? 'i64' : 'f64';
      if (typeof value === 'string') return 'String';
      if (Array.isArray(value)) {
        if (value.length === 0) { usesValue = true; return 'Vec<Value>'; }
        return 'Vec<' + elementType(value, name) + '>';
      }
      if (isPlainObject(value)) {
        const tn = unique(name); decls.push(structDecl(value, tn)); return tn;
      }
      usesValue = true; return 'Value';
    }
    function structDecl(obj, tn) {
      const entries = Object.entries(obj);
      if (entries.length === 0) return '#[derive(Debug, Clone, Serialize, Deserialize)]\nstruct ' + tn + ' {}';
      const lines = entries.map(function ([k, v]) {
        const fname = snake(k) || sanitize(k, 'field');
        const t = v === null ? 'Value' : typeExpr(v, capitalize(k));
        if (v === null) usesValue = true;
        const rename = fname === k ? '' : '  #[serde(rename = "' + k + '")]\n';
        return rename + '  pub ' + fname + ': ' + t + ',';
      });
      return '#[derive(Debug, Clone, Serialize, Deserialize)]\nstruct ' + tn + ' {\n' + lines.join('\n') + '\n}';
    }
    function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

    let header = '';
    const rootType = typeExpr(root, isPlainObject(root) ? 'Root' : 'Root');
    let out = decls.join('\n\n');
    if (!isPlainObject(root)) {
      const rn = unique('Root');
      const body = Array.isArray(root)
        ? '  pub items: Vec<' + (root.length ? elementType(root, 'Item') : 'Value') + '>,'
        : '  pub value: ' + (scalar(root) || 'Value') + ',';
      out = (out ? out + '\n\n' : '') + '#[derive(Debug, Clone, Serialize, Deserialize)]\nstruct ' + rn + ' {\n' + body + '\n}';
    }
    usesSerde = true;
    if (usesSerde) header += 'use serde::{Serialize, Deserialize};\n';
    if (usesValue) header += 'use serde_json::Value;\n';
    return header + '\n' + out;
  }

  const input = $('input');
  const outputSection = $('output-section');
  const errorSection = $('error-section');
  const output = $('output');
  const errorOut = $('error-out');

  $('convert').addEventListener('click', function () {
    const raw = input.value.trim();
    if (!raw) { showToast('Paste some JSON first.'); return; }
    try {
      const obj = JSON.parse(raw);
      output.textContent = buildRust(obj);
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
      user_name: "Alice",
      active: true,
      score: 91.5,
      items: [{ sku: "x-1", qty: 3 }, { sku: "x-2", qty: 1 }]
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

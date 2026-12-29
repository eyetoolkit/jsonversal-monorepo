(function () {
  const $ = (id) => document.getElementById(id);
  function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function sanitize(raw, prefix) {
    let n = String(raw == null ? '' : raw).replace(/[^A-Za-z0-9_]/g, '_').replace(/^_+/, '');
    if (!n) n = prefix; return n;
  }
  function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function buildKotlin(root) {
    const decls = [];
    const used = new Set();

    function unique(base) {
      let n = sanitize(base, 'Item'); n = n.charAt(0).toUpperCase() + n.slice(1);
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
      if (!objs.length && prims.size) return prims.size === 1 ? [...prims][0] : 'Any';
      return 'Any';
    }
    function scalar(v) {
      if (v === null) return null;
      if (typeof v === 'boolean') return 'Boolean';
      if (typeof v === 'number') return Number.isInteger(v) ? (Math.abs(v) > 2147483647 ? 'Long' : 'Int') : 'Double';
      if (typeof v === 'string') return 'String';
      return null;
    }
    function typeExpr(value, name) {
      if (value === null) return 'Any?';
      if (typeof value === 'boolean') return 'Boolean';
      if (typeof value === 'number') return Number.isInteger(value) ? (Math.abs(value) > 2147483647 ? 'Long' : 'Int') : 'Double';
      if (typeof value === 'string') return 'String';
      if (Array.isArray(value)) {
        if (value.length === 0) return 'List<Any>';
        return 'List<' + elementType(value, name) + '>';
      }
      if (isPlainObject(value)) { const tn = unique(name); decls.push(classDecl(value, tn)); return tn; }
      return 'Any';
    }
    function classDecl(obj, tn) {
      const entries = Object.entries(obj);
      if (entries.length === 0) return 'data class ' + tn + '()';
      const lines = entries.map(function ([k, v]) {
        const safe = sanitize(k, 'field');
        const t = v === null ? 'Any?' : typeExpr(v, capitalize(k));
        return '  val ' + safe + ': ' + t + ',';
      });
      return 'data class ' + tn + '(\n' + lines.join('\n') + '\n)';
    }

    const rootType = typeExpr(root, isPlainObject(root) ? 'Root' : 'Root');
    let out = decls.join('\n\n');
    if (!isPlainObject(root)) {
      const rn = unique('Root');
      const body = Array.isArray(root)
        ? '  val items: List<' + (root.length ? elementType(root, 'Item') : 'Any') + '>,'
        : '  val value: ' + (scalar(root) || 'Any') + ',';
      out = (out ? out + '\n\n' : '') + 'data class ' + rn + '(\n' + body + '\n)';
    }
    return out;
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
      output.textContent = buildKotlin(obj);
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
      active: true,
      score: 91.5,
      tags: ["premium", "beta"],
      address: { city: "New York", zip: 10001 }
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

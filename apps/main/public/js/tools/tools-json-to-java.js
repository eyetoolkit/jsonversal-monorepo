(function () {
  const $ = (id) => document.getElementById(id);

  function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function sanitizeName(raw, fallbackPrefix) {
    let n = String(raw == null ? '' : raw).replace(/[^A-Za-z0-9_$]/g, '');
    if (!n || !/^[A-Za-z_$]/.test(n)) n = fallbackPrefix + n;
    return n;
  }

  function buildJava(root) {
    const decls = [];
    const used = new Set();
    let usesList = false;

    function uniqueClassName(base) {
      let n = sanitizeName(base, 'Item');
      n = n.charAt(0).toUpperCase() + n.slice(1);
      let cand = n, i = 2;
      while (used.has(cand)) cand = n + (i++);
      used.add(cand);
      return cand;
    }

    function mergeObjects(objs) {
      const r = {};
      for (const o of objs) for (const [k, v] of Object.entries(o)) if (!(k in r)) r[k] = v;
      return r;
    }

    function elementType(arr, name) {
      const objs = [];
      const prims = new Set();
      for (const it of arr) {
        if (isPlainObject(it)) objs.push(it);
        else if (it !== null) { const t = scalarType(it); if (t) prims.add(t); }
      }
      if (objs.length && prims.size === 0) return typeExpr(mergeObjects(objs), name);
      if (!objs.length && prims.size) return prims.size === 1 ? [...prims][0] : 'Object';
      return 'Object';
    }

    function scalarType(v) {
      if (v === null) return null;
      if (typeof v === 'boolean') return 'boolean';
      if (typeof v === 'number') {
        if (Number.isInteger(v)) return Math.abs(v) > 2147483647 ? 'long' : 'int';
        return 'double';
      }
      if (typeof v === 'string') return 'String';
      return null;
    }

    function typeExpr(value, name) {
      if (value === null) return 'Object';
      if (typeof value === 'boolean') return 'boolean';
      if (typeof value === 'number') {
        if (Number.isInteger(value)) return Math.abs(value) > 2147483647 ? 'long' : 'int';
        return 'double';
      }
      if (typeof value === 'string') return 'String';
      if (Array.isArray(value)) {
        usesList = true;
        if (value.length === 0) return 'List<Object>';
        const inner = elementType(value, name);
        return 'List<' + inner + '>';
      }
      if (isPlainObject(value)) {
        const tn = uniqueClassName(name);
        decls.push(objectDecl(value, tn));
        return tn;
      }
      return 'Object';
    }

    function ctorParams(obj) {
      const lines = [];
      for (const [k, v] of Object.entries(obj)) {
        const safe = sanitizeName(k, 'field');
        const t = v === null ? 'Object' : typeExpr(v, capitalize(k));
        lines.push('  ' + t + ' ' + safe);
      }
      return lines;
    }

    function objectDecl(obj, tn) {
      const entries = Object.entries(obj);
      if (entries.length === 0) return 'public record ' + tn + '() {}';
      if (style === 'class') {
        const fields = [];
        const getters = [];
        const setters = [];
        for (const [k, v] of entries) {
          const safe = sanitizeName(k, 'field');
          const t = v === null ? 'Object' : typeExpr(v, capitalize(k));
          fields.push('  private ' + t + ' ' + safe + ';');
          const cap = safe.charAt(0).toUpperCase() + safe.slice(1);
          getters.push('  public ' + t + ' get' + cap + '() { return ' + safe + '; }');
          setters.push('  public void set' + cap + '(' + t + ' ' + safe + ') { this.' + safe + ' = ' + safe + '; }');
        }
        return 'public class ' + tn + ' {\n' + fields.join('\n') + '\n\n' + getters.join('\n') + '\n\n' + setters.join('\n') + '\n}';
      }
      return 'public record ' + tn + '(\n' + ctorParams(obj).join(',\n') + '\n) {}';
    }

    let style = 'record';
    const rootType = typeExpr(root, isPlainObject(root) ? 'Root' : 'Root');
    let out = decls.join('\n\n');
    if (!isPlainObject(root)) {
      const rootName = uniqueClassName('Root');
      const single = Array.isArray(root)
        ? 'List<' + (root.length ? elementType(root, 'Item') : 'Object') + '> items'
        : scalarType(root) + ' value';
      const decl = style === 'class'
        ? 'public class ' + rootName + ' {\n  private ' + single.split(' ')[0] + ' ' + single.split(' ')[1] + ';\n}'
        : 'public record ' + rootName + '(' + single + ') {}';
      out = (out ? out + '\n\n' : '') + decl;
    }
    if (usesList) out = 'import java.util.List;\n\n' + out;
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
      const java = buildJava(obj);
      output.textContent = java;
      outputSection.style.display = 'block';
      errorSection.style.display = 'none';
    } catch (e) {
      errorOut.textContent = e.message;
      errorSection.style.display = 'block';
      outputSection.style.display = 'none';
    }
  });

  $('style').addEventListener('change', function () {
    if (input.value.trim()) $('convert').click();
  });

  $('sample').addEventListener('click', function () {
    input.value = JSON.stringify({
      id: 42,
      name: "Alice",
      active: true,
      score: 91.5,
      tags: ["premium", "beta"],
      address: { city: "New York", zip: 10001, primary: true }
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

(function () {
  const $ = (id) => document.getElementById(id);

  // YAML 1.1/1.2 core schema resolves scientific notation only when the
  // mantissa carries a decimal point: `5e-324` parses back as a *string*,
  // silently changing the value's type on a round trip.
  const scientific = (n) => {
    if (!Number.isFinite(n)) return 'null';
    const t = String(n);
    if (/e/i.test(t) && t.split(/e/i)[0].indexOf('.') === -1) return t.replace(/e/i, '.0e');
    return t;
  };

  // A leading `- ` makes the parser expect a sequence entry, so "- not a list"
  // unquoted is invalid YAML. Other indicators are already covered below.
  const YAML_INDICATOR = /^[-?:,[\]{}#&*!|>'"%@`]/;

  function scalar(v) {
    if (v === null) return 'null';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'number') return scientific(v);
    const s = String(v);
    if (s === '') return '""';
    if (YAML_INDICATOR.test(s) || /^[+-]?[\d.]/.test(s) || /^(true|false|null|yes|no|~)$/i.test(s) ||
        /[:#\[\]{}&*?|<>=!%@`"',]/.test(s) || s.indexOf('\n') >= 0 || s !== s.trim()) {
      return JSON.stringify(s);
    }
    return s;
  }
  function quoteKey(k) { return /^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k); }

  function toYaml(val, indent) {
    const pad = '  '.repeat(indent);
    if (Array.isArray(val)) {
      if (val.length === 0) return pad + '[]';
      const dashPad = '  '.repeat(indent);
      const childPadLen = (indent + 1) * 2;
      return val.map(function (item) {
        if (item !== null && typeof item === 'object') {
          const sub = toYaml(item, indent + 1);
          const lines = sub.split('\n');
          const first = dashPad + '- ' + lines[0].slice(childPadLen);
          return lines.length > 1 ? first + '\n' + lines.slice(1).join('\n') : first;
        }
        return dashPad + '- ' + (item === null ? 'null' : scalar(item));
      }).join('\n');
    }
    if (val !== null && typeof val === 'object') {
      const keys = Object.keys(val);
      if (keys.length === 0) return pad + '{}';
      return keys.map(function (k) {
        const v = val[k];
        if (v !== null && typeof v === 'object') {
          if (Array.isArray(v) && v.length === 0) return pad + quoteKey(k) + ': []';
          if (!Array.isArray(v) && Object.keys(v).length === 0) return pad + quoteKey(k) + ': {}';
          const sub = toYaml(v, indent + 1);
          return pad + quoteKey(k) + ':\n' + sub;
        }
        return pad + quoteKey(k) + ': ' + (v === null ? 'null' : scalar(v));
      }).join('\n');
    }
    return pad + (val === null ? 'null' : scalar(val));
  }

  function convert() {
    const raw = $('input').value.trim();
    const errS = $('error-section'), outS = $('output-section');
    errS.style.display = 'none'; outS.style.display = 'none';
    if (!raw) { showToast('Paste some JSON first.'); return; }
    try {
      const obj = JSON.parse(raw);
      $('output').textContent = toYaml(obj, 0);
      outS.style.display = 'block';
    } catch (e) {
      $('error-out').textContent = e.message;
      errS.style.display = 'block';
    }
  }

  $('convert').addEventListener('click', convert);
  $('sample').addEventListener('click', function () {
    $('input').value = JSON.stringify({
      name: 'Ada Lovelace', age: 36, active: true, score: 91.5,
      tags: ['math', 'cs'], address: { city: 'London', zip: 'EC1', primary: false }
    }, null, 2);
  });
  $('clear').addEventListener('click', function () {
    $('input').value = ''; outS.style.display = 'none'; errS.style.display = 'none';
  });
  $('copy').addEventListener('click', async function () {
    try { await navigator.clipboard.writeText($('output').textContent); $('copy').textContent = 'Copied!'; setTimeout(() => $('copy').textContent = 'Copy', 1200); }
    catch { $('copy').textContent = 'Failed'; setTimeout(() => $('copy').textContent = 'Copy', 1200); }
  });
})();

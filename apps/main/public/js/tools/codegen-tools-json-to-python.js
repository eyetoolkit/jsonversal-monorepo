(function(){
  const $ = id => document.getElementById(id);

  const PY_KEYWORDS = new Set(['False','None','True','and','as','assert','async','await','break','class','continue','def','del','elif','else','except','finally','for','from','global','if','import','in','is','lambda','nonlocal','not','or','pass','raise','return','try','while','with','yield','match','case']);

  function pyStr(s) {
    return "'" + s
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t')
      .replace(/\u0008/g, '\\b')
      .replace(/\f/g, '\\f')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029') + "'";
  }

  function pyKey(k) {
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) && !PY_KEYWORDS.has(k) ? k : pyStr(k);
  }

  function py(v, indent) {
    const pad = ' '.repeat(indent);
    const padIn = ' '.repeat(indent + 4);
    if (v === null) return 'None';
    if (typeof v === 'boolean') return v ? 'True' : 'False';
    if (typeof v === 'number') return String(v);
    if (typeof v === 'string') return pyStr(v);
    if (Array.isArray(v)) {
      if (v.length === 0) return '[]';
      const items = v.map(x => padIn + py(x, indent + 4));
      return '[\n' + items.join(',\n') + '\n' + pad + ']';
    }
    if (typeof v === 'object') {
      const keys = Object.keys(v);
      if (keys.length === 0) return '{}';
      const items = keys.map(k => padIn + pyKey(k) + ': ' + py(v[k], indent + 4));
      return '{\n' + items.join(',\n') + '\n' + pad + '}';
    }
    return 'None';
  }

  function showError(msg) {
    const e = $('error');
    e.textContent = msg;
    e.style.display = 'block';
    $('result').style.display = 'none';
  }

  $('gen').addEventListener('click', () => {
    $('error').style.display = 'none';
    const raw = $('input').value.trim();
    if (!raw) { showError('Please paste some JSON first.'); return; }
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch (err) { showError('Invalid JSON: ' + err.message); return; }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      showError('Please provide a JSON object at the top level, e.g. {"name": "Alice"}.');
      return;
    }
    const code = '# Python dict literal generated from JSON by codegen.jsonversal.com\n' + py(parsed, 0) + '\n';
    $('out').textContent = code;
    $('result').style.display = 'block';
  });

  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('out').textContent); $('copy').textContent = 'Copied!'; setTimeout(() => $('copy').textContent = 'Copy', 1200); } catch {}
  });

  $('input').addEventListener('input', () => { $('error').style.display = 'none'; });
})();

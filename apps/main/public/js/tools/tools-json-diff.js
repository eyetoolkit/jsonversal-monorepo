(function () {
  const $ = (id) => document.getElementById(id);

  function fmt(v) {
    if (v === undefined) return '∅';
    if (typeof v === 'string') {
      if (v.length > 60) return JSON.stringify(v.slice(0, 60)) + '…';
      return JSON.stringify(v);
    }
    if (typeof v === 'object' && v !== null) {
      const s = JSON.stringify(v);
      return s.length > 80 ? s.slice(0, 80) + '…' : s;
    }
    return String(v);
  }

  function diff(a, b, path, out) {
    const pa = path || '$';
    if (a === b) return;
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' ||
        Array.isArray(a) !== Array.isArray(b)) {
      out.push({ type: 'changed', path: pa, from: a, to: b });
      return;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      const n = Math.max(a.length, b.length);
      for (let i = 0; i < n; i++) {
        const p = pa + '[' + i + ']';
        if (i >= a.length) out.push({ type: 'added', path: p, to: b[i] });
        else if (i >= b.length) out.push({ type: 'removed', path: p, from: a[i] });
        else diff(a[i], b[i], p, out);
      }
      return;
    }
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const p = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? pa + '.' + k : pa + '[' + JSON.stringify(k) + ']';
      if (!(k in b)) out.push({ type: 'removed', path: p, from: a[k] });
      else if (!(k in a)) out.push({ type: 'added', path: p, to: b[k] });
      else diff(a[k], b[k], p, out);
    }
  }

  const resultSection = $('result-section');
  const errorSection = $('error-section');
  const result = $('result');
  const errorOut = $('error-out');

  $('compare').addEventListener('click', function () {
    const ra = $('a').value.trim();
    const rb = $('b').value.trim();
    if (!ra || !rb) { showToast('Please paste both JSON documents first.'); return; }
    try {
      const a = JSON.parse(ra);
      const b = JSON.parse(rb);
      const out = [];
      diff(a, b, '', out);
      const stats = {
        added: out.filter((d) => d.type === 'added').length,
        removed: out.filter((d) => d.type === 'removed').length,
        changed: out.filter((d) => d.type === 'changed').length,
      };
      $('summary').textContent = stats.added + ' added · ' + stats.removed + ' removed · ' + stats.changed + ' changed';
      if (out.length === 0) {
        result.innerHTML = '<p class="text-muted">No differences found  — the two documents are structurally identical.</p>';
      } else {
        result.innerHTML = out.map((d) => {
          const lbl = d.type === 'added' ? 'added' : d.type === 'removed' ? 'removed' : 'changed';
          let val = '';
          if (d.type === 'added') val = 'value: ' + fmt(d.to);
          else if (d.type === 'removed') val = 'was: ' + fmt(d.from);
          else val = 'was: ' + fmt(d.from) + ' → now: ' + fmt(d.to);
          return '<div class="diff-row"><span class="badge ' + lbl + '">' + lbl + '</span>' +
                 '<div class="diff-body"><div class="diff-path">' + d.path + '</div>' +
                 '<div class="diff-val">' + val.replace(/</g, '&lt;') + '</div></div></div>';
        }).join('');
      }
      resultSection.style.display = 'block';
      errorSection.style.display = 'none';
    } catch (e) {
      errorOut.textContent = e.message;
      errorSection.style.display = 'block';
      resultSection.style.display = 'none';
    }
  });

  $('sample').addEventListener('click', function () {
    $('a').value = JSON.stringify({
      name: 'Alice',
      age: 30,
      email: 'alice@example.com',
      roles: ['admin', 'editor'],
      address: { city: 'Paris', zip: 75001 },
      active: true
    }, null, 2);
    $('b').value = JSON.stringify({
      name: 'Alice',
      age: 31,
      email: 'alice@example.com',
      roles: ['admin'],
      address: { city: 'Lyon', zip: 69001 },
      active: false
    }, null, 2);
  });

  $('clear').addEventListener('click', function () {
    $('a').value = '';
    $('b').value = '';
    resultSection.style.display = 'none';
    errorSection.style.display = 'none';
  });
})();

(function () {
  const $ = id => document.getElementById(id);

  function lineColAt(text, pos) {
    const before = text.slice(0, pos);
    const lines = before.split('\n');
    return { line: lines.length, col: lines[lines.length - 1].length + 1 };
  }

  function firstKeyVal(x) {
    const k = Object.keys(x)[0];
    return k === undefined ? '' : String(x[k]);
  }

  function compareValues(x, y, mode) {
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    const xs = typeof x === 'object' && x !== null ? firstKeyVal(x) : String(x);
    const ys = typeof y === 'object' && y !== null ? firstKeyVal(y) : String(y);
    if (mode === 'numeric' && xs !== '' && ys !== '' && isFinite(+xs) && isFinite(+ys)) {
      return (+xs) - (+ys);
    }
    return xs.localeCompare(ys);
  }

  function transform(value, opts, stats) {
    if (Array.isArray(value)) {
      stats.arrays++;
      let arr = value;
      if (opts.sortArrays !== 'none') {
        const desc = opts.sortArrays === 'desc';
        arr = arr.slice().sort((x, y) => {
          const r = compareValues(x, y, opts.sortMode);
          return desc ? -r : r;
        });
      }
      if (opts.dedupe) {
        const seen = new Set();
        const out = [];
        for (const item of arr) {
          const key = typeof item === 'object' && item !== null
            ? JSON.stringify(item)
            : typeof item + ':' + String(item);
          if (seen.has(key)) stats.deduped++;
          else { seen.add(key); out.push(item); }
        }
        arr = out;
      }
      return arr.map(item => transform(item, opts, stats));
    }
    if (value !== null && typeof value === 'object') {
      stats.objects++;
      let entries = Object.entries(value);
      if (opts.sortKeys) entries.sort((a, b) => a[0].localeCompare(b[0]));
      const out = {};
      for (const [k, v] of entries) {
        stats.keys++;
        out[k] = transform(v, opts, stats);
      }
      return out;
    }
    return value;
  }

  function run() {
    const raw = $('input').value;
    if (!raw.trim()) { showToast('Please paste some JSON first.'); return; }
    const opts = {
      sortKeys: $('sort-keys').checked,
      sortArrays: $('sort-arrays').value,
      dedupe: $('dedupe').checked && $('sort-arrays').value !== 'none',
      sortMode: $('sort-mode').value,
    };
    try {
      const obj = JSON.parse(raw);
      const stats = { objects: 0, arrays: 0, keys: 0, deduped: 0 };
      const result = transform(obj, opts, stats);
      $('output').textContent = JSON.stringify(result, null, 2);
      $('stats').textContent = stats.objects + ' objects · ' + stats.arrays + ' arrays · '
        + stats.keys + ' keys · ' + stats.deduped + ' items deduped';
      $('out-section').style.display = 'block';
      $('err-section').style.display = 'none';
    } catch (e) {
      let msg = e.message || String(e);
      const m = msg.match(/position (\d+)/);
      if (m) {
        const lc = lineColAt($('input').value, parseInt(m[1], 10));
        msg = msg + '  (line ' + lc.line + ', column ' + lc.col + ')';
      }
      $('err-out').textContent = msg;
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
    }
  }

  $('run').addEventListener('click', run);

  function flash(btn, label) {
    const original = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = original; }, 1200);
  }
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('input').value); flash($('copy'), 'Copy'); } catch {}
  });
  $('copy-out').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('output').textContent); flash($('copy-out'), 'Copy'); } catch {}
  });

  const sa = $('sort-arrays');
  const de = $('dedupe');
  function syncDedupe() { de.disabled = sa.value === 'none'; }
  sa.addEventListener('change', syncDedupe);
  syncDedupe();

  $('sample').addEventListener('click', () => {
    $('input').value = JSON.stringify({
      zeta: 3,
      alpha: 1,
      items: [3, 1, 2, 3, 1],
      users: [
        { name: 'bob', id: 2 },
        { name: 'ada', id: 1 },
        { name: 'bob', id: 2 }
      ],
      nested: { b: { y: 1, x: 2 }, a: [2.5, 1.5, 3.5] },
      numbers: [10, 2, 33, 4]
    }, null, 2);
  });

  $('clear').addEventListener('click', () => {
    $('input').value = '';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });
})();

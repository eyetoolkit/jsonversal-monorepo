(function(){
  const $ = id => document.getElementById(id);

  function csvCell(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    const s = String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(arr) {
    const keys = [];
    const seen = new Set();
    for (const el of arr) {
      if (el === null || typeof el !== 'object' || Array.isArray(el)) {
        throw new Error('Every element must be a JSON object, found: ' + JSON.stringify(el));
      }
      for (const k of Object.keys(el)) {
        if (!seen.has(k)) { seen.add(k); keys.push(k); }
      }
    }
    const lines = [keys.map(k => csvCell(k)).join(',')];
    for (const el of arr) {
      lines.push(keys.map(k => csvCell(el[k])).join(','));
    }
    return { csv: lines.join('\r\n') + '\r\n', rows: arr.length, cols: keys.length };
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
    if (!raw) { showError('Please paste a JSON array first.'); return; }
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch (err) { showError('Invalid JSON: ' + err.message); return; }
    if (!Array.isArray(parsed)) {
      showError('Please provide a JSON array at the top level, e.g. [{"name": "Alice"}].');
      return;
    }
    if (parsed.length === 0) { showError('The array is empty  — nothing to convert.'); return; }
    let res;
    try { res = toCsv(parsed); }
    catch (err) { showError(err.message); return; }
    $('stats').textContent = res.rows + ' data row(s) × ' + res.cols + ' column(s)';
    $('out').textContent = res.csv;
    $('result').style.display = 'block';
  });

  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('out').textContent); $('copy').textContent = 'Copied!'; setTimeout(() => $('copy').textContent = 'Copy', 1200); } catch {}
  });

  $('download').addEventListener('click', () => {
    const csv = $('out').textContent;
    if (!csv) return;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'data.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  $('input').addEventListener('input', () => { $('error').style.display = 'none'; });
})();

(function () {
  const $ = id => document.getElementById(id);

  function parseCsv(text, delim) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += c;
      } else {
        if (c === '"') inQuotes = true;
        else if (c === delim) { row.push(field); field = ''; }
        else if (c === '\n' || c === '\r') {
          if (c === '\r' && text[i + 1] === '\n') i++;
          row.push(field); field = '';
          rows.push(row); row = [];
        } else field += c;
      }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function inferValue(s) {
    if (s === '') return null;
    if (s === 'true' || s === 'TRUE' || s === 'True') return true;
    if (s === 'false' || s === 'FALSE' || s === 'False') return false;
    if (/^[+-]?\d+$/.test(s) && s.length < 16) return parseInt(s, 10);
    if (/^[+-]?\d*\.\d+([eE][+-]?\d+)?$/.test(s)) return parseFloat(s);
    return s;
  }

  function detectDelim(text) {
    const candidates = [',', '\t', ';', '|'];
    let best = ',', bestCount = 0;
    for (const d of candidates) {
      // count delimiters outside quotes in the first line
      const line = text.split(/\r?\n/)[0] || '';
      let count = 0, inQ = false;
      for (const c of line) {
        if (c === '"') inQ = !inQ;
        else if (c === d && !inQ) count++;
      }
      if (count > bestCount) { bestCount = count; best = d; }
    }
    return best;
  }

  $('convert').addEventListener('click', () => {
    const text = $('input').value;
    $('err-section').style.display = 'none';
    if (!text.trim()) { showToast('Paste some CSV first.'); return; }
    try {
      let delim = $('delim').value;
      if (delim === 'auto') delim = detectDelim(text);
      if (delim === '\\t') delim = '\t';
      const rows = parseCsv(text, delim);
      if (!rows.length) throw new Error('No rows found.');
      const useHeader = $('header').checked;
      const infer = $('infer').checked;

      let result;
      if (useHeader) {
        const headers = rows[0].map(h => h.trim());
        result = rows.slice(1).map(r => {
          const obj = {};
          headers.forEach((h, i) => {
            const raw = r[i] !== undefined ? r[i] : '';
            obj[h] = infer ? inferValue(raw) : raw;
          });
          return obj;
        });
      } else {
        result = rows.map(r => infer ? r.map(inferValue) : r);
      }
      $('output').textContent = JSON.stringify(result, null, 2);
      $('meta').textContent = `${result.length} records · delimiter "${delim === '\t' ? '\\t' : delim}"`;
      $('out-section').style.display = 'block';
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
})();

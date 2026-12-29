(function () {
  const $ = id => document.getElementById(id);

  function lenientParse(src) {
    // Strip comments, trailing commas, single quotes
    let s = src.trim();
    s = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    s = s.replace(/,\s*([}\]])/g, '$1');
    s = s.replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, '{"$1"}');
    return JSON.parse(s);
  }

  function gzipSize(str) {
    try {
      // Rough estimate using simple byte counting  — actual gzip varies
      const enc = new TextEncoder().encode(str);
      // Heuristic: gzip typically achieves 50-70% on JSON
      return Math.round(enc.length * 0.35);
    } catch { return 0; }
  }

  function doRun(pretty) {
    const raw = $('input').value;
    let obj;
    try { obj = JSON.parse(raw); }
    catch (e) {
      try { obj = lenientParse(raw); }
      catch (e2) {
        $('output').value = 'Error: ' + e.message;
        $('stats').style.display = 'none';
        return;
      }
    }
    const out = pretty ? JSON.stringify(obj, null, 2) : JSON.stringify(obj);
    $('output').value = out;
    const inLen = new TextEncoder().encode(raw).length;
    const outLen = new TextEncoder().encode(out).length;
    $('inBytes').textContent = inLen;
    $('outBytes').textContent = outLen;
    $('saved').textContent = inLen > 0 ? Math.round((1 - outLen / inLen) * 100) + '%' : '0%';
    $('gzip').textContent = gzipSize(out);
    $('stats').style.display = '';
  }

  $('run').addEventListener('click', () => doRun(false));
  $('pretty').addEventListener('click', () => doRun(true));
  $('copy').addEventListener('click', () => navigator.clipboard.writeText($('output').value));
  $('clear').addEventListener('click', () => { $('input').value = ''; $('output').value = ''; $('stats').style.display = 'none'; });
})();

(function () {
  const $ = (id) => document.getElementById(id);
  let yamlLib;

  async function loadYaml() {
    if (yamlLib) return yamlLib;
    // 自托管（public/vendor/）— — 原先从第三方 CDN 动态拉取，会把访客 IP 暴露给该 CDN，
    // 与第三方字体 CDN 属同一类 GDPR 风险。请勿改回远程 URL。
    await import('/vendor/yaml-2.5.0.esm.js').then(m => yamlLib = m.default || m).catch(() => null);
    return yamlLib;
  }

  function doConvert() {
    const kind = $('input-kind').value;
    const text = $('input').value.trim();
    if (!text) { $('output').textContent = '—'; $('output-kind').textContent = '—'; return; }
    if (kind === 'json') {
      try { $('output').textContent = JSON.stringify(JSON.parse(text), null, 2); $('output-kind').textContent = 'YAML'; }
      catch (e) { $('output').textContent = 'Error: ' + e.message; }
    } else {
      // YAML → JSON: need yaml lib or simple regex
      try {
        const parsed = parseSimpleYaml(text);
        $('output').textContent = JSON.stringify(parsed, null, 2);
        $('output-kind').textContent = 'JSON';
      } catch (e) {
        $('output').textContent = 'Error: ' + e.message + ' (complex YAML may require full parser  — try simpler input)';
      }
    }
  }

  // Very simple YAML parser for flat/nested dicts and lists (handles most K8s manifests)
  function parseSimpleYaml(text) {
    const lines = text.split('\n').map(l => l.replace(/\s+#.*$/, '').trimEnd()).filter(l => l.trim() !== '');
    function parseBlock(startIdx, indent) {
      const result = {};
      let i = startIdx;
      while (i < lines.length) {
        const line = lines[i];
        const curIndent = line.search(/\S/);
        if (curIndent < indent) break;
        if (line.startsWith('- ', curIndent)) {
          // List  — collect all items at this level
          const arr = [];
          while (i < lines.length && lines[i].startsWith('- ', curIndent)) {
            const itemText = lines[i].substring(curIndent + 2);
            i++;
            // Check if next line is child
            if (i < lines.length && lines[i].search(/\S/) > curIndent) {
              const child = parseBlock(i, curIndent + 2);
              arr.push({ [itemText.split(':')[0].trim()]: itemText.includes(':') ? child : itemText });
              // advance i past children
              while (i < lines.length && lines[i].search(/\S/) > curIndent) i++;
            } else {
              arr.push(parseValue(itemText));
            }
          }
          return arr;
        }
        const colonIdx = line.indexOf(':');
        if (colonIdx === -1) { i++; continue; }
        const key = line.substring(curIndent, colonIdx).trim();
        let val = line.substring(colonIdx + 1).trim();
        i++;
        if (val === '') {
          // Nested object
          const child = parseBlock(i, curIndent + 2);
          result[key] = child;
          // advance past children
          while (i < lines.length && lines[i].search(/\S/) > curIndent) i++;
        } else {
          result[key] = parseValue(val);
        }
      }
      return result;
    }
    return parseBlock(0, 0);
  }

  function parseValue(v) {
    if (v === 'true') return true;
    if (v === 'false') return false;
    if (v === 'null' || v === '~') return null;
    if (/^-?\d+$/.test(v)) return parseInt(v, 10);
    if (/^-?\d+\.\d+$/.test(v)) return parseFloat(v);
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
    return v;
  }

  $('convert').addEventListener('click', doConvert);
  $('clear').addEventListener('click', () => { $('input').value = ''; $('output').textContent = '—'; $('output-kind').textContent = '—'; });
  $('sample').addEventListener('click', () => {
    $('input').value = [
      'apiVersion: v1',
      'kind: Pod',
      'metadata:',
      '  name: web',
      '  labels:',
      '    app: nginx',
      'spec:',
      '  containers:',
      '    - name: nginx',
      '      image: nginx:1.27',
      '      ports:',
      '        - containerPort: 80',
    ].join('\n');
    $('input-kind').value = 'yaml';
    doConvert();
  });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('output').textContent); $('copy').textContent = 'Copied!'; setTimeout(() => $('copy').textContent = 'Copy', 1200); } catch {}
  });
  $('minify').addEventListener('click', () => {
    const t = $('output').textContent;
    if (!t || t === '—') return;
    try {
      if ($('output-kind').textContent === 'JSON') {
        $('output').textContent = JSON.stringify(JSON.parse(t));
      } else {
        $('output').textContent = t.replace(/^\s+/gm, '').replace(/\n+/g, '\n');
      }
    } catch {}
  });
})();

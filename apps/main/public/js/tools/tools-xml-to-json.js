(function () {
  const $ = (id) => document.getElementById(id);

  function xmlToObj(node) {
    if (node.nodeType === 3) return node.textContent;
    if (node.nodeType !== 1) return null;
    const obj = {};
    if (node.attributes && node.attributes.length) {
      obj['@attributes'] = {};
      for (const a of node.attributes) obj['@attributes'][a.name] = a.value;
    }
    const childEls = Array.from(node.childNodes).filter(n => n.nodeType === 1);
    const textEls = Array.from(node.childNodes).filter(n => n.nodeType === 3 && n.textContent.trim() !== '');
    if (childEls.length === 0) {
      const txt = textEls.map(n => n.textContent).join('').trim();
      if (Object.keys(obj).length === 0) return txt;
      if (txt) obj['#text'] = txt;
      return obj;
    }
    const grouped = {};
    for (const ch of childEls) {
      const name = ch.tagName;
      (grouped[name] = grouped[name] || []).push(xmlToObj(ch));
    }
    for (const [name, arr] of Object.entries(grouped)) {
      obj[name] = arr.length === 1 ? arr[0] : arr;
    }
    const txt = textEls.map(n => n.textContent).join('').trim();
    if (txt) obj['#text'] = txt;
    return obj;
  }

  function escapeXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function jsonToXml(val, name) {
    if (val === null || val === undefined) return '<' + name + '></' + name + '>';
    if (Array.isArray(val)) return val.map(x => jsonToXml(x, name)).join('');
    if (typeof val === 'object') {
      const inner = Object.keys(val).map(k => jsonToXml(val[k], k)).join('');
      return '<' + name + '>' + inner + '</' + name + '>';
    }
    return '<' + name + '>' + escapeXml(val) + '</' + name + '>';
  }

  function convert() {
    const mode = $('mode').value;
    const raw = $('input').value.trim();
    const errS = $('error-section'), outS = $('output-section');
    errS.style.display = 'none'; outS.style.display = 'none';
    if (!raw) { showToast('Paste some input first.'); return; }
    try {
      if (mode === 'xml2json') {
        const doc = new DOMParser().parseFromString(raw, 'application/xml');
        const errNode = doc.getElementsByTagName('parsererror');
        if (errNode.length) throw new Error(errNode[0].textContent);
        const result = xmlToObj(doc.documentElement);
        $('output').textContent = JSON.stringify(result, null, 2);
        $('out-title').textContent = 'JSON';
      } else {
        const data = JSON.parse(raw);
        const root = $('rootName').value.trim() || 'root';
        const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + jsonToXml(data, Object.keys(data).length === 1 ? Object.keys(data)[0] : root);
        $('output').textContent = xml;
        $('out-title').textContent = 'XML';
      }
      outS.style.display = 'block';
    } catch (e) {
      $('error-out').textContent = e.message;
      errS.style.display = 'block';
    }
  }

  $('convert').addEventListener('click', convert);
  $('mode').addEventListener('change', function () {
    $('input').placeholder = $('mode').value === 'xml2json'
      ? '<note>\n  <to>Ada</to>\n  <body>Hello!</body>\n</note>'
      : '{\n  "note": { "to": "Ada", "body": "Hello!" }\n}';
    if ($('input').value.trim()) convert();
  });
  $('sample').addEventListener('click', function () {
    if ($('mode').value === 'xml2json') {
      $('input').value = '<note id="1">\n  <to>Ada</to>\n  <from>Linus</from>\n  <body>Hello!</body>\n</note>';
    } else {
      $('input').value = JSON.stringify({ note: { to: 'Ada', from: 'Linus', body: 'Hello!' } }, null, 2);
    }
  });
  $('clear').addEventListener('click', function () {
    $('input').value = ''; outS.style.display = 'none'; errS.style.display = 'none';
  });
  $('copy').addEventListener('click', async function () {
    try { await navigator.clipboard.writeText($('output').textContent); $('copy').textContent = 'Copied!'; setTimeout(() => $('copy').textContent = 'Copy', 1200); }
    catch { $('copy').textContent = 'Failed'; setTimeout(() => $('copy').textContent = 'Copy', 1200); }
  });
})();

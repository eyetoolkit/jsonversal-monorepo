(function () {
  const $ = id => document.getElementById(id);

  function escXml(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escText(s) {
    return escXml(s).replace(/\r\n|\r|\n/g, '\n');
  }
  function tagName(k) {
    const clean = String(k).replace(/[^a-zA-Z0-9._-]/g, '_');
    return clean ? clean : 'item';
  }

  function jsonToXml(value, name, indent) {
    const pad = '    '.repeat(indent);
    const open = `${pad}<${name}>`;
    const close = `${pad}</${name}>`;
    if (value === null) return open + close;
    if (typeof value === 'object') {
      if (Array.isArray(value)) {
        if (!value.length) return open + close;
        return value.map(v => jsonToXml(v, name, indent)).join('\n');
      }
      const entries = Object.entries(value);
      if (!entries.length) return open + close;
      const body = entries.map(([k, v]) => jsonToXml(v, tagName(k), indent + 1)).join('\n');
      return open + '\n' + body + '\n' + close;
    }
    if (typeof value === 'string') return open + escText(value) + close;
    return open + String(value) + close;
  }

  function xmlToJson(xml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'text/xml');
    if (doc.querySelector('parsererror')) {
      const err = doc.querySelector('parsererror');
      throw new Error(err ? err.textContent.trim().split('\n')[0] : 'Invalid XML.');
    }
    function nodeToJson(node) {
      const children = Array.from(node.childNodes);
      const elems = children.filter(n => n.nodeType === 1);
      const textNodes = children.filter(n => n.nodeType === 3 || n.nodeType === 4);
      const text = textNodes.map(n => n.textContent).join('').trim();

      if (!elems.length) {
        return text === '' ? null : text;
      }
      const obj = {};
      for (const el of elems) {
        const name = el.nodeName;
        const val = nodeToJson(el);
        if (name in obj) {
          if (!Array.isArray(obj[name])) obj[name] = [obj[name]];
          obj[name].push(val);
        } else {
          obj[name] = val;
        }
      }
      for (const attr of Array.from(node.attributes || [])) {
        obj['@' + attr.name] = attr.value;
      }
      return obj;
    }
    const root = doc.documentElement;
    return { [root.nodeName]: nodeToJson(root) };
  }

  function showOut(content, err) {
    if (err) {
      $('err-out').textContent = err;
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
    } else {
      $('output').textContent = content;
      $('out-section').style.display = 'block';
      $('err-section').style.display = 'none';
    }
  }

  $('to-xml').addEventListener('click', () => {
    const raw = $('input').value.trim();
    if (!raw) { showToast('Paste JSON first.'); return; }
    try {
      const obj = JSON.parse(raw);
      const root = $('root').value.trim() || 'root';
      showOut(jsonToXml(obj, tagName(root), 0), null);
    } catch (e) { showOut(null, 'Invalid JSON: ' + e.message); }
  });

  $('to-json').addEventListener('click', () => {
    const raw = $('input').value.trim();
    if (!raw) { showToast('Paste XML first.'); return; }
    try {
      showOut(JSON.stringify(xmlToJson(raw), null, 2), null);
    } catch (e) { showOut(null, e.message); }
  });

  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('output').textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(() => { $('copy').textContent = 'Copy'; }, 1200);
    } catch {}
  });

  $('sample-json').addEventListener('click', () => {
    $('input').value = JSON.stringify({
      order: {
        id: 9001,
        customer: { name: 'Alice', vip: true },
        items: [
          { sku: 'A-1', qty: 2, price: 12.5 },
          { sku: 'B-2', qty: 1, price: 3.0 }
        ],
        note: 'leave at the front desk'
      }
    }, null, 2);
  });

  $('sample-xml').addEventListener('click', () => {
    $('input').value = `<?xml version="1.0" encoding="UTF-8"?>
<order id="9001">
  <customer vip="true">
    <name>Alice</name>
  </customer>
  <items>
    <item>
      <sku>A-1</sku>
      <qty>2</qty>
      <price>12.5</price>
    </item>
    <item>
      <sku>B-2</sku>
      <qty>1</qty>
      <price>3.0</price>
    </item>
  </items>
</order>`;
  });
})();

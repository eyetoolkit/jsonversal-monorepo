(function () {
  const $ = (id) => document.getElementById(id);
  const MAX = 2 * 1024 * 1024;

  function showError(msg) {
    $('error-out').textContent = msg;
    $('error-section').style.display = '';
  }
  function hideError() { $('error-section').style.display = 'none'; }

  function scalarRow(label, cls, text, isIndex) {
    const row = document.createElement('div');
    row.className = 'j-node';
    if (label) {
      const k = document.createElement('span');
      k.className = isIndex ? 'j-idx' : 'j-key';
      k.textContent = label;
      row.appendChild(k);
      row.appendChild(document.createTextNode(' '));
    }
    const v = document.createElement('span');
    v.className = cls;
    v.textContent = text;
    row.appendChild(v);
    return row;
  }

  function emptyRow(label, isArr, isIndex) {
    const row = document.createElement('div');
    row.className = 'j-node';
    if (label) {
      const k = document.createElement('span');
      k.className = isIndex ? 'j-idx' : 'j-key';
      k.textContent = label;
      row.appendChild(k);
      row.appendChild(document.createTextNode(' '));
    }
    const v = document.createElement('span');
    v.className = 'j-empty';
    v.textContent = isArr ? '[]' : '{}';
    row.appendChild(v);
    const b = document.createElement('span');
    b.className = 'token-badge';
    b.textContent = 'empty ' + (isArr ? 'array' : 'object');
    row.appendChild(b);
    return row;
  }

  function buildNode(label, value, isIndex, depth) {
    if (value === null) return scalarRow(label, 'j-null', 'null', isIndex);
    const t = typeof value;
    if (t === 'object') {
      const isArr = Array.isArray(value);
      const entries = Object.keys(value);
      if (entries.length === 0) return emptyRow(label, isArr, isIndex);

      const details = document.createElement('details');
      details.open = depth === 0;
      const summary = document.createElement('summary');
      if (label) {
        const k = document.createElement('span');
        k.className = isIndex ? 'j-idx' : 'j-key';
        k.textContent = label;
        summary.appendChild(k);
        summary.appendChild(document.createTextNode(' '));
      }
      const b = document.createElement('span');
      b.className = 'token-badge ' + (isArr ? 'b-arr' : 'b-obj');
      b.textContent = (isArr ? 'array' : 'object') + ' · ' + entries.length + (isArr ? ' items' : ' keys');
      summary.appendChild(b);
      details.appendChild(summary);

      const children = document.createElement('div');
      children.className = 'j-children';
      entries.forEach((k, i) => {
        const childLabel = isArr ? '[' + i + ']' : JSON.stringify(k);
        children.appendChild(buildNode(childLabel, value[k], isArr, depth + 1));
      });
      details.appendChild(children);
      return details;
    }
    if (t === 'string') return scalarRow(label, 'j-str', JSON.stringify(value), isIndex);
    if (t === 'number') return scalarRow(label, 'j-num', String(value), isIndex);
    if (t === 'boolean') return scalarRow(label, 'j-bool', String(value), isIndex);
    return scalarRow(label, 'j-null', String(value), isIndex);
  }

  function render() {
    hideError();
    $('tree-section').style.display = 'none';
    const raw = $('input').value;
    if (!raw.trim()) { showError('Please paste some JSON first.'); return; }
    if (raw.length > MAX) {
      showError('Input exceeds the 2 MB limit (' + (raw.length / 1024 / 1024).toFixed(1) + ' MB). Please reduce the JSON and try again.');
      return;
    }
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch (e) { showError('Invalid JSON: ' + e.message); return; }

    const tree = $('tree');
    tree.innerHTML = '';
    tree.appendChild(buildNode('', parsed, false, 0));
    $('tree-section').style.display = '';
  }

  $('render').addEventListener('click', render);
  $('clear').addEventListener('click', () => {
    $('input').value = '';
    $('tree-section').style.display = 'none';
    hideError();
  });
  $('sample').addEventListener('click', () => {
    $('input').value = JSON.stringify({
      name: 'Demo API',
      version: '1.2.0',
      healthy: true,
      retries: 3,
      ratio: 0.87,
      tag: null,
      headers: { 'Content-Type': 'application/json', 'X-Custom': 'abc' },
      items: [{ id: 1, active: true }, { id: 2, active: false }],
      emptyObj: {},
      emptyArr: []
    }, null, 2);
    render();
  });
  $('expand').addEventListener('click', () => $('tree').querySelectorAll('details').forEach(d => d.open = true));
  $('collapse').addEventListener('click', () => $('tree').querySelectorAll('details').forEach(d => d.open = false));
})();

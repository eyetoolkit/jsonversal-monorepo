(function () {
  const $ = id => document.getElementById(id);

  function formatNode(node, depth, indentStr) {
    let out = '';
    if (node.nodeType === 3) { // text
      const t = node.textContent.trim();
      if (t) out += t;
      return out;
    }
    if (node.nodeType === 4) { // CDATA
      return '<![CDATA[' + node.textContent + ']]>';
    }
    if (node.nodeType === 7) { // PI
      return '<?' + node.nodeName + ' ' + node.textContent + '?>';
    }
    if (node.nodeType === 8) { // comment
      return '<!--' + node.textContent + '-->';
    }
    if (node.nodeType === 1) { // element
      const indent = indentStr.repeat(depth);
      const attrs = Array.from(node.attributes).map(a => ` ${a.name}="${a.value.replace(/"/g, '&quot;')}"`).join('');
      const childNodes = Array.from(node.childNodes).filter(n => n.nodeType !== 3 || n.textContent.trim());
      if (childNodes.length === 0) return indent + `<${node.nodeName}${attrs} />`;
      const isSimple = childNodes.length === 1 && childNodes[0].nodeType === 3;
      if (isSimple) {
        return indent + `<${node.nodeName}${attrs}>${node.textContent.trim()}</${node.nodeName}>`;
      }
      out += indent + `<${node.nodeName}${attrs}>\n`;
      for (const c of childNodes) {
        out += formatNode(c, depth + 1, indentStr) + '\n';
      }
      out += indent + `</${node.nodeName}>`;
      return out;
    }
    return out;
  }

  function minify(node) {
    let out = '';
    if (node.nodeType === 3) return node.textContent.trim();
    if (node.nodeType === 4) return '<![CDATA[' + node.textContent + ']]>';
    if (node.nodeType === 7) return '<?' + node.nodeName + ' ' + node.textContent + '?>';
    if (node.nodeType === 8) return '';
    if (node.nodeType === 1) {
      const attrs = Array.from(node.attributes).map(a => ` ${a.name}="${a.value.replace(/"/g, '&quot;')}"`).join('');
      const childNodes = Array.from(node.childNodes).filter(n => n.nodeType !== 3 || n.textContent.trim());
      if (childNodes.length === 0) return `<${node.nodeName}${attrs}/>`;
      out += `<${node.nodeName}${attrs}>`;
      for (const c of childNodes) out += minify(c);
      out += `</${node.nodeName}>`;
    }
    return out;
  }

  function doRun() {
    $('err').style.display = 'none';
    const raw = $('input').value.trim();
    if (!raw) return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, 'application/xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) {
      $('errOut').textContent = parseErr.textContent;
      $('err').style.display = '';
      return;
    }
    const indentVal = $('indent').value;
    const indentStr = indentVal === 'tab' ? '\t' : ' '.repeat(parseInt(indentVal));
    const mode = $('mode').value;
    if (mode === 'validate') {
      $('output').value = '✓ Valid XML  — ' + doc.documentElement.nodeName + ' root element, ' + doc.querySelectorAll('*').length + ' elements.';
      return;
    }
    if (mode === 'minify') { $('output').value = minify(doc); return; }
    $('output').value = formatNode(doc.documentElement, 0, indentStr);
  }

  $('run').addEventListener('click', doRun);
  $('mode').addEventListener('change', doRun);
  $('indent').addEventListener('change', doRun);
  $('copy').addEventListener('click', () => navigator.clipboard.writeText($('output').value));
  $('clear').addEventListener('click', () => { $('input').value = ''; $('output').value = ''; $('err').style.display = 'none'; });
})();

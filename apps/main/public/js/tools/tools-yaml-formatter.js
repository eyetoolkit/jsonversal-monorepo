(function () {
  var $ = function (id) { return document.getElementById(id); };

  function parseValue(str) {
    if (str === null || str === undefined) return null;
    if (str === 'null' || str === '~' || str === '') return null;
    if (str === 'true' || str === 'True' || str === 'TRUE') return true;
    if (str === 'false' || str === 'False' || str === 'FALSE') return false;
    if (/^-?\d+$/.test(str)) return parseInt(str, 10);
    if (/^-?\d+\.\d+$/.test(str)) return parseFloat(str);
    if (/^"(.*)"$/.test(str)) return str.slice(1, -1);
    if (/^'(.*)'$/.test(str)) return str.slice(1, -1);
    return str;
  }

  function formatYaml(obj, indent) {
    indent = indent || 2;
    if (obj === null || obj === undefined) return 'null';
    if (typeof obj === 'boolean' || typeof obj === 'number') return String(obj);
    if (typeof obj === 'string') {
      if (obj.includes(':') || obj.includes('#') || obj.includes('\n')) return JSON.stringify(obj);
      return obj;
    }
    if (Array.isArray(obj)) {
      if (obj.length === 0) return '[]';
      var lines = [];
      for (var i = 0; i < obj.length; i++) {
        var rendered = formatYaml(obj[i], indent);
        if (rendered.indexOf('\n') > -1) {
          lines.push('- ' + rendered.split('\n').join('\n' + ' '.repeat(indent) + '  '));
        } else {
          lines.push('- ' + rendered);
        }
      }
      return lines.join('\n');
    }
    if (typeof obj === 'object') {
      var keys = Object.keys(obj);
      if (keys.length === 0) return '{}';
      var out = [];
      for (var j = 0; j < keys.length; j++) {
        var k = keys[j];
        var v = obj[k];
        var rv = formatYaml(v, indent);
        if (v !== null && typeof v === 'object' && (Array.isArray(v) ? v.length > 0 : Object.keys(v).length > 0)) {
          out.push(k + ':\n' + ' '.repeat(indent) + rv.split('\n').join('\n' + ' '.repeat(indent)));
        } else {
          out.push(k + ': ' + rv);
        }
      }
      return out.join('\n');
    }
    return String(obj);
  }

  // The scanner silently drops whole constructs. Surface them instead of
  // letting a truncated YAML document look like a successful format.
  function checkUnsupported(raw) {
    var notes = [];
    var lines = raw.split('\n');
    if (lines.some(function (l) { return /^\s*(---|\.\.\.)\s*$/.test(l); })) {
      notes.push('Multiple documents (--- / ...) are not supported: only the last document is kept.');
    }
    if (/(^|\s)&[A-Za-z0-9_-]+|\s\*[A-Za-z0-9_-]+|(^|\s)<<\s*:/.test(raw)) {
      notes.push('Anchors, aliases and merge keys (<<) are not resolved, so the structure will change.');
    }
    if (lines.some(function (l) { return /^\s*-(?:\s|$)/.test(l); })) {
      notes.push('Block sequences ("- item") are not modelled: the parent key becomes an empty object and the list items are lost. Use a full YAML parser (js-yaml / PyYAML) for this document.');
    }
    if (lines.some(function (l) { return /^\s*#|\s+#/.test(l); })) {
      notes.push('Comments are dropped during formatting.');
    }
    return notes;
  }

  function showWarn(notes) {
    $('err').style.display = '';
    $('errOut').textContent = notes.map(function (n) { return '• ' + n; }).join('\n');
  }

  function run() {
    $('err').style.display = 'none';
    $('output').value = '';
    var raw = $('input').value;
    if (!raw.trim()) return;
    var notes = checkUnsupported(raw);
    if (notes.length) showWarn(notes);
    var lines = raw.split('\n');
    var result = {};
    var stack = [{ indent: -1, obj: result, key: null }];
    var inArray = false;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var trimmed = line.trim();
      if (!trimmed || trimmed.charAt(0) === '#') continue;
      if (trimmed === '---' || trimmed === '...') { result = {}; stack = [{ indent: -1, obj: result, key: null }]; continue; }

      var spaces = line.match(/^ */)[0].length;
      while (stack.length > 1 && spaces <= stack[stack.length - 1].indent) stack.pop();
      var parent = stack[stack.length - 1];

      var isArray = trimmed.charAt(0) === '-';
      var content = isArray ? trimmed.slice(2).trim() : trimmed;

      var colonIdx = content.indexOf(':');
      if (colonIdx > -1) {
        var key = content.slice(0, colonIdx).trim();
        var val = content.slice(colonIdx + 1).trim();
        var target = parent.obj;
        if (parent.isArray) {
          // parent is an array, each element is an object
          var elem = {};
          target.push(elem);
          stack.push({ indent: spaces, obj: elem, key: key, isArray: false });
          if (val === '') {
            stack[stack.length - 1].obj[key] = {};
          } else {
            elem[key] = parseValue(val);
          }
        } else {
          if (val === '') {
            target[key] = {};
            stack.push({ indent: spaces, obj: target[key], key: key });
          } else {
            target[key] = parseValue(val);
          }
        }
      } else {
        // plain value in array
        if (parent.isArray) {
          parent.obj.push(parseValue(content));
        } else {
          // convert parent to array
          var newArr = [parseValue(content)];
          // We need to attach this array to the grandparent
          if (stack.length >= 2) {
            var gp = stack[stack.length - 2];
            if (gp.isArray) {
              gp.obj.push(newArr);
            } else if (gp.key) {
              gp.obj[gp.key] = newArr;
            }
          }
          stack[stack.length - 1].obj = newArr;
          stack[stack.length - 1].isArray = true;
        }
      }
    }

    // unwrap nested empties
    function clean(o) {
      if (Array.isArray(o)) {
        for (var k = 0; k < o.length; k++) o[k] = clean(o[k]);
      } else if (o && typeof o === 'object') {
        var hasContent = false;
        for (var kk in o) { o[kk] = clean(o[kk]); hasContent = true; }
        if (!hasContent && Object.keys(o).length === 0) return {};
      }
      return o;
    }
    result = clean(result);

    var mode = $('outputMode').value;
    var ind = parseInt($('indent').value, 10);
    $('output').value = mode === 'json' ? JSON.stringify(result, null, ind) : formatYaml(result, ind);
  }

  $('run').addEventListener('click', run);
  $('validateOnly').addEventListener('click', function () {
    $('err').style.display = 'none';
    var raw = $('input').value;
    if (!raw.trim()) return;
    run();
    $('output').value = 'Scanned. This is not a validation pass - malformed input is accepted silently, so compare the output above with your input.';
  });
  $('indent').addEventListener('change', run);
  $('outputMode').addEventListener('change', run);
  $('copy').addEventListener('click', function () { navigator.clipboard.writeText($('output').value); });
  $('clear').addEventListener('click', function () { $('input').value = ''; $('output').value = ''; $('err').style.display = 'none'; });
})();

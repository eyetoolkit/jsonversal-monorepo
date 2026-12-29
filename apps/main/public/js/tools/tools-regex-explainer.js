(function () {
  const $ = (id) => document.getElementById(id);

  const ESC = {
    d: 'digit (0-9)', D: 'non-digit', w: 'word character (a-z, A-Z, 0-9, _)',
    W: 'non-word character', s: 'whitespace', S: 'non-whitespace',
    b: 'word boundary', B: 'non-word boundary'
  };

  function explain(src) {
    const notes = [];
    let i = 0, group = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') {
        const nx = src[i + 1];
        if (nx && /[1-9]/.test(nx)) { notes.push('\\' + nx + ' — backreference to capture group ' + nx); i += 2; continue; }
        if (nx && ESC[nx]) { notes.push('\\' + nx + ' — matches a ' + ESC[nx]); i += 2; continue; }
        notes.push('\\' + nx + ' — escaped character "' + (nx || '') + '" (matches literally)'); i += 2; continue;
      }
      if (c === '^') { notes.push('^ — asserts position at the start of the string (or line with the m flag)'); i++; continue; }
      if (c === '$') { notes.push('$ — asserts position at the end of the string (or line with the m flag)'); i++; continue; }
      if (c === '.') { notes.push('. — any character except line breaks (or any character with the s flag)'); i++; continue; }
      if (c === '*' || c === '+' || c === '?') {
        notes.push(c + ' — quantifier: ' + (c === '*' ? 'zero or more of the preceding element' : c === '+' ? 'one or more of the preceding element' : 'zero or one of the preceding element (optional)')); i++; continue;
      }
      if (c === '{') {
        const m = src.slice(i).match(/^\{(\d+)(,(\d*))?\}/);
        if (m) { notes.push(m[0] + ' — quantifier: ' + (m[2] === undefined ? 'exactly ' + m[1] + ' times' : m[3] === '' ? 'at least ' + m[1] + ' times' : 'between ' + m[1] + ' and ' + m[3] + ' times')); i += m[0].length; continue; }
      }
      if (c === '(') {
        if (src.startsWith('?:', i + 1)) { notes.push('(?: … ) — non-capturing group'); i += 2; continue; }
        if (src.startsWith('?<', i + 1)) { const m = src.slice(i).match(/^\?<\w+>/); if (m) { notes.push(m[0] + ' … ) — named capturing group "' + m[0].slice(2, -1) + '"'); i += m[0].length; continue; } }
        if (src.startsWith('?=', i + 1)) { notes.push('(?= … ) — positive lookahead (asserts what follows)'); i += 3; continue; }
        if (src.startsWith('?!', i + 1)) { notes.push('(?! … ) — negative lookahead (asserts what does NOT follow)'); i += 3; continue; }
        if (src.startsWith('?<=', i + 1)) { notes.push('(?<= … ) — positive lookbehind (asserts what precedes)'); i += 4; continue; }
        if (src.startsWith('?<!', i + 1)) { notes.push('(?<! … ) — negative lookbehind (asserts what does NOT precede)'); i += 4; continue; }
        notes.push('( … ) — capturing group #' + (++group)); i++; continue;
      }
      if (c === ')') { notes.push(') — end of the current group'); i++; continue; }
      if (c === '[') {
        const m = src.slice(i).match(/^\[(\^?)([^\]]*)\]/);
        if (m) {
          const neg = m[1] ? 'negated ' : '';
          const content = m[2].replace(/\\/g, '').replace(/-/g, ' to ');
          notes.push(m[0] + ' — ' + neg + 'character class: matches one character from [' + content + ']'); i += m[0].length; continue;
        }
      }
      if (c === '|') { notes.push('| — alternation: matches the expression before OR after this point'); i++; continue; }
      notes.push('"' + c + '" — literal character'); i++;
    }
    return notes;
  }

  function runTest(pattern, flags, text) {
    const re = new RegExp(pattern, flags);
    const matches = text.match(re);
    if (matches === null) return 'No matches found in the sample text.';
    let out = matches.length + ' match' + (matches.length === 1 ? '' : 'es') + ' found.\n';
    matches.slice(0, 5).forEach(function (m, idx) {
      out += '\nMatch ' + (idx + 1) + ': "' + m + '"' + (m.length ? '' : ' (empty)');
      if (m.length && re.exec) { /* groups shown only for first */ }
    });
    return out;
  }

  function render() {
    const pattern = $('pattern').value;
    const flags = $('flags').value.trim();
    const errS = $('error-section'), outS = $('out-section'), matchS = $('match-section');
    errS.style.display = 'none'; outS.style.display = 'none'; matchS.style.display = 'none';
    if (!pattern) { showToast('Enter a regular expression first.'); return; }
    let notes;
    try { notes = explain(pattern); }
    catch (e) { $('error-out').textContent = e.message; errS.style.display = 'block'; return; }
    const ol = $('explanation');
    ol.innerHTML = '';
    if (!notes.length) { const li = document.createElement('li'); li.textContent = 'Empty pattern — matches the empty string.'; ol.appendChild(li); }
    notes.forEach(function (n) {
      const li = document.createElement('li');
      li.innerHTML = n.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/(\\.?[\w\[\]{}()|*+?^$])/g, function (m) { return /[a-z]/.test(m) ? m : '<code>' + m + '</code>'; });
      ol.appendChild(li);
    });
    outS.style.display = 'block';

    const sample = $('text').value;
    if (sample) {
      try {
        $('match-out').textContent = runTest(pattern, flags, sample);
        matchS.style.display = 'block';
      } catch (e) {
        $('match-out').textContent = 'Could not run the pattern: ' + e.message;
        matchS.style.display = 'block';
      }
    }
  }

  $('explain').addEventListener('click', render);
  $('clear').addEventListener('click', function () {
    $('pattern').value = ''; $('flags').value = ''; $('text').value = '';
    $('out-section').style.display = 'none'; $('match-section').style.display = 'none'; $('error-section').style.display = 'none';
  });
  $('sample').addEventListener('click', function () {
    $('pattern').value = '^(\\w+)@(\\w+)\\.(\\w{2,})$';
    $('flags').value = '';
    $('text').value = 'Contact: ada@example.com or lin@test.org';
    render();
  });
  $('copy').addEventListener('click', async function () {
    try { await navigator.clipboard.writeText($('pattern').value); $('copy').textContent = 'Copied!'; setTimeout(() => $('copy').textContent = 'Copy pattern', 1200); }
    catch { $('copy').textContent = 'Failed'; setTimeout(() => $('copy').textContent = 'Copy pattern', 1200); }
  });
})();

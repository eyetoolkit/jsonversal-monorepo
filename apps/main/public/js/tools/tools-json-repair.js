
(function () {
  const $ = (id) => document.getElementById(id);
  let lastValue = null;

  const QUOTE_CLASS = {
    '"': 'd', '\u201C': 'd', '\u201D': 'd',
    "'": 's', '\u2018': 's', '\u2019': 's',
  };

  // Returns the first balanced {...} or [...] region, or null when there is none.
  function extractRoot(s) {
    const m = s.match(/[{\[]/);
    if (!m) return null;
    let depth = 0;
    let j = m.index;
    let inStr = false;
    let q = '';
    while (j < s.length) {
      const c = s[j];
      if (inStr) {
        if (c === '\\') { j += 2; continue; }
        if (c === q) inStr = false;
        j++;
        continue;
      }
      if (c === '"' || c === "'") { inStr = true; q = c; j++; continue; }
      if (c === '/' && s[j + 1] === '/') { while (j < s.length && s[j] !== '\n' && s[j] !== '\r') j++; continue; }
      if (c === '/' && s[j + 1] === '*') { const e = s.indexOf('*/', j + 2); j = e === -1 ? s.length : e + 2; continue; }
      if (c === '{' || c === '[') { depth++; j++; continue; }
      if (c === '}' || c === ']') { depth--; j++; if (depth === 0) return s.slice(m.index, j); continue; }
      j++;
    }
    return s.slice(m.index);
  }

  // True when the text is only `key: value, key: value` with the braces missing.
  function looksLikeObjectBody(s) {
    let inStr = false;
    let q = '';
    for (let k = 0; k < s.length; k++) {
      const c = s[k];
      if (inStr) {
        if (c === '\\') { k++; continue; }
        if (c === q) { inStr = false; continue; }
        continue;
      }
      if (c === '"' || c === "'") { inStr = true; q = c; continue; }
      if (c === '{' || c === '[') return false;
      if (c === ':') return true;
    }
    return false;
  }

  function repairJSON(input) {
    const fixes = [];
    const add = (msg) => { if (fixes.indexOf(msg) === -1) fixes.push(msg); };

    let src = String(input == null ? '' : input);

    if (src.charCodeAt(0) === 0xFEFF) {
      src = src.slice(1);
      add('Removed a byte-order mark (U+FEFF) from the start of the document.');
    }

    const fenced = src.match(/^\s*```[A-Za-z0-9_+-]*[ \t]*\r?\n([\s\S]*?)\r?\n?```\s*$/);
    if (fenced) {
      src = fenced[1];
      add('Removed the Markdown ``` code fence wrapping the document.');
    }

    const firstChar = src.trim().charAt(0);
    if (firstChar !== '' && '{["'.indexOf(firstChar) === -1 && !/[-0-9]/.test(firstChar)) {
      const extracted = extractRoot(src);
      if (extracted !== null) {
        src = extracted;
        add('Extracted the JSON document from surrounding prose.');
      }
    }

    if (looksLikeObjectBody(src)) {
      src = '{' + src + '}';
      add('Wrapped a bare "key: value" fragment in braces so it becomes an object.');
    }

    const n = src.length;
    let out = '';
    let i = 0;
    const stack = [];
    let pendingValue = false;
    let afterColon = false;
    let stringClosed = true;

    const top = () => (stack.length ? stack[stack.length - 1] : null);
    const keyPosition = () => { const t = top(); return !!t && t.type === 'obj' && t.expectKey; };

    const emitValue = () => {
      if (pendingValue) { out += ','; add('Inserted a missing comma between two values.'); }
      pendingValue = true;
      afterColon = false;
      const t = top();
      if (t && t.type === 'obj') t.expectKey = true;
    };

    const flushMissingValue = () => {
      if (afterColon) {
        out += 'null';
        add('Added null for a value that was missing after a colon.');
        pendingValue = true;
        afterColon = false;
        const t = top();
        if (t && t.type === 'obj') t.expectKey = true;
      }
    };

    function skipAt(pos) {
      let p = pos;
      while (p < n) {
        const c = src[p];
        if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { p++; continue; }
        if (c === '/' && src[p + 1] === '/') { p += 2; while (p < n && src[p] !== '\n' && src[p] !== '\r') p++; continue; }
        if (c === '/' && src[p + 1] === '*') { const e = src.indexOf('*/', p + 2); p = e === -1 ? n : e + 2; continue; }
        break;
      }
      return p;
    }
    const skipWs = () => { i = skipAt(i); };
    const nextMeaningful = (pos) => { const p = skipAt(pos); return p < n ? src[p] : ''; };

    function looksLikeKeyAfter(pos) {
      let p = pos;
      while (p < n && (src[p] === ' ' || src[p] === '\t')) p++;
      if (p >= n) return false;
      if (src[p] === '"' || src[p] === "'" || src[p] === '\u201C') {
        p++;
        while (p < n && src[p] !== '"' && src[p] !== "'" && src[p] !== '\n' && src[p] !== '\r') p++;
        p++;
      } else {
        while (p < n && /[\w$-]/.test(src[p])) p++;
        if (src[p] === '"') p++;
      }
      while (p < n && (src[p] === ' ' || src[p] === '\t')) p++;
      return src[p] === ':';
    }

    function isTerminatorAfter(pos) {
      const nx = nextMeaningful(pos);
      return nx === '' || ',}]:\n\r'.indexOf(nx) !== -1 || looksLikeKeyAfter(pos);
    }

    function newlineEndsString(pos) {
      let p = pos;
      if (src[p] === '\r' && src[p + 1] === '\n') p++;
      p++;
      while (p < n && (src[p] === ' ' || src[p] === '\t')) p++;
      if (p >= n) return true;
      return '"\'{}[]\u201C\u201D'.indexOf(src[p]) !== -1;
    }

    function readString(start) {
      stringClosed = false;
      const cls = QUOTE_CLASS[src[start]];
      if (src[start] !== '"') {
        add(cls === 'd'
          ? 'Replaced curly double quotes with straight JSON quotes.'
          : 'Replaced single (or curly single) quotes with double quotes.');
      }
      let j = start + 1;
      out += '"';
      let closed = false;
      while (j < n) {
        const c = src[j];
        if (c === '\\') {
          const nx = src[j + 1];
          if (nx === undefined) { out += '\\\\'; j = n; break; }
          if (cls === 's' && nx === "'") { out += "'"; j += 2; continue; }
          if ('"\\/bfnrtu'.indexOf(nx) !== -1) { out += c + nx; j += 2; continue; }
          if (nx === '\n') { out += '\\n'; j += 2; continue; }
          out += '\\\\'; j += 1; continue;
        }
        if (c === '\n' || c === '\r') {
          if (newlineEndsString(j)) {
            out += '"'; closed = true; stringClosed = true; j += 1;
            add('Closed a string that was missing its closing quote at a line break.');
            break;
          }
          out += '\\n';
          j += (c === '\r' && src[j + 1] === '\n') ? 2 : 1;
          add('Escaped literal newlines inside a string so multi-line text survives.');
          continue;
        }
        if (c === '"' || c === '\u201C' || c === '\u201D') {
          if (cls === 's') { out += '\\"'; j += 1; continue; }
          if (!isTerminatorAfter(j + 1)) {
            out += '\\"'; j += 1;
            add('Escaped an unescaped quote inside a string instead of ending it early.');
            continue;
          }
          out += '"'; closed = true; stringClosed = true; j += 1; break;
        }
        if (c === "'" || c === '\u2018' || c === '\u2019') {
          if (cls === 'd') { out += c; j += 1; continue; }
          if (!isTerminatorAfter(j + 1)) { out += "'"; j += 1; continue; }
          out += '"'; closed = true; stringClosed = true; j += 1; break;
        }
        out += c; j += 1;
      }
      if (!closed) {
        out += '"';
        add('Closed a string that ran to the end of the input without a closing quote.');
      }
      return j;
    }

    const BARE = /[A-Za-z0-9_$+.\-]/;
    function readBare(start) {
      let j = start;
      while (j < n && BARE.test(src[j])) j++;
      return j;
    }

    const LITERALS = { true: 'true', false: 'false', null: 'null' };

    while (i < n) {
      skipWs();
      if (i >= n) break;
      const c = src[i];

      if (QUOTE_CLASS[c]) {
        const wantsKey = keyPosition();
        const mark = out.length;
        const pv = pendingValue;
        const ac = afterColon;
        const ek = top() ? top().expectKey : false;
        emitValue();
        stringClosed = true;
        i = readString(i);
        if (!stringClosed && wantsKey && stack.length > 0) {
          out = out.slice(0, mark);
          pendingValue = pv; afterColon = ac;
          top().expectKey = ek;
          add('Dropped a truncated key fragment at the end of the document.');
        }
        continue;
      }

      if (c === '{') {
        emitValue();
        out += '{'; stack.push({ type: 'obj', expectKey: true });
        pendingValue = false; i++;
        continue;
      }
      if (c === '[') {
        emitValue();
        out += '['; stack.push({ type: 'arr', expectKey: false });
        pendingValue = false; i++;
        continue;
      }
      if (c === '}' || c === ']') {
        const want = c === '}' ? 'obj' : 'arr';
        if (stack.length === 0) {
          i++;
          add('Removed a stray closing ' + (c === '}' ? 'brace' : 'bracket') + ' that had nothing to close.');
          continue;
        }
        if (top().type !== want) {
          flushMissingValue();
          out += stack.pop().type === 'obj' ? '}' : ']';
          pendingValue = true;
          add('Replaced a mismatched closing delimiter with the one the open container required.');
          continue;
        }
        flushMissingValue();
        stack.pop();
        out += c; pendingValue = true; i++;
        continue;
      }
      if (c === ',') {
        const nx = nextMeaningful(i + 1);
        if (nx === '}' || nx === ']') { i++; add('Removed a trailing comma before a closing brace or bracket.'); continue; }
        if (nx === ',') { i++; add('Collapsed a doubled comma.'); continue; }
        flushMissingValue();
        out += ','; pendingValue = false; i++;
        const t = top();
        if (t && t.type === 'obj') t.expectKey = true;
        continue;
      }
      if (c === ':') {
        out += ':'; pendingValue = false; afterColon = true; i++;
        const t = top();
        if (t && t.type === 'obj') t.expectKey = false;
        continue;
      }

      const numTok = (src.slice(i).match(/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/) || [''])[0];
      if (numTok.length > 0) {
        const followedByColon = nextMeaningful(i + numTok.length) === ':';
        const stray = !followedByColon && keyPosition();
        if (followedByColon) {
          emitValue();
          out += JSON.stringify(numTok);
          add('Quoted an unquoted numeric object key (e.g. ' + numTok + ': becomes "' + numTok + '":).');
        } else if (stray) {
          add('Removed the stray numeric token ' + numTok + ' where an object key was expected.');
        } else {
          const tok = numTok[0] === '+' ? numTok.slice(1) : numTok;
          const num = Number(tok);
          emitValue();
          if (!Number.isFinite(num)) {
            out += 'null';
            add('Replaced ' + numTok + ', which has no JSON number representation, with null.');
          } else {
            if (numTok[0] === '+') add('Removed a leading + from a number.');
            out += JSON.stringify(num);
          }
        }
        i += numTok.length;
        continue;
      }

      if (/[A-Za-z_$]/.test(c)) {
        const end = readBare(i);
        const tok = src.slice(i, end);
        const nx = nextMeaningful(end);
        const lower = tok.toLowerCase();
        if (nx === ':') {
          emitValue();
          out += JSON.stringify(tok);
          add('Quoted unquoted object keys (e.g. ' + tok + ': becomes "' + tok + '":).');
        } else if (!nx && keyPosition()) {
          add('Dropped the truncated key fragment ' + JSON.stringify(tok) + ' at the end of an object.');
        } else if (LITERALS[lower] !== undefined) {
          if (lower !== tok) add('Lower-cased a capitalised literal (' + tok + ' becomes ' + lower + ').');
          emitValue(); out += lower;
        } else if (lower === 'undefined' || lower === 'nan' || lower === 'infinity') {
          emitValue(); out += 'null';
          add('Replaced the JavaScript-style literal ' + tok + ' with null — JSON has no equivalent.');
        } else if (lower === 'none') {
          emitValue(); out += 'null';
          add('Replaced the Python literal None with null.');
        } else if (keyPosition()) {
          add('Removed the stray token ' + JSON.stringify(tok) + ' found where an object key was expected.');
        } else {
          emitValue(); out += JSON.stringify(tok);
          add('Quoted an unquoted string value (' + tok + ').');
        }
        i = end;
        continue;
      }

      i++;
    }

    let closes = 0;
    while (stack.length > 0) {
      flushMissingValue();
      out = out.replace(/[ \t\r\n]*,$/, '');
      out += stack.pop().type === 'obj' ? '}' : ']';
      closes++;
    }
    if (closes > 0) {
      add('Added ' + closes + ' missing closing ' + (closes === 1 ? 'delimiter' : 'delimiters') + ' to balance the document.');
    }

    return { text: out, fixes };
  }

  function positionIn(text, pos) {
    const before = text.slice(0, pos).split('\n');
    return 'line ' + before.length + ', column ' + (before[before.length - 1].length + 1);
  }

  function indentChoice() {
    const choice = $('indent').value;
    return choice === 'tab' ? '\t' : parseInt(choice, 10);
  }

  function render() {
    if (lastValue === null) return;
    const result = repairJSON(lastValue);
    let parsed = null;
    let err = null;
    try { parsed = JSON.parse(result.text); } catch (e) { err = e; }

    const fs = $('fixes-section');
    $('fixes').innerHTML = '';
    if (result.fixes.length) {
      result.fixes.forEach(function (f) {
        const li = document.createElement('li');
        li.textContent = f;
        $('fixes').appendChild(li);
      });
      fs.style.display = 'block';
    } else {
      fs.style.display = 'none';
    }

    if (err) {
      let msg = err.message;
      const m = msg.match(/position (\d+)/);
      if (m) msg += '  (' + positionIn(result.text, parseInt(m[1], 10)) + ')';
      $('err-out').textContent =
        'This input could not be repaired automatically.\n\n' +
        msg + '\n\n' +
        'Most often this means the damage is ambiguous — two or more reasonable\n' +
        'readings exist and guessing one silently would be worse than stopping.\n' +
        'The repaired text attempted was:\n\n' + result.text;
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
      return;
    }

    $('err-section').style.display = 'none';
    $('out').textContent = JSON.stringify(parsed, null, indentChoice());
    $('out-section').style.display = 'block';

    if (result.fixes.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'No repairs were needed — the input was already valid JSON.';
      $('fixes').appendChild(li);
      fs.style.display = 'block';
    }
  }

  $('repair').addEventListener('click', function () {
    const raw = $('input').value;
    if (!raw.trim()) { showToast('Paste the broken JSON first.'); return; }
    lastValue = raw;
    render();
  });

  $('indent').addEventListener('change', function () { if (lastValue !== null) render(); });

  $('sample').addEventListener('click', function () {
    $('input').value = [
      "Sure! Here's the data you asked for:",
      '',
      '```json',
      '{',
      '  // users are ordered by signup date',
      '  users: [',
      '    { id: 1, name: "Ada Lovelace", roles: ["admin", "dev"], active: true, },',
      '    { id: 2, name: "Alan Turing", roles: [], manager: undefined, last_login: null },',
      "    { id: 3, name: 'Grace Hopper', roles: [\"dev\"], notes: “COBOL”, score: NaN }",
      '  ],',
      '  total: 3,',
      '  next_cursor: "eyJvZmZzZXQiOjN9",',
      '}',
      '```',
      '',
      'Let me know if you need anything else.',
    ].join('\n');
    lastValue = null;
    $('err-section').style.display = 'none';
    $('out-section').style.display = 'none';
    $('fixes-section').style.display = 'none';
  });

  $('clear').addEventListener('click', function () {
    $('input').value = '';
    lastValue = null;
    $('fixes-section').style.display = 'none';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });

  $('copy').addEventListener('click', async function () {
    try {
      await navigator.clipboard.writeText($('out').textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(function () { $('copy').textContent = 'Copy'; }, 1200);
    } catch (e) {
      $('copy').textContent = 'Failed';
      setTimeout(function () { $('copy').textContent = 'Copy'; }, 1200);
    }
  });
})();

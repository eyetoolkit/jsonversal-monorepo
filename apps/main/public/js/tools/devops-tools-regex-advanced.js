(function () {
  const $ = id => document.getElementById(id);

  const PRESETS = {
    email: ['\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z]{2,}\\b', 'gi'],
    phone: ['\\+?\\d{1,3}[-.\\s]?\\(?\\d{3}\\)?[-.\\s]?\\d{3}[-.\\s]?\\d{4}', 'g'],
    url: ['https?:\\/\\/[\\w\\-._~:/?#[\\]@!$&\'()*+,;=%]+', 'gi'],
    ipv4: ['\\b(?:(?:25[0-5]|2[0-4]\\d|[01]?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|[01]?\\d?\\d)\\b', 'g'],
    uuid: ['[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'gi'],
    date: ['\\d{4}-\\d{2}-\\d{2}', 'g']
  };

  function testRegex() {
    $('explainBox').style.display = 'none';
    const pattern = $('pattern').value;
    const flags = $('flags').value;
    const text = $('text').value;
    const box = $('matches');

    let re;
    try { re = new RegExp(pattern, flags); }
    catch (e) { box.innerHTML = `<div class="err">Invalid regex: ${e.message}</div>`; return; }

    if (!re.global) re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');

    const matches = [];
    let m;
    try {
      while ((m = re.exec(text)) !== null) {
        matches.push({
          full: m[0],
          index: m.index,
          end: m.index + m[0].length,
          groups: m.slice(1)
        });
        if (m[0].length === 0) re.lastIndex++;
        if (matches.length > 200) break;
      }
    } catch (e) { box.innerHTML = `<div class="err">Match error: ${e.message}</div>`; return; }

    if (matches.length === 0) { box.innerHTML = '<span class="text-muted">No matches found</span>'; return; }

    box.innerHTML = `<strong>${matches.length}</strong> match${matches.length > 1 ? 'es' : ''} found:<hr style="border:none;border-top:1px solid var(--border);margin:8px 0;">` +
      matches.map((match, i) => {
        let html = `<div class="match-row"><span class="text-dim">#${i+1}</span> <code>${escapeHtml(match.full)}</code> <span class="text-dim">[${match.index}..${match.end}]</span>`;
        if (match.groups.length > 0) {
          html += `<div class="groups">${match.groups.map((g, gi) => `$${gi+1}: ${escapeHtml(g ?? '(undefined)')}`).join(' · ')}</div>`;
        }
        html += '</div>';
        return html;
      }).join('');
  }

  function escapeHtml(s) {
    return String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  }

  function explainRegex() {
    const pattern = $('pattern').value;
    const box = $('explainContent');
    const expl = [];
    let i = 0;
    while (i < pattern.length) {
      const c = pattern[i];
      if (c === '\\') {
        const next = pattern[i+1] || '';
        const map = { d: 'Any digit (0-9)', D: 'Any non-digit', w: 'Word char (letters, digits, _)', W: 'Non-word char', s: 'Whitespace', S: 'Non-whitespace', b: 'Word boundary', B: 'Non-boundary', n: 'Newline', r: 'Carriage return', t: 'Tab', '.': 'Literal dot' };
        expl.push({ token: '\\' + next, desc: map[next] || 'Escape sequence' });
        i += 2; continue;
      }
      if (c === '.') { expl.push({ token: '.', desc: 'Any character except newline' }); i++; continue; }
      if (c === '^') { expl.push({ token: '^', desc: 'Start of string/line' }); i++; continue; }
      if (c === '$') { expl.push({ token: '$', desc: 'End of string/line' }); i++; continue; }
      if (c === '*') { expl.push({ token: '*', desc: '0 or more (greedy)' }); i++; continue; }
      if (c === '+') { expl.push({ token: '+', desc: '1 or more (greedy)' }); i++; continue; }
      if (c === '?') { expl.push({ token: '?', desc: '0 or 1, or makes quantifier non-greedy' }); i++; continue; }
      if (c === '(') { expl.push({ token: '(', desc: 'Start group' }); i++; continue; }
      if (c === ')') { expl.push({ token: ')', desc: 'End group' }); i++; continue; }
      if (c === '[') {
        let j = i + 1; let body = ''; while (j < pattern.length && pattern[j] !== ']') { body += pattern[j]; j++; }
        expl.push({ token: '[' + body + ']', desc: 'Character class matching one of: ' + body });
        i = j + 1; continue;
      }
      if (c === '{') {
        let j = i + 1; let body = ''; while (j < pattern.length && pattern[j] !== '}') { body += pattern[j]; j++; }
        const [a, b] = body.split(',').map(x => x.trim());
        let desc = `Exactly ${a} times`;
        if (body.includes(',')) { desc = b ? `${a} to ${b} times` : `${a} or more times`; }
        expl.push({ token: '{' + body + '}', desc });
        i = j + 1; continue;
      }
      expl.push({ token: c, desc: 'Literal character "' + c + '"' });
      i++;
    }
    box.innerHTML = expl.map(e => `<div class="explain-item"><span class="explain-token"><code>${escapeHtml(e.token)}</code></span><span>${e.desc}</span></div>`).join('');
    $('explainBox').style.display = '';
  }

  $('test').addEventListener('click', testRegex);
  $('explain').addEventListener('click', explainRegex);
  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [p, f] = PRESETS[btn.dataset.preset];
      $('pattern').value = p; $('flags').value = f;
      $('test').click();
    });
  });

  // default test text
  $('text').value = 'Contact us at support@example.com or sales@demo.org for help.\nPhone: +1-555-123-4567, 555.987.6543\nVisit https://jsonversal.com/tools or jsonversal.com.\nServer: 192.168.1.100, Gateway: 10.0.0.1\nRequest ID: 550e8400-e29b-41d4-a716-446655440000';
  setTimeout(testRegex, 100);
})();

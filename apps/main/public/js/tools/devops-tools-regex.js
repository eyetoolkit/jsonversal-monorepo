(function () {
  const $ = (id) => document.getElementById(id);
  const PALETTE = ['#10b981', '#f59e0b', '#ef4444', '#6366f1', '#06b6d4', '#ec4899'];

  function run() {
    const pat = $('pattern').value;
    const flags = $('flags').value;
    const text = $('input').value;
    let re;
    try { re = new RegExp(pat, flags); }
    catch (e) {
      $('result').innerHTML = '<span style="color:var(--danger)">Invalid regex: ' + e.message + '</span>';
      $('groups').textContent = '—';
      return;
    }
    const matches = [];
    let m;
    if (flags.includes('g')) {
      while ((m = re.exec(text)) !== null) { matches.push(m); if (m.index === re.lastIndex) re.lastIndex++; }
    } else {
      m = re.exec(text); if (m) matches.push(m);
    }

    // Build highlighted HTML
    const parts = [];
    let cursor = 0;
    matches.forEach((match, idx) => {
      if (match.index > cursor) parts.push({ kind: 'text', value: text.slice(cursor, match.index) });
      parts.push({ kind: 'match', value: match[0], idx });
      cursor = match.index + match[0].length;
    });
    if (cursor < text.length) parts.push({ kind: 'text', value: text.slice(cursor) });
    $('result').innerHTML = parts.map(p => p.kind === 'match'
      ? `<mark style="background:${PALETTE[p.idx % PALETTE.length]};color:#000;border-radius:3px;padding:0 2px;">${escapeHtml(p.value)}</mark>`
      : escapeHtml(p.value)).join('') || '(no match)';

    // Summarize capture groups
    if (matches.length === 0) { $('groups').textContent = '—'; return; }
    const lines = matches.map((match, i) => {
      const groups = match.slice(1).map((g, gi) => `  $${gi+1}=${JSON.stringify(g)}`).join('\n');
      return `#${i+1} full=${JSON.stringify(match[0])}\n${groups || '  (no named capture groups)'}`;
    });
    $('groups').textContent = lines.join('\n\n');
  }

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  $('test').addEventListener('click', run);
  [$('pattern'), $('flags'), $('input')].forEach(el => el.addEventListener('input', () => run()));
  if (typeof document !== 'undefined') run();
})();

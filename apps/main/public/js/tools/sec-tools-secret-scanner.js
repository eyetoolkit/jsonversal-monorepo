(function () {
  const $ = id => document.getElementById(id);
  let text = '';
  let kept = [];

  const PATTERNS = [
    { label: 'AWS Access Key ID', re: /AKIA[0-9A-Z]{16}/g },
    { label: 'GitHub PAT', re: /ghp_[0-9A-Za-z]{36}|github_pat_[0-9A-Za-z_]{82}/g },
    { label: 'GitLab PAT', re: /glpat-[0-9A-Za-z\-_]{20}/g },
    { label: 'Stripe API Key', re: /sk_(?:live|test)_[0-9A-Za-z]{24}/g },
    { label: 'Slack Token', re: /xox[baprs]-[0-9A-Za-z-]{10,}/g },
    { label: 'OpenAI API Key', re: /sk-[0-9A-Za-z]{20,}/g },
    { label: 'Google API Key', re: /AIza[0-9A-Za-z_\-]{35}/g },
    { label: 'Private Key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----[\s\S]{0,4000}?-----END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
    { label: 'JWT', re: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g }
  ];

  function findAll(re, source) {
    const r = new RegExp(re.source, re.flags.indexOf('g') === -1 ? re.flags + 'g' : re.flags);
    const out = [];
    let m;
    while ((m = r.exec(source)) !== null) {
      if (m[0].length === 0) { r.lastIndex++; continue; }
      out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
    }
    return out;
  }

  function shannon(s) {
    const counts = {};
    for (const ch of s) counts[ch] = (counts[ch] || 0) + 1;
    let e = 0;
    for (const c in counts) {
      const p = counts[c] / s.length;
      e -= p * Math.log2(p);
    }
    return e;
  }

  function isCovered(start, end) {
    for (const k of kept) if (start < k.end && end > k.start) return true;
    return false;
  }

  function lineCol(index) {
    let line = 1, lastNL = -1;
    for (let i = 0; i < index && i < text.length; i++) {
      if (text[i] === '\n') { line++; lastNL = i; }
    }
    return { line: line, col: index - lastNL };
  }

  function doScan() {
    text = $('input').value;
    if (!text.trim()) { showErr('Paste some text to scan first.'); return null; }
    hideErr();

    const findings = [];
    for (const p of PATTERNS) {
      for (const f of findAll(p.re, text)) findings.push({ label: p.label, start: f.start, end: f.end, text: f.text });
    }

    // AWS secret access key: 40-char base64-ish token near "aws" / "secret"
    for (const f of findAll(/[A-Za-z0-9+/]{40}=?/g, text)) {
      const before = f.start > 0 ? text[f.start - 1] : '';
      const after = f.end < text.length ? text[f.end] : '';
      if (/[A-Za-z0-9+/]/.test(before)) continue;
      if (/[A-Za-z0-9+/=]/.test(after)) continue;
      const ctx = text.slice(Math.max(0, f.start - 160), Math.min(text.length, f.end + 160));
      if (/aws|secret access|access key/i.test(ctx)) {
        findings.push({ label: 'AWS Secret Access Key', start: f.start, end: f.end, text: f.text });
      }
    }

    // de-duplicate overlapping ranges, most specific (longer) first
    findings.sort((a, b) => a.start - b.start || b.end - a.end);
    kept = [];
    for (const f of findings) {
      if (kept.length && f.start < kept[kept.length - 1].end) continue;
      kept.push(f);
    }

    // optional generic high-entropy pass
    if ($('entropy').checked) {
      const candidates = [];
      for (const f of findAll(/[0-9a-fA-F]{32,}/g, text)) {
        const before = f.start > 0 ? text[f.start - 1] : '';
        const after = f.end < text.length ? text[f.end] : '';
        if (/[0-9a-fA-F]/.test(before) || /[0-9a-fA-F]/.test(after)) continue;
        if (shannon(f.text) >= 3.5) candidates.push({ label: 'High-entropy hex (32+ chars)', start: f.start, end: f.end, text: f.text });
      }
      for (const f of findAll(/[A-Za-z0-9+/]{32,}={0,2}/g, text)) {
        const before = f.start > 0 ? text[f.start - 1] : '';
        const after = f.end < text.length ? text[f.end] : '';
        if (/[A-Za-z0-9+/=]/.test(before) || /[A-Za-z0-9+/=]/.test(after)) continue;
        if (/^[0-9a-fA-F]+$/.test(f.text)) continue;
        if (shannon(f.text) >= 4.0) candidates.push({ label: 'High-entropy string (32+ chars)', start: f.start, end: f.end, text: f.text });
      }
      candidates.sort((a, b) => a.start - b.start || b.end - a.end);
      for (const c of candidates) {
        if (isCovered(c.start, c.end)) continue;
        kept.push(c);
      }
      kept.sort((a, b) => a.start - b.start);
    }
    return kept;
  }

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function displaySnippet(full, mask) {
    if (mask) {
      if (full.length <= 12) return full;
      return full.slice(0, 4) + '****' + full.slice(-4);
    }
    if (full.length <= 40) return full;
    return full.slice(0, 18) + '…' + full.slice(-18);
  }

  function renderMatches() {
    const mask = $('mask').checked;
    const lineCount = text ? text.split('\n').length : 0;
    $('summary').textContent = 'Scanned ' + lineCount + ' lines: found ' + kept.length + ' potential secret' + (kept.length === 1 ? '' : 's') + '. Click a row to copy the full secret.';
    const rows = [];
    for (let i = 0; i < kept.length; i++) {
      const m = kept[i];
      const pos = lineCol(m.start);
      rows.push(
        '<div class="match-row" data-i="' + i + '" title="Click to copy the full secret">' +
        '<span class="match-pos">' + pos.line + ':' + pos.col + '</span>' +
        '<span class="match-label">' + esc(m.label) + '</span>' +
        '<code class="match-snip">' + esc(displaySnippet(m.text, mask)) + '</code>' +
        '</div>'
      );
    }
    $('matches').innerHTML = rows.join('') || '<div class="text-dim" style="padding:6px 0;">No secrets found  — this looks clean.</div>';
    $('out-section').style.display = 'block';
  }

  function showOut() {
    $('out-section').style.display = 'block';
  }
  function showErr(msg) {
    $('err-out').textContent = msg;
    $('err-section').style.display = 'block';
  }
  function hideErr() {
    $('err-section').style.display = 'none';
  }

  $('scan').addEventListener('click', () => {
    if (!doScan()) return;
    renderMatches();
  });

  $('redact').addEventListener('click', () => {
    if (!doScan()) return;
    renderMatches();
    let out = text;
    for (let i = kept.length - 1; i >= 0; i--) {
      const m = kept[i];
      out = out.slice(0, m.start) + '[REDACTED:' + m.label + ']' + out.slice(m.end);
    }
    $('output').textContent = out || '—';
    showOut();
  });

  $('mask').addEventListener('change', () => {
    if ($('out-section').style.display !== 'none') renderMatches();
  });

  $('entropy').addEventListener('change', () => {
    if ($('out-section').style.display !== 'none' && $('input').value.trim()) {
      if (!doScan()) return;
      renderMatches();
    }
  });

  $('copy-out').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('output').textContent);
      $('copy-out').textContent = 'Copied!';
      setTimeout(() => { $('copy-out').textContent = 'Copy redacted text'; }, 1200);
    } catch {}
  });

  $('matches').addEventListener('click', e => {
    const row = e.target.closest('.match-row');
    if (!row) return;
    const m = kept[parseInt(row.dataset.i, 10)];
    if (!m) return;
    navigator.clipboard.writeText(m.text).then(() => {
      const snip = row.querySelector('.match-snip');
      snip.textContent = 'Copied!';
      setTimeout(() => { snip.textContent = displaySnippet(m.text, $('mask').checked); }, 900);
    }).catch(() => {});
  });
})();

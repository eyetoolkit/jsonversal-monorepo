(function () {
  const $ = id => document.getElementById(id);
  const MAX64 = (1n << 64n) - 1n;

  function toggleFields() {
    const ascii = $('interpret').value === 'ascii';
    $('int-fields').style.display = ascii ? 'none' : 'flex';
    $('ascii-fields').style.display = ascii ? 'flex' : 'none';
  }
  $('interpret').addEventListener('change', toggleFields);
  toggleFields();

  function parseBigInt(str, base) {
    let s = str.trim();
    if (!s) throw new Error('Enter a value first.');
    const neg = s.startsWith('-');
    if (neg) s = s.slice(1);
    let b = base;
    const lower = s.toLowerCase();
    if (lower.startsWith('0x')) { b = 16; s = s.slice(2); }
    else if (lower.startsWith('0b')) { b = 2; s = s.slice(2); }
    else if (lower.startsWith('0o')) { b = 8; s = s.slice(2); }
    if (!s) throw new Error('No digits after the base prefix.');
    const digits = '0123456789abcdef'.slice(0, b);
    let v = 0n;
    for (const ch of s.toLowerCase()) {
      const d = digits.indexOf(ch);
      if (d < 0) throw new Error("Invalid digit '" + ch + "' for base " + b + ".");
      v = v * BigInt(b) + BigInt(d);
    }
    if (v > MAX64) throw new Error('Value exceeds 64 bits (max ' + MAX64 + ').');
    return neg ? -v : v;
  }

  function groupBin(bin) {
    const pad = bin.length % 4 ? '0'.repeat(4 - (bin.length % 4)) : '';
    return (pad + bin).match(/.{1,4}/g).join(' ');
  }

  function renderResults(rows) {
    const wrap = $('results');
    wrap.innerHTML = '';
    for (const r of rows) {
      const row = document.createElement('div');
      row.className = 'result-row';
      const label = document.createElement('span');
      label.className = 'text-muted result-label';
      label.textContent = r.label;
      const code = document.createElement('code');
      code.textContent = r.value;
      const btn = document.createElement('button');
      btn.className = 'ghost';
      btn.textContent = 'Copy';
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(r.value);
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
        } catch {}
      });
      row.append(label, code, btn);
      wrap.appendChild(row);
    }
  }

  function convert() {
    try {
      let value = null;
      let asciiNote = '';
      if ($('interpret').value === 'ascii') {
        const text = $('ascii').value;
        if (!text) throw new Error('Enter some text first.');
        if (text.length <= 8) {
          let v = 0n;
          for (const ch of text) v = (v << 8n) | BigInt(ch.charCodeAt(0));
          value = v;
        } else {
          asciiNote = 'Text is ' + text.length + ' chars (> 8)  — cannot fit in 64 bits; showing per-char codes instead.';
        }
      } else {
        value = parseBigInt($('value').value, parseInt($('base').value, 10));
      }

      const rows = [];
      const prefixes = $('prefixes').checked;

      if (value !== null) {
        const neg = value < 0n;
        const abs = neg ? -value : value;
        const bin = abs.toString(2);
        const bitLen = bin.length || 1;
        const sign = neg ? '-' : '';
        rows.push({ label: 'Binary', value: (prefixes ? '0b' : '') + sign + groupBin(bin) });
        rows.push({ label: 'Octal', value: (prefixes ? '0o' : '') + sign + abs.toString(8) });
        rows.push({ label: 'Decimal', value: value.toString(10) });
        rows.push({ label: 'Hex', value: (prefixes ? '0x' : '') + sign + abs.toString(16).toUpperCase() });
        rows.push({ label: 'Bit length', value: bitLen + ' bit' + (bitLen > 1 ? 's' : '') });
        rows.push({ label: 'Unsigned 64-bit max', value: MAX64.toString(10) });
        if (!neg && value <= 0x10FFFFn) {
          rows.push({
            label: 'Character',
            value: String.fromCodePoint(Number(value)) + '  (U+' + value.toString(16).toUpperCase().padStart(4, '0') + ')',
          });
        }
        if (!neg) {
          const signed = [];
          for (const w of [8, 16, 32, 64]) {
            if (value < (1n << BigInt(w))) {
              const sv = value >= (1n << BigInt(w - 1)) ? value - (1n << BigInt(w)) : value;
              signed.push(w + '-bit: ' + sv);
            }
          }
          if (signed.length) rows.push({ label: "Signed (2's complement)", value: signed.join('   ') });
        }
        if (asciiNote) rows.push({ label: 'Note', value: asciiNote });
      } else {
        const text = $('ascii').value;
        const parts = [];
        for (const ch of text) {
          parts.push(ch + ' = U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + ' (' + ch.charCodeAt(0) + ')');
        }
        rows.push({ label: 'Char codes', value: parts.join('   ') });
        rows.push({ label: 'Note', value: asciiNote });
      }

      renderResults(rows);
      $('err-section').style.display = 'none';
      $('out-section').style.display = 'block';
    } catch (e) {
      $('err-out').textContent = e.message;
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
    }
  }

  $('convert').addEventListener('click', convert);
  $('value').addEventListener('keydown', e => { if (e.key === 'Enter') convert(); });
  $('ascii').addEventListener('keydown', e => { if (e.key === 'Enter') convert(); });
})();

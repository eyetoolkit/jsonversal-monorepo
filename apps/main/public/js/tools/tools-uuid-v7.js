  (function () {
    function uuidv7() {
      const ts = Date.now();
      const tsHex = ts.toString(16).padStart(12, '0');
      const rand = crypto.getRandomValues(new Uint8Array(10));
      const randHex = Array.from(rand).map(b => b.toString(16).padStart(2, '0')).join('');
      const bytes = (tsHex + randHex).slice(0, 32).split('');
      bytes[12] = '7';
      const v = parseInt(bytes[17], 16);
      bytes[17] = ((v & 0x3) | 0x8).toString(16);
      const hex = bytes.join('');
      return [
          hex.slice(0,8), hex.slice(8,12), hex.slice(12,16),
          hex.slice(16,20), hex.slice(20,32)
        ].join('-');
    }
    function format(uuid, mode) {
      if (mode === 'upper') return uuid.toUpperCase();
      if (mode === 'no-hyphens') return uuid.replace(/-/g, '');
      if (mode === 'urn') return 'urn:uuid:' + uuid;
      return uuid;
    }
    const $ = (id) => document.getElementById(id);
    $('gen').addEventListener('click', function () {
      const n = Math.max(1, Math.min(100, parseInt($('count').value, 10) || 5));
      const mode = $('format').value;
      const list = [];
      for (let i = 0; i < n; i++) list.push(format(uuidv7(), mode));
      $('output-text').textContent = list.join('\n');
    });
    $('decode-btn').addEventListener('click', function () {
      const raw = $('decode-input').value.trim().replace(/[^0-9a-fA-F]/g, '');
      if (raw.length < 16) { $('decode-out-text').textContent = 'Invalid UUID'; return; }
      const tsHex = raw.slice(0, 12);
      const ms = parseInt(tsHex, 16);
      const d = new Date(ms);
      const lines = [
        'UTC:   ' + d.toISOString(),
        'Local: ' + d.toString(),
        'Unix ms:  ' + ms,
        'Unix sec: ' + Math.floor(ms / 1000),
      ];
      $('decode-out-text').textContent = lines.join('\n');
    });
  })();

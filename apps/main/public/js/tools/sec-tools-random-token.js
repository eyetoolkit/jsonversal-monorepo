(function () {
  const $ = id => document.getElementById(id);

  function randomBytes(n) {
    const b = new Uint8Array(n);
    crypto.getRandomValues(b);
    return b;
  }
  function toHex(bytes, upper) {
    let s = '';
    for (const b of bytes) s += b.toString(16).padStart(2, '0');
    return upper ? s.toUpperCase() : s;
  }
  function toB64(bytes) {
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  }
  function toB64Url(bytes) {
    return toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function toUUID(bytes) {
    const hex = toHex(bytes);
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  function encode(bytes, enc) {
    switch (enc) {
      case 'hex': return toHex(bytes, false);
      case 'hex-upper': return toHex(bytes, true);
      case 'base64': return toB64(bytes);
      case 'base64url': return toB64Url(bytes);
      case 'uuid': return toUUID(bytes);
      default: return toHex(bytes, false);
    }
  }

  let tokens = [];

  function run() {
    const enc = $('enc').value;
    const count = parseInt($('count').value, 10);
    const err = $('err');
    err.style.display = 'none';

    const isUuid = enc === 'uuid';
    const len = isUuid ? 16 : parseInt($('len').value, 10);

    if (isNaN(count) || count < 1 || count > 10) { showToast('Count must be a number between 1 and 10.'); return; }
    if (!isUuid && (isNaN(len) || len < 4 || len > 128)) { showToast('Length must be a number between 4 and 128 bytes.'); return; }

    tokens = [];
    for (let i = 0; i < count; i++) {
      tokens.push(encode(randomBytes(len), enc));
    }
    $('out').innerHTML = tokens.map((t, i) =>
      '<div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--border);">' +
      '<code style="flex:1;white-space:pre-wrap;word-break:break-all;">' + t + '</code>' +
      '<button class="ghost" style="white-space:nowrap;" data-index="' + i + '">Copy</button>' +
      '</div>'
    ).join('');
    $('out').style.display = 'block';
    $('copy-all').style.display = 'inline-block';
  }

  $('enc').addEventListener('change', () => {
    const isUuid = $('enc').value === 'uuid';
    $('len').disabled = isUuid;
    $('len-note').style.display = isUuid ? 'block' : 'none';
  });
  $('gen').addEventListener('click', run);

  $('out').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-index]');
    if (!btn) return;
    const i = parseInt(btn.dataset.index, 10);
    try {
      await navigator.clipboard.writeText(tokens[i]);
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
    } catch {}
  });

  $('copy-all').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(tokens.join('\n'));
      $('copy-all').textContent = 'Copied all!';
      setTimeout(() => { $('copy-all').textContent = 'Copy all'; }, 1200);
    } catch {}
  });
})();

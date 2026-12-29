(function () {
  const $ = id => document.getElementById(id);
  const enc = new TextEncoder();

  function toHex(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function toB64(buf) {
    const bin = Array.from(new Uint8Array(buf)).map(b => String.fromCharCode(b)).join('');
    return btoa(bin);
  }

  async function run() {
    const msg = $('msg').value;
    const secret = $('secret').value;
    const algo = $('algo').value;
    const err = $('err');
    err.style.display = 'none';
    if (!msg) { showToast('Please enter a message.'); return; }
    if (!secret) { showToast('Please enter a secret key.'); return; }

    try {
      const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: algo }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
      $('hex-out').textContent = toHex(sig);
      $('b64-out').textContent = toB64(sig);
      $('hex-out').style.display = 'block';
      $('b64-out').style.display = 'block';
      $('copy-hex').style.display = 'inline-block';
      $('copy-b64').style.display = 'inline-block';
    } catch (e) {
      err.textContent = 'Error: ' + e.message;
      err.style.display = 'block';
    }
  }

  $('compute').addEventListener('click', run);

  $('copy-hex').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('hex-out').textContent);
      $('copy-hex').textContent = 'Copied!';
      setTimeout(() => { $('copy-hex').textContent = 'Copy hex'; }, 1200);
    } catch {}
  });
  $('copy-b64').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('b64-out').textContent);
      $('copy-b64').textContent = 'Copied!';
      setTimeout(() => { $('copy-b64').textContent = 'Copy base64'; }, 1200);
    } catch {}
  });
})();

(function () {
  const $ = id => document.getElementById(id);
  let publicKey = null, privateKey = null;

  function bufToB64(buf) {
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToBuf(b64) {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function pem(type, b64) {
    const lines = b64.match(/.{1,64}/g) || [];
    return '-----BEGIN ' + type + ' KEY-----\n' + lines.join('\n') + '\n-----END ' + type + ' KEY-----';
  }

  $('gen').addEventListener('click', async () => {
    const bits = parseInt($('bits').value, 10);
    const status = $('gen-status');
    status.textContent = 'Generating… this can take a few seconds.';
    try {
      const pair = await crypto.subtle.generateKey(
        { name: 'RSA-OAEP', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
        true,
        ['encrypt', 'decrypt']
      );
      publicKey = pair.publicKey;
      privateKey = pair.privateKey;
      const spki = await crypto.subtle.exportKey('spki', publicKey);
      const pkcs8 = await crypto.subtle.exportKey('pkcs8', privateKey);
      $('pub').textContent = pem('PUBLIC', bufToB64(spki));
      $('priv').textContent = pem('PRIVATE', bufToB64(pkcs8));
      $('keys-section').style.display = 'block';
      $('crypto-section').style.display = 'block';
      status.textContent = `Generated ${bits}-bit RSA key pair.`;
    } catch (e) {
      status.textContent = 'Generation failed: ' + e.message;
    }
  });

  $('encrypt').addEventListener('click', async () => {
    const plain = $('plain').value;
    $('crypto-err').style.display = 'none';
    if (!publicKey) { $('crypto-err').textContent = 'Generate a key pair first.'; $('crypto-err').style.display = 'block'; return; }
    try {
      const enc = await crypto.subtle.encrypt(
        { name: 'RSA-OAEP' },
        publicKey,
        new TextEncoder().encode(plain)
      );
      $('cipher').value = bufToB64(enc);
    } catch (e) {
      $('crypto-err').textContent = 'Encryption failed: ' + e.message;
      $('crypto-err').style.display = 'block';
    }
  });

  $('decrypt').addEventListener('click', async () => {
    $('crypto-err').style.display = 'none';
    if (!privateKey) { $('crypto-err').textContent = 'Generate a key pair first.'; $('crypto-err').style.display = 'block'; return; }
    const cipher = $('cipher').value.trim();
    if (!cipher) { $('crypto-err').textContent = 'Paste base64 ciphertext first.'; $('crypto-err').style.display = 'block'; return; }
    try {
      const dec = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, privateKey, b64ToBuf(cipher));
      $('plain').value = new TextDecoder().decode(dec);
    } catch (e) {
      $('crypto-err').textContent = 'Decryption failed  — wrong key or corrupt ciphertext: ' + e.message;
      $('crypto-err').style.display = 'block';
    }
  });

  $('copy-pub').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('pub').textContent); $('copy-pub').textContent = 'Copied!'; setTimeout(() => { $('copy-pub').textContent = 'Copy public'; }, 1200); } catch {}
  });
  $('copy-priv').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('priv').textContent); $('copy-priv').textContent = 'Copied!'; setTimeout(() => { $('copy-priv').textContent = 'Copy private'; }, 1200); } catch {}
  });
  $('copy-cipher').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('cipher').value); $('copy-cipher').textContent = 'Copied!'; setTimeout(() => { $('copy-cipher').textContent = 'Copy ciphertext'; }, 1200); } catch {}
  });
})();

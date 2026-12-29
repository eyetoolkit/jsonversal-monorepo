(function(){
  const $ = id => document.getElementById(id);
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  async function deriveKey(pass, salt, size) {
    const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(pass), { name: 'PBKDF2' }, false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: $('algo').value, length: size },
      false,
      ['encrypt', 'decrypt']
    );
  }

  function b64(bytes) {
    const bin = Array.from(new Uint8Array(bytes)).map(b => String.fromCharCode(b)).join('');
    return btoa(bin);
  }
  function b64toBytes(s) {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function doEncrypt() {
    const algo = $('algo').value;
    const keysize = +$('keysize').value;
    const pass = $('pass').value.trim();
    const plain = $('input').value;
    if (!pass) { $('out').textContent = 'Error: passphrase required'; return; }

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const ivLen = algo === 'AES-GCM' ? 12 : 16;
    const iv = crypto.getRandomValues(new Uint8Array(ivLen));
    const key = await deriveKey(pass, salt, keysize);

    const params = algo === 'AES-GCM'
      ? { name: 'AES-GCM', iv }
      : { name: 'AES-CBC', iv };

    const ct = await crypto.subtle.encrypt(params, key, enc.encode(plain));

    const blob = new Uint8Array(salt.length + iv.length + ct.byteLength);
    blob.set(salt, 0);
    blob.set(iv, salt.length);
    blob.set(new Uint8Array(ct), salt.length + iv.length);
    $('out').textContent = b64(blob);
  }

  async function doDecrypt() {
    const algo = $('algo').value;
    const keysize = +$('keysize').value;
    const pass = $('pass').value.trim();
    const blob = b64toBytes($('input').value.trim());
    if (!pass) { $('out').textContent = 'Error: passphrase required'; return; }

    const salt = blob.slice(0, 16);
    const ivLen = algo === 'AES-GCM' ? 12 : 16;
    const iv = blob.slice(16, 16 + ivLen);
    const ct = blob.slice(16 + ivLen);

    const key = await deriveKey(pass, salt, keysize);
    const params = algo === 'AES-GCM'
      ? { name: 'AES-GCM', iv }
      : { name: 'AES-CBC', iv };

    try {
      const pt = await crypto.subtle.decrypt(params, key, ct);
      $('out').textContent = dec.decode(pt);
    } catch (e) {
      $('out').textContent = 'Decryption failed. Wrong passphrase, wrong algo, or corrupted data.';
    }
  }

  $('encrypt').addEventListener('click', doEncrypt);
  $('decrypt').addEventListener('click', doDecrypt);
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('out').textContent); $('copy').textContent='Copied!'; setTimeout(()=>$('copy').textContent='Copy',1200); } catch {}
  });
})();

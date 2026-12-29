(function () {
  const $ = id => document.getElementById(id);
  const ALGS = { HS256: { hash: 'SHA-256', node: 'sha256', minKey: 32 }, HS384: { hash: 'SHA-384', node: 'sha384', minKey: 48 }, HS512: { hash: 'SHA-512', node: 'sha512', minKey: 64 } };
  let signedPair = null;

  function b64url(s) {
    return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function parseObject(text, label) {
    const val = JSON.parse(text);
    if (val === null || typeof val !== 'object' || Array.isArray(val)) {
      throw new Error(label + ' must be a JSON object (RFC 7515/7519), not null, an array or a primitive.');
    }
    return val;
  }

  function markStale() {
    if (!signedPair || $('out-section').style.display === 'none') return;
    const nowPair = $('header').value.trim() + '.' + $('payload').value.trim();
    $('stale').style.display = nowPair !== signedPair ? 'block' : 'none';
  }

  $('sign').addEventListener('click', async () => {
    const headerRaw = $('header').value.trim();
    const payloadRaw = $('payload').value.trim();
    const secret = $('secret').value;
    $('err-section').style.display = 'none';
    try {
      if (!secret) {
        showToast('Enter a secret to sign with.');
        return;
      }
      const header = parseObject(headerRaw, 'Header');
      const payload = parseObject(payloadRaw, 'Payload');
      const alg = header.alg;
      if (!Object.prototype.hasOwnProperty.call(ALGS, alg)) {
        throw new Error('Only HS256, HS384, HS512 are supported in-browser.');
      }
      const spec = ALGS[alg];
      const head = b64url(headerRaw);
      const body = b64url(payloadRaw);
      const data = head + '.' + body;
      const encoder = new TextEncoder();
      const keyBytes = encoder.encode(secret);
      const key = await crypto.subtle.importKey(
        'raw',
        keyBytes,
        { name: 'HMAC', hash: spec.hash },
        false,
        ['sign']
      );
      const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
      const sigB64 = btoa(String.fromCharCode.apply(null, new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const jwt = data + '.' + sigB64;
      $('output').textContent = jwt;
      const claims = Object.keys(payload).join(', ') || '(empty)';
      $('parts').textContent = `${alg} signature · ${jwt.length} chars · key ${keyBytes.length} bytes · claims: ${claims}`;
      if (keyBytes.length < spec.minKey) {
        $('keywarn').textContent = `Short HMAC key: ${keyBytes.length} UTF-8 bytes — RFC 7518 §3.2 recommends at least ${spec.minKey} bytes for ${alg}. Use longer random keys outside test fixtures.`;
        $('keywarn').style.display = 'block';
      } else {
        $('keywarn').style.display = 'none';
      }
      signedPair = headerRaw + '.' + payloadRaw;
      $('stale').style.display = 'none';
      $('out-section').style.display = 'block';
    } catch (e) {
      $('err-out').textContent = e.message;
      $('err-section').style.display = 'block';
    }
  });

  function setTimestamp(prop, value) {
    let p;
    try {
      p = JSON.parse($('payload').value);
    } catch {
      showToast('Payload is not valid JSON.');
      return;
    }
    if (p === null || typeof p !== 'object' || Array.isArray(p)) {
      showToast('Payload must be a JSON object to insert ' + prop + '.');
      return;
    }
    p[prop] = value;
    $('payload').value = JSON.stringify(p, null, 2);
    markStale();
  }

  $('now').addEventListener('click', () => setTimestamp('iat', Math.floor(Date.now() / 1000)));
  $('exp').addEventListener('click', () => setTimestamp('exp', Math.floor(Date.now() / 1000) + 3600));

  $('load-vector').addEventListener('click', () => {
    $('header').value = '{"alg":"HS256","typ":"JWT"}';
    $('payload').value = '{"sub":"1234567890","name":"John Doe","iat":1516239022}';
    $('secret').value = '0123456789abcdef0123456789abcdef';
    markStale();
    showToast('Loaded HS256 test vector — click Sign JWT to compute it.');
  });

  $('header').addEventListener('input', markStale);
  $('payload').addEventListener('input', markStale);

  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('output').textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(() => { $('copy').textContent = 'Copy'; }, 1200);
    } catch {}
  });
})();

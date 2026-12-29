(function () {
  const $ = id => document.getElementById(id);

  function b64urlDecode(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    return decodeURIComponent(escape(atob(str)));
  }

  function formatJSON(str) {
    try { return JSON.stringify(JSON.parse(str), null, 2); }
    catch { return str; }
  }

  function fmtTimestamp(ts) {
    if (!ts) return null;
    const d = new Date(ts * 1000);
    return d.toLocaleString() + ' (' + ts + ')';
  }

  function hideAll() {
    ['header-section','payload-section','sig-section','err-section'].forEach(id => {
      $(id).style.display = 'none';
    });
  }

  $('decode-btn').addEventListener('click', () => {
    hideAll();
    const raw = $('jwt-input').value.trim();
    if (!raw) { showToast('Paste a JWT token first.'); return; }

    const parts = raw.split('.');
    if (parts.length !== 3) {
      $('err-out').textContent = 'Invalid JWT format. Expected 3 dot-separated parts (header.payload.signature).';
      $('err-section').style.display = 'block';
      return;
    }

    const [headerB64, payloadB64, sigB64] = parts;

    try {
      const headerRaw = b64urlDecode(headerB64);
      const headerObj = JSON.parse(headerRaw);
      $('header-out').textContent = formatJSON(headerRaw);
      $('alg-badge').textContent = headerObj.alg || 'unknown';
      $('header-section').style.display = 'block';

      const payloadRaw = b64urlDecode(payloadB64);
      const payloadObj = JSON.parse(payloadRaw);
      $('payload-out').textContent = formatJSON(payloadRaw);

      const expTs = payloadObj.exp;
      if (expTs) {
        const now = Math.floor(Date.now() / 1000);
        const badge = $('exp-badge');
        if (expTs < now) {
          badge.textContent = 'EXPIRED';
          badge.className = 'badge expired';
        } else {
          const left = expTs - now;
          const hours = Math.floor(left / 3600);
          const mins = Math.floor((left % 3600) / 60);
          badge.textContent = `Expires in ${hours}h ${mins}m`;
          badge.className = 'badge ok';
        }
        $('exp-badge').parentElement.style.display = 'flex';
      } else {
        $('exp-badge').parentElement.style.display = 'none';
      }

      const stdKeys = ['iss','sub','aud','exp','nbf','iat','jti'];
      const custom = Object.keys(payloadObj).filter(k => !stdKeys.includes(k));
      const parts2 = [];
      if (payloadObj.sub) parts2.push(`sub: ${payloadObj.sub}`);
      if (payloadObj.iss) parts2.push(`iss: ${payloadObj.iss}`);
      if (payloadObj.iat) parts2.push(`iat: ${fmtTimestamp(payloadObj.iat)}`);
      if (payloadObj.exp) parts2.push(`exp: ${fmtTimestamp(payloadObj.exp)}`);
      if (custom.length) parts2.push(`+${custom.length} custom claim(s): ${custom.join(', ')}`);
      $('claims-summary').textContent = parts2.join(' · ');
      $('payload-section').style.display = 'block';

      $('sig-out').textContent = sigB64;
      const alg = headerObj.alg || '';
      const isHMAC = /^HS(256|384|512)$/.test(alg);
      $('sig-note').textContent = isHMAC
        ? 'HMAC algorithm detected. Provide the secret key below to verify this signature.'
        : `"${alg}" algorithm detected. Verification requires the public key or certificate.`;
      $('sig-section').style.display = 'block';

    } catch (e) {
      $('err-out').textContent = 'Failed to decode: ' + e.message;
      $('err-section').style.display = 'block';
    }
  });

  $('clear-btn').addEventListener('click', () => {
    $('jwt-input').value = '';
    hideAll();
  });
})();

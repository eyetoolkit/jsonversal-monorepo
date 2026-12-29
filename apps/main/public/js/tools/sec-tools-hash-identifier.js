(function () {
  const $ = id => document.getElementById(id);

  // Known digest sizes, hex char count = bits / 4.
  const KNOWN = [
    { name: 'MD5', bits: 128 },
    { name: 'BLAKE2b', bits: 128 },
    { name: 'SHA-1', bits: 160 },
    { name: 'SHA-256', bits: 256 },
    { name: 'BLAKE2b', bits: 256 },
    { name: 'SHA-384', bits: 384 },
    { name: 'SHA-512', bits: 512 }
  ];
  const byBits = {};
  KNOWN.forEach(k => { (byBits[k.bits] = byBits[k.bits] || []).push(k.name); });

  // Dominant (most likely) algorithm per bit size, for ranking.
  const PRIMARY = { 128: 'MD5', 160: 'SHA-1', 256: 'SHA-256', 384: 'SHA-384', 512: 'SHA-512' };

  function normalise(raw) {
    const s = raw.replace(/\s+/g, '').trim();
    if (!s) return null;
    const hex = s.replace(/^0x/i, '');
    if (/^[0-9a-fA-F]+$/.test(hex)) {
      const bits = hex.length * 4;
      return { encoding: 'hex', bits, value: hex.toLowerCase() };
    }
    if (/^[A-Za-z0-9+/=]+$/.test(s) && s.length % 4 === 0) {
      const bytes = Math.floor(s.length * 6 / 8);
      const bits = bytes * 8;
      return { encoding: 'base64', bits, value: s };
    }
    return null;
  }

  function entropyOf(str) {
    if (!str.length) return 0;
    const freq = {};
    for (const c of str) freq[c] = (freq[c] || 0) + 1;
    let ent = 0;
    for (const c in freq) {
      const p = freq[c] / str.length;
      ent -= p * Math.log2(p);
    }
    return ent;
  }

  function run() {
    const norm = normalise($('input').value);
    $('err-section').style.display = 'none';
    if (!norm) {
      $('err-section').style.display = 'block';
      $('err-out').textContent = 'Could not parse the input as hex or base64. Use a digest string without whitespace, optionally prefixed with 0x for hex.';
      $('out-section').style.display = 'none';
      return;
    }
    const bits = norm.bits;
    const candidates = byBits[bits] || [];
    const primary = PRIMARY[bits] || (candidates[0] || null);

    $('result-algo').textContent = primary || 'Unknown';
    $('result-enc').textContent = norm.encoding;
    $('result-bits').textContent = bits + ' bits (' + Math.round(bits / 8) + ' bytes)';
    $('result-entropy').textContent = entropyOf(norm.value).toFixed(3) + ' bits/char';
    $('result-alt').textContent = candidates.length > 1 ? candidates.join(', ') : (primary ? 'none' : '—');
    let conf = 'high';
    if (candidates.length > 1) conf = 'medium (length shared by ' + candidates.length + ' algorithms)';
    else if (!primary) conf = 'low (no standard algorithm at ' + bits + ' bits)';
    $('result-conf').textContent = conf;
    $('out-section').style.display = 'block';
  }

  $('identify').addEventListener('click', run);
  $('clear').addEventListener('click', function () {
    $('input').value = '';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });
  $('sample-md5').addEventListener('click', function () {
    $('input').value = '5d41402abc4b2a76b9719d911017c592';
    run();
  });
  $('sample-sha256').addEventListener('click', function () {
    $('input').value = '2c26b46b68ffc68ff99b423403b522455f18207a124f5c13385d648c964e4f4b';
    run();
  });
})();

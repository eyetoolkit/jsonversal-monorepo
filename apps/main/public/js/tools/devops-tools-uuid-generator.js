(function () {
  const $ = id => document.getElementById(id);

  function genOne() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b).map(x => x.toString(16).padStart(2,'0')).join('');
    return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  }

  function applyFormat(uuid) {
    const f = $('format').value;
    if (f === 'hyphenated') return uuid;
    if (f === 'nohyphen') return uuid.replace(/-/g, '');
    if (f === 'uppercase') return uuid.toUpperCase();
    if (f === 'urn') return 'urn:uuid:' + uuid;
    return uuid;
  }

  $('gen').addEventListener('click', () => {
    const n = Math.max(1, Math.min(1000, parseInt($('count').value) || 1));
    const out = [];
    for (let i = 0; i < n; i++) out.push(applyFormat(genOne()));
    $('output').value = out.join('\n');
  });
  $('format').addEventListener('change', () => {
    const n = parseInt($('count').value) || 1;
    const out = [];
    for (let i = 0; i < n; i++) out.push(applyFormat(genOne()));
    $('output').value = out.join('\n');
  });
  $('copy').addEventListener('click', () => navigator.clipboard.writeText($('output').value));
  $('download').addEventListener('click', () => {
    const blob = new Blob([$('output').value], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'uuids.txt';
    a.click();
  });

  const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-([0-9a-fA-F])[0-9a-fA-F]{3}-([89a-fA-F])[0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;
  $('validateInput').addEventListener('input', () => {
    const u = $('validateInput').value.trim();
    const r = $('validateResult');
    if (!u) { r.textContent = ''; return; }
    if (!UUID_RE.test(u)) { r.innerHTML = '<span class="v-bad">✗ Not a valid UUID format</span>'; return; }
    const m = u.match(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-([0-9a-fA-F])[0-9a-fA-F]{3}-([0-9a-fA-F])[0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/);
    const version = m[1];
    const variantByte = parseInt(m[2], 16);
    let variant = 'RFC 4122';
    if (variantByte >= 0 && variantByte <= 3) variant = 'NCS backward compatibility';
    else if (variantByte >= 8 && variantByte <= 9) variant = 'RFC 4122 / IETF';
    else if (variantByte >= 10 && variantByte <= 11) variant = 'Microsoft (COM)';
    r.innerHTML = `<span class="v-ok">✓ Valid UUID</span>  — version <strong>${version}</strong>, variant <strong>${variant}</strong>`;
  });

  // seed a default
  $('count').value = 5;
  $('gen').click();
})();

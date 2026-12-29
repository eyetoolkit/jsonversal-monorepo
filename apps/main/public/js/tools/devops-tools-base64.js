(function () {
  const $ = (id) => document.getElementById(id);
  function toB64(text, urlsafe) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    bytes.forEach(b => bin += String.fromCharCode(b));
    let s = btoa(bin);
    if (urlsafe) s = s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return s;
  }
  function fromB64(b64, urlsafe) {
    if (urlsafe) b64 = b64.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  $('encode').addEventListener('click', () => {
    try { $('output').textContent = toB64($('input').value, $('urlsafe').checked); }
    catch (e) { $('output').textContent = 'Error: ' + e.message; }
  });
  $('decode').addEventListener('click', () => {
    try { $('output').textContent = fromB64($('input').value.trim(), $('urlsafe').checked); }
    catch (e) { $('output').textContent = 'Error: ' + e.message; }
  });
  $('clear').addEventListener('click', () => { $('input').value = ''; $('output').textContent = '—'; });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('output').textContent); $('copy').textContent = 'Copied!'; setTimeout(() => $('copy').textContent = 'Copy', 1200); } catch {}
  });
})();

(function () {
  const $ = id => document.getElementById(id);

  function toHex(buf) {
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  $('compute').addEventListener('click', async () => {
    const f = $('file').files[0];
    const err = $('err');
    err.style.display = 'none';
    if (!f) { showToast('Please choose a file first.'); return; }

    const algo = $('algo').value;
    const btn = $('compute');
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Hashing…';
    try {
      const buf = await f.arrayBuffer();
      const digest = await crypto.subtle.digest(algo, buf);
      $('sum-out').textContent = toHex(digest);
      $('sum-out').style.display = 'block';
      $('meta').textContent = 'File: ' + f.name + ' · Size: ' + fmtSize(f.size) + ' · Algorithm: ' + algo;
      $('meta').style.display = 'block';
      $('copy').style.display = 'inline-block';
    } catch (e) {
      err.textContent = 'Error: ' + e.message;
      err.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('sum-out').textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(() => { $('copy').textContent = 'Copy'; }, 1200);
    } catch {}
  });
})();

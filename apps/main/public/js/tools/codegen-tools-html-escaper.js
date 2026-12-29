(function(){
  const $ = id => document.getElementById(id);

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const UNESC_MAP = { '&#39;': "'", '&quot;': '"', '&gt;': '>', '&lt;': '<', '&amp;': '&' };

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, c => ESC_MAP[c]);
  }

  function unescapeHtml(s) {
    return s.replace(/&#39;|&quot;|&gt;|&lt;|&amp;/g, m => UNESC_MAP[m]);
  }

  function showError(msg) {
    const e = $('error');
    e.textContent = msg;
    e.style.display = 'block';
    $('result').style.display = 'none';
  }

  $('gen').addEventListener('click', () => {
    $('error').style.display = 'none';
    const raw = $('input').value;
    if (!raw.trim()) { showError('Please enter some text first.'); return; }
    const dir = document.querySelector('input[name="dir"]:checked').value;
    const out = dir === 'escape' ? escapeHtml(raw) : unescapeHtml(raw);
    $('resultTitle').textContent = dir === 'escape' ? 'Output  — escaped HTML entities' : 'Output  — plain text';
    $('stats').textContent = raw.length + ' characters → ' + out.length + ' characters';
    $('out').textContent = out;
    $('result').style.display = 'block';
  });

  document.querySelectorAll('input[name="dir"]').forEach(r => r.addEventListener('change', () => {
    $('error').style.display = 'none';
    $('result').style.display = 'none';
  }));
  $('input').addEventListener('input', () => { $('error').style.display = 'none'; });

  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('out').textContent); $('copy').textContent = 'Copied!'; setTimeout(() => $('copy').textContent = 'Copy', 1200); } catch {}
  });
})();

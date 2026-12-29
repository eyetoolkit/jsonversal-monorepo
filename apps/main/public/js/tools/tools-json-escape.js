(function () {
  const $ = id => document.getElementById(id);

  function flash(btn, label) {
    const original = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = original; }, 1200);
  }

  function run() {
    const input = $('input').value;
    if (!input) { showToast('Please enter some text first.'); return; }
    const mode = $('mode').value;
    const enc = new TextEncoder();
    try {
      if (mode === 'escape') {
        const lit = JSON.stringify(input);
        const jsLit = lit.replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        $('output').textContent = lit;
        $('out-js').textContent = jsLit;
        $('js-row').style.display = 'block';
        $('out-title').textContent = 'Escaped JSON string literal';
      } else {
        const t = input.trim();
        const text = t.startsWith('"') ? JSON.parse(t) : JSON.parse('"' + input + '"');
        $('output').textContent = text;
        $('js-row').style.display = 'none';
        $('out-title').textContent = 'Decoded text';
      }
      $('stats').textContent = 'Input ' + enc.encode(input).length + ' bytes → Output ' + enc.encode($('output').textContent).length + ' bytes';
      $('out-section').style.display = 'block';
      $('err-section').style.display = 'none';
    } catch (e) {
      $('err-out').textContent = 'Invalid escaped string: ' + (e.message || String(e));
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
    }
  }

  $('run').addEventListener('click', run);
  $('mode').addEventListener('change', () => { if ($('input').value) run(); });

  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('input').value); flash($('copy'), 'Copy'); } catch {}
  });
  $('copy-out').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('output').textContent); flash($('copy-out'), 'Copy'); } catch {}
  });
  $('copy-js').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('out-js').textContent); flash($('copy-js'), 'Copy'); } catch {}
  });

  $('sample').addEventListener('click', () => {
    if ($('mode').value === 'escape') {
      $('input').value = [
        'He said "hello" and left.',
        'Path: C:\\Users\\bob\\docs\\report.txt',
        'Line 1\t(tab here)',
        'Unicode: 你好 🌍',
      ].join('\n');
    } else {
      $('input').value = 'He said \\"hello\\".\\nPath: C:\\\\Users\\\\bob\\\\docs\\nUnicode: \\u4f60\\u597d \\ud83c\\udf0d';
    }
    run();
  });

  $('clear').addEventListener('click', () => {
    $('input').value = '';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });
})();

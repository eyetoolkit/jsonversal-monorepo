(function () {
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'versal-jf-input';
  const INPUT_DEBOUNCE = 400;

  function lineColAt(text, pos) {
    const before = text.slice(0, pos);
    const lines = before.split('\n');
    return { line: lines.length, col: lines[lines.length - 1].length + 1 };
  }

  function stats(obj) {
    let nodes = 0, keys = 0, depth = 0;
    (function walk(v, d) {
      nodes++;
      depth = Math.max(depth, d);
      if (v && typeof v === 'object') {
        if (Array.isArray(v)) {
          for (const item of v) walk(item, d + 1);
        } else {
          keys += Object.keys(v).length;
          for (const item of Object.values(v)) walk(item, d + 1);
        }
      }
    })(obj, 1);
    return { nodes, keys, depth };
  }

  function run(mode) {
    const raw = $('input').value;
    if (!raw.trim()) { showToast('Please paste some JSON first.'); return; }

    let obj, out;
    try {
      obj = JSON.parse(raw);
      if (mode === 'minify') {
        out = JSON.stringify(obj);
      } else {
        const choice = $('indent').value;
        const indent = choice === 'tab' ? '\t' : parseInt(choice, 10);
        out = JSON.stringify(obj, null, indent);
      }
    } catch (e) {
      let msg = e.message || String(e);
      const m = msg.match(/position (\d+)/);
      if (m) {
        const lc = lineColAt(raw, parseInt(m[1], 10));
        msg = `${msg}  (line ${lc.line}, column ${lc.col})`;
      }
      $('err-out').textContent = msg;
      $('err-section').style.display = 'block';
      $('output-section').style.display = 'none';
      $('stats').style.display = 'none';
      return;
    }

    // Rendering stays outside the try. Previously a missing `stats` node threw
    // inside the try and was caught by the same handler, so perfectly valid
    // JSON was reported to the user as "Invalid JSON".
    $('output-text').textContent = out;
    const s = stats(obj);
    $('stats').textContent = `${s.keys} keys · ${s.nodes} nodes · depth ${s.depth} · ${out.length} chars`;
    $('stats').style.display = 'block';
    $('output-section').style.display = 'block';
    $('err-section').style.display = 'none';
  }

  $('format').addEventListener('click', () => run('format'));
  $('minify').addEventListener('click', () => run('minify'));

  $('sample').addEventListener('click', () => {
    $('input').value = JSON.stringify({
      id: 42,
      name: 'Alice',
      active: true,
      scores: [98, 87, 95],
      address: { street: '123 Main St', city: 'New York', zip: 10001 },
      tags: ['premium', 'beta-tester'],
      meta: null
    }, null, 2);
    run('format');
  });

  $('clear').addEventListener('click', () => {
    $('input').value = '';
    $('output-section').style.display = 'none';
    $('stats').style.display = 'none';
    $('err-section').style.display = 'none';
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    // 清除 URL hash
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  });

  // —— P2.4 + P4.2 分享状态 URL：把 input 内容 + indent 编码到 #d=…&fmt=… ———
  $('share').addEventListener('click', async () => {
    const val = $('input').value;
    if (!val) { showToast('Nothing to share — paste some JSON first.'); return; }
    try {
      // 用 base64url 编码避免特殊字符问题
      const b64 = btoa(unescape(encodeURIComponent(val))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
      const indent = $('indent').value;
      const hash = '#d=' + b64 + (indent !== '4' ? '&fmt=' + indent : '');
      const url = location.origin + location.pathname + hash;
      await navigator.clipboard.writeText(url);
      history.replaceState(null, '', hash);
      const orig = $('share').textContent;
      $('share').textContent = '✓ Copied!';
      setTimeout(() => { $('share').textContent = orig; }, 1500);
    } catch (e) {
      showToast('Copy failed — please copy from address bar.', { type: 'error' });
    }
  });

  // —— P2.3 自动持久化到 localStorage（debounce） ———
  let saveTimer = null;
  $('input').addEventListener('input', () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, $('input').value); } catch {}
    }, INPUT_DEBOUNCE);
  });
  $('indent').addEventListener('change', () => {
    try { localStorage.setItem(STORAGE_KEY + ':fmt', $('indent').value); } catch {}
  });

  // —— 启动时恢复：优先级 URL hash > localStorage ———
  function parseHash() {
    const h = location.hash;
    if (!h || h === '#') return null;
    const out = { data: null, fmt: null };
    // 支持 ?d=…&fmt=tab 形式
    h.slice(1).split('&').forEach(kv => {
      const [k, v] = kv.split('=');
      if (k === 'd') out.data = v;
      else if (k === 'fmt') out.fmt = v;
    });
    return out;
  }

  function decode(b64) {
    try {
      const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - b64.length % 4) % 4);
      return decodeURIComponent(escape(atob(padded)));
    } catch { return null; }
  }

  function restore() {
    const parsed = parseHash();
    if (parsed && parsed.data) {
      const decoded = decode(parsed.data);
      if (decoded) {
        $('input').value = decoded;
        if (parsed.fmt && ['2','4','tab'].includes(parsed.fmt)) {
          $('indent').value = parsed.fmt;
        }
        return true;
      }
    }
    try {
      const savedFmt = localStorage.getItem(STORAGE_KEY + ':fmt');
      if (savedFmt && ['2','4','tab'].includes(savedFmt)) $('indent').value = savedFmt;
    } catch {}
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) { $('input').value = saved; return true; }
    } catch {}
    return false;
  }
  if (restore()) {
    // 用户上次有数据，自动跑一次格式化（不显示 toast）
    setTimeout(() => run('format'), 50);
  }
})();

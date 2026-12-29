(function () {
  const $ = id => document.getElementById(id);
  const SETS = {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.<>?'
  };

  function randIndex(n) {
    return crypto.getRandomValues(new Uint32Array(1))[0] % n;
  }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randIndex(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function generate(len, pools) {
    const chars = [];
    // Guarantee at least one character from each selected set (when possible)
    for (const pool of pools) {
      if (chars.length < len) chars.push(pool[randIndex(pool.length)]);
    }
    while (chars.length < len) {
      const pool = pools[randIndex(pools.length)];
      chars.push(pool[randIndex(pool.length)]);
    }
    return shuffle(chars).join('');
  }

  function bitsFor(len, poolSize) {
    return Math.round(len * Math.log2(poolSize));
  }

  function run() {
    const len = parseInt($('len').value, 10);
    const count = parseInt($('count').value, 10);
    const err = $('err');
    err.style.display = 'none';

    const selected = Object.keys(SETS).filter(k => $(k).checked);
    if (!selected.length) { showToast('Please select at least one character set.'); return; }
    if (isNaN(len) || len < 8 || len > 64) { showToast('Length must be a number between 8 and 64.'); return; }
    if (isNaN(count) || count < 1 || count > 10) { showToast('Count must be a number between 1 and 10.'); return; }
    if (len < selected.length) { showToast('Length must be at least ' + selected.length + ' to include every selected character set.'); return; }

    const pools = selected.map(k => SETS[k]);
    const poolSize = pools.reduce((n, p) => n + p.length, 0);
    const bits = bitsFor(len, poolSize);

    const items = [];
    for (let i = 0; i < count; i++) {
      items.push(
        '<div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--border);">' +
        '<code style="flex:1;font-family:var(--font-mono);">' + generate(len, pools) + '</code>' +
        '<span class="text-dim" style="font-size:.85rem;white-space:nowrap;">' + bits + ' bits</span>' +
        '</div>'
      );
    }
    $('out').innerHTML = items.join('');
    $('out').style.display = 'block';
  }

  $('gen').addEventListener('click', run);
  run();
})();

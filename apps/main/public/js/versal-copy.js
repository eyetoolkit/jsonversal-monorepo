// Copy 按钮统一事件委托:按钮带 data-copy-target 指向输出 pre 的 id。
(function () {
  document.addEventListener('click', async function (e) {
    var btn = e.target.closest('[data-copy-target]');
    if (!btn) return;
    var pre = document.getElementById(btn.getAttribute('data-copy-target'));
    var text = pre ? pre.textContent : '';
    if (!text || text === '—') return;
    try {
      await navigator.clipboard.writeText(text);
      var orig = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(function () { btn.textContent = orig; }, 1200);
    } catch (err) {
      if (window.showToast) window.showToast('Copy failed', { type: 'error' });
    }
  });
})();

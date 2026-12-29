  (function () {
    var btn = document.getElementById('p1-download-btn');
    if (!btn) return;
    function findText() {
      var selectors = ['#output', '#result', '[id$="-text"]', '.output-text', '.result pre', 'pre'];
      for (var i = 0; i < selectors.length; i++) {
        var nodes = document.querySelectorAll(selectors[i]);
        for (var j = 0; j < nodes.length; j++) {
          var t = (nodes[j].textContent || '').trim();
          if (t && t !== '—' && t.length > 1 && !/^(output|result)$/i.test(t)) return t;
        }
      }
      return '';
    }
    btn.addEventListener('click', function () {
      var text = findText();
      if (!text) {
        if (window.showToast) window.showToast('Run the tool first — there is no result to download yet.');
        return;
      }
      var name = (location.pathname.split('/').filter(Boolean).pop() || 'result') + '.txt';
      var url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      var a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      if (window.showToast) window.showToast('Downloaded ' + name);
    });
  })();

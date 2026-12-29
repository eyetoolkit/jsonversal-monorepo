(function () {
  var input = document.getElementById('caseInput');
  var output = document.getElementById('output');
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.style-btn'));
  var style = 'camel';

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function tokenize(s) {
    return s
      .replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, '$1 $2')
      .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2')
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  }

  function convertLine(line) {
    var w = tokenize(line);
    if (!w.length) return '';
    var lower = w.map(function (x) { return x.toLowerCase(); });
    switch (style) {
      case 'camel':    return lower.map(function (x, i) { return i ? cap(x) : x; }).join('');
      case 'pascal':   return lower.map(cap).join('');
      case 'snake':    return lower.join('_');
      case 'kebab':    return lower.join('-');
      case 'constant': return lower.join('_').toUpperCase();
      case 'dot':      return lower.join('.');
      case 'title':    return lower.map(cap).join(' ');
      case 'sentence': return cap(lower.join(' '));
      case 'lower':    return lower.join(' ');
      case 'upper':    return lower.join(' ').toUpperCase();
      default:         return line;
    }
  }

  function render() {
    var lines = input.value.split(/\r?\n/);
    output.textContent = lines.map(convertLine).join('\n') || '—';
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      buttons.forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active');
      style = b.getAttribute('data-style');
      render();
    });
  });

  input.addEventListener('input', render);

  document.getElementById('caseCopy').addEventListener('click', async function () {
    var text = output.textContent;
    if (!text || text === '—') return;
    var btn = this;
    try {
      await navigator.clipboard.writeText(text);
      var orig = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(function () { btn.textContent = orig; }, 1200);
    } catch (e) {
      if (window.showToast) window.showToast('Copy failed', { type: 'error' });
    }
  });

  render();
})();

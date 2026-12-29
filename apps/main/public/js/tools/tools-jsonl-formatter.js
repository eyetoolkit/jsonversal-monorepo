(function () {
  var input = document.getElementById('jsonlInput');
  var output = document.getElementById('output');
  var stats = document.getElementById('jsonlStats');
  var errBox = document.getElementById('jsonlErrors');
  var errList = document.getElementById('jsonlErrorList');
  var modeButtons = Array.prototype.slice.call(document.querySelectorAll('.jsonl-mode'));
  var mode = 'lines';

  function parseStream() {
    var text = input.value.replace(/^\uFEFF/, '');
    var lines = text.split(/\r?\n/);
    var records = [];
    var errors = [];
    var blanks = 0;
    lines.forEach(function (line, i) {
      if (!line.trim()) { blanks++; return; }
      try {
        records.push({ lineNo: i + 1, value: JSON.parse(line) });
      } catch (e) {
        errors.push({ lineNo: i + 1, message: e.message });
      }
    });
    return { records: records, errors: errors, blanks: blanks };
  }

  function render() {
    var result = parseStream();
    var chunks = result.records.map(function (rec) {
      return mode === 'pretty' ? JSON.stringify(rec.value, null, 2) : JSON.stringify(rec.value);
    });
    output.textContent = chunks.length
      ? chunks.join(mode === 'pretty' ? '\n\n' : '\n')
      : '—';

    var plural = function (n) { return n === 1 ? '' : 's'; };
    stats.textContent = result.records.length + ' valid record' + plural(result.records.length)
      + ' · ' + result.errors.length + ' invalid line' + plural(result.errors.length)
      + ' · ' + result.blanks + ' blank line' + plural(result.blanks) + ' skipped';

    errList.textContent = '';
    if (result.errors.length) {
      result.errors.forEach(function (err) {
        var li = document.createElement('li');
        li.textContent = 'Line ' + err.lineNo + ': ' + err.message;
        errList.appendChild(li);
      });
      errBox.hidden = false;
    } else {
      errBox.hidden = true;
    }
  }

  modeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      modeButtons.forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      mode = btn.getAttribute('data-mode');
      render();
    });
  });

  document.getElementById('jsonlWrap').addEventListener('click', function () {
    var result = parseStream();
    if (!result.records.length) {
      if (window.showToast) window.showToast('No valid records to wrap', { type: 'error' });
      return;
    }
    var arr = result.records.map(function (rec) { return rec.value; });
    output.textContent = JSON.stringify(arr, null, 2);
  });

  document.getElementById('jsonlUnwrap').addEventListener('click', function () {
    var parsed;
    try {
      parsed = JSON.parse(input.value);
    } catch (e) {
      if (window.showToast) window.showToast('Input must be one valid JSON array', { type: 'error' });
      return;
    }
    if (!Array.isArray(parsed)) {
      if (window.showToast) window.showToast('Input must be one valid JSON array', { type: 'error' });
      return;
    }
    input.value = parsed.map(function (v) { return JSON.stringify(v); }).join('\n');
    render();
  });

  document.getElementById('jsonlCopy').addEventListener('click', async function () {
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

  input.addEventListener('input', render);
  render();
})();

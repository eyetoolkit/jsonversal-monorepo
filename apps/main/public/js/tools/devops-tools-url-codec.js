(function () {
  const $ = id => document.getElementById(id);
  const inField = $('input');
  const outField = $('output');

  function run() {
    const mode = $('mode').value;
    const input = inField.value;
    let output = '';
    try {
      if (mode === 'encode') output = encodeURIComponent(input);
      else if (mode === 'encodeURI') output = encodeURI(input);
      else output = decodeURIComponent(input);
    } catch (e) {
      output = 'Error: ' + e.message;
    }
    outField.value = output;
    $('in-len').textContent = input.length;
    $('out-len').textContent = output.length;
    const ratio = output.length > 0 ? ((output.length / input.length) * 100).toFixed(0) : 100;
    const txt = input.length > 0 ? (mode.startsWith('encode') ? `${ratio}% of input size` : `${ratio}% of input size`) : '';
    $('ratio').textContent = txt;
    $('stats').style.display = '';
  }

  inField.addEventListener('input', () => {
    if ($('mode').value === 'decode') run();
  });
  $('mode').addEventListener('change', run);
  $('run').addEventListener('click', run);
  $('swap').addEventListener('click', () => { inField.value = outField.value; run(); });
  $('copy').addEventListener('click', () => { navigator.clipboard.writeText(outField.value); });
  $('clear').addEventListener('click', () => { inField.value = ''; outField.value = ''; $('stats').style.display = 'none'; });
})();

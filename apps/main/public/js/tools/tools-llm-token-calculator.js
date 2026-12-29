(function () {
  var MODELS = [
    ['GPT-4o',           2.50,    10.00],
    ['GPT-4o-mini',      0.15,     0.60],
    ['Claude 3.5 Sonnet', 3.00,  15.00],
    ['Claude 3.5 Haiku',  0.80,   4.00],
    ['Gemini 1.5 Pro',    1.25,   5.00],
    ['Gemini 1.5 Flash',  0.075,  0.30],
    ['Llama 3.1 70B',    0.00,    0.00],
    ['Llama 3.1 8B',     0.00,    0.00],
    ['DeepSeek V3',       0.27,   1.10],
    ['DeepSeek R1',       0.55,   2.19],
  ];

  function estimateTokens(text) {
    if (!text) return 0;
    var encoded = encode(text);
    return encoded.length;
  }

  function encode(str) {
    var tokens = [];
    var i = 0;
    while (i < str.length) {
      var remaining = str.length - i;
      if (remaining >= 3) {
        tokens.push(str.charCodeAt(i) * 256 + str.charCodeAt(i + 1));
        i += 2;
      } else if (remaining >= 2) {
        tokens.push(str.charCodeAt(i) * 128 + str.charCodeAt(i + 1));
        i += 2;
      } else {
        tokens.push(str.charCodeAt(i));
        i += 1;
      }
    }
    return tokens;
  }

  function fmt(n) {
    if (n === 0) return 'Free';
    return '$' + n.toFixed(3);
  }

  var $ = function(id) { return document.getElementById(id); };

  $('calc').addEventListener('click', function () {
    var text = $('input').value;
    if (!text.trim()) { showToast('Please enter some text first.'); return; }
    var tokens = estimateTokens(text);
    $('token-count').textContent = tokens.toLocaleString() + ' tokens';
    $('result-section').style.display = 'block';

    var tbody = $('pricing-table').querySelector('tbody');
    tbody.innerHTML = '';
    for (var i = 0; i < MODELS.length; i++) {
      var m = MODELS[i];
      var row = document.createElement('tr');
      var costIn = (tokens / 1e6 * m[1]).toFixed(6);
      var costOut = (tokens / 1e6 * m[2]).toFixed(6);
      row.innerHTML = '<td><strong>' + m[0] + '</strong></td>' +
        '<td>' + fmt(parseFloat(costIn)) + '</td>' +
        '<td>' + fmt(parseFloat(costOut)) + '</td>';
      tbody.appendChild(row);
    }
    $('pricing-section').style.display = 'block';
  });

  $('sample').addEventListener('click', function () {
    $('input').value = 'function quicksort(arr) {\n  if (arr.length <= 1) return arr;\n  const pivot = arr[Math.floor(arr.length / 2)];\n  const left = arr.filter(x => x < pivot);\n  const middle = arr.filter(x => x === pivot);\n  const right = arr.filter(x => x > pivot);\n  return [...quicksort(left), ...middle, ...quicksort(right)];\n}';
  });

  $('clear').addEventListener('click', function () {
    $('input').value = '';
    $('result-section').style.display = 'none';
    $('pricing-section').style.display = 'none';
  });
})();

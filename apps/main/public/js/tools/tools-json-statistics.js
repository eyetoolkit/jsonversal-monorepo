(function () {
  var $ = function (id) { return document.getElementById(id); };

  function analyze(obj, stats, depth) {
    depth = depth || 0;
    stats.totalNodes++;
    stats.maxDepth = Math.max(stats.maxDepth, depth);

    if (obj === null) { stats.types.null++; return; }
    var t = Array.isArray(obj) ? 'array' : typeof obj;
    stats.types[t] = (stats.types[t] || 0) + 1;

    if (t === 'array') {
      stats.arrayCount++;
      stats.arrayLengths.push(obj.length);
      for (var i = 0; i < obj.length; i++) analyze(obj[i], stats, depth + 1);
    } else if (t === 'object') {
      stats.objectCount++;
      var keys = Object.keys(obj);
      stats.totalKeys += keys.length;
      stats.objectKeyCounts.push(keys.length);
      for (var i = 0; i < keys.length; i++) analyze(obj[keys[i]], stats, depth + 1);
    } else if (t === 'string') {
      stats.stringLengths.push(obj.length);
    } else if (t === 'number') {
      stats.numberValues.push(obj);
    }
  }

  function fmt(n) { return n.toLocaleString(); }
  function avg(arr) { if (!arr.length) return 0; return (arr.reduce(function(a,b){ return a+b; }, 0) / arr.length).toFixed(1); }
  function min(arr) { if (!arr.length) return 0; return Math.min.apply(null, arr); }
  function max(arr) { if (!arr.length) return 0; return Math.max.apply(null, arr); }

  function run() {
    var raw = $('input').value.trim();
    if (!raw) { $('stats').textContent = ''; return; }
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (e) { $('stats').innerHTML = '<span style="color:var(--danger)">Invalid JSON: ' + e.message + '</span>'; return; }

    var stats = { types: { null: 0, object: 0, array: 0, string: 0, number: 0, boolean: 0 }, totalNodes: 0, maxDepth: 0, totalKeys: 0, objectCount: 0, arrayCount: 0, stringLengths: [], numberValues: [], arrayLengths: [], objectKeyCounts: [] };
    analyze(parsed, stats, 0);

    var html = '';
    html += '<div class="stat-section"><h4>Overview</h4>';
    html += '<div class="stat-row"><span class="stat-label">Total nodes</span><span class="stat-value">' + fmt(stats.totalNodes) + '</span></div>';
    html += '<div class="stat-row"><span class="stat-label">Total keys</span><span class="stat-value">' + fmt(stats.totalKeys) + '</span></div>';
    html += '<div class="stat-row"><span class="stat-label">Max depth</span><span class="stat-value">' + stats.maxDepth + '</span></div>';
    html += '<div class="stat-row"><span class="stat-label">Objects</span><span class="stat-value">' + fmt(stats.objectCount) + '</span></div>';
    html += '<div class="stat-row"><span class="stat-label">Arrays</span><span class="stat-value">' + fmt(stats.arrayCount) + '</span></div>';
    html += '</div>';

    // Type distribution
    var types = Object.keys(stats.types);
    var maxT = 0; for (var i = 0; i < types.length; i++) { var c = stats.types[types[i]] || 0; if (c > maxT) maxT = c; }
    html += '<div class="stat-section"><h4>Type Distribution</h4>';
    for (var j = 0; j < types.length; j++) {
      var count = stats.types[types[j]] || 0;
      var pct = maxT > 0 ? (count / maxT * 100) : 0;
      html += '<div class="type-bar"><span class="type-name">' + types[j] + '</span><div class="type-bg"><div class="type-fill" style="width:' + pct + '%"></div></div><span class="type-count">' + fmt(count) + '</span></div>';
    }
    html += '</div>';

    // Numbers
    if (stats.numberValues.length) {
      html += '<div class="stat-section"><h4>Numbers (' + fmt(stats.numberValues.length) + ')</h4>';
      html += '<div class="stat-row"><span class="stat-label">Min</span><span class="stat-value">' + min(stats.numberValues) + '</span></div>';
      html += '<div class="stat-row"><span class="stat-label">Max</span><span class="stat-value">' + max(stats.numberValues) + '</span></div>';
      html += '<div class="stat-row"><span class="stat-label">Average</span><span class="stat-value">' + avg(stats.numberValues) + '</span></div>';
      html += '</div>';
    }

    // Arrays
    if (stats.arrayLengths.length) {
      html += '<div class="stat-section"><h4>Arrays (' + fmt(stats.arrayLengths.length) + ')</h4>';
      html += '<div class="stat-row"><span class="stat-label">Length min</span><span class="stat-value">' + min(stats.arrayLengths) + '</span></div>';
      html += '<div class="stat-row"><span class="stat-label">Length max</span><span class="stat-value">' + max(stats.arrayLengths) + '</span></div>';
      html += '<div class="stat-row"><span class="stat-label">Length avg</span><span class="stat-value">' + avg(stats.arrayLengths) + '</span></div>';
      html += '</div>';
    }

    // Strings
    if (stats.stringLengths.length) {
      html += '<div class="stat-section"><h4>Strings (' + fmt(stats.stringLengths.length) + ')</h4>';
      html += '<div class="stat-row"><span class="stat-label">Length min</span><span class="stat-value">' + min(stats.stringLengths) + '</span></div>';
      html += '<div class="stat-row"><span class="stat-label">Length max</span><span class="stat-value">' + max(stats.stringLengths) + '</span></div>';
      html += '<div class="stat-row"><span class="stat-label">Length avg</span><span class="stat-value">' + avg(stats.stringLengths) + '</span></div>';
      html += '</div>';
    }

    $('stats').innerHTML = html;
  }

  $('run').addEventListener('click', run);
  $('sample').addEventListener('click', function () {
    $('input').value = JSON.stringify({
      users: [
        { name: 'Alice', age: 28, email: 'alice@example.com', active: true, scores: [95, 87, 92], tags: ['admin', 'premium'], metadata: { createdAt: '2024-01-15', updatedAt: '2024-06-20' } },
        { name: 'Bob', age: 34, email: 'bob@company.org', active: false, scores: [78, 81], tags: ['user'], metadata: { createdAt: '2023-11-01' } }
      ],
      total: 2,
      filters: { active: null, ageRange: { min: 18, max: 100 } }
    }, null, 2);
    run();
  });
  $('clear').addEventListener('click', function () { $('input').value = ''; $('stats').textContent = ''; });

  $('sample').click();
})();

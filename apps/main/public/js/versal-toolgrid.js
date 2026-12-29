  (function () {
    document.querySelectorAll('[data-toolgrid]').forEach(function (container) {
      var input = container.querySelector('[data-filter-input]');
      var grid = container.querySelector('[data-filter-grid]');
      var count = container.querySelector('[data-filter-count]');
      if (!input || !grid) return;

      var empty = document.createElement('div');
      empty.className = 'no-results';
      empty.textContent = 'No tools match your search.';
      empty.style.display = 'none';
      grid.appendChild(empty);

      var items = Array.prototype.slice.call(grid.querySelectorAll('.toolgrid-item'));
      var shownCount = null;
      var totalCount = null;
      if (count) { var s = count.querySelectorAll('strong'); shownCount = s[0]; totalCount = s[1]; }

      function update() {
        var q = (input.value || '').toLowerCase().trim();
        var shown = 0;
        items.forEach(function (el) {
          var hit = !q || (el.getAttribute('data-search') || '').indexOf(q) !== -1;
          el.style.display = hit ? 'block' : 'none';
          if (hit) shown++;
        });
        empty.style.display = (q && shown === 0) ? 'block' : 'none';
        if (shownCount) shownCount.textContent = String(q ? shown : items.length);
      }
      input.addEventListener('input', update);
    });
  })();

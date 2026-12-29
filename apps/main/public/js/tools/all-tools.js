(function () {
  var input = document.getElementById('dir-search');
  var empty = document.getElementById('dir-empty');
  if (!input) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.dir-list li[data-search]'));
  var groups = Array.prototype.slice.call(document.querySelectorAll('.dir-group'));
  function apply() {
    var q = input.value.trim().toLowerCase();
    var shown = 0;
    items.forEach(function (li) {
      var hit = !q || li.getAttribute('data-search').indexOf(q) >= 0;
      li.hidden = !hit;
      if (hit) shown++;
    });
    groups.forEach(function (g) {
      var any = Array.prototype.some.call(g.querySelectorAll('li[data-search]'), function (li) { return !li.hidden; });
      g.hidden = !any;
    });
    if (empty) empty.hidden = shown > 0;
  }
  input.addEventListener('input', apply);
})();

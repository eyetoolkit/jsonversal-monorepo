(function () {
  'use strict';
  // Single controller for #vTheme. ThemeInit.astro owns the theme state
  // (window.__versalTheme); this file only flips it and keeps the button
  // label in sync with the current mode.
  var btn = document.getElementById('vTheme');
  if (!btn) return;

  function current() {
    var api = window.__versalTheme;
    if (api) return api.current();
    return document.documentElement.getAttribute('data-theme') || 'light';
  }
  function sync() {
    var label = current() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  }
  btn.addEventListener('click', function () {
    var api = window.__versalTheme;
    if (!api) return;
    api.set(api.current() === 'dark' ? 'light' : 'dark');
    sync();
  });
  document.addEventListener('versal:themechange', sync);
  sync();
})();

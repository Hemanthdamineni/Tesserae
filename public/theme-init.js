// Resolve the theme before first paint to avoid a flash.
//
// A classic blocking script (no `type="module"`), not an inline one: inline
// scripts are blocked by the CSP's `script-src 'self'`, and a module would be
// deferred and paint the wrong theme first. Served from the site root so
// `'self'` covers it.
(function () {
  try {
    var stored = localStorage.getItem('tb-theme');
    var sys = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    var theme = stored === 'dark' || stored === 'light' ? stored : sys;
    document.documentElement.setAttribute('data-theme', theme);
  } catch {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();

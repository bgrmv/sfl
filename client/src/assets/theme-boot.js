// The theme before the first paint, so a light page does not blink dark (S10.50). The same rule as
// ThemeStore, which takes over when the application starts. Test: scripts/theme-boot.test.mjs
(function () {
  var choice = null;
  try {
    choice = localStorage.getItem('sfl.theme');
  } catch (e) {
    // a blocked storage: the dark theme
  }
  var light =
    choice === 'light' ||
    (choice === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
})();

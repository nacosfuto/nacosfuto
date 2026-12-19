(function () {
  try {
    var theme = localStorage.getItem('electra_theme') || 'light';
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch {
    // Ignore storage access errors (e.g. restricted browsing contexts)
  }
})();

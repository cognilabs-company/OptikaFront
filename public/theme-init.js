// Runs before the app paints (no flash of the wrong theme): the saved choice, else the system preference.
;(function () {
  try {
    var saved = localStorage.getItem('optika-theme')
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  } catch (e) {
    document.documentElement.dataset.theme = 'light'
  }
})()

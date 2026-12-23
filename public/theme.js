// Exécuté avant l'affichage pour éviter un flash du mauvais thème.
;(function () {
  var stored = null
  try {
    stored = localStorage.getItem('toccata:theme')
  } catch (e) {}
  var dark = stored ? stored === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.classList.toggle('dark', dark)
})()

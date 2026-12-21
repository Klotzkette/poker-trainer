/* Light or dark, before anything is drawn: the look chosen on an earlier visit, so that the page does not show the other one first.
   Without a choice ("automatic"), or in a browser that keeps nothing, the device and the viewer decide. The page itself takes over
   from here (applyTheme in ui.js). */
(function () {
  try {
    var d = JSON.parse(localStorage.getItem('pokertrainer1') || 'null'), t = d && d.set && d.set.theme;
    if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-app-theme', t);
  } catch (e) { /* nothing kept here: the device decides */ }
})();

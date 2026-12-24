// Dark mode follows the device: san-ui reads the `dark` class on <html>.
(function () {
  var query = window.matchMedia("(prefers-color-scheme: dark)");
  function apply() {
    document.documentElement.classList.toggle("dark", query.matches);
  }
  apply();
  query.addEventListener("change", apply);
})();

// index.html has the front page's text in it, and is served for the whole app.
// Elsewhere that text stays hidden until the app has replaced it (art.css).
if (location.pathname !== "/") document.documentElement.dataset.elsewhere = "";

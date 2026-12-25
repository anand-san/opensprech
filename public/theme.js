// Without https the browser blocks the microphone. Cloudflare serves the pages
// before the Worker runs, so the way to https starts here. Not for localhost
// or an address in the home network.
if (
  location.protocol === "http:" &&
  !/^(localhost|[\d.]+|\[.*\]|.*\.local)$/.test(location.hostname)
) {
  location.replace("https:" + location.href.slice(5));
}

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

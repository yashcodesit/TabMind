// Popup and options share the extension origin. Keep visual preferences
// separate from grouping settings so pausing never triggers a rescan.
(() => {
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const key = "pauseMotion";
  let paused = localStorage.getItem(key) === "yes";
  function sync() {
    const enabled = !paused && !reduced.matches;
    root.classList.toggle("moving", enabled);
    if (!enabled) {
      root.classList.add("settled");
      document.querySelector(".effects")?.remove();
    }
    const toggle = document.getElementById("motion");
    if (!toggle) return;
    toggle.hidden = reduced.matches;
    toggle.title = paused ? "Play animations" : "Pause animations";
    toggle.setAttribute("aria-label", toggle.title);
  }
  sync();
  reduced.addEventListener("change", sync);
  window.addEventListener("storage", event => {
    if (event.key !== key && event.key !== null) return;
    paused = localStorage.getItem(key) === "yes";
    sync();
  });
  document.addEventListener("DOMContentLoaded", () => {
    sync();
    document.getElementById("motion").onclick = () => {
      paused = !paused;
      localStorage.setItem(key, paused ? "yes" : "no");
      sync();
    };
    for (const button of document.querySelectorAll(".primary")) {
      button.addEventListener("pointermove", event => {
        if (!root.classList.contains("moving") || button.disabled) return;
        const rect = button.getBoundingClientRect();
        button.style.setProperty("--x", event.clientX - rect.left + "px");
        button.style.setProperty("--y", event.clientY - rect.top + "px");
      });
    }
  });
})();

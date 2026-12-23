import { cluster } from "./engine.js";

const el = id => document.getElementById(id);
const field = el("titles"), result = el("result"), button = el("group");
const sample = ["React Hooks Tutorial", "Running Shoes Sale", "Python Internship Listings",
  "React Hooks Examples", "Running Shoes Reviews", "Python Internship Applications"];

const motion = el("motion");
const system = matchMedia("(prefers-reduced-motion: reduce)");
let paused = false;
try { paused = localStorage.getItem("pauseMotion") === "yes"; } catch {}
const moving = () => !paused && !system.matches;
function syncMotion() {
  document.documentElement.classList.toggle("still", !moving());
  motion.hidden = system.matches;
  motion.title = paused ? "Play animations" : "Pause animations";
  motion.setAttribute("aria-label", motion.title);
  if (!moving()) {
    document.documentElement.classList.add("settled");
    document.getAnimations().forEach(a => a.cancel());
    document.querySelectorAll(".seen").forEach(section => section.classList.remove("seen"));
  }
}
motion.onclick = () => {
  paused = !paused;
  try { localStorage.setItem("pauseMotion", paused ? "yes" : "no"); } catch {}
  syncMotion();
};
system.addEventListener("change", syncMotion);
syncMotion();

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      if (moving()) entry.target.classList.add("seen");
      observer.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll("#install,#evaluation,#privacy").forEach(section => observer.observe(section));
}

for (const target of document.querySelectorAll(".magnet,#group,.stage,.steps>div")) {
  const stage = target.classList.contains("stage");
  target.addEventListener("pointermove", event => {
    if (!moving() || event.pointerType !== "mouse") return;
    const bounds = target.getBoundingClientRect();
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    if (target.parentElement.classList.contains("steps")) {
      target.style.setProperty("--rx", (.5 - y / bounds.height) * 12 + "deg");
      target.style.setProperty("--ry", (x / bounds.width - .5) * 14 + "deg");
    }
    // Measure the fixed wrapper so the button never moves its own hit area.
    if (target.classList.contains("magnet")) {
      target.style.setProperty("--pull-x", (x / bounds.width - .5) * 30 + "px");
      target.style.setProperty("--pull-y", (y / bounds.height - .5) * 14 + "px");
    }
    target.style.setProperty(stage ? "--dx" : "--x", (stage ? (x / bounds.width - .5) * 16 : x) + "px");
    target.style.setProperty(stage ? "--dy" : "--y", (stage ? (y / bounds.height - .5) * 14 : y) + "px");
  });
  target.addEventListener("pointerleave", () => {
    for (const name of ["--dx", "--dy", "--x", "--y", "--pull-x", "--pull-y", "--rx", "--ry"]) target.style.removeProperty(name);
  });
}

const icons = el("icons");
const paths = {
  code: "M8 6 2 12l6 6m8-12 6 6-6 6M14 3l-4 18",
  shop: "M5 8h14l2 13H3ZM9 10V6a3 3 0 0 1 6 0v4",
  work: "M3 7h18v13H3ZM9 7V4h6v3M3 12q9 4 18 0M12 13v3",
  tab: "M3 4h18v16H3ZM3 9h18"
};
function syncIcons() {
  // Keep the icon strip aligned with the editable text, even for long pastes.
  const offset = Math.floor(field.scrollTop / 38);
  icons.replaceChildren();
  for (const [i, line] of field.value.split("\n").slice(offset, offset + 8).entries()) {
    const row = document.createElement("span");
    const type = ["code", "shop", "work"][sample.indexOf(line) % 3] || "tab";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS(svg.namespaceURI, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", type);
    path.setAttribute("d", paths[type]);
    svg.append(path);
    row.append(svg);
    row.style.transform = "translateY(" + -(field.scrollTop % 38) + "px)";
    icons.append(row);
  }
}
field.addEventListener("input", syncIcons);
field.addEventListener("scroll", syncIcons);

function edit() {
  document.querySelector(".fireworks")?.remove();
  document.querySelectorAll(".flying").forEach(chip => chip.remove());
  field.hidden = icons.hidden = false;
  result.hidden = true;
  button.querySelector("span").textContent = "Group these tabs";
  el("summary").textContent = "Try it with tab titles";
  el("note").textContent = "Edit the examples or paste one title per line.";
  syncIcons();
}
el("reset").onclick = () => {
  field.value = sample.join("\n");
  edit();
  field.scrollTop = field.scrollLeft = 0;
  result.replaceChildren();
  if (moving()) field.animate([{ opacity: .4 }, { opacity: 1 }], 280);
};
el("reset").click();

function fireworks(anchor) {
  if (!moving()) return;
  document.querySelector(".fireworks")?.remove();
  const stage = document.createElement("div");
  stage.className = "fireworks";
  stage.setAttribute("aria-hidden","true");
  document.body.append(stage);
  const rect = anchor.getBoundingClientRect();
  const colors = ["#73e8b8","#b697ff","#ffae5e","#ff96bb"];
  for (let i = 0; i < 32; i++) {
    const spark = document.createElement("i");
    const sign = i%2 ? 1 : -1;
    spark.style.left = rect.left + rect.width * (.5 + sign * .45) + "px";
    spark.style.top = rect.top + rect.height / 2 + "px";
    spark.style.backgroundColor = colors[(i + Math.floor(i/4)) % colors.length];
    stage.append(spark);
    const vx = sign * (Math.random() * 270 - 110);
    const vy = 240 + Math.random() * 350;
    const frames = Array.from({length:19}, (_, j) => {
      const t = j / 18;
      return { transform:"translate(" + vx*t + "px," + (670*t*t - vy*t) + "px) rotate(" + sign*t*600 + "deg)",
        opacity:Math.min(t*14, 1, (1-t)*3) };
    });
    const flight = spark.animate(frames, {duration:1050,delay:i%8*16,fill:"backwards"});
    flight.onfinish = flight.oncancel = () => {
      spark.remove();
      if (!stage.childElementCount) stage.remove();
    };
  }
}
const downloadButton = document.querySelector(".cta");
downloadButton.addEventListener("click", () => fireworks(downloadButton));

function reveal(groups) {
  if (!moving()) return;
  fireworks(button);
  const rows = [...result.children];
  const example = field.value === sample.join("\n");
  const ease = "cubic-bezier(.2,.75,.3,1)";
  for (const [index, row] of rows.entries()) {
    const delay = Math.min(index, 5) * 65;
    row.animate([{ opacity: 0, transform: "translateY(12px) scale(.97)" },
      { opacity: 1, transform: "none" }], { duration: 370, delay: delay + (example ? 250 : 0), fill: "backwards", easing: ease });
    if (!example) continue;
    // The sample titles converge on their matching headings before they open.
    const top = row.offsetTop;
    for (const id of groups[index].tab_ids) {
      const chip = document.createElement("span");
      chip.textContent = sample[id];
      chip.className = "flying";
      chip.setAttribute("aria-hidden", "true");
      chip.style.background = getComputedStyle(row.querySelector("summary")).backgroundColor;
      result.parentElement.append(chip);
      const animation = chip.animate([
        { transform: "translateY(" + (7 + id * 38) + "px)", opacity: 1 },
        { transform: "translateY(" + top + "px) scale(.91)", opacity: 0 }
      ], { duration: 375, delay, fill: "backwards", easing: ease });
      animation.onfinish = animation.oncancel = () => chip.remove();
    }
  }
}

button.onclick = () => {
  if (field.hidden) { edit(); field.focus(); return; }
  const lines = field.value.split("\n").map(t => t.trim()).filter(Boolean);
  if (!lines.length || lines.length > 50 || lines.some(t => t.length > 200)) {
    el("note").textContent = "Enter 1–50 titles, each up to 200 characters.";
    return;
  }
  const { groups, ungrouped_tab_ids } = cluster({ tabs: lines.map((title, id) => ({ title, id })) });
  el("summary").textContent = lines.length + (lines.length === 1 ? " tab" : " tabs") + " · " + groups.length + (groups.length === 1 ? " group" : " groups");
  if (ungrouped_tab_ids.length) groups.push({ name: "Ungrouped", tab_ids: ungrouped_tab_ids });
  result.replaceChildren();
  for (const { name, tab_ids } of groups) {
    const entry = document.createElement("details");
    const heading = document.createElement("summary");
    const count = document.createElement("span");
    count.textContent = tab_ids.length + (tab_ids.length === 1 ? " tab" : " tabs");
    heading.append(name, count);
    entry.append(heading);
    for (const id of tab_ids) {
      const item = document.createElement("div");
      item.textContent = lines[id];
      entry.append(item);
    }
    result.append(entry);
  }
  result.firstChild.open = true;
  field.hidden = icons.hidden = true;
  result.hidden = false;
  result.scrollTop = 0;
  button.querySelector("span").textContent = "Edit titles";
  el("note").textContent = "Expand a group to see its tabs.";
  reveal(groups);
};

// Keep the addresses readable and selectable even without clipboard access.
for (const code of document.querySelectorAll(".addresses code")) {
  const copy = document.createElement("button");
  copy.textContent = "Copy";
  copy.setAttribute("aria-label", "Copy " + code.textContent);
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      el("copyStatus").textContent = "Copied " + code.textContent;
    } catch {
      window.getSelection().selectAllChildren(code);
      el("copyStatus").textContent = "Use your browser’s Copy command.";
    }
  });
  code.after(copy);
}

// Direct links and browser history share one page. Old bookmarks and the
// original demo QR codes are upgraded in place without an extra history entry.
const routes = new Map([
  ["/", null], ["/watch", "watch"], ["/short", "watch"],
  ["/install", "install"], ["/privacy", "privacy"], ["/evaluation", "evaluation"]
]);
function showRoute() {
  if (location.hash) {
    const legacy = "/" + location.hash.slice(1);
    history.replaceState(null, "", (routes.has(legacy) ? legacy : location.pathname) + location.search);
  }
  const path = location.pathname;
  for (const video of document.querySelectorAll("#watch video")) video.pause();
  el("watch").classList.toggle("vertical", path === "/short");
  for (const link of document.querySelectorAll(".watch-links a")) {
    if (link.pathname === (path === "/short" ? "/short" : "/watch")) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const target = routes.get(path);
  if (target) el(target).scrollIntoView({ block:"start" });
  else window.scrollTo(0, 0);
}
document.addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey || link.origin !== location.origin || !routes.has(link.pathname)) return;
  event.preventDefault();
  if (location.pathname !== link.pathname) history.pushState(null, "", link.pathname);
  showRoute();
});
window.addEventListener("popstate", showRoute);
window.addEventListener("hashchange", showRoute);
showRoute();

export const vocabulary = {
  "Job Applications": "job jobs career careers resume cv hiring internship internships interview interviews recruiter recruitment vacancy vacancies employment salary linkedin",
  "College Assignments": "college campus university course courses coursework assignment assignments homework syllabus lecture lectures exam exams quiz semester thesis dissertation grades textbook lab",
  "Shopping": "shopping shop cart checkout coupon discount sale deals buy price prices shipping orders wishlist shoes clothing groceries amazon ebay",
  "Entertainment": "music movie movies film films cinema netflix playlist concert concerts songs album gaming gameplay trailer trailers comedy entertainment podcast spotify",
  "Development": "react reactjs react.js jsx javascript typescript frontend backend debugging compiler coding programming npm webpack css html vue angular django git github docker kubernetes",
  "Travel": "travel flights flight airline hotel hotels itinerary airport airfare hostel tourism visa vacation",
  "Cooking": "recipe recipes cooking cookbook baking ingredients kitchen",
  "Finance": "banking mortgage investment investing stocks dividends portfolio loan loans taxes",
  "Fitness": "fitness workout workouts exercise gym training yoga cardio marathon"
};
// Standalone browser build. No tab data leaves this JavaScript context.
const stop = new Set("a an and are as at be by for from in is of on or the to was were with no not your you this that".split(" "));
export function tokens(text) {
  return (text.normalize("NFKC").toLowerCase()
    .replace(/\S*@\S*|(?:https?:\/\/|www\.)\S+|\[redacted\]/g, " ")
    .match(/c\+\+|[cf]#|\.net|[\p{L}\p{M}\d]+(?:\.[\p{L}\p{M}\d]+)*/gu) || [])
    .filter(t => /\p{L}/u.test(t) && !stop.has(t));
}

function features(tab) {
  const words = tokens([tab.title.replace(/\s+[-|–—]\s+(github|youtube|linkedin|google search)$/i, ""),
    tab.description, ...(tab.headings || [])].join(" "));
  const row = new Map();
  for (const [i, word] of words.entries()) {
    row.set(word, (row.get(word) || 0) + 1);
    if (i) {
      const phrase = words[i - 1] + " " + word;
      row.set(phrase, (row.get(phrase) || 0) + 1);
    }
  }
  return row;
}

const hints = new Map(Object.entries(vocabulary).flatMap(([name, words]) =>
  words.split(" ").map(word => [word, name])));

export function hint(row) {
  const counts = new Map();
  for (const word of row.keys()) {
    const topic = hints.get(word);
    if (topic) counts.set(topic, (counts.get(topic) || 0) + 1);
  }
  const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
  return first && first[1] > (second?.[1] || 0) ? first[0] : null;
}

function distances(rows, cues) {
  const n = rows.length, df = new Map();
  for (const row of rows) for (const term of row.keys()) df.set(term, (df.get(term) || 0) + 1);
  for (const row of rows) {
    let norm = 0;
    for (const [term, tf] of row) {
      const w = tf * (1 + Math.log((1 + n) / (1 + df.get(term))));
      row.set(term, w);
      norm += w * w;
    }
    for (const [term, w] of row) row.set(term, w / Math.sqrt(norm));
  }
  const d = Array.from(rows, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
    let dot = 0;
    for (const [term, w] of rows[i]) dot += w * (rows[j].get(term) || 0);
    // Append one topic coordinate to the unit TF-IDF vector, then normalize.
    if (cues[i] && cues[i] === cues[j]) dot += 2.25;
    dot /= Math.sqrt((cues[i] ? 3.25 : 1) * (cues[j] ? 3.25 : 1));
    d[i][j] = d[j][i] = Math.sqrt(Math.max(0, 2 - 2 * dot));
  }
  return d;
}

// Lloyd iterations using squared Euclidean distances to each centroid.
// ||x-mean(C)||² = mean_y d(x,y)² - mean_y,z d(y,z)² / 2.
function partition(d, k, first) {
  const centers = [[first]];
  const nearest = d[first].slice();
  while (centers.length < k) {
    const far = nearest.indexOf(Math.max(...nearest));
    if (nearest[far] < 1e-6) return null;
    centers.push([far]);
    for (let i = 0; i < d.length; i++) nearest[i] = Math.min(nearest[i], d[far][i]);
  }
  let groups = centers, previous = [];
  for (let step = 0; step < 25; step++) {
    const cost = groups.map(g => {
      const sums = d.map(row => {
        let total = 0;
        for (const j of g) total += row[j] ** 2;
        return total / g.length;
      });
      const shift = g.reduce((s, i) => s + sums[i], 0) / (2 * g.length);
      return sums.map(s => s - shift);
    });
    const labels = d.map((_, i) => {
      let best = 0;
      for (let j = 1; j < k; j++) if (cost[j][i] < cost[best][i]) best = j;
      return best;
    });
    if (labels.every((l, i) => l === previous[i])) break;
    previous = labels;
    groups = Array.from({ length: k }, () => []);
    labels.forEach((l, i) => groups[l].push(i));
    if (groups.some(g => !g.length)) return null;
  }
  return groups;
}

function silhouette(d, groups) {
  let score = 0;
  for (const g of groups) for (const i of g) {
    if (g.length === 1) continue;
    let a = 0, b = Infinity;
    for (const other of groups) {
      const sum = other.reduce((s, j) => s + d[i][j], 0);
      if (g === other) a = sum / (g.length - 1);
      else b = Math.min(b, sum / other.length);
    }
    score += (b - a) / (Math.max(a, b) || 1);
  }
  return score / d.length;
}

const topics = new Map(Object.entries({
  react: "React Development", jsx: "React Development", internship: "Job Applications",
  internships: "Job Applications", jobs: "Job Applications", assignment: "College Assignments",
  homework: "College Assignments", shopping: "Shopping", shoes: "Shopping", cart: "Shopping",
  music: "Entertainment", movies: "Entertainment", leetcode: "LeetCode"
}));
function label(group, rows, preferred) {
  const totals = new Map(), counts = new Map();
  for (const i of group) for (const [term, value] of rows[i]) {
    totals.set(term, (totals.get(term) || 0) + value);
    counts.set(term, (counts.get(term) || 0) + 1);
  }
  const terms = [...totals.keys()].filter(t => counts.get(t) >=
    (group.length === 1 ? 1 : Math.max(2, group.length / 2)))
    .sort((a, b) => totals.get(b) - totals.get(a) || b.includes(" ") - a.includes(" "));
  for (const t of terms) if (preferred.has(t)) return preferred.get(t);
  for (const t of terms) if (topics.has(t)) return topics.get(t);
  const best = terms.find(t => !/\b(home|dashboard|login|settings|page|overview|docs)\b/.test(t));
  return best?.replace(/(^| )\p{L}/gu, c => c.toUpperCase()) || "Other Tabs";
}

export function cluster({ tabs, project_names = [], max_groups = 10 }, signal) {
  signal?.throwIfAborted();
  // A LeetCode title signature is stronger than incidental overlap like
  // "profile" or "sum". Don't let unrelated zero-similarity rows join it.
  const projects = project_names.map(name => tokens(name).join(" ")).filter(Boolean);
  const practice = [], remaining = [];
  for (const tab of tabs) {
    const branded = /(?:^|\s[-–—|]\s*)leetcode(?:\s+profile)?\s*$/i.test(tab.title);
    if (branded && max_groups >= 2 && !projects.some(key => key !== "leetcode" &&
      (" " + tokens(tab.title).join(" ") + " ").includes(" " + key + " "))) practice.push(tab.id);
    else remaining.push(tab);
  }
  const { groups, skipped } = partitionTabs(remaining, project_names, max_groups - Number(!!practice.length));
  if (practice.length) groups.unshift({ name: "LeetCode", tab_ids: practice });
  return consolidate(groups, skipped);
}

function partitionTabs(tabs, project_names, max_groups) {
  const ids = [], rows = [], skipped = [];
  for (const tab of tabs) {
    const row = features(tab);
    if (!row.size) skipped.push(tab.id);
    else { ids.push(tab.id); rows.push(row); }
  }
  const cues = rows.map(hint);
  const preferred = new Map(project_names.map(p => [tokens(p).join(" "), p]).filter(([key]) => key));
  // Only repeated, unambiguous title matches can override activity hints.
  if (preferred.size >= 2) {
    const titles = new Map(tabs.map(t => [t.id, " " + tokens(t.title).join(" ") + " "]));
    const matches = ids.map(id => {
      const keys = [...preferred.keys()].filter(key => titles.get(id).includes(" " + key + " "));
      return keys.length === 1 ? keys[0] : null;
    });
    const strong = new Set([...preferred.keys()].filter(key => matches.filter(m => m === key).length >= 2));
    if (strong.size >= 2) matches.forEach((key, i) => {
      if (strong.has(key)) cues[i] = "project:" + key;
    });
  }
  const support = new Map();
  for (const cue of cues) if (cue) support.set(cue, (support.get(cue) || 0) + 1);
  const supported = [...support.values()].filter(n => n >= 2).length;
  const d = distances(rows, cues.map(c => supported >= 2 && support.get(c) >= 2 ? c : null));
  let best = ids.length ? [ids.map((_, i) => i)] : [], score = 1e-9;
  for (let k = 2; k <= Math.min(max_groups, ids.length - 1); k++) {
    for (const first of [0, Math.floor(ids.length / 2)]) {
      const groups = partition(d, k, first);
      if (!groups) break;
      const s = silhouette(d, groups) * 0.965 ** (k - 2);
      if (s > score + 1e-9) { best = groups; score = s; }
    }
  }
  const groups = best.sort((a, b) => a[0] - b[0]).map(group => {
    let base = label(group, rows, preferred);
    if (base === "Other Tabs") {
      const majority = [...support.keys()].find(c => group.filter(i => cues[i] === c).length > group.length / 2);
      if (majority) base = majority.startsWith("project:") ? preferred.get(majority.slice(8)) : majority;
    }
    return { name: base.slice(0, 32), tab_ids: group.map(i => ids[i]) };
  });
  return { groups, skipped };
}

export const groupKey = name => (name || "").trim().replace(/ \(\d+\)$/, "").toLowerCase();

export function consolidate(suggestions, ungrouped) {
  const byName = new Map(), skipped = [...ungrouped];
  for (const { name, tab_ids } of suggestions) {
    const title = name.trim().replace(/ \(\d+\)$/, "");
    const key = groupKey(title);
    if (!key || key === "other tabs" || stop.has(key)) {
      skipped.push(...tab_ids);
      continue;
    }
    if (!byName.has(key)) byName.set(key, { name: title, tab_ids: [] });
    byName.get(key).tab_ids.push(...tab_ids);
  }
  const groups = [...byName.values()];
  return { status: "clustered", selected_k: groups.length, groups, ungrouped_tab_ids: skipped };
}

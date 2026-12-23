import { hint, tokens, vocabulary } from "./engine.js";

// Navigation chrome, platform names and boilerplate are weak evidence on
// their own. A group explicitly named after a site can still match its host.
const noise = new Set(("home dashboard login sign settings profile page overview docs documentation " +
  "search results new tab official online welcome tutorial guide video watch free best how using " +
  "youtube github google linkedin reddit stack overflow project projects work development " +
  "loading account example examples getting started introduction basics learn course review " +
  "full complete beginner beginners advanced part episode").split(" "));
const categories = new Map(Object.keys(vocabulary).map(name => [name.toLowerCase(), name]));
const keywords = new Set(Object.values(vocabulary).join(" ").split(" "));
const words = text => new Set(tokens(text).filter(w => !noise.has(w)));
const site = host => host.replace(/^www\./, "").replace(/\.$/, "");

// Specific subjects stay distinct even when their broad activity is the same.
// Aliases and complementary terms share a subject. Mixed titles can match either.
const subjects = new Map();
for (const [category, families] of Object.entries({
  Development: ["python django flask pandas numpy", "html css html5 css3 tailwind",
    "javascript js typescript", "react reactjs react.js jsx", "angular", "vue vue.js",
    "java kotlin", "rust", "sql mysql postgresql", "docker kubernetes", "leetcode algorithms"],
  Entertainment: ["music songs song lyrics album concert spotify", "movies movie films film cinema trailers trailer",
    "gaming gameplay games", "podcast podcasts"],
  Travel: ["flights flight airline airfare", "hotels hotel hostel lodging"],
  Fitness: ["yoga", "running jogging marathon", "gym weights strength"],
  Shopping: ["shoes sneakers footwear", "clothing jackets shirts"]
})) {
  for (const family of families) {
    const subject = { category };
    for (const term of family.split(" ")) subjects.set(term, subject);
  }
}

function specifics(terms) {
  return new Set([...terms].map(t => subjects.get(t)).filter(Boolean));
}

function titleTopic(terms) {
  const categories = new Set([...specifics(terms)].map(s => s.category));
  const broad = hint(terms);
  if (!broad && [...terms].some(t => keywords.has(t))) return null;
  if (broad) categories.add(broad);
  return categories.size === 1 ? [...categories][0] : null;
}

export function needsCategory(title) {
  const terms = words(title);
  return terms.size > 0 && ![...terms].some(t => subjects.has(t) || keywords.has(t));
}

// Prefer explicit subjects. Only infer artist/track formatting on media pages,
// never from a generic hyphenated article, dashboard or search title.
function pageTerms(title, signal) {
  const terms = words(title);
  if (!needsCategory(title)) return terms;
  if (signal) return new Set([...terms, ...words(signal)]);
  const parts = title.replace(/^\(\d+\)\s*/, "").split(/\s+[-–—|]\s+/);
  if (parts.length === 3 && /^(youtube|spotify|soundcloud|apple music|deezer)$/i.test(parts[2]) &&
      !/\b(course|tutorial|guide|review|dashboard|lesson|explained|lecture|news|how to)\b/i.test(title) &&
      parts.slice(0, 2).every(part => /^\p{Lu}/u.test(part) && part.split(/\s+/).length <= 5) &&
      parts[1].split(/\s+/).length >= 2) terms.add("music");
  return terms;
}

export function conflictsWithTopic(key, title, signal) {
  const label = words(key);
  const terms = pageTerms(title, signal);
  return conflicts(categories.get(key) || titleTopic(label), label, titleTopic(terms), terms);
}

function conflicts(previous, label, next, terms) {
  if (!previous || !next) return false;
  const from = specifics(label), to = specifics(terms);
  if ([...from].some(subject => to.has(subject))) return false;
  if (previous === next) {
    // A framework lesson may discuss its underlying language.
    if ((label.has("react") && terms.has("javascript")) ||
        (label.has("javascript") && terms.has("react"))) return false;
    return from.size > 0 && to.size > 0;
  }
  return ![...label].some(w => terms.has(w));
}

// With very few tabs a cluster may include a completely unrelated outlier.
// Require evidence for each member before automatically moving it.
export function supportedGroups(groups, tabs, projects, hosts = new Map()) {
  const byId = new Map(tabs.map(tab => [tab.id, tab]));
  return groups.map(group => {
    const key = group.name.toLowerCase();
    const category = categories.get(key);
    const project = projects.some(p => p.toLowerCase() === key);
    const label = project ? new Set(tokens(key)) : words(key);
    const ids = group.tab_ids.filter(id => {
      if (hosts.get(id) === key) return true;
      const tab = byId.get(id);
      if (!project && conflictsWithTopic(key, tab.title)) return false;
      const text = [tab.title, tab.description, ...(tab.headings || [])].join(" ");
      const terms = new Set(tokens(text));
      if (label.size && [...label].some(word => terms.has(word))) return true;
      if (key === "react development" && (terms.has("jsx") || terms.has("reactjs"))) return true;
      return Boolean(category && (titleTopic(pageTerms(tab.title)) || hint(words(text))) === category);
    });
    return { ...group, tab_ids: ids };
  });
}

function profile(key, members) {
  const label = words(key);
  const common = new Map();
  const hosts = new Set();
  const activities = new Set();
  for (const member of members) {
    hosts.add(site(member.host));
    const terms = words(member.title);
    activities.add(hint(terms));
    for (const word of terms) common.set(word, (common.get(word) || 0) + 1);
  }
  // Don't turn a specific label like React into a catch-all for Development.
  const consensus = members.length >= 2 && activities.size === 1 ? [...activities][0] : null;
  const category = categories.get(key) || (specifics(label).size ? null : hint(label) || consensus);
  return { key, label, common, hosts, subjects:specifics(label), size: members.length, topic: categories.get(key) || titleTopic(label),
    category: category === "Development" && key !== "development" ? null : category };
}

function score(group, page) {
  const { key, label, common, hosts, category } = group;
  const { host, brand, title, details } = page;
  let result = 0;
  if (label.size && [...label].every(w => title.has(w))) result = 10 + Math.min(3, label.size);
  else if (label.size && [...label].every(w => details.has(w))) result = 8;
  // Compare whole hostname labels. "example" must not match notexample.com.
  if (host === key || (brand === key && key.length >= 3)) result = Math.max(result, 9);
  if (group.subjects.size && [...page.subjects].some(s => group.subjects.has(s))) result = Math.max(result, 8);
  if (category && category === page.category) result = Math.max(result, 6);
  let overlap = 0;
  for (const word of title) {
    // A shared subject in both the name and an existing tab beats a broad
    // category or a same-site match, even when the full label is more specific.
    if (label.has(word)) result = Math.max(result, common.has(word) && word.length >= 3 ? 9 : 7);
    if (common.has(word)) {
      overlap++;
      if ((common.get(word) >= 2 && word.length >= 3) ||
          (group.size === 1 && word.length >= 5 && !hint(new Set([word])))) result = Math.max(result, 6);
    }
  }
  if (overlap >= 2) result = Math.max(result, 7);
  if (overlap && hosts.has(host)) result = Math.max(result, 6);
  return result;
}

export function routeTabs(buckets, loose, metadata) {
  const profiles = Array.from(buckets, ([key, bucket]) =>
    profile(key, bucket.flatMap(group => group.members)));
  const routes = new Map();
  for (const tab of loose) {
    const entry = metadata.get(tab.id);
    const details = words([entry?.description, ...(entry?.headings || [])].join(" "));
    const title = pageTerms(tab.title, entry?.signal);
    const host = site(tab.host);
    const brand = host.replace(/\.(?:co|com|org|net)\.[a-z]{2}$/, ".tld").split(".").at(-2);
    const topic = titleTopic(title);
    const page = { title, details, host, brand, subjects:specifics(title), category: topic || hint(details) };
    let best = 0, second = 0, winner;
    for (const group of profiles) {
      if (conflicts(group.topic, group.label, topic, title)) continue;
      const value = score(group, page);
      if (value > best) {
        second = best;
        best = value;
        winner = group.key;
      } else second = Math.max(second, value);
    }
    if (best < 6 || best - second < 2) continue;
    if (!routes.has(winner)) routes.set(winner, []);
    routes.get(winner).push(tab.id);
  }
  return routes;
}

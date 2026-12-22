import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cluster, consolidate, vocabulary } from "../extension/services/engine.js";

test("LeetCode profiles and problems stay together without unrelated pages", () => {
  const titles = ["Ada - LeetCode Profile", "Ben - LeetCode Profile", "C - LeetCode Profile",
    "Check If String Is a Prefix - LeetCode", "Calculate Digit Sum of a String - LeetCode",
    "Path Sum II - LeetCode", "Profile | LinkedIn", "briefready - Overview - Vercel",
    "Python for Artificial Intelligence", "Dashboard Internet Watchdog"];
  const result = cluster({ tabs: titles.map((title, id) => ({ title, id, headings: ["No"] })) });
  assert.deepEqual(result.groups, [{ name: "LeetCode", tab_ids: [0, 1, 2, 3, 4, 5] }]);
  assert.deepEqual(result.ungrouped_tab_ids, [6, 7, 8, 9]);
});

test("duplicate topic names merge before size limits and weak names stay ungrouped", () => {
  const result = consolidate([{ name: "React", tab_ids: [1] }, { name: "react (2)", tab_ids: [2] },
    { name: "No", tab_ids: [3, 4] }], [5]);
  assert.deepEqual(result.groups, [{ name: "React", tab_ids: [1, 2] }]);
  assert.deepEqual(result.ungrouped_tab_ids, [5, 3, 4]);
});

test("browser and Python topic dictionaries agree", () => {
  const file = new URL("../backend/app/ml/topics.json", import.meta.url);
  assert.deepEqual(vocabulary, JSON.parse(readFileSync(file)));
});

const tabs = ["React Hooks Tutorial", "Running Shoes Sale", "Python Internship Listings",
  "React Hooks Examples", "Running Shoes Reviews", "Python Internship Applications"]
  .map((title, id) => ({ title, id }));

test("configured project names separate shared tools across projects", () => {
  const titles = ["OrbitLab GitHub", "North Bay GitHub", "OrbitLab shopping", "North Bay shopping"];
  const result = cluster({ tabs: titles.map((title, id) => ({ id, title })),
    project_names: ["OrbitLab", "North-Bay"] });
  assert.deepEqual(result.groups, [
    { name: "OrbitLab", tab_ids: [0, 2] }, { name: "North-Bay", tab_ids: [1, 3] }
  ]);
});

test("standalone demo groups shared topics and honors project names", () => {
  const result = cluster({ tabs, project_names: ["React"] });
  assert.deepEqual(result.groups, [
    { name: "React", tab_ids: [0, 3] },
    { name: "Shopping", tab_ids: [1, 4] },
    { name: "Job Applications", tab_ids: [2, 5] }
  ]);
});

test("standalone engine respects caps, empty rows and duplicate documents", () => {
  const result = cluster({ tabs: [...tabs, { id: 9, title: "2026" }], max_groups: 2 });
  assert.ok(result.groups.length <= 2);
  assert.deepEqual(result.groups.flatMap(g => g.tab_ids).sort(), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(result.ungrouped_tab_ids, [9]);
  assert.equal(cluster({ tabs: tabs.map(t => ({ ...t, title: "React" })) }).selected_k, 1);
});

test("distinct travel and cooking words connect without forcing a fixed K", () => {
  const titles = ["Flight alerts", "Recipe ideas", "Hotel booking", "Baking basics"];
  const result = cluster({ tabs: titles.map((title, id) => ({ id, title })) });
  assert.deepEqual(result.groups.map(g => g.tab_ids), [[0, 2], [1, 3]]);
  assert.deepEqual(result.groups.map(g => g.name), ["Travel", "Cooking"]);
});

test("one activity alone leaves unrelated titles and custom projects separate", () => {
  const titles = ["Atlas flight", "Atlas map", "Orion hotel", "Orion wiki"];
  const result = cluster({ tabs: titles.map((title, id) => ({ id, title })) });
  assert.deepEqual(result.groups.map(g => g.tab_ids), [[0, 1], [2, 3]]);
});

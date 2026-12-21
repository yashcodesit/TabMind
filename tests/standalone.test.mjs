import assert from "node:assert/strict";
import test from "node:test";
import { cluster } from "../release/site/engine.js";

const tabs = ["React Hooks Tutorial", "Running Shoes Sale", "Python Internship Listings",
  "React Hooks Examples", "Running Shoes Reviews", "Python Internship Applications"]
  .map((title, id) => ({ title, id }));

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

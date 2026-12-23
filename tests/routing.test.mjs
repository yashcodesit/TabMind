import test from "node:test";
import assert from "node:assert/strict";
import { mergePlans } from "../extension/services/maintenance.js";
import { conflictsWithTopic } from "../extension/services/routing.js";

test("only a clear topic change breaks membership, even on one site", () => {
  assert.equal(conflictsWithTopic("entertainment", "React hooks tutorial - YouTube"), true);
  assert.equal(conflictsWithTopic("entertainment", "Python fundamentals - YouTube"), true);
  assert.equal(conflictsWithTopic("react development", "Movie trailer - YouTube"), true);
  for (const title of ["Loading", "YouTube", "(4) Live concert - YouTube", "Music and coding"]) {
    assert.equal(conflictsWithTopic("entertainment", title), false);
  }
  assert.equal(conflictsWithTopic("flowpilot", "Music playlist"), false);
  assert.deepEqual(route([["Entertainment", ["youtube.com", "Live music show"]]],
    [["youtube.com", "Live React tutorial"]]), []);
});

function route(seeds, candidates, metadata) {
  const groups = seeds.map(([title], id) => ({ title, id }));
  const tabs = [];
  function add([host, title], groupId) {
    tabs.push({ url:"https://" + host, id:tabs.length, title, groupId });
  }
  seeds.forEach(([, ...members], i) => members.forEach(member => add(member, i)));
  const start = tabs.length;
  candidates.forEach(page => add(page, -1));
  return mergePlans(tabs, groups, metadata).map(p => [groups[p.target].title, p.ids.map(id => id - start)]);
}

test("one new tab can join any topic without sharing a site", () => {
  const seeds = [["React Development", ["react.dev", "useEffect"]],
    ["Entertainment", ["spotify.com", "Playlist"]],
    ["Internship", ["linkedin.com", "Internship search"]]];
  assert.deepEqual(route(seeds, [["youtube.com", "React hooks tutorial"],
    ["youtube.com", "Live concert music"], ["careers.test", "Software hiring and jobs"],
    ["youtube.com", "A different topic"]]), [
    ["React Development", [0]], ["Entertainment", [1]], ["Internship", [2]]
  ]);
});

test("project names, shared keywords and cached headings match across sites", () => {
  const seeds = [["FlowPilot", ["github.com", "Repository"]],
    ["Research", ["one.test", "Photovoltaic cells"], ["two.test", "Photovoltaic materials"]]];
  assert.deepEqual(route(seeds, [["vercel.com", "FlowPilot deploy"],
    ["three.test", "Photovoltaic cost report"], ["four.test", "Dashboard"]],
    new Map([[5, { headings:["FlowPilot metrics"] }]])), [["FlowPilot", [0, 2]], ["Research", [1]]]);
});

test("ties, weak overlap and domain lookalikes stay ungrouped", () => {
  const seeds = [["Alpha", ["github.com", "Alpha dashboard"]],
    ["Beta", ["github.com", "Beta dashboard"]]];
  assert.deepEqual(route(seeds, [["github.com", "Alpha and Beta"], ["github.com", "Dashboard"],
    ["alpha.example.com", "Unknown"], ["notalpha.com", "Home"]]), []);
});

test("site groups work for arbitrary host names and country suffixes", () => {
  assert.deepEqual(route([["Bookshop", ["bookshop.co.uk", "Home"]]],
    [["orders.bookshop.co.uk", "Order details"]]), [["Bookshop", [0]]]);
});

test("custom labels learn from a distinctive project or a consistent activity", () => {
  const seeds = [["Project", ["github.com", "FlowPilot repository"]],
    ["Summer", ["one.test", "Flights to Rome"], ["two.test", "Hotel reviews"]]];
  assert.deepEqual(route(seeds, [["vercel.com", "FlowPilot dashboard"],
    ["three.test", "Airline booking"]]), [["Project", [0]], ["Summer", [1]]]);
});

test("a specific Python group beats broad and generic YouTube matches", () => {
  const seeds = [
    ["Python Ai", ["youtube.com", "(8) Python for AI - Full Beginner Course - YouTube"]],
    ["Development", ["github.com", "JavaScript programming"]],
    ["Full Course", ["youtube.com", "Full beginner course"]]
  ];
  assert.deepEqual(route(seeds, [["youtube.com", "(8) python full course - YouTube"],
    ["youtube.com", "Full beginner course - YouTube"]]), [["Python Ai", [0]]]);
  assert.equal(conflictsWithTopic("python ai", "(9) python full course - YouTube"), false);
  assert.deepEqual(route([...seeds, ["Python Web", ["example.com", "Python Flask"]]],
    [["youtube.com", "Python full course"]]), []);
});

test("subtopics transfer across sites without breaking broad groups or mixed titles", () => {
  for (const [group, title] of [
    ["python ai", "HTML & CSS Full Course - Beginner to Pro - YouTube"],
    ["python", "HTML reference | MDN"], ["flights", "Hotel offers"],
    ["shoes", "Jackets and shirts"], ["yoga", "Marathon training"]
  ]) assert.ok(conflictsWithTopic(group, title), title);
  for (const [group, title] of [
    ["development", "HTML & CSS"], ["python", "Flask APIs"],
    ["python", "Python and HTML templates"], ["html", "CSS selectors"],
    ["travel", "Hotels in Paris"], ["flights", "Flights to London"],
    ["python", "Loading"], ["python", "Quarterly Update - Company Portal"]
  ]) assert.equal(conflictsWithTopic(group, title), false, title);
  assert.deepEqual(route([["Python", ["docs.python.org", "Python guide"]],
    ["HTML", ["developer.mozilla.org", "HTML reference"]]],
    [["web.dev", "CSS selectors"], ["github.com", "Pandas examples"]]), [["Python",[1]],["HTML",[0]]]);
});

test("media patterns and permitted categories help unclear titles across sites", () => {
  const song = "(8) OneRepublic - Counting Stars - YouTube";
  assert.equal(conflictsWithTopic("python ai", song), true);
  assert.equal(conflictsWithTopic("python", song, "education"), false);
  assert.equal(conflictsWithTopic("python", "Unclear title", "music"), true);
  assert.equal(conflictsWithTopic("python", "Python basics", "music"), false);
  assert.equal(conflictsWithTopic("python", "Alex - Machine Learning Tutorial - YouTube"), false);
  assert.deepEqual(route([["Entertainment", ["spotify.com", "Concert"]]],
    [["youtube.com", song], ["another.test", "New release"], ["example.org", "Updates"]],
    new Map([[2, {signal:"music"}]])), [["Entertainment", [0,1]]]);
});

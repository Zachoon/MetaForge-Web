import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const frame = readFileSync(new URL("../app/site-frame.css", import.meta.url), "utf8");
const design = readFileSync(new URL("../app/design-system.css", import.meta.url), "utf8");
const learn = readFileSync(new URL("../app/learn/document-style.mjs", import.meta.url), "utf8");
const learnHtml = readFileSync(new URL("../app/learn/render-html.mjs", import.meta.url), "utf8");
const decks = readFileSync(new URL("../worker/public-deck-report.ts", import.meta.url), "utf8");

const wordmark = /font: ?400 16px\/1 Anton, ?Impact, ?"Arial Narrow", ?sans-serif/;

test("the site wordmark is ivory Anton on the forge, the content pages, learn, and the public archive", () => {
  assert.match(frame, /\.forge-bar \.forge-brand span\{color:#f3efe6;/);
  assert.doesNotMatch(frame, /#dba75f/);
  assert.match(design, /\.mf-brand,\s*\.legal-page \.legal-brand\.mf-brand \{[^}]*color: #f3efe6;/);
  assert.match(design, wordmark);
  assert.match(learn, /\.mf-brand\{[^}]*color:#f3efe6;/);
  assert.match(learn, wordmark);
  assert.match(learnHtml, /family=Anton/);
  assert.match(decks, /\.mf-brand\{[^}]*font:400 16px\/1 Anton,Impact,"Arial Narrow",sans-serif;[^}]*letter-spacing:\.08em;/);
  assert.match(decks, /\.mf-brand\{[^}]*color:#f3efe6;/);
  assert.match(decks, /family=Anton/);
  assert.match(decks, /siteHeaderMarkup\(\{ current: "browse" \}\)/);
  assert.doesNotMatch(decks, /\.mf-brand\{[^}]*font-weight:800/);
});

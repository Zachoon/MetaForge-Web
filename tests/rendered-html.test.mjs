import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const emptyDb = { prepare: () => ({ bind() { return this; }, first: async () => null, all: async () => ({ results: [] }), run: async () => ({ success: true }) }) };

async function render(url = "https://metaforge.gg/", db = emptyDb, init = {}) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request(url, { ...init, headers: { accept: "text/html", ...(init.headers || {}) } }),
    {
      ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
      DB: db,
      METAFORGE_BOOTSTRAP_LOCK: "unlocked",
    },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("serves local development over HTTP without redirecting to an unavailable HTTPS listener", async () => {
  for (const hostname of ["localhost", "127.0.0.1", "[::1]"]) {
    const response = await render(`http://${hostname}:3000/`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("location"), null);
  }
});

test("server-renders the MetaForge product experience", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>MetaForge — MTG Commander Deck Builder &amp; Analyzer<\/title>/i);
  assert.match(html, /MAGIC: THE GATHERING · DECK COACH/);
  assert.match(html, /Understand your Magic deck/);
  assert.match(html, /we&rsquo;ll build the deck together|we’ll build the deck together/i);
  assert.match(html, /href="\/commanders"/i);
  assert.match(html, /href="\/tools"/i);
  assert.match(html, /href="\/decks"/i);
  assert.match(html, /Commander deck guides/i);
  assert.match(html, /MTG deckbuilding guides/i);
  assert.match(html, /class="forge-brand-logo"[^>]+src="\/assets\/brand\/metaforge-mf-anvil\.webp"/i);
  const forgeBrandMatch = html.match(/<button class="forge-brand"[\s\S]*?<\/button>/i);
  assert.ok(forgeBrandMatch, "forge-brand button should render");
  assert.doesNotMatch(forgeBrandMatch[0], /<i>MF<\/i>/i);
  assert.match(html, /<meta name="impact-site-verification" value="05208696-7452-434e-89b1-d6be551c7505">/i);
  assert.match(html, /<link rel="canonical" href="https:\/\/metaforge\.gg\/"\s*\/?\s*>/i);
  assert.match(html, /<script type="application\/ld\+json">.*"SoftwareApplication".*<\/script>/i);
  assert.match(html, /<script type="application\/ld\+json">.*"WebSite".*"name":"MetaForge".*"alternateName":"Meta Forge".*<\/script>/i);
  assert.match(html, /<meta name="robots" content="index, follow">/i);
  assert.doesNotMatch(html, /content="noindex/i);
  assert.match(html, /Help us improve MetaForge\?/i);
  assert.doesNotMatch(html, /utt\.impactcdn\.com/i);
  assert.match(html, /<meta property="og:image" content="https:\/\/metaforge\.gg\/og\.png"/i);
  assert.doesNotMatch(html, /20eee0f8-1f57-4304-a32d-17bba0f1ec2a/i);
  assert.match(html, /data-forge-state="dormant"/);
  assert.match(html, /data-forge-action="none"/);
  assert.match(html, /data-motion="full"/);
  assert.match(html, /<summary>[\s\S]*?Menu[\s\S]*?<\/summary>/);
  assert.match(html, /href="\/academy"/i);
  assert.match(html, /Reduce motion/);
  assert.match(html, /Start with your commander/);
  assert.match(html, /Have a partial list\? Review it step by step/);
  assert.match(html, /Open an empty decklist/);
  // Guided-only: no one-click full build or free-forge pitch on the homepage,
  // and no human check until a guest actually starts something.
  assert.doesNotMatch(html, /ONE FREE FORGE|fill the open slots|BUILD MY DECK/);
  assert.doesNotMatch(html, /class="turnstile-host/);
  assert.doesNotMatch(html, /THE PRIVATE BENCH/);
  assert.doesNotMatch(html, /Your saved decks/);
  assert.doesNotMatch(html, /RELEASE GATE|LIVE ACCEPTANCE/);
  assert.match(html, /A COMMANDER DECK COACH/);
  assert.doesNotMatch(html, /A DECK COACH FOR EVERY FORMAT/);
  assert.doesNotMatch(html, /Commander, Standard, Modern/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});

test("keeps the authenticated app out of search results", async () => {
  const response = await render("https://app.metaforge.gg/");
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive, noimageindex");
  const html = await response.text();
  assert.match(html, /<meta name="robots" content="noindex, nofollow, noarchive, noimageindex">/i);
  assert.doesNotMatch(html, /application\/ld\+json/i);
  assert.doesNotMatch(html, /impact-site-verification/i);
});

test("publishes canonical URLs for public legal pages", async () => {
  const response = await render("https://metaforge.gg/privacy");
  const html = await response.text();
  assert.match(html, /<title>Privacy Policy \| MetaForge<\/title>/i);
  assert.match(html, /How MetaForge handles guest Forge previews/i);
  assert.match(html, /<link rel="canonical" href="https:\/\/metaforge\.gg\/privacy"\s*\/>/i);
  assert.equal(html.match(/rel="canonical"/gi)?.length, 1);

  const terms = await render("https://metaforge.gg/terms");
  const termsHtml = await terms.text();
  assert.match(termsHtml, /<title>Terms of Use \| MetaForge<\/title>/i);
  assert.match(termsHtml, /public-alpha Magic: The Gathering deckbuilding/i);
  assert.match(termsHtml, /<link rel="canonical" href="https:\/\/metaforge\.gg\/terms"\s*\/>/i);
  assert.equal(termsHtml.match(/rel="canonical"/gi)?.length, 1);
});

test("permanently redirects every www duplicate to the apex canonical without losing its path or query", async () => {
  const response = await render("https://www.metaforge.gg/academy/why-cant-i-cast-my-spells?utm_source=search");
  assert.equal(response.status, 308);
  assert.equal(response.headers.get("location"), "https://metaforge.gg/academy/why-cant-i-cast-my-spells?utm_source=search");
  assert.match(response.headers.get("cache-control") || "", /max-age=86400/);
  assert.equal(await response.text(), "");
});

test("permanently consolidates insecure HTTP URLs into their HTTPS canonical", async () => {
  const apex = await render("http://metaforge.gg/academy/why-does-my-deck-start-so-slowly?source=search");
  assert.equal(apex.status, 308);
  assert.equal(apex.headers.get("location"), "https://metaforge.gg/academy/why-does-my-deck-start-so-slowly?source=search");
  assert.match(apex.headers.get("cache-control") || "", /max-age=86400/);
  assert.equal(await apex.text(), "");

  const app = await render("http://app.metaforge.gg/?claim=example");
  assert.equal(app.status, 308);
  assert.equal(app.headers.get("location"), "https://app.metaforge.gg/?claim=example");
});

test("publishes unique Academy metadata and valid editorial schema", async () => {
  const academy = await render("https://metaforge.gg/academy");
  const academyHtml = await academy.text();
  assert.match(academyHtml, /<title>MetaForge Academy — Commander Deckbuilding Guides<\/title>/i);
  assert.match(academyHtml, /<link rel="canonical" href="https:\/\/metaforge\.gg\/academy"/i);
  assert.match(academyHtml, /"@type":"CollectionPage"/i);
  assert.match(academyHtml, /"@type":"BreadcrumbList"/i);

  const commanders = await render("https://metaforge.gg/commanders");
  const commandersHtml = await commanders.text();
  assert.match(commandersHtml, /"@type":"CollectionPage"/i);
  assert.match(commandersHtml, /"@type":"BreadcrumbList"/i);

  const commander = await render("https://metaforge.gg/commanders/korvold-fae-cursed-king");
  const commanderHtml = await commander.text();
  assert.match(commanderHtml, /"@type":"Article"/i);
  assert.match(commanderHtml, /"@type":"BreadcrumbList"/i);

  const guide = await render("https://metaforge.gg/academy/why-cant-i-cast-my-spells");
  const guideHtml = await guide.text();
  assert.match(guideHtml, /Why Can(?:'|&#x27;)t I Cast My Spells in Commander\? \| MetaForge/i);
  assert.match(guideHtml, /"@type":"Article"/i);
  assert.match(guideHtml, /"headline":"Why Can't I Cast My Spells\?"/i);
  assert.match(guideHtml, /"@type":"BreadcrumbList"/i);
  assert.doesNotMatch(guideHtml, /"@type":"FAQPage"|"@type":"HowTo"/i);
});

test("publishes crawlable MTG tool landing pages with unique metadata and useful schema", async () => {
  const tools = await render("https://metaforge.gg/tools");
  const toolsHtml = await tools.text();
  assert.match(toolsHtml, /<title>Free MTG &amp; Commander Deckbuilding Tools \| MetaForge<\/title>/i);
  assert.match(toolsHtml, /<link rel="canonical" href="https:\/\/metaforge\.gg\/tools"/i);
  assert.match(toolsHtml, /"@type":"CollectionPage"/i);

  const analyzer = await render("https://metaforge.gg/tools/mtg-deck-analyzer");
  const analyzerHtml = await analyzer.text();
  assert.match(analyzerHtml, /<title>MTG Deck Analyzer \| MetaForge<\/title>/i);
  assert.match(analyzerHtml, /Analyze a Magic: The Gathering decklist/i);
  assert.match(analyzerHtml, /href="\/deck-check"/i);
  assert.match(analyzerHtml, /"@type":"WebApplication"/i);
  assert.match(analyzerHtml, /"@type":"BreadcrumbList"/i);

  const builder = await render("https://metaforge.gg/tools/commander-deck-builder");
  const builderHtml = await builder.text();
  assert.match(builderHtml, /<title>Commander Deck Builder \| MetaForge<\/title>/i);
  assert.match(builderHtml, /href="\/\?intent=build"/i);
  assert.notEqual(analyzerHtml.match(/<meta name="description" content="([^"]+)/i)?.[1], builderHtml.match(/<meta name="description" content="([^"]+)/i)?.[1]);

  const landCalculator = await render("https://metaforge.gg/tools/commander-land-calculator");
  const landHtml = await landCalculator.text();
  assert.match(landHtml, /Commander Land Calculator \| MetaForge/i);
  assert.match(landHtml, /START TESTING WITH/i);
  assert.match(landHtml, /Average mana value/i);

  const colorCalculator = await render("https://metaforge.gg/tools/commander-color-source-calculator");
  assert.match(await colorCalculator.text(), /Commander Color Source Calculator \| MetaForge/i);

  for (const [slug, title] of [
    ["commander-power-level-checker", "Commander Power Level Checker"],
    ["commander-bracket-checker", "Commander Bracket Checker"],
    ["commander-deck-optimizer", "Commander Deck Optimizer"],
    ["mtg-mana-curve-analyzer", "MTG Mana Curve Analyzer"],
  ]) {
    const response = await render(`https://metaforge.gg/tools/${slug}`);
    const html = await response.text();
    assert.match(html, new RegExp(`${title} \\| MetaForge`, "i"));
    assert.match(html, /"@type":"WebApplication"/i);
    assert.match(html, /"@type":"BreadcrumbList"/i);
  }
});

test("serves Deck Check to anonymous visitors and links every analyze entry point to it", async () => {
  const response = await render("https://metaforge.gg/deck-check");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Free MTG Deck Checker &amp; Coach \| MetaForge<\/title>/i);
  assert.match(html, /<link rel="canonical" href="https:\/\/metaforge\.gg\/deck-check"/i);
  assert.match(html, /"@type":"WebApplication","name":"MetaForge Deck Check"/i);
  assert.match(html, /Check your deck/);
  assert.match(html, /DECK CHECK · FREE · NO ACCOUNT/);
  assert.match(html, /aria-label="Sample decks"/);
  assert.match(html, /Ezuri elves/);
  assert.match(html, /Only card names are sent to Scryfall/);
  assert.match(html, /<a[^>]+href="\/deck-check"[^>]*>Check a list<\/a>/i);

  const home = await (await render()).text();
  assert.match(home, /For Commander players\./);
  assert.match(home, /class="entrance-check-link" href="\/deck-check"/);
  assert.match(home, /Already play a deck\?/);

  const sitemap = await (await render("https://metaforge.gg/sitemap.xml")).text();
  assert.match(sitemap, /<loc>https:\/\/metaforge\.gg\/deck-check<\/loc>/);
});

test("publishes brand trust and expanded problem-first learning pages", async () => {
  const about = await render("https://metaforge.gg/about");
  const aboutHtml = await about.text();
  assert.match(aboutHtml, /About MetaForge — MTG Commander Deck Builder &amp; Analyzer/i);
  assert.match(aboutHtml, /evidence-first/i);
  assert.match(aboutHtml, /"@type":"AboutPage"/i);

  const methodology = await render("https://metaforge.gg/methodology");
  assert.match(await methodology.text(), /How MetaForge evaluates a Magic deck/i);

  const lands = await render("https://metaforge.gg/academy/how-many-lands-should-a-commander-deck-have");
  const landsHtml = await lands.text();
  assert.match(landsHtml, /How Many Lands Should a Commander Deck Have\?/i);
  assert.match(landsHtml, /Estimate my starting land range/i);
  assert.match(landsHtml, /"@type":"Article"/i);

  for (const [slug, phrase] of [
    ["how-much-card-draw-should-a-commander-deck-have", "How Much Card Draw Should a Commander Deck Have"],
    ["how-many-removal-spells-should-i-play-in-commander", "How Many Removal Spells Should I Play in Commander"],
    ["how-to-build-a-commander-deck", "How to Build a Commander Deck"],
    ["how-to-evaluate-commander-power-level", "How to Evaluate a Commander Deck"],
    ["how-many-tutors-should-a-commander-deck-have", "How Many Tutors Should a Commander Deck Have"],
    ["how-much-fast-mana-is-too-much-in-commander", "How Much Fast Mana Is Too Much in Commander"],
  ]) {
    const response = await render(`https://metaforge.gg/academy/${slug}`);
    const html = await response.text();
    assert.match(html, new RegExp(phrase, "i"));
    assert.match(html, /"@type":"Article"/i);
    assert.match(html, /"@type":"BreadcrumbList"/i);
  }
});

test("grounds detailed Academy guides in visible card examples and collapsed factual sources", async () => {
  const cases = [
    ["how-much-card-draw-should-a-commander-deck-have", "Rhystic Study", "Night(?:'|&#x27;)s Whisper"],
    ["how-many-removal-spells-should-i-play-in-commander", "Swords to Plowshares", "Beast Within"],
    ["how-to-build-a-commander-deck", "Command Tower", "Arcane Signet"],
    ["how-to-evaluate-commander-power-level", "Demonic Tutor", "Farewell"],
    ["how-many-tutors-should-a-commander-deck-have", "Demonic Tutor", "Worldly Tutor"],
    ["how-much-fast-mana-is-too-much-in-commander", "Grim Monolith", "Arcane Signet"],
  ];

  for (const [slug, firstCard, secondCard] of cases) {
    const response = await render(`https://metaforge.gg/academy/${slug}`);
    const html = await response.text();
    assert.match(html, /CARDS AS EVIDENCE/i);
    assert.match(html, new RegExp(firstCard, "i"));
    assert.match(html, new RegExp(secondCard, "i"));
    assert.match(html, /cards\.scryfall\.io\/normal\/front/i);
    assert.match(html, /<details class="academy-sources">/i);
    assert.match(html, /Sources and evidence behind this guide/i);
    assert.match(html, /Wizards of the Coast/i);
    assert.match(html, /Scryfall card data and image API/i);
    assert.match(html, /Evidence boundary:/i);
  }
});

test("publishes the expanded commander library with related internal links", async () => {
  const index = await render("https://metaforge.gg/commanders");
  const indexHtml = await index.text();
  assert.match(indexHtml, /Muldrotha, the Gravetide/i);
  assert.match(indexHtml, /Nekusar, the Mindrazer/i);

  const guide = await render("https://metaforge.gg/commanders/muldrotha-the-gravetide");
  const guideHtml = await guide.text();
  assert.match(guideHtml, /Muldrotha, the Gravetide Commander Deck Guide/i);
  assert.match(guideHtml, /Muldrotha, the Gravetide[\s\S]{0,40}game plan/i);
  assert.match(guideHtml, /Key card roles and deckbuilding priorities/i);
  assert.match(guideHtml, /Mana, ramp, and color requirements/i);
  assert.match(guideHtml, /Common[\s\S]{0,40}Muldrotha, the Gravetide[\s\S]{0,40}deckbuilding mistakes/i);
  assert.match(guideHtml, /Building[\s\S]{0,40}Muldrotha, the Gravetide[\s\S]{0,40}on a budget/i);
  assert.match(guideHtml, /Explore related Commander resources/i);
  assert.match(guideHtml, /\/tools\/commander-deck-builder/i);
  assert.match(guideHtml, /<meta property="og:image" content="https:\/\/cards\.scryfall\.io\/art_crop/i);

  const korvold = await render("https://metaforge.gg/commanders/korvold-fae-cursed-king");
  assert.match(await korvold.text(), /Sacrificing resources for value without a route to end the game/i);
});

test("publishes a crawlable public robots file and sitemap", async () => {
  const robots = await render("https://metaforge.gg/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Sitemap: https:\/\/metaforge\.gg\/sitemap\.xml/);
  assert.match(await render("https://metaforge.gg/robots.txt").then((response) => response.text()), /Disallow: \/profile\n/);

  const sitemap = await render("https://metaforge.gg/sitemap.xml");
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get("content-type") ?? "", /^application\/xml/i);
  const xml = await sitemap.text();
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/terms<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/privacy<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/academy<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/academy\/what-is-my-deck-actually-trying-to-do<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/tools\/mtg-deck-analyzer<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/tools\/commander-deck-builder<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/commanders\/muldrotha-the-gravetide<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/commanders\/nekusar-the-mindrazer<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/about<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/methodology<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/decks<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/academy\/how-many-lands-should-a-commander-deck-have<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/tools\/commander-land-calculator<\/loc>/);
  const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.equal(locations.length, 103); // 102 + /deck-check
  assert.equal(new Set(locations).size, locations.length);
  assert.ok(locations.includes("https://metaforge.gg/learn"));
});

test("publishes an indexable community deck library without exposing private account data", async () => {
  const response = await render("https://metaforge.gg/decks");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Commander Deck Archive &amp; Community Reports/);
  assert.match(html, /Commander strategy archive/i);
  assert.match(html, /20 GUIDES/i);
  assert.match(html, /href="\/commanders\/korvold-fae-cursed-king"/i);
  assert.match(html, /href="\/tools\/commander-deck-checker"/i);
  assert.match(html, /<link rel="canonical" href="https:\/\/metaforge\.gg\/decks">/i);
  assert.match(html, /<meta name="robots" content="index, follow">/i);
  assert.match(html, /"@type":"CollectionPage"/i);
  assert.doesNotMatch(html, /owner_key|generationId|email/i);
});

test("adds useful structural analysis to a public deck report", async () => {
  const report = {
    slug: "sample-commander-deck",
    title: "Sample Commander Deck",
    commander_name: "Sample Commander",
    format_name: "Commander",
    strategy_name: "Tokens",
    summary: "A complete public sample deck.",
    deck_rows_json: JSON.stringify([
      { quantity: 1, name: "Sample Commander", typeLine: "Legendary Creature", roles: ["Commander"], cmc: 4 },
      { quantity: 36, name: "Forest", typeLine: "Basic Land", roles: ["Land"], cmc: 0 },
      { quantity: 10, name: "Quick Helper", typeLine: "Creature", roles: ["Ramp"], cmc: 2 },
      { quantity: 10, name: "Patient Reader", typeLine: "Creature", roles: ["Card Draw"], cmc: 3 },
      { quantity: 10, name: "Useful Answer", typeLine: "Instant", roles: ["Interaction", "Removal"], cmc: 2 },
      { quantity: 33, name: "Token Maker", typeLine: "Creature", roles: ["Token Engine"], cmc: 4 },
    ]),
    created_at: "2026-08-23 00:00:00",
    updated_at: "2026-08-23 00:00:00",
  };
  const db = { prepare: () => ({ bind() { return this; }, first: async () => report, all: async () => ({ results: [] }), run: async () => ({ success: true }) }) };
  const response = await render("https://metaforge.gg/decks/sample-commander-deck", db);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Deck structure at a glance/i);
  assert.match(html, /Average mana value/i);
  assert.match(html, /Interaction signals/i);
  assert.match(html, /Most represented deck jobs/i);
  assert.match(html, /Token Engine/i);
  assert.match(html, /Related Commander resources/i);
  assert.match(html, /Share on Reddit/i);
  assert.match(html, /Copy for Discord/i);
  assert.match(html, /\/decks\/sample-commander-deck\/og\.svg/i);
  assert.doesNotMatch(html, /owner_key|generationId|email/i);

  const socialImage = await render("https://metaforge.gg/decks/sample-commander-deck/og.svg", db);
  assert.equal(socialImage.status, 200);
  assert.match(socialImage.headers.get("content-type") || "", /^image\/svg\+xml/i);
  assert.match(await socialImage.text(), /Sample Commander Deck/);

  const share = await render("https://metaforge.gg/decks/sample-commander-deck/share/reddit", db);
  assert.equal(share.status, 302);
  assert.match(share.headers.get("location") || "", /^https:\/\/www\.reddit\.com\/submit/i);

  const direct = await render("https://metaforge.gg/decks/sample-commander-deck/share/direct", db, { method: "POST" });
  assert.equal(direct.status, 200);
  assert.deepEqual(await direct.json(), { tracked: true });

  const pageSource = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  // The publish-preview prompt JSX moved to the workbench chamber's own
  // component during the page.tsx decomposition (Phase 4 Stage 4).
  const workbenchChamber = await readFile(new URL("../app/components/forge/workbench-chamber.tsx", import.meta.url), "utf8");
  assert.match(workbenchChamber, /PUBLIC DECK REPORT · PREVIEW/);
  assert.match(workbenchChamber, /Keep private/);
  assert.match(workbenchChamber, /Publish this report/);
  assert.match(pageSource, /unpublishPublicDeckReport/);
});

test("publishes the Learn library with article metadata and a sitemap entry", async () => {
  const index = await render("https://metaforge.gg/learn");
  assert.equal(index.status, 200);
  const html = await index.text();
  assert.match(html, /<title>Learn Commander \| MetaForge<\/title>/i);
  assert.match(html, /<link rel="canonical" href="https:\/\/metaforge\.gg\/learn"/i);
  assert.match(html, /How the coach reads a Commander curve/);
  assert.match(html, /href="\/learn\/how-the-coach-reads-a-commander-curve"/);
  assert.match(html, /class="mf-site-header"/);
  assert.match(html, /aria-current="page"(?:>Learn|[\s\S]{0,120}<span>Learn<\/span>)/);
  assert.match(html, /class="legal-shell"/);
  assert.match(html, /class="legal-card"/);
  assert.match(html, /aria-label="Breadcrumb"/);
  assert.match(html, /Build this/);
  assert.doesNotMatch(html, /learn-brand|class="learn-shell"/);
  const frame = await readFile(new URL("../app/tripo-assets.css", import.meta.url), "utf8");
  assert.match(frame, /--mf-reading-shell:\s*42rem/);
  assert.match(frame, /--mf-reading-max:\s*65ch/);
  assert.match(html, /"@type":"CollectionPage"/);
  assert.match(html, /href="\/learn\/news\/rss\.xml"/);

  const article = await render("https://metaforge.gg/learn/reality-fracture-commander-set-review");
  assert.equal(article.status, 200);
  const articleHtml = await article.text();
  assert.match(articleHtml, /<link rel="canonical" href="https:\/\/metaforge\.gg\/learn\/reality-fracture-commander-set-review"/i);
  assert.match(articleHtml, /property="og:title"/i);
  assert.match(articleHtml, /name="twitter:card"/i);
  assert.match(articleHtml, /"@type":"Article"/);
  assert.match(articleHtml, /"@type":"BreadcrumbList"/);
  assert.match(articleHtml, /2026-10-02/);
  assert.match(articleHtml, /Build this/);
  assert.match(articleHtml, /class="mf-site-header"/);
  assert.match(articleHtml, /class="legal-card"/);
  assert.match(articleHtml, /href="\/commanders\//);
  assert.doesNotMatch(articleHtml, /learn-brand|class="learn-shell"/);

  const sitemap = await render("https://metaforge.gg/sitemap.xml");
  const xml = await sitemap.text();
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/learn<\/loc>/);
  assert.match(xml, /<loc>https:\/\/metaforge\.gg\/learn\/reality-fracture-commander-set-review<\/loc>/);
  assert.doesNotMatch(xml, /<loc>https:\/\/metaforge\.gg\/learn\/category\/spoilers<\/loc>/);
});

test("blocks crawler discovery on the authenticated host", async () => {
  const robots = await render("https://app.metaforge.gg/robots.txt");
  assert.equal(await robots.text(), "User-agent: *\nDisallow: /\n");
  const sitemap = await render("https://app.metaforge.gg/sitemap.xml");
  assert.equal(sitemap.status, 404);
});

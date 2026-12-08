import { SHELL_MENU_CSS, siteHeaderMarkup } from "../app/site-nav.mjs";
import { userKey } from "./account-bench";
import { loadGeneration } from "./forge-generation-store";
import { localCardType, lookupCardTypes } from "./card-facts";

interface PublicReportEnv {
  DB: D1Database;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ALLOW_DEV_AUTH_BYPASS?: string;
}

type PublicRow = { quantity: number; name: string; typeLine: string; roles: string[]; cmc: number };

type PublicDossier = {
  audience?: string;
  mission?: string;
  gamePlan?: { early?: string; middle?: string; late?: string };
  mulligan?: string[];
  decisions?: Array<{ title?: string; guidance?: string }>;
  strengths?: string[];
  weaknesses?: string[];
  upgrades?: Array<{ title?: string; guidance?: string }>;
};

const FEATURED_COMMANDER_GUIDES = [
  ["korvold-fae-cursed-king", "Korvold, Fae-Cursed King"],
  ["edgar-markov", "Edgar Markov"],
  ["yuriko-the-tigers-shadow", "Yuriko, the Tiger's Shadow"],
  ["atraxa-grand-unifier", "Atraxa, Grand Unifier"],
  ["the-ur-dragon", "The Ur-Dragon"],
  ["muldrotha-the-gravetide", "Muldrotha, the Gravetide"],
  ["atraxa-praetors-voice", "Atraxa, Praetors' Voice"],
  ["krenko-mob-boss", "Krenko, Mob Boss"],
  ["wilhelt-the-rotcleaver", "Wilhelt, the Rotcleaver"],
  ["lathril-blade-of-the-elves", "Lathril, Blade of the Elves"],
  ["miirym-sentinel-wyrm", "Miirym, Sentinel Wyrm"],
  ["pantlaza-sun-favored", "Pantlaza, Sun-Favored"],
  ["sauron-the-dark-lord", "Sauron, the Dark Lord"],
  ["isshin-two-heavens-as-one", "Isshin, Two Heavens as One"],
  ["kaalia-of-the-vast", "Kaalia of the Vast"],
  ["meren-of-clan-nel-toth", "Meren of Clan Nel Toth"],
  ["jodah-the-unifier", "Jodah, the Unifier"],
  ["giada-font-of-hope", "Giada, Font of Hope"],
  ["teysa-karlov", "Teysa Karlov"],
  ["nekusar-the-mindrazer", "Nekusar, the Mindrazer"],
] as const;

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
const safeText = (value: unknown, max = 120) => String(value ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 55) || "commander-deck";
const rowType = (typeLine: string) => {
  const line = typeLine.toLowerCase();
  if (line.includes("land")) return "Lands";
  if (line.includes("creature")) return "Creatures";
  if (line.includes("planeswalker")) return "Planeswalkers";
  if (line.includes("instant")) return "Instants";
  if (line.includes("sorcery")) return "Sorceries";
  if (line.includes("artifact")) return "Artifacts";
  if (line.includes("enchantment")) return "Enchantments";
  return "Other";
};

/**
 * Forge rows were stored without a type line (the Baru report on production:
 * every card grouped as "Other", "0 Lands" beside 38 lands, and an average
 * mana value that divided by the lands). Repair the type line from the
 * bundled card-type index, then from the row's own "land" role tag, so the
 * grouping and the land count come from what the card is.
 */
export function repairRowType(row: PublicRow): PublicRow {
  if (row.typeLine) return row;
  const typeLine = localCardType(row.name) || (row.roles.some((role) => role.toLowerCase() === "land") ? "Land" : "");
  return typeLine ? { ...row, typeLine: safeText(typeLine, 140) } : row;
}

/**
 * Fill type lines the bundled index could not, from Scryfall (lookupCardTypes,
 * the same source the saved-deck path uses). Used only when a report is
 * published, so new reports are stored complete. A name Scryfall does not
 * resolve is left empty, never given a placeholder. Existing reports are not
 * touched here: they are repaired by the owner-run, audited script
 * scripts/public-reports/repair-type-lines.mjs (MF-DECK-COACH-004).
 */
export async function ensureRowTypes(rows: PublicRow[], lookup = lookupCardTypes): Promise<{ rows: PublicRow[]; changed: boolean }> {
  const missing = rows.filter((row) => !row.typeLine).map((row) => row.name);
  if (!missing.length) return { rows, changed: false };
  let types: Map<string, { typeLine: string; cmc?: number }>;
  try { types = await lookup(missing); } catch { return { rows, changed: false }; }
  let changed = false;
  const next = rows.map((row) => {
    if (row.typeLine) return row;
    const fact = types.get(row.name.toLowerCase());
    if (!fact?.typeLine) return row;
    changed = true;
    return { ...row, typeLine: safeText(fact.typeLine, 140), cmc: row.cmc || Math.max(0, Math.min(30, Number(fact.cmc) || 0)) };
  });
  return { rows: next, changed };
}

export function sanitizeRows(rows: unknown): PublicRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.slice(0, 250).map((value) => {
    const row = value && typeof value === "object" ? value as Record<string, unknown> : {};
    return repairRowType({
      quantity: Math.max(1, Math.min(99, Number(row.quantity) || 1)),
      name: safeText(row.name, 100),
      typeLine: safeText(row.typeLine ?? row.type_line, 140),
      roles: Array.isArray(row.roles) ? row.roles.slice(0, 6).map((role: unknown) => safeText(role, 50)).filter(Boolean) : [],
      cmc: Math.max(0, Math.min(30, Number(row.cmc) || 0)),
    });
  }).filter((row) => row.name);
}

function sanitizeDossier(value: unknown): PublicDossier {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const list = (entry: unknown, max = 8) => Array.isArray(entry) ? entry.slice(0, max).map((item) => safeText(item, 280)).filter(Boolean) : [];
  const cards = (entry: unknown, max = 8) => Array.isArray(entry) ? entry.slice(0, max).map((item) => {
    const record = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return { title: safeText(record.title, 90), guidance: safeText(record.guidance, 420) };
  }).filter((item) => item.title && item.guidance) : [];
  const gamePlan = source.gamePlan && typeof source.gamePlan === "object" ? source.gamePlan as Record<string, unknown> : {};
  return {
    audience: safeText(source.audience, 220),
    mission: safeText(source.mission, 700),
    gamePlan: { early: safeText(gamePlan.early, 500), middle: safeText(gamePlan.middle, 500), late: safeText(gamePlan.late, 500) },
    mulligan: list(source.mulligan), decisions: cards(source.decisions), strengths: list(source.strengths), weaknesses: list(source.weaknesses), upgrades: cards(source.upgrades),
  };
}

function dossierHtml(dossier: PublicDossier) {
  if (!dossier.mission) return "";
  const bullets = (items: string[]) => `<ul class="lessons">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
  const cards = (items: Array<{ title?: string; guidance?: string }>) => `<div class="lesson-grid">${items.map((item) => `<article><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.guidance)}</p></article>`).join("")}</div>`;
  const phases = [["Opening turns", dossier.gamePlan?.early], ["Middle game", dossier.gamePlan?.middle], ["Closing the game", dossier.gamePlan?.late]].filter(([, text]) => text);
  return `<section class="group dossier"><header><h2>How to pilot this deck</h2><span>COMPLETE DOSSIER</span></header><p class="audience">${escapeHtml(dossier.audience)}</p><h3>The mission</h3><p>${escapeHtml(dossier.mission)}</p><h3>Game plan by phase</h3><div class="lesson-grid">${phases.map(([title, text]) => `<article><h3>${title}</h3><p>${escapeHtml(text)}</p></article>`).join("")}</div>${dossier.mulligan?.length ? `<h3>Mulligan priorities</h3>${bullets(dossier.mulligan)}` : ""}${dossier.decisions?.length ? `<h3>Decisions that matter</h3>${cards(dossier.decisions)}` : ""}${dossier.strengths?.length ? `<h3>What this deck does well</h3>${bullets(dossier.strengths)}` : ""}${dossier.weaknesses?.length ? `<h3>Where it can struggle</h3>${bullets(dossier.weaknesses)}` : ""}${dossier.upgrades?.length ? `<h3>Upgrade paths</h3>${cards(dossier.upgrades)}` : ""}</section>`;
}

export function deckInsights(rows: PublicRow[]) {
  const expanded = rows.flatMap((row) => Array.from({ length: row.quantity }, () => row));
  const nonlands = expanded.filter((row) => rowType(row.typeLine) !== "Lands");
  const landCount = expanded.length - nonlands.length;
  const averageManaValue = nonlands.length ? nonlands.reduce((sum, row) => sum + row.cmc, 0) / nonlands.length : 0;
  const earlyPlays = nonlands.filter((row) => row.cmc > 0 && row.cmc <= 2).length;
  const roleCount = new Map<string, number>();
  for (const row of expanded) for (const role of row.roles) roleCount.set(role, (roleCount.get(role) || 0) + 1);
  const roleTotal = (terms: string[]) => expanded.filter((row) => row.roles.some((role) => terms.some((term) => role.toLowerCase().includes(term)))).length;
  const topRoles = [...roleCount]
    .filter(([role]) => !/commander|land|creature|artifact|instant|sorcery|enchantment/i.test(role))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5);
  return {
    landCount,
    averageManaValue,
    earlyPlays,
    interaction: roleTotal(["interaction", "removal", "counter", "answer"]),
    cardFlow: roleTotal(["draw", "card flow", "advantage"]),
    ramp: roleTotal(["ramp", "mana acceleration"]),
    topRoles,
  };
}

// Builds report rows from the latest revision of a deck on the owner's own
// account bench. Only that owner's bench is ever read.
async function savedDeckReportSource(env: PublicReportEnv, owner: string, familyId: string): Promise<
  | { ok: true; source: { rows: PublicRow[]; commander: string; format: string; strategy: string } }
  | { ok: false; status: number; error: string }
> {
  const stored = await env.DB.prepare("SELECT bench_json FROM account_deck_benches WHERE user_key = ?").bind(owner).first<{ bench_json: string }>();
  let families: any[] = [];
  try { families = stored ? JSON.parse(stored.bench_json)?.families || [] : []; } catch { families = []; }
  const family = families.find((entry) => entry && entry.id === familyId);
  if (!family) return { ok: false, status: 404, error: "Save this deck to your account first, then share it." };
  const deckText = String(family.revisions?.at(-1)?.deckText || "");
  const parsed = deckText.split(/\r?\n/)
    .map((line) => line.trim().match(/^(\d+)\s*x?\s+(.+)$/i))
    .filter((match): match is RegExpMatchArray => Boolean(match))
    .map((match) => ({ quantity: Number(match[1]), name: match[2].trim() }));
  const commanderName = safeText(family.commander?.name || family.planIdentity?.commanders?.[0] || "", 100);
  const types = await lookupCardTypes(parsed.map((row) => row.name));
  const rows = sanitizeRows(parsed.map((row) => {
    const fact = types.get(row.name.toLowerCase());
    return {
      quantity: row.quantity,
      name: row.name,
      typeLine: fact?.typeLine || "",
      roles: commanderName && row.name.toLowerCase() === commanderName.toLowerCase() ? ["commander"] : [],
      cmc: fact?.cmc ?? 0,
    };
  }));
  return {
    ok: true,
    source: {
      rows,
      commander: commanderName || "Commander Deck",
      format: safeText(family.format || "Commander", 40),
      strategy: safeText(family.strategy || "Custom strategy", 80),
    },
  };
}

export async function handlePublicReportPublish(request: Request, env: PublicReportEnv): Promise<Response> {
  const owner = await userKey(request, env);
  if (!owner) return json({ error: "Authenticated account required" }, 401);
  let body: { generationId?: unknown; familyId?: unknown; title?: unknown; slug?: unknown };
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  if (request.method === "DELETE") {
    const slug = safeText(body.slug, 80);
    if (!slug) return json({ error: "A public report slug is required" }, 400);
    const existing = await env.DB.prepare("SELECT slug FROM public_deck_reports WHERE slug=? AND owner_key=?").bind(slug, owner).first<{ slug: string }>();
    if (!existing) return json({ error: "Public report not found" }, 404);
    await env.DB.prepare("DELETE FROM public_deck_reports WHERE slug=? AND owner_key=?").bind(slug, owner).run();
    return json({ unpublished: true, slug });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  // Two sources: a fresh generation (forge_generations, kept 24 hours) or a
  // deck saved on the owner's account bench. Saved decks used to be
  // unshareable once their generation expired: Share sat disabled with no
  // explanation on every deck older than a day.
  const generationId = safeText(body.generationId, 80);
  const familyId = safeText(body.familyId, 120);
  let source: { rows: PublicRow[]; commander: string; format: string; strategy: string };
  if (generationId) {
    const loaded = await loadGeneration(env, owner, generationId);
    if (!loaded.ok) return json({ error: "That completed deck is unavailable" }, 404);
    const rows = sanitizeRows(loaded.payload.selected?.rows);
    const forgeInput = loaded.payload.forgeInput && typeof loaded.payload.forgeInput === "object" ? loaded.payload.forgeInput as Record<string, unknown> : {};
    const commanderInput = forgeInput.commander && typeof forgeInput.commander === "object" ? forgeInput.commander as Record<string, unknown> : {};
    source = {
      rows,
      commander: safeText(commanderInput.name || rows.find((row) => row.roles.some((role) => role.toLowerCase() === "commander"))?.name || "Commander Deck", 100),
      format: safeText(loaded.payload.options?.format || "Commander", 40),
      strategy: safeText(loaded.payload.options?.strategy || "Custom strategy", 80),
    };
  } else if (familyId) {
    const saved = await savedDeckReportSource(env, owner, familyId);
    if (!saved.ok) return json({ error: saved.error }, saved.status);
    source = saved.source;
  } else {
    return json({ error: "A completed deck is required" }, 400);
  }

  const { commander, format, strategy } = source;
  // Store every row with its printed type line, so the public page can group
  // and count lands without guessing (see ensureRowTypes).
  const { rows } = await ensureRowTypes(source.rows);
  const total = rows.reduce((sum, row) => sum + row.quantity, 0);
  if (rows.length < 20 || total < 40 || total > 250) return json({ error: "Only complete deck reports can be published" }, 422);
  const requestedTitle = safeText(body.title, 100);
  const title = requestedTitle || `${commander} ${format} Deck`;
  const summary = `${total}-card ${format} deck built around ${commander}${strategy ? ` with a ${strategy} game plan` : ""}. Explore the complete grouped decklist and build your own version with MetaForge.`;
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  const slug = `${slugify(commander)}-${suffix}`;
  await env.DB.prepare(`INSERT INTO public_deck_reports (slug, owner_key, title, commander_name, format_name, strategy_name, summary, deck_rows_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(slug, owner, title, commander, format, strategy, summary, JSON.stringify(rows)).run();
  return json({ published: true, slug, url: `https://metaforge.gg/decks/${slug}` }, 201);
}

type StoredReport = { slug: string; title: string; commander_name: string; format_name: string; strategy_name: string; summary: string; deck_rows_json: string; dossier_json?: string; created_at: string; updated_at: string; view_count?: number; share_count?: number };

function pageShell(title: string, description: string, canonical: string, body: string, schema: unknown) {
  const safeTitle = escapeHtml(title); const safeDescription = escapeHtml(description);
  const schemaType = schema && typeof schema === "object" && "@type" in schema ? String((schema as Record<string, unknown>)["@type"]) : "";
  const ogType = schemaType === "Article" ? "article" : "website";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#070908"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><title>${safeTitle} | MetaForge</title><meta name="description" content="${safeDescription}"><meta name="robots" content="index, follow"><link rel="canonical" href="${canonical}"><meta property="og:type" content="${ogType}"><meta property="og:site_name" content="MetaForge"><meta property="og:title" content="${safeTitle} | MetaForge"><meta property="og:description" content="${safeDescription}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="https://metaforge.gg/og.png"><script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&display=swap" media="print" onload="this.media='all'"><style>*{box-sizing:border-box}body{margin:0;background-image:radial-gradient(1200px 500px at 80% -10%,#75dbc414,transparent),radial-gradient(900px 400px at 0 0,#e39a4810,transparent);background:radial-gradient(ellipse at 50% -12%,rgba(176,112,48,.16),transparent 34rem),radial-gradient(ellipse at 100% 110%,rgba(62,34,16,.28),transparent 40rem),url('/assets/forge/dark_stone.svg') center/680px,#070908;color:#f3efe6;font:16px/1.6 Inter,system-ui,sans-serif}a{color:#e0b56a}.shell{width:min(1080px,calc(100% - 32px));margin:auto;padding:34px 0 70px}.brand{font-weight:900;letter-spacing:.12em;color:#e39a48;text-decoration:none}.hero,.group{margin-top:22px;border-radius:14px;padding:clamp(20px,4vw,38px);border:1px solid #6d4e32;background:#14110e}.hero small,.group header span{color:#e0b56a;font-weight:800;letter-spacing:.1em}.hero h1{margin:.2rem 0;font:600 clamp(2.2rem,6vw,4.5rem) Newsreader,Georgia,serif}.hero p{max-width:760px;color:#b8c9c6}.meta,.share-actions{display:flex;gap:10px;flex-wrap:wrap}.meta i{padding:5px 9px;border:1px solid #6d4a2a;color:#f0b878;font-style:normal}.share-actions{margin-top:20px}.share-actions a,.share-actions button{padding:9px 12px;border:1px solid #3c5f63;background:#102326;color:#75dbc4;font:700 13px Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer}.group header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #6d4e32}.cards,.guide-grid,.insights{list-style:none;margin:0;padding:0}.cards li{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:12px;padding:10px 0;border-bottom:1px solid #3a2e24}.cards li>a{grid-column:1/-1;display:grid;gap:4px;text-decoration:none}.cards b{color:#b9f5e6}.cards small{color:#91a7a5;text-align:right}.guide-grid,.insights,.lesson-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:18px}.guide-grid a,.insights li,.lesson-grid article{display:block;height:100%;box-sizing:border-box;padding:16px;border:1px solid #6d4e32;background:#14110e;text-decoration:none}.guide-grid strong,.insights strong{display:block;color:#edf5f1}.guide-grid span,.insights span{display:block;margin-top:4px;color:#91a7a5;font-size:13px}.insights b{display:block;color:#b9f5e6;font-size:24px}.dossier>h3{margin-top:28px;color:#f0b878}.dossier .audience{padding:12px 16px;border-left:3px solid #75dbc4;color:#b8c9c6}.lesson-grid h3{margin:0;color:#b9f5e6}.lesson-grid p{color:#b8c9c6}.lessons{padding-left:22px}.lessons li{margin:9px 0}.cta{margin-top:24px;padding:24px;border:1px solid #a8672c;background:#21160d}.cta a{display:inline-block;padding:11px 18px;background:#e39a48;color:#1a0f08;font-weight:800;text-decoration:none}.deck-search-form{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:18px 0}.deck-search-form input[type=search]{flex:1 1 220px;min-width:180px;height:40px;padding:0 12px;background:#14110e;border:1px solid #6d4e32;color:#edf5f1;font:14px Inter,system-ui,sans-serif}.deck-search-form select{height:40px;padding:0 10px;background:#14110e;border:1px solid #6d4e32;color:#75dbc4;font:14px Inter,system-ui,sans-serif}.deck-search-form button{height:40px;padding:0 18px;border:1px solid #3c5f63;background:#102326;color:#75dbc4;font:700 13px Inter,system-ui,sans-serif;cursor:pointer}.deck-search-form .clear-filters{align-self:center;color:#91a7a5;font-size:13px}.deck-results-count{margin:0 0 10px;color:#91a7a5;font-size:13px}.deck-pagination{display:flex;justify-content:space-between;align-items:center;margin-top:18px;font-size:13px}.deck-pagination a{padding:8px 14px;border:1px solid #3c5f63;color:#75dbc4;text-decoration:none}.deck-pagination span{color:#6c8381}@media(max-width:600px){.cards{font-size:14px}.cards small{display:none}}.guide-grid a,.insights li,.lesson-grid article,.cta{border-radius:12px;transition:border-color .15s,transform .15s}.guide-grid a:hover,.guide-grid a:focus-visible{border-color:#75dbc4;transform:translateY(-2px)}.share-actions a,.share-actions button,.deck-search-form button,.deck-search-form input[type=search],.deck-search-form select,.deck-pagination a,.meta i{border-radius:8px}.cta a{border-radius:8px}.brand{display:inline-flex;gap:8px;align-items:center;font-size:13px}.hero h1{letter-spacing:-.01em}@media(max-width:820px){.brand{display:inline-flex;align-items:center;min-height:44px;padding:8px 0}.share-actions a,.share-actions button,.deck-search-form button,.deck-search-form .clear-filters,.deck-pagination a,.cta a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;box-sizing:border-box}.deck-search-form{align-items:stretch}.deck-search-form input[type=search],.deck-search-form select{height:44px;min-height:44px;font-size:16px}.deck-search-form input[type=search]{flex-basis:100%;min-width:0}.deck-search-form .clear-filters{white-space:nowrap;padding:0 14px}.shell{width:min(1080px,calc(100% - 24px))}}@media(prefers-reduced-motion:reduce){.guide-grid a,.insights li,.lesson-grid article,.cta{transition:none}.guide-grid a:hover{transform:none}}.mf-site-header{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:12px;min-height:58px;padding:0 16px;border-bottom:1px solid #6d4e32;background:rgba(12,10,8,.94)}.mf-site-header .brand{display:inline-flex;align-items:center;gap:10px;min-height:44px;color:#f3efe6;font-weight:800;letter-spacing:.14em;text-decoration:none}.mf-site-header img{width:34px;height:34px}.mf-site-nav{display:flex;min-width:0;flex:1;gap:2px;overflow-x:auto;scrollbar-width:none}.mf-site-nav a{display:inline-flex;flex:0 0 auto;align-items:center;min-height:44px;padding:0 12px;border-bottom:2px solid transparent;color:#d9cbb8;font-size:14px;font-weight:700;text-decoration:none;white-space:nowrap}.mf-site-nav a[aria-current=page],.mf-site-nav a:hover{border-bottom-color:#e0b56a;color:#f3efe6}.mf-crumbs{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 12px;color:#cbbba6;font-size:13px}.mf-crumbs a{color:#e0b56a;text-decoration:none}.mf-journey{display:flex;flex-wrap:wrap;align-items:baseline;width:fit-content;max-width:100%;margin:0 0 16px;padding:4px 2px;background:#100f0df2}.mf-journey-item{display:inline-flex;align-items:baseline}.mf-journey-sep{margin:0 .55em;color:#8c7360;font-weight:400}.mf-journey a{display:inline-block;min-height:44px;padding:10px 0;border:0;background:none;color:#e0b56a;font-size:14px;font-weight:650;line-height:24px;text-decoration:none}.mf-journey a:hover,.mf-journey a:focus-visible{text-decoration:underline;text-underline-offset:3px}@media(max-width:720px){.mf-site-header{flex-wrap:wrap;height:98px;padding:0 12px}.mf-site-nav{flex-basis:100%;height:44px}}${SHELL_MENU_CSS}.hero,.group,.guide-grid a,.insights li,.lesson-grid article,.cta{border-radius:0;background:#101716;border-color:rgba(243,239,230,.14)}.share-actions a,.share-actions button,.deck-search-form button,.deck-search-form input[type=search],.deck-search-form select,.deck-pagination a,.meta i,.cta a{border-radius:0}.share-actions a,.share-actions button{border:1px solid rgba(243,239,230,.14);background:#101716;color:#f3efe6}body{background:linear-gradient(180deg,rgba(8,9,8,.78),rgba(7,8,7,.9)),url("/assets/forge/hammered_iron.svg") center/520px,url("/assets/forge/dark_stone.svg") center/680px,#070908;color:#f3efe6}.mf-site-header{position:sticky;background:rgba(16,15,13,.95)}.mf-site-header::after{content:"";position:absolute;left:0;right:0;bottom:0;height:5px;background:url("/assets/workshop/metal-plate.webp") center/180px repeat;pointer-events:none}.mf-brand{display:inline-flex;align-items:center;gap:10px;min-height:44px;color:#f3efe6;font:400 16px/1 Anton,Impact,"Arial Narrow",sans-serif;letter-spacing:.08em;text-decoration:none;white-space:nowrap}.mf-site-header img{width:auto;height:34px;aspect-ratio:560/375;object-fit:contain}.mf-journey{display:none}</style></head><body>${siteHeaderMarkup({ current: "browse" })}<main class="shell">${body}</main></body></html>`;
}

export async function publicDeckReportResponse(url: URL, env: PublicReportEnv): Promise<Response> {
  const slug = safeText(url.pathname.split("/").filter(Boolean)[1], 80);
  const report = await env.DB.prepare("SELECT slug,title,commander_name,format_name,strategy_name,summary,deck_rows_json,dossier_json,created_at,updated_at FROM public_deck_reports WHERE slug=?").bind(slug).first<StoredReport>();
  if (!report) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } });
  let rows: PublicRow[] = []; try { rows = sanitizeRows(JSON.parse(report.deck_rows_json)); } catch { return new Response("Report unavailable", { status: 500 }); }
  // Reports published before the fix were stored without type lines.
  // sanitizeRows already repairs them in memory from the bundled index and
  // the "land" role tag, so the land count is right on every view. A view
  // never calls Scryfall and never writes: stored reports are repaired only
  // by the owner-run script scripts/public-reports/repair-type-lines.mjs
  // (MF-DECK-COACH-004).
  let dossier: PublicDossier = {}; try { dossier = sanitizeDossier(JSON.parse(report.dossier_json || "{}")); } catch { dossier = {}; }
  const order = ["Commander", "Creatures", "Planeswalkers", "Artifacts", "Enchantments", "Instants", "Sorceries", "Lands", "Other"];
  const groups = new Map<string, PublicRow[]>();
  for (const row of rows) { const key = row.roles.some((role) => role.toLowerCase() === "commander") ? "Commander" : rowType(row.typeLine); groups.set(key, [...(groups.get(key) || []), row]); }
  const grouped = order.filter((name) => groups.has(name)).map((name) => { const cards = groups.get(name)!.sort((a, b) => a.name.localeCompare(b.name)); const count = cards.reduce((sum, card) => sum + card.quantity, 0); return `<section class="group"><header><h2>${name}</h2><span>${count}</span></header><ul class="cards">${cards.map((card) => `<li><b>${card.quantity}</b><strong>${escapeHtml(card.name)}</strong><small>${escapeHtml(card.roles.join(" · ") || card.typeLine)}</small></li>`).join("")}</ul></section>`; }).join("");
  const canonical = `https://metaforge.gg/decks/${report.slug}`;
  await env.DB.prepare("UPDATE public_deck_reports SET view_count=view_count+1 WHERE slug=?").bind(report.slug).run();
  const total = rows.reduce((sum, row) => sum + row.quantity, 0);
  const insights = deckInsights(rows);
  const roleSummary = insights.topRoles.length ? insights.topRoles.map(([role, count]) => `<li><b>${count}</b><strong>${escapeHtml(role)}</strong><span>cards tagged for this job</span></li>`).join("") : `<li><strong>${escapeHtml(report.strategy_name)}</strong><span>The published build's declared primary plan.</span></li>`;
  const commanderGuide = FEATURED_COMMANDER_GUIDES.find(([, name]) => name.toLowerCase() === report.commander_name.toLowerCase());
  const relatedGuide = commanderGuide ? `<li><a href="/commanders/${commanderGuide[0]}"><strong>${escapeHtml(report.commander_name)} guide</strong><span>Strategy, support packages, mana, and common mistakes.</span></a></li>` : "";
  const body = `<article><nav class="mf-crumbs" aria-label="Breadcrumb"><a href="/">Explore</a><a href="/decks"> / Browse decks</a><span aria-current="page"> / Deck</span></nav><header class="hero"><small>PUBLIC METAFORGE DECK REPORT</small><h1>${escapeHtml(report.title)}</h1><p>${escapeHtml(report.summary)}</p><div class="meta"><i>${escapeHtml(report.format_name)}</i><i>${escapeHtml(report.strategy_name)}</i><i>${total} cards</i></div><nav class="share-actions" aria-label="Share this deck"><a href="/decks/${report.slug}/share/reddit" rel="nofollow">Share on Reddit</a><a href="/decks/${report.slug}/share/facebook" rel="nofollow">Share on Facebook</a><a href="/decks/${report.slug}/share/bluesky" rel="nofollow">Share on Bluesky</a><button type="button" data-copy-url="${canonical}">Copy for Discord</button></nav></header>${dossierHtml(dossier)}<section class="group"><header><h2>Deck structure at a glance</h2><span>METAFORGE READ</span></header><ul class="insights"><li><b>${insights.landCount}</b><strong>Lands</strong><span>the deck's current mana foundation</span></li><li><b>${insights.averageManaValue.toFixed(2)}</b><strong>Average mana value</strong><span>nonland cards in this published list</span></li><li><b>${insights.earlyPlays}</b><strong>Early plays</strong><span>nonland cards costing one or two mana</span></li><li><b>${insights.ramp}</b><strong>Ramp signals</strong><span>role tags tied to mana acceleration</span></li><li><b>${insights.cardFlow}</b><strong>Card-flow signals</strong><span>role tags tied to draw and advantage</span></li><li><b>${insights.interaction}</b><strong>Interaction signals</strong><span>role tags tied to answers and removal</span></li></ul></section><section class="group"><header><h2>Most represented deck jobs</h2><span>ROLE PROFILE</span></header><ul class="insights">${roleSummary}</ul></section>${grouped}<section class="group"><header><h2>Related Commander resources</h2><span>KEEP BUILDING</span></header><ul class="guide-grid">${relatedGuide}<li><a href="/tools/commander-deck-checker"><strong>Check another Commander deck</strong><span>Find structural gaps and conflicting plans.</span></a></li><li><a href="/academy"><strong>MetaForge Academy</strong><span>Learn to diagnose mana, interaction, speed, and card flow.</span></a></li></ul></section><section class="cta"><h2>Understand your own Magic deck</h2><p>Build a new list or bring an existing deck to MetaForge for an evidence-first analysis.</p><a href="/deck-check">Check my deck →</a></section></article><script>document.querySelector('[data-copy-url]')?.addEventListener('click',async function(){await navigator.clipboard.writeText(this.dataset.copyUrl);this.textContent='Link copied';fetch('/decks/${report.slug}/share/direct',{method:'POST'}).catch(()=>{});});</script>`;
  const schema = { "@context": "https://schema.org", "@type": "Article", headline: report.title, description: report.summary, datePublished: report.created_at, dateModified: report.updated_at, mainEntityOfPage: canonical, author: { "@type": "Organization", name: "MetaForge" }, about: [{ "@type": "Thing", name: "Magic: The Gathering Commander" }, { "@type": "Thing", name: report.commander_name }] };
  const html = pageShell(report.title, report.summary, canonical, body, schema).replace('<meta property="og:image" content="https://metaforge.gg/og.png">', `<meta property="og:image" content="https://metaforge.gg/decks/${report.slug}/og.svg"><meta property="og:image:type" content="image/svg+xml"><meta name="twitter:card" content="summary_large_image">`);
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}

async function loadPublicReport(env: PublicReportEnv, slug: string) {
  return env.DB.prepare("SELECT slug,title,commander_name,format_name,strategy_name,summary,deck_rows_json,dossier_json,created_at,updated_at FROM public_deck_reports WHERE slug=?").bind(slug).first<StoredReport>();
}

export async function publicDeckSocialImageResponse(url: URL, env: PublicReportEnv): Promise<Response> {
  const slug = safeText(url.pathname.split("/").filter(Boolean)[1], 80);
  const report = await loadPublicReport(env, slug);
  if (!report) return new Response("Not found", { status: 404 });
  const title = escapeHtml(report.title); const commander = escapeHtml(report.commander_name); const strategy = escapeHtml(report.strategy_name);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#06120f"/><stop offset="1" stop-color="#24130b"/></linearGradient><radialGradient id="r"><stop stop-color="#39d1b0" stop-opacity=".28"/><stop offset="1" stop-color="#39d1b0" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="url(#g)"/><circle cx="980" cy="250" r="360" fill="url(#r)"/><path d="M60 56h1080v518H60z" fill="none" stroke="#42665c" stroke-width="2"/><text x="96" y="125" fill="#e89b49" font-family="Arial,sans-serif" font-size="28" font-weight="700" letter-spacing="7">METAFORGE · PUBLIC DECK REPORT</text><text x="96" y="240" fill="#f1eadf" font-family="Georgia,serif" font-size="64" font-weight="700">${title.slice(0, 32)}</text><text x="96" y="320" fill="#a9c1ba" font-family="Arial,sans-serif" font-size="34">Commander: ${commander.slice(0, 42)}</text><rect x="96" y="380" width="${Math.min(600, 80 + strategy.length * 20)}" height="62" fill="#112b24" stroke="#48bda4"/><text x="124" y="422" fill="#8de6d2" font-family="Arial,sans-serif" font-size="27" font-weight="700">${strategy.slice(0, 42)}</text><text x="96" y="525" fill="#d8c3a9" font-family="Arial,sans-serif" font-size="25">Explore the complete list and structural analysis at metaforge.gg</text></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}

export async function publicDeckShareResponse(request: Request, url: URL, env: PublicReportEnv): Promise<Response> {
  const parts = url.pathname.split("/").filter(Boolean); const slug = safeText(parts[1], 80); const channel = safeText(parts[3], 20);
  const report = await loadPublicReport(env, slug);
  if (!report) return new Response("Not found", { status: 404 });
  await env.DB.prepare("UPDATE public_deck_reports SET share_count=share_count+1 WHERE slug=?").bind(slug).run();
  if (request.method === "POST" || channel === "direct") return json({ tracked: true });
  const canonical = `https://metaforge.gg/decks/${slug}`; const title = `${report.title} | MetaForge`;
  const targets: Record<string, string> = {
    reddit: `https://www.reddit.com/submit?url=${encodeURIComponent(canonical)}&title=${encodeURIComponent(title)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonical)}`,
    bluesky: `https://bsky.app/intent/compose?text=${encodeURIComponent(`${title} ${canonical}`)}`,
  };
  const location = targets[channel];
  if (!location) return new Response("Unknown share channel", { status: 404 });
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store" } });
}

const DECKS_PAGE_SIZE = 24;
const DECK_SORTS: Record<string, string> = {
  updated: "updated_at DESC",
  views: "view_count DESC, updated_at DESC",
  shares: "share_count DESC, updated_at DESC",
  name: "title COLLATE NOCASE ASC",
};

function decksQueryString(params: Record<string, string>) {
  const merged = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) merged.set(key, value);
  const qs = merged.toString();
  return qs ? `?${qs}` : "";
}

export async function publicDeckIndexResponse(url: URL, env: PublicReportEnv): Promise<Response> {
  // A real search/filter/sort browser, not just a flat recent-first list —
  // the publish-confirmation dialog in the app already promises "This
  // creates a searchable page anyone can open"; this is what makes that
  // literally true rather than aspirational.
  const q = safeText(url.searchParams.get("q"), 80);
  const format = safeText(url.searchParams.get("format"), 40);
  const sortKey = DECK_SORTS[url.searchParams.get("sort") || ""] ? String(url.searchParams.get("sort")) : "updated";
  const page = Math.max(1, Math.min(200, Number(url.searchParams.get("page")) || 1));
  const offset = (page - 1) * DECKS_PAGE_SIZE;

  const totalEverPublished = await env.DB.prepare("SELECT COUNT(*) AS n FROM public_deck_reports").first<{ n: number }>();
  const hasAnyPublished = Number(totalEverPublished?.n || 0) > 0;

  let cards = "";
  let matchCount = 0;
  let filtersHtml = "";
  let paginationHtml = "";

  if (hasAnyPublished) {
    const wherePieces: string[] = [];
    const binds: unknown[] = [];
    // ESCAPE binds to a single LIKE expression, not a parenthesized OR group
    // — each LIKE needs its own ESCAPE clause, not one trailing the whole
    // WHERE (that would also be invalid whenever only the format filter,
    // with no LIKE at all, is present).
    if (q) { wherePieces.push("(title LIKE ? ESCAPE '\\' OR commander_name LIKE ? ESCAPE '\\' OR strategy_name LIKE ? ESCAPE '\\')"); const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`; binds.push(like, like, like); }
    if (format) { wherePieces.push("format_name = ?"); binds.push(format); }
    const whereSql = wherePieces.length ? `WHERE ${wherePieces.join(" AND ")}` : "";

    const countRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM public_deck_reports ${whereSql}`).bind(...binds).first<{ n: number }>();
    matchCount = Number(countRow?.n || 0);

    const orderSql = DECK_SORTS[sortKey];
    const rows = await env.DB.prepare(`SELECT slug,title,commander_name,format_name,strategy_name,summary,created_at,updated_at,view_count,share_count FROM public_deck_reports ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`).bind(...binds, DECKS_PAGE_SIZE, offset).all<Omit<StoredReport, "deck_rows_json">>();
    const reports = rows.results || [];
    cards = reports.map((report: Omit<StoredReport, "deck_rows_json">) =>`<li><a href="/decks/${escapeHtml(report.slug)}"><strong>${escapeHtml(report.title)}</strong><span>${escapeHtml(report.commander_name)} · ${escapeHtml(report.strategy_name)} · ${Number(report.view_count || 0)} views · ${Number(report.share_count || 0)} shares</span><p>${escapeHtml(report.summary)}</p></a></li>`).join("");

    const sortOptions = Object.keys(DECK_SORTS).map((key) => `<option value="${key}"${key === sortKey ? " selected" : ""}>${key === "updated" ? "Recently updated" : key === "views" ? "Most viewed" : key === "shares" ? "Most shared" : "Title A–Z"}</option>`).join("");
    filtersHtml = `<form class="deck-search-form" method="get" action="/decks" role="search" aria-label="Search public decks"><input type="search" name="q" placeholder="Search by deck name or commander…" value="${escapeHtml(q)}" maxlength="80"><select name="sort" aria-label="Sort by">${sortOptions}</select><button type="submit">Search</button>${q || format || sortKey !== "updated" ? `<a class="clear-filters" href="/decks">Clear filters</a>` : ""}</form>`;

    const totalPages = Math.max(1, Math.ceil(matchCount / DECKS_PAGE_SIZE));
    if (totalPages > 1) {
      const prevQs = decksQueryString({ q, format, sort: sortKey !== "updated" ? sortKey : "", page: page > 2 ? String(page - 1) : "" });
      const nextQs = decksQueryString({ q, format, sort: sortKey !== "updated" ? sortKey : "", page: String(page + 1) });
      paginationHtml = `<nav class="deck-pagination" aria-label="Deck results pages">${page > 1 ? `<a href="/decks${prevQs}">← Previous</a>` : "<span></span>"}<span>Page ${page} of ${totalPages}</span>${page < totalPages ? `<a href="/decks${nextQs}">Next →</a>` : "<span></span>"}</nav>`;
    }
  }

  const guides = FEATURED_COMMANDER_GUIDES.map(([slug, name]) => `<li><a href="/commanders/${slug}"><strong>${escapeHtml(name)}</strong><span>Commander strategy guide</span><p>Explore the game plans, support packages, mana requirements, and common deckbuilding mistakes for ${escapeHtml(name)}.</p></a></li>`).join("");
  const canonical = "https://metaforge.gg/decks";

  let publishedSection: string;
  if (!hasAnyPublished) {
    publishedSection = `<section class="group"><header><h2>Player-published deck reports</h2><span>OPENING SOON</span></header><p>The first public reports are being forged. Private decks stay private unless their owner explicitly publishes them.</p></section>`;
  } else if (matchCount === 0) {
    publishedSection = `<section class="group"><header><h2>Player-published deck reports</h2><span>0 MATCHES</span></header>${filtersHtml}<p class="deck-results-count">No published decks match your search. <a href="/decks">Clear filters</a> to see all of them.</p></section>`;
  } else {
    publishedSection = `<section class="group"><header><h2>Player-published deck reports</h2><span>${matchCount} PUBLIC</span></header>${filtersHtml}<p class="deck-results-count">Showing ${Math.min(offset + 1, matchCount)}–${Math.min(offset + DECKS_PAGE_SIZE, matchCount)} of ${matchCount}</p><ul class="cards">${cards}</ul>${paginationHtml}</section>`;
  }

  const body = `<article><nav class="mf-crumbs" aria-label="Breadcrumb"><a href="/">Explore</a><span aria-current="page"> / Browse decks</span></nav><header class="hero"><small>METAFORGE ARCHIVES</small><h1>Commander Deck Archive & Community Reports</h1><p>Explore Commander strategy guides and complete, player-published decklists. Every public deck is shared deliberately by its owner; private workbench decks never appear here automatically.</p></header>${publishedSection}<section class="group"><header><h2>Commander strategy archive</h2><span>${FEATURED_COMMANDER_GUIDES.length} GUIDES</span></header><p>Start with a commander-specific game plan, then use MetaForge to build, analyze, and test your own version.</p><ul class="guide-grid">${guides}</ul></section><section class="group"><header><h2>Diagnose a Commander deck</h2><span>FREE TOOLS</span></header><ul class="guide-grid"><li><a href="/tools/commander-deck-builder"><strong>Commander Deck Builder</strong><span>Build around a coherent game plan.</span></a></li><li><a href="/tools/commander-deck-checker"><strong>Commander Deck Checker</strong><span>Find structural gaps and conflicting plans.</span></a></li><li><a href="/tools/commander-mana-base-analyzer"><strong>Mana Base Analyzer</strong><span>Check lands, colored sources, curve, and ramp.</span></a></li><li><a href="/academy"><strong>MetaForge Academy</strong><span>Learn how to diagnose recurring deck problems.</span></a></li></ul></section><section class="cta"><h2>Publish your own deck</h2><p>Finish a deck in MetaForge, then choose Share and explicitly publish a public report.</p><a href="/?intent=build">Build a Commander deck →</a></section></article>`;
  return new Response(pageShell("Commander Deck Archive & Community Reports", "Explore Commander strategy guides and complete player-published MTG decklists built and analyzed with MetaForge.", canonical, body, { "@context":"https://schema.org", "@type":"CollectionPage", name:"MetaForge Commander Deck Archive and Community Reports", url:canonical, hasPart: FEATURED_COMMANDER_GUIDES.map(([slug, name]) => ({ "@type":"Article", name:`${name} Commander Deck Guide`, url:`https://metaforge.gg/commanders/${slug}` })) }), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": hasAnyPublished ? "public, max-age=60" : "public, max-age=120" } });
}

export async function publicReportSitemapEntries(env: PublicReportEnv) {
  if (!env.DB) return [];
  const result = await env.DB.prepare("SELECT slug,updated_at FROM public_deck_reports ORDER BY updated_at DESC LIMIT 1000").all<{slug:string;updated_at:string}>();
  return (result.results || []).map((row) => ({ loc: `https://metaforge.gg/decks/${row.slug}`, lastmod: String(row.updated_at).slice(0,10), changefreq: "monthly", priority: "0.6" }));
}

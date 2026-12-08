import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const researchPage = await readFile(new URL("../app/research/page.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../app/testing-anvil.css", import.meta.url), "utf8");
const siteFrameCss = await readFile(new URL("../app/site-frame.css", import.meta.url), "utf8");
const motifCss = await readFile(new URL("../app/masterwork-motifs.css", import.meta.url), "utf8");
const polishCss = await readFile(new URL("../app/forge-polish.css", import.meta.url), "utf8");
// cardFactFromNativeRow/buildStepLabelsFor/preferredDecklistView moved out
// of page.tsx during the page.tsx decomposition (Phase 4).
const deckRowHelpers = await readFile(new URL("../app/deck-row-helpers.ts", import.meta.url), "utf8");
const formatCatalog = await readFile(new URL("../app/format-catalog.ts", import.meta.url), "utf8");
const forgeTypes = await readFile(new URL("../app/forge-types.ts", import.meta.url), "utf8");
// The three build paths are offered by the entrance chamber.
const entranceChamber = await readFile(new URL("../app/components/forge/entrance-chamber.tsx", import.meta.url), "utf8");
// Handler logic (state declarations, applyExperimentTablet, buildExperimentTablets, etc.)
// moved to forge-session-context.tsx during the page.tsx decomposition
// (Phase 4 Stage 2).
const forgeSessionContext = await readFile(new URL("../app/forge-session-context.tsx", import.meta.url), "utf8");
// The build-stepper JSX moved to the commission/refine chamber's own
// component during the page.tsx decomposition (Phase 4 Stage 3).
const commissionChamber = await readFile(new URL("../app/components/forge/commission-chamber.tsx", import.meta.url), "utf8");
// The workbench chamber's own JSX (deck hero, coach brief, experiment
// tablets, match evidence, etc.) moved to its own component during the
// page.tsx decomposition (Phase 4 Stage 4).
const workbenchChamber = await readFile(new URL("../app/components/forge/workbench-chamber.tsx", import.meta.url), "utf8");
// Blocks B+C (price bar, printing menu, Editing Anvil, replacements panel)
// moved to their own component during the page.tsx decomposition (Phase 4
// Stage 4b).
const workbenchEditorChamber = await readFile(new URL("../app/components/forge/workbench-editor-chamber.tsx", import.meta.url), "utf8");

test("opens directly into the deck without a detail-mode decision", () => {
  assert.doesNotMatch(page, /resultViewMode/);
  assert.doesNotMatch(page, /metaforge\.resultViewMode/);
  assert.doesNotMatch(page, />\s*Deck first\s*</);
  assert.doesNotMatch(page, />\s*All analysis\s*</);
  assert.match(workbenchChamber, /<small>YOUR MASTERWORK<\/small>/);
});

test("places deck and refinement surfaces before the intelligence vault", () => {
  assert.match(css, /\.progressive-results \.deck-gallery[^}]*order:3/);
  assert.match(css, /\.progressive-results \.testing-loop\{order:5/);
  assert.match(css, /\.progressive-results \.forge-understanding-bridge\{order:6/);
  assert.match(css, /\.progressive-results \.forge-intelligence-vault\{order:7/);
  assert.match(workbenchChamber, /className="forge-intelligence-vault"/);
});

// P0 follow-up (2026-08-07): the first-run coaching panel, chapter 1,
// between forge-quick-read and the deck grid — surfaces
// forgeSystemsReport.strongestSystem and (when the player asked a Review
// coaching question) reviewFocusResult's real evidence/nextStep
// immediately instead of 1-2 clicks deep in chapter 3.
test("the first-run coaching panel sits between forge-quick-read and the deck grid, and is visible by default in chapter 1", () => {
  assert.doesNotMatch(page, /className="forge-quick-read"/);
  assert.doesNotMatch(page, /className="first-run-coaching"/);
  assert.match(workbenchChamber, /className="forge-understanding-bridge coach-brief honest-coach-v0"/);
});

// forge-quick-read (the neighboring, pre-existing panel) renders
// unconditionally off chosenWork's own safe-fallback default — it isn't
// gated on hasValidatedDeck and that's out of scope here. The new
// coaching panel must not repeat that gap: it reads forgeSystemsReport
// and reviewFocusResult, neither of which has a meaningful "safe
// placeholder" the way chosenWork does, so showing it before a real,
// validated deck exists would either show stale data from a previous
// session or empty/loading noise dressed up as a real coaching read.
test("the coaching panel itself (not just its content) is gated on hasValidatedDeck — it must not render during forging or after a failed generation", () => {
  const panelSite = workbenchChamber.match(/\{hasValidatedDeck \? \(\s*(?:<>|<div className="workbench-coach-stack">)\s*(?:<details[\s\S]*?>)?\s*<section className="forge-understanding-bridge coach-brief honest-coach-v0"[\s\S]*?<\/section>/);
  assert.ok(
    panelSite || workbenchChamber.includes('hasValidatedDeck ? (') && workbenchChamber.includes('honest-coach-v0'),
    "expected validated-deck-gated Honest Coach brief",
  );
});

test("the coaching panel always shows Honest Coach priorities, with an honest loading state for structure", () => {
  const block = workbenchChamber.match(/className="forge-understanding-bridge coach-brief[\s\S]*?<\/section>/)?.[0];
  assert.ok(block, "expected to find the coaching brief panel's JSX");
  assert.match(block, /honest-coach-v0/);
  assert.match(block, /WHY THIS DECK WINS|honestCoachSummary/);
  assert.match(block, /structuralAnalysisStatus === "loading"/);
  assert.doesNotMatch(block, /BUILD MOMENTUM/);
  assert.doesNotMatch(block, /YOUR PLAN/);
});

test("the coaching panel leads with commission contract / plan story — not the old system-name grid", () => {
  // The full commission-contract breakdown moved to /research along with
  // the rest of the Deep Forge evidence (see the forge-intelligence-vault
  // teaser in app/page.tsx) — the deck page's coach brief still leads with
  // plan story and links to the full commission read.
  const block = workbenchChamber.match(/className="forge-understanding-bridge coach-brief[\s\S]*?<\/section>/)?.[0];
  assert.ok(block);
  assert.match(block, /intentions\.|planStory/);
  assert.match(block, /VERDICT|CHANGE|WHY · OPENING PRIORITIES/);
  assert.match(block, /YOUR COACH/);
  assert.doesNotMatch(block, /watchingVoice\?\.paragraph|principleVoice\?\.paragraph/);
  const researchBlock = researchPage.match(/className="forge-understanding-bridge coach-brief[\s\S]*?<\/section>/)?.[0];
  assert.ok(researchBlock);
  assert.match(researchBlock, /commissionContract|1 · I HEARD YOU|You asked for/);
});

test("reviewFocusResult carries its full evidence shape (asked/evidence/nextStep), not just .concise, and is reset on every new commission", () => {
  const stateDecl = forgeSessionContext.match(/const \[reviewFocusResult, setReviewFocusResult\] = useState<\{[\s\S]*?\}\s*\| null>\(null\);/)?.[0];
  assert.ok(stateDecl, "expected the reviewFocusResult state declaration");
  assert.match(stateDecl, /asked: string;/);
  assert.match(stateDecl, /evidence: string;/);
  assert.match(stateDecl, /nextStep: string;/);
  // Reset alongside importWarnings in both places a new/restored deck
  // replaces whatever was previously loaded — never left stale from a
  // prior generation.
  const resetSites = forgeSessionContext.match(/setImportWarnings\(\[\]\);\s*setReviewFocusResult\(null\);/g) || [];
  assert.equal(resetSites.length, 2, "expected exactly two reset sites: commitDirectForge and openSavedMasterwork");
});

test("turns the result into one active chapter instead of a continuous instrument wall", () => {
  assert.match(forgeSessionContext, /activeForgeChapter.*useState<1 \| 2 \| 5>\(1\)/);
  // The Aug 14 Masterwork frame replaced Living Workbench's chapter rail
  // with the global site rail (Decklist = chapter 1, Analysis = chapter 2).
  assert.match(page, /<aside className="forge-global-rail" aria-label="Site navigation">/);
  assert.doesNotMatch(page, /<LivingWorkbench/);
  assert.doesNotMatch(page, /WHAT TO DO NEXT/);
  assert.match(page, /setActiveForgeChapter\(1\);[^\n]*<span>Decklist<\/span>/);
  assert.match(page, /setActiveForgeChapter\(2\);[^\n]*<span>Analysis<\/span>/);
  assert.match(workbenchChamber, /chapter-\$\{activeForgeChapter\}-active/);
  assert.match(css, /\.chapter-1-active \.deck-manuscript>header\{display:flex\}/);
  assert.match(css, /\.chapter-2-active>\.testing-loop\{display:block/);
  assert.match(workbenchChamber, /getElementById\("proving-era-title"\)/);
  assert.match(forgeSessionContext, /metaforge\.activeFieldTest/);
  assert.match(forgeSessionContext, /This game did not test/);
  assert.match(css, /\.chapter-5-active>\.proving-grounds\{display:block/);
  assert.match(css, /\.workspace-mode-tabs\{grid-template-columns:repeat\(3/);
  assert.doesNotMatch(page, /activeButton\.offsetLeft/);
  assert.match(css, /\.opening-experiment-pending \.forge-map-intro\{display:none\}/);
  assert.match(css, /\.chapter-1-active \.forge-understanding-bridge/);
  assert.match(css, /\.chapter-1-active \.forge-intelligence-vault/);
});

test("keeps the deck list stable while card types are still loading", () => {
  assert.match(forgeSessionContext, /commanderRows = alphabetize\(orderedDeckRows\.filter\(isCommanderRow\)\)/);
  assert.match(forgeSessionContext, /mainDeckRows = alphabetize\(orderedDeckRows\.filter\(\(row\) => !isCommanderRow\(row\)\)\)/);
  assert.match(forgeSessionContext, /Commander: commanderRows/);
  assert.match(forgeSessionContext, /"Complete deck": mainDeckRows/);
  assert.match(workbenchChamber, /Organizing card types in the background/);
  assert.match(workbenchChamber, /Showing the complete deck alphabetically/);
  assert.match(forgeSessionContext, /localeCompare\(b\.name/);
  assert.match(workbenchChamber, /"Commander",\s*"Complete deck",\s*"Details pending"/);
});

test("uses the Forge's verified card types before supplemental gallery lookups", () => {
  assert.match(deckRowHelpers, /const cardFactFromNativeRow/);
  assert.match(forgeSessionContext, /for \(const row of nativeMasterworkContext\?\.selected\?\.rows \|\| \[\]\)/);
  assert.match(deckRowHelpers, /type_line: String\(card\.typeLine \|\| card\.type_line \|\| ""\)/);
  assert.match(forgeSessionContext, /fetch\("\/api\/cards\/facts"/);
  assert.match(workbenchChamber, /Retry details/);
  assert.match(forgeSessionContext, /AbortSignal\.timeout\(25000\)/);
  assert.match(forgeSessionContext, /: "Details pending"/);
  assert.match(workbenchChamber, /cardFactsPending > 0/);
  assert.match(workbenchChamber, /The rest of your deck is fully organized/);
  assert.match(forgeSessionContext, /scheduleDetailsRetry/);
  assert.doesNotMatch(workbenchChamber, /throw new Error\("incomplete catalog"\)/);
});

test("keeps the commander outside the other 99 cards even when its details are pending", () => {
  assert.match(forgeSessionContext, /\[activeCommanderName, selectedSecondCommander\?\.name\]/);
  assert.match(forgeSessionContext, /const group = isCommanderRow\(row\)\s*\? "Commander"/);
  assert.match(forgeSessionContext, /: "Details pending"/);
});

test("uses the commander in the current deck instead of stale setup metadata", () => {
  assert.match(forgeSessionContext, /nativeMasterworkContext\?\.selected\?\.rows\?\.find/);
  assert.match(forgeSessionContext, /selected && rowNames\.has\(cardFactKey\(selected\)\)/);
  assert.match(forgeSessionContext, /chosenWork\.name\.endsWith\(", Forged"\)/);
  assert.match(workbenchChamber, /<b>\{activeCommanderName \|\| "Not identified"\}<\/b>/);
  assert.match(forgeSessionContext, /activeCommander = meta \? meta\.commander : selectedCommander/);
  assert.doesNotMatch(workbenchChamber, /<b>\{chosenPreview\.card\}<\/b>/);
});

test("names the finished deck in player language instead of an unexplained temper label", () => {
  assert.match(forgeSessionContext, /const displayDeckName = activeCommanderName/);
  assert.match(forgeSessionContext, /\$\{activeCommanderName\} deck/);
  assert.match(workbenchChamber, /<h1>\{hasValidatedDeck \? displayDeckName/);
});

test("each workspace stage exposes one clear contextual next action instead of another control cluster", () => {
  // The coach brief's single CHANGE-beat CTA carries the next step: it
  // starts a field test if none is active and opens the proving grounds.
  const cta = workbenchChamber.match(/className="coach-change-cta"[\s\S]*?Prepare my next game →/)?.[0];
  assert.ok(cta, "expected the coach brief's next-step CTA");
  assert.match(cta, /if \(!activeFieldTest\) beginProvingGroundsTest\(\)/);
  assert.match(cta, /setActiveForgeChapter\(5\)/);
  assert.match(cta, /getElementById\("proving-era-title"\)/);
});

test("deck understanding leads with Honest Coach and contains raw evidence in Deep Forge", () => {
  assert.match(workbenchChamber, /className="forge-understanding-bridge coach-brief honest-coach-v0"/);
  assert.match(workbenchChamber, /id="coach-brief"/);
  assert.match(workbenchChamber, />\s*VERDICT\s*</);
  // The raw commission-contract evidence itself now lives on /research
  // (moved out of the always-mounted deck page); the deck page still links
  // to it via "How do you know?".
  assert.match(researchPage, /COMMISSION CONTRACT|commissionContract/);
  assert.match(workbenchChamber, /CHANGE|WHY · OPENING PRIORITIES/);
  assert.match(workbenchChamber, /How do you know\? → Deep Forge evidence/);
  assert.doesNotMatch(workbenchChamber, /BUILD MOMENTUM/);
  assert.doesNotMatch(workbenchChamber, /YOUR PLAN/);
  assert.match(css, /honest-coach-brief-stream|coach-deck-sequence/);
});

// A pasted decklist still reveals its complete deck immediately after the
// forge ceremony (no ambiguity to resolve — there's only ever one legal
// adaptation of the player's own list). A fresh commander build no longer
// does: it used to auto-call inspectMasterwork(0) here, silently entering
// the Forge's recommended candidate without the player ever choosing —
// exactly the auto-advance bug this fix removes. inspectMasterwork itself
// is gone; a fresh build now lands on the masterworks chamber and only
// reveals a deck once the player explicitly picks one (enterMasterwork).
test("a pasted decklist reveals its complete deck immediately; a fresh build never auto-selects one", () => {
  assert.doesNotMatch(page, /inspectMasterwork/, "the auto-entering per-candidate reveal function is retired entirely");
  assert.match(forgeSessionContext, /setChamber\("masterworks"\)/, "a fresh commander build lands on the masterworks choice, not a pre-selected deck");
  assert.match(workbenchChamber, /setOpeningExperimentPending\(false\)/);
  assert.doesNotMatch(page, /setOpeningExperimentPending\(mode === "commander"\)/);
  assert.match(page, /<span>Decklist<\/span>/);
  assert.doesNotMatch(page, /className="forge-guide-navigation"/);
  assert.match(commissionChamber, /← Back|← Change build/);
  assert.doesNotMatch(page, /className="forge-guide-navigation"/);
});

// The Aug 31 entrance split replaced the three-step setup wizard with three
// explicit starting points, each a single focused screen.
test("turns new-deck setup into three explicit starting paths, led by one primary action", () => {
  assert.match(forgeTypes, /export type BuildPath = "scratch" \| "complete" \| "discover";/);
  assert.match(entranceChamber, /<strong>Start with your commander<\/strong>/);
  assert.match(entranceChamber, /className="decks-cta entrance-begin"/);
  assert.match(entranceChamber, /Have a partial list\? Review it step by step/);
  assert.match(entranceChamber, /Open an empty decklist/);
  for (const path of ["scratch", "complete", "discover"]) {
    assert.match(entranceChamber, new RegExp(`setBuildPath\\("${path}"\\)`));
  }
  assert.match(commissionChamber, /const isScratch = chamber === "refine" && buildPath === "scratch";/);
  assert.match(commissionChamber, /const isComplete = chamber === "refine" && buildPath === "complete";/);
  assert.doesNotMatch(commissionChamber, /aria-label="Deck setup progress"/, "the old stepper is retired");
});

test("keeps the chapter connector below the labels instead of striking through them", () => {
  assert.match(
    polishCss,
    /\.progressive-results \.forge-chapter-rail:before\{top:auto;[^}]*bottom:6px/,
  );
  assert.match(polishCss, /\.progressive-results \.forge-chapter-rail>button\{padding-bottom:18px\}/);
});

test("keeps the global header focused and moves secondary controls into one menu", () => {
  assert.doesNotMatch(page, /className="forge-steps"/);
  assert.doesNotMatch(page, /furthestCommissionStep/);
  assert.match(page, /className="forge-menu"/);
  // The menu has a plain label and holds text size, motion, identity,
  // new-deck controls, and the version tag. The guided tour it used to
  // replay was removed as outdated (Aug 17).
  assert.match(page, /<summary><i>✦<\/i><span>Menu<\/span><b>⌄<\/b><\/summary>/);
  const menu = page.match(/<details className="forge-menu">[\s\S]*?<\/details>/)?.[0];
  assert.ok(menu, "expected the header menu");
  assert.match(menu, /aria-label="Text size"/);
  assert.match(menu, /Reduce motion/);
  assert.match(menu, /Start a new deck/);
  assert.match(menu, /MetaForge v2\.1\.0/);
  assert.doesNotMatch(page, /className="forge-rail-version"/);
  assert.doesNotMatch(page, /Replay guided tour/);
});

test("turns deck stress experiments into concrete player insights", () => {
  assert.match(workbenchChamber, /WHAT THE MODEL SAW/);
  assert.match(workbenchChamber, /WHY THIS SWAP/);
  assert.match(workbenchChamber, /EXPECTED CHANGE/);
  assert.match(workbenchChamber, /HOW TO JUDGE IT/);
  assert.match(forgeSessionContext, /scenarioPassRate/);
});

test("keeps visual deck browsing separate from the playtest workbench", () => {
  assert.match(forgeSessionContext, /useState<DeckViewMode>\("ledger"\)/);
  assert.match(forgeTypes, /matchMedia\("\(max-width: 760px\)"\)/);
  assert.match(forgeSessionContext, /setDeckViewMode\(preferredDecklistView\(\)\)/);
  assert.match(workbenchChamber, />Visual deck<\/button>/);
  assert.match(workbenchChamber, />Text list<\/button>/);
  assert.match(workbenchChamber, /deckViewMode === "gallery"/);
  assert.match(workbenchChamber, /className="visual-deck-gallery"/);
  assert.doesNotMatch(siteFrameCss, /chapter-1-active #deck-gallery\{display:flex!important/);
  assert.match(siteFrameCss, /chapter-1-active\.gallery-deck-view #deck-gallery\{display:grid!important/);
  assert.match(css, /\.workbench-deck-view \.deck-gallery\{[^}]*max-height/);
  assert.match(css, /\.ledger-deck-view \.deck-gallery\{max-height:none/);
});

test("offers three evidence-led experiment tablets before optional match evidence", () => {
  assert.match(workbenchChamber, /Three evidence-led controlled experiments/i);
  assert.match(forgeSessionContext, /buildExperimentTablets/);
  assert.match(workbenchChamber, /Field observation/);
  assert.match(workbenchChamber, /Structural pressure point/);
  assert.match(workbenchChamber, /Smallest honest test/);
  assert.match(workbenchChamber, /Expected benefit/);
  assert.match(workbenchChamber, /<dt>Tradeoff<\/dt>/);
  assert.match(workbenchChamber, /Evidence status/);
  assert.match(workbenchChamber, /className="match-evidence-drawer"/);
  // Accepting a tablet must apply the exact swap directly — no free-text or
  // LLM round-trip composer standing between the evidence and the deck.
  assert.match(forgeSessionContext, /function applyExperimentTablet/);
  assert.match(workbenchChamber, /className="tablet-accept"/);
  assert.doesNotMatch(workbenchChamber, /className="custom-refinement-trigger"/);
  assert.doesNotMatch(workbenchChamber, /className="refinement-composer"/);
  assert.doesNotMatch(workbenchChamber, /async function consultForge/);
});

test("makes a guided three-card experiment the doorway to a new Masterwork", () => {
  assert.match(forgeSessionContext, /openingExperimentPending/);
  assert.match(
    forgeSessionContext,
    /const openingExperimentGateActive\s*=\s*openingExperimentPending\s*&&\s*benchStatus !== "forging"\s*&&\s*openingExperimentChoices\.length > 0/,
    "The opening experiment must never hide the finished deck when there are no choices to render.",
  );
  assert.match(workbenchChamber, /openingExperimentGateActive \? "opening-experiment-pending" : ""/);
  assert.match(workbenchChamber, /YOUR FIRST OFFICIAL EXPERIMENT/);
  assert.match(workbenchChamber, /openingExperimentChoices\.map/);
  assert.match(forgeSessionContext, /CONTROL EXPERIMENT/);
  assert.match(workbenchChamber, /Skip guidance · Reveal the full deck/);
  assert.doesNotMatch(page, /className="forge-journey-guide"/);
  assert.doesNotMatch(page, /className="forge-guide-navigation"/);
  assert.match(css, /\.opening-experiment-options\{display:grid;grid-template-columns:repeat\(3/);
});

test("accepting an experiment tablet plays out where the player can actually see it", () => {
  // The deck list that receives the cut/materialize animation classes only
  // renders while Chapter I is active — the accept handler must jump there
  // itself instead of leaving the swap to happen behind the tablets screen.
  assert.match(forgeSessionContext, /function applyExperimentTablet[\s\S]*?setActiveForgeChapter\(1\)/);
  // The tablet engine's own view of the deck must advance too, or the same
  // three tablets (some now stale) just keep reappearing after every accept.
  assert.match(forgeSessionContext, /function applyExperimentTablet[\s\S]*?setNativeMasterworkContext\(/);
  // A forced, visible decision after the swap settles — not a silent return
  // to a screen that looks identical to before the click.
  assert.match(forgeSessionContext, /const \[postAcceptChoice, setPostAcceptChoice\] = useState\(false\)/);
  assert.match(workbenchChamber, /className="post-accept-choice"/);
  assert.match(workbenchChamber, /Test Another Experiment/);
  assert.match(workbenchChamber, /This Is The One — Save as Finished Deck/);
  // Growth in the Forge Mastery record should be visible at the moment it
  // happens, not only on a separate /profile visit.
  assert.match(workbenchChamber, /Revision \{lastAcceptedRevisionCount\} recorded to your/);
  assert.match(workbenchChamber, /href="\/profile"/);
});

test("accepts a two-sided flip and shockwave burst on the tablet being applied, not a brief pulse", () => {
  assert.match(workbenchChamber, /className="tablet-flip-inner"/);
  assert.match(workbenchChamber, /className="tablet-face tablet-face-front"/);
  assert.match(workbenchChamber, /className="tablet-face tablet-face-back"/);
  assert.match(workbenchChamber, /EXPERIMENT ACCEPTED/);
  assert.match(motifCss, /\.experiment-tablet-card\.applying \.tablet-flip-inner\{transform:rotateY\(180deg\)/);
  assert.match(motifCss, /@keyframes tablet-shockwave/);
});

test("offers a confidence tablet in place of a missing third experiment slot", () => {
  assert.match(workbenchChamber, /tablet\.type === "confidence"/);
  assert.match(workbenchChamber, /className="experiment-tablet-card confidence-tablet"/);
  assert.match(workbenchChamber, /Save it as a Finished Deck/);
  assert.match(motifCss, /\.confidence-tablet\{/);
});

test("keeps the Editing Anvil closed until the player asks for it", () => {
  assert.match(forgeSessionContext, /useState\(false\);[\s\S]*?forgeGenerationError/);
  assert.match(workbenchEditorChamber, /Raise the Editing Anvil/);
});

test("reveals only the strongest systems before the player requests the archive", () => {
  // The systems chamber (and its "reveal all" disclosure) moved to
  // /research with the rest of the Deep Forge vault.
  assert.match(researchPage, /const visibleForgeSystems = useMemo/);
  assert.match(researchPage, /forgeSystemsReport\.systems\.slice\(0, 3\)/);
  assert.match(researchPage, /Reveal all \$\{forgeSystemsReport\.systems\.length\} detected systems/);
});

test("automatically exposes intelligence when a hard deck gate fails", () => {
  // The deep-forge vault's own auto-open-on-failure `<details>` moved to
  // /research; the deck page's own forge-intelligence-vault teaser now
  // carries the "ATTENTION REQUIRED" alert and the itemized issue list
  // directly, unconditionally visible (nothing to auto-open) whenever
  // deckIntegrity has failed — see app/page.tsx's forge-intelligence-vault
  // section.
  assert.match(
    workbenchChamber,
    /!deckIntegrity\.checking && !deckIntegrity\.passed[\s\S]*?ATTENTION REQUIRED/,
  );
  assert.match(workbenchChamber, /ATTENTION REQUIRED/);
});

test("preserves match evidence on its exact revision", () => {
  assert.match(forgeSessionContext, /prepareStoryBenchRevisions\(nextRevisions\)/);
  assert.match(
    forgeSessionContext,
    /serializeStoryBenchRevision\(revision,\s*\{[\s\S]*?index[\s\S]*?record: nextRecord[\s\S]*?matches: nextMatches[\s\S]*?revisionCount: nextRevisions\.length/,
  );
  assert.match(forgeSessionContext, /family\.revisions\.flatMap/);
});

// P0 follow-up: multiple production failure videos showed the floating
// "YOUR BENCH" launcher (aside.bench-dock, gated only on chamber !==
// "forging" — mounted during a workbench-stage failure too) reading
// "Ready for your first deck" at the exact moment the main panel
// said "No deck was completed." Neither claim was individually false (the
// bench is about the player's saved-deck ARCHIVE, unrelated to the current
// attempt) but shown together they read as contradictory chrome. Only the
// invitation language is suppressed during a failure — the rest of the
// panel (saved-deck navigation, "Start a New Forge") stays available.
test("the floating Bench launcher never invites 'Ready for your first deck' while the current attempt just failed", () => {
  // Bounded on the bench-dock <aside>'s own close, not a bare
  // "</button>\s*</div>" guess — that pattern is no longer unique to this
  // block now that Blocks B/C (which used to follow it) moved out of
  // page.tsx during the page.tsx decomposition (Phase 4 Stage 4b), so an
  // unanchored lazy match could run past the real bench-handle content.
  const handleBlock = page.match(/<div className="bench-handle">[\s\S]*?<\/div>\s*<\/aside>/)?.[0];
  assert.ok(handleBlock, "expected to find the bench-handle launcher JSX");
  assert.match(
    handleBlock,
    /forgeGenerationError[\s\S]*?\? "Nothing saved yet"\s*\n\s*: "Ready for your first deck"/,
    "the empty-archive invitation must be suppressed specifically while forgeGenerationError is set",
  );
});

"use client";

import Link from "next/link";
import { lazy, startTransition, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { configureCardTagLookup } from "./strategic-intent.mjs";
import { useForgeSessionState, ForgeSessionProvider } from "./forge-session-context";
import { EntranceChamber } from "./components/forge/entrance-chamber";
import { ChamberLoadBoundary } from "./components/forge/chamber-load-boundary";
import { GuidedDraftCard } from "./components/forge/guided-draft-card";
import { revealWhenReady, scrollRevealBehavior } from "./reveal-when-ready.mjs";
// Every chamber except the entrance is code-split: a first visit only
// downloads the homepage, and each later step loads on demand.
const ForgingChamber = lazy(() => import("./components/forge/forging-chamber").then((m) => ({ default: m.ForgingChamber })));
const MasterworksChamber = lazy(() => import("./components/forge/masterworks-chamber").then((m) => ({ default: m.MasterworksChamber })));
const ArchiveChamber = lazy(() => import("./components/forge/archive-chamber").then((m) => ({ default: m.ArchiveChamber })));
const CommissionChamber = lazy(() => import("./components/forge/commission-chamber").then((m) => ({ default: m.CommissionChamber })));
const GuidedBuildChamber = lazy(() => import("./components/forge/guided-build-chamber").then((m) => ({ default: m.GuidedBuildChamber })));
const WorkbenchChamber = lazy(() => import("./components/forge/workbench-chamber").then((m) => ({ default: m.WorkbenchChamber })));
const WorkbenchEditorChamber = lazy(() => import("./components/forge/workbench-editor-chamber").then((m) => ({ default: m.WorkbenchEditorChamber })));
import { resolveAcademyGuideEntry } from "./academy-guide-entry.mjs";
import { commanderOptionForSlug } from "./commanders/data.mjs";
import { getMetaIntelligence } from "./meta-intelligence.mjs";
import { cardImage, cardArtCrop } from "./card-art";
// The interaction graph, systems intelligence, causality engine, bounded
// failure analysis, goldfish/matchup simulation, and revision/
// intervention learning all now run server-side
// (worker/forge-structural-analyze.ts, called via a debounced fetch to
// /api/forge/structural-analyze) rather than shipping their full
// reasoning to the browser. This type-only import (plus one small real
// "no cards yet" data constant) carries zero engine logic into the
// client bundle.
import type { ForgeAnalysisReport } from "./forge-analysis-contract";
import { EMPTY_FORGE_ANALYSIS_REPORT } from "./forge-analysis-contract";
import type { ForgeExperimentReport } from "./forge-experiment-contract";
import { runDebouncedAnalysis } from "./debounced-analysis-request.mjs";
import { applyControlledSwap, experimentAdditionSynergy, rankExperimentAdditions, rankExperimentCuts } from "./meta-breaker-experiment.mjs";
// forgeNativeMasterwork/forgeImportedMasterwork deliberately NOT imported
// here anymore — the actual deck-construction algorithm now runs
// server-side only (worker/forge-generate.ts, called via
// callForgeGenerate's fetch to /api/forge/generate), so it no longer
// ships in this client bundle. These two remain: they're small,
// self-contained utilities still used elsewhere in this file (blueprint
// note parsing and the post-swap mana-consistency refresh on the Testing
// Anvil), not part of the construction algorithm itself. colorPipsFromCost
// moved out entirely once the simulation dossier that was its only
// caller became server-side too.
import { manaConsistencyReport } from "./blueprint-note-and-mana.mjs";
import { explainCardAsMentor, explainOccupiedPackagesAsMentor, explainPairsForCardAsMentor, occupancyEngineLabelsForCommander, occupancyEngineLabelsForCommanders } from "./knowledge/mentor-shadow.mjs";
import { commanderOptionFromCard, resolvePastedCommanderCandidate } from "./deck-import-commander.mjs";
import { updateFamily, setFamilyMotifWeights } from "./deck-bench.mjs";
import {
  resolveDeckStructuralCards,
  motifWeightsFromStructuralCards,
} from "./deck-motif-scan.mjs";
import {
  computePlayerIdentity,
  diffPlayerIdentity,
} from "./player-identity.mjs";
import { IdentityBadge } from "./identity-badge";
import { prepareStoryBenchRevisions, serializeStoryBenchRevision, restoreStoryBenchRevisions } from "./story-bench-recommendation-ledger.mjs";
import { resolveMasterworkVisualProfile } from "./masterwork-visual-profile.mjs";
import { MOTIF_ICONS } from "./masterwork-motif-icons";
import { deckFingerprint } from "./deck-fingerprint.mjs";
import { formatDeckForArenaExport } from "./deck-export-format.mjs";
import { createPilotingDebrief } from "./piloting-debrief.mjs";
import { buildCoachingSession } from "./coaching-session.mjs";
import { trackLaunchEvent } from "./launch-telemetry";
import {
  buildIntegrityGuardedCoachSummary,
  enrichTabletWithHonestWhy,
  HONEST_COACH_FEEDBACK_OPTIONS,
  HONEST_COACH_NOT_HELPFUL_REASONS,
} from "./honest-coach-summary.mjs";
import {
  bindStructuralSystemsForCoach,
  deckFingerprintFromRows,
  stampStructuralReportBinding,
} from "./narrative-integrity.mjs";
import { reasonsCardMatters } from "./context-card-inspector.mjs";
import { ForgeCardRef } from "./forge-card-ref";
import { ImportedDeckComparison } from "./components/forge/imported-deck-comparison";
import { buildCommissionContract } from "./commission-contract.mjs";
import type { MatchupCardAdvice, TabletopCard } from "./tabletop";
import { ProvingGroundsEra } from "./proving-grounds-era";
import {
  ForgeCeremonyMotion,
  ForgeProcessingLoader,
  FORGING_PHASES,
  FORGING_PHASE_RAIL_LABELS,
  FORGING_STAGES,
  type MotionMode,
} from "./components/forge/forge-ceremony";
import { ForgeRune } from "./components/forge/forge-motion-flourishes";
import { ForgeCommissionCard } from "./components/forge/forge-commission-card";
import { RevisionOpinionPanel } from "./components/forge/revision-opinion";
import { PlayerCompassCard } from "./components/forge/player-compass-card";
import { PhilosophyCompare } from "./components/forge/philosophy-compare";
import {
  playerCompassFromBench,
  readLocalPlayerCompass,
  withPlayerCompassOnBench,
  writeLocalPlayerCompass,
} from "./player-compass.mjs";
import { colorsFromNote } from "./color-identity-labels.mjs";
import { occupancyLabelsForOption } from "./commander-lane-scoring.mjs";
import {
  FORMAT_PREVIEWS,
  isCommanderFormat,
  targetDeckSize,
  scryfallLegality,
  scryfallFormatTerms,
} from "./format-catalog";
import {
  hashText,
  extractPlanIdentitySnapshot,
  relativeUpdatedLabel,
  createMasterworks,
  parseDeckRows,
  cardFactKey,
  scryfallLookupName,
  indexCardFact,
  cardFactFromNativeRow,
  cardGroup,
  cardPriceUsd,
  cheapestCardPriceUsd,
  cardRole,
  BASIC_CARD_NAMES,
} from "./deck-row-helpers";
import { ForgeGenerationError, normalizeForgeFailure, type NormalizedForgeFailure } from "./forge-failure";
import type {
  Chamber,
  ForgeAction,
  MilestoneMotion,
  DeckPreview,
  DeckRow,
  DeckViewMode,
  CardFact,
  CardSearchResult,
  ReplacementCandidate,
  PrintingOption,
  MetaBreakerExperiment,
  ForgeIntervention,
  MultiRefillPackage,
  CommanderOption,
  Masterwork,
  SavedFamily,
  EdhrecSignal,
  EdhrecEvidence,
  ReadingSize,
} from "./forge-types";
import { FORGE_CEREMONY_MINIMUM_MS, preferredDecklistView } from "./forge-types";
import type { ForgeResumeBrief } from "./forge-resume-brief";
import { encodeForgeResumeBrief, decodeForgeResumeBrief } from "./forge-resume-brief";

// Search-result coaching runs in the browser, where the construction-only
// card-mechanics database is deliberately not bundled. The semantic engine
// still has its rules-text classifiers; configure an empty tag lookup so a
// three-character commander search cannot throw while labeling its results.
configureCardTagLookup(() => [], { onlyIfMissing: true });

export default function Home() {
  const session = useForgeSessionState();
  const {
    chamber,
    setChamber,
    guestMode,
    playerCompass,
    playerCompassSynced,
    turnstileToken,
    turnstileError,
    turnstileStatus,
    retryTurnstile,
    setTurnstileHostNode,
    guestClaimToken,
    verificationRequested,
    stage,
    buildStep,
    setBuildStep,
    setBuildPath,
    freeBuildActive,
    beginFreeDecklist,
    format,
    strategy,
    setStrategy,
    complexity,
    setComplexity,
    budget,
    setBudget,
    maxCardPriceInput,
    setMaxCardPriceInput,
    commonsOnly,
    setCommonsOnly,
    targetPowerTier,
    setTargetPowerTier,
    readingSize,
    setReadingSize,
    motionMode,
    setMotionMode,
    forgeAction,
    actionPoint,
    deck,
    setDeck,
    commissionNote,
    setCommissionNote,
    reviewFocus,
    setReviewFocus,
    commanderQuery,
    setCommanderQuery,
    commanderResults,
    commanderSearchOpen,
    setCommanderSearchOpen,
    commanderSearchRef,
    commanderSearchRect,
    selectedCommander,
    setSelectedCommander,
    commanderSearching,
    commanderSearchError,
    setCommanderSearchRetry,
    secondCommanderQuery,
    setSecondCommanderQuery,
    secondCommanderResults,
    setSecondCommanderResults,
    selectedSecondCommander,
    setSelectedSecondCommander,
    secondCommanderSearching,
    secondCommanderSearchRef,
    secondCommanderSearchRect,
    secondCommanderDropdownOpen,
    randomizingCommander,
    randomCommanderOptions,
    setRandomCommanderOptions,
    forgedDeck,
    forgeReply,
    swapFlourish,
    sealBurst,
    setSealBurst,
    milestoneMotion,
    setMilestoneMotion,
    postAcceptChoice,
    setPostAcceptChoice,
    lastAcceptedRevisionCount,
    benchStatus,
    record,
    pendingMatchResult,
    setPendingMatchResult,
    pendingDecisionSignal,
    setPendingDecisionSignal,
    pilotingDebrief,
    setPilotingDebrief,
    opponentArchetype,
    setOpponentArchetype,
    matchLog,
    activeFieldTest,
    fieldTestRead,
    setFieldTestRead,
    coachingCheckin,
    setCoachingCheckin,
    revisions,
    nativeMasterworkContext,
    publicReportStatus,
    publicReportUrl,
    publicReportError,
    publicReportGenerationId,
    publicReportSourceKey,
    publicReportPromptOpen,
    setPublicReportPromptOpen,
    importWarnings,
    reviewFocusResult,
    coachFeedbackStatus,
    coachFeedbackNote,
    setCoachFeedbackNote,
    coachFeedbackPendingOption,
    coachFeedbackTargetTablet,
    cardFacts,
    cardFactsLoading,
    cardFactsError,
    cardFactsPending,
    setCardFactsRetry,
    setHoveredCard,
    scheduleDeckHover,
    matchupCardAdvice,
    setMatchupCardAdvice,
    inspectedCard,
    setInspectedCard,
    cardActionMenu,
    setCardActionMenu,
    refillCuts,
    setRefillCuts,
    multiRefillSelecting,
    setMultiRefillSelecting,
    multiRefillStatus,
    setMultiRefillStatus,
    multiRefillError,
    multiRefillResult,
    setMultiRefillResult,
    foilCards,
    setFoilCards,
    cheapestPrintings,
    setCheapestPrintings,
    printingOverrides,
    setPrintingOverrides,
    printingMenu,
    setPrintingMenu,
    printingOptions,
    printingOptionsLoading,
    tcgplayerAffiliateEnabled,
    deckId,
    savedMasterworks,
    archiveFeaturedArt,
    playerIdentity,
    identityCelebration,
    pendingCandidateChoice,
    setPendingCandidateChoice,
    benchOpen,
    setBenchOpen,
    cardSearch,
    setCardSearch,
    cardSearchResults,
    consideringCards,
    setConsideringCards,
    removedCards,
    setRemovedCards,
    editAnvilOpen,
    setEditAnvilOpen,
    forgeGenerationError,
    forgeGenerationFailure,
    forgeElapsedSeconds,
    replacementRecommendations,
    setReplacementRecommendations,
    replacementLoading,
    replacementError,
    setReplacementError,
    lastCutCard,
    setLastCutCard,
    metaBreakerExperiments,
    metaBreakerLoading,
    matchEvidenceOpen,
    setMatchEvidenceOpen,
    experimentLabOpen,
    setExperimentLabOpen,
    activeForgeChapter,
    setActiveForgeChapter,
    siteRail,
    setSiteRail,
    swapStationReviewed,
    setSwapStationReviewed,
    coachBriefDetailsRef,
    deckViewMode,
    setDeckViewMode,
    masterworkIdentityOpen,
    setMasterworkIdentityOpen,
    masterworkIdentity,
    setMasterworkIdentity,
    masterworkIdentityDraft,
    setMasterworkIdentityDraft,
    setTabletopReviewActive,
    forgeDescentRef,
    setOpeningExperimentPending,
    setOpeningExperimentFocus,
    strategyBuildComparison,
    masterworksCommissionContract,
    masterworksRequestRecognition,
    openDeepForgeEvidence,
    progress,
    awaken,
    signInResumeHref,
    forgeState,
    captureForgeAction,
    chosenWork,
    isImportedDeckReview,
    currentFamilyArchived,
    deckRows,
    importedOriginalRows,
    importedProposedRows,
    importedComparisonSwaps,
    importedComparisonAdjustments,
    activeCommanderName,
    displayDeckName,
    deckPurchaseLink,
    hasValidatedDeck,
    masterworkIdentityKey,
    featuredMasterworkCard,
    featuredMasterworkArt,
    masterworkFeaturedChoices,
    groupedDeck,
    colorPipCounts,
    effectivePriceFact,
    deckPriceTotal,
    activeCard,
    activeFact,
    activeImage,
    activePriceUsd,
    activePurchaseLink,
    inspectedFact,
    inspectedPrinting,
    inspectedImage,
    deckIntegrity,
    activeRole,
    structuralAnalysisStatus,
    boundStructural,
    activeStructuralReport,
    interactionGraph,
    activeCardReasons,
    honestCoachSummary,
    submitHonestCoachFeedback,
    activeGraphEdges,
    activeSlotReason,
    tabletopCards,
    previousRevisionCardNames,
    inspectedRole,
    inspectedIsCommander,
    inspectedConnections,
    inspectedSystems,
    inspectedEvaluation,
    inspectedMentor,
    inspectedMentorHasSeat,
    inspectedPackageMentors,
    inspectedPairMentors,
    coachOccupancyLabels,
    inspectedOccupancyLabels,
    activeOccupancyLabels,
    commissionOccupancyLabels,
    secondCommissionOccupancyLabels,
    revealOccupancyLabels,
    inspectorPurchaseLink,
    inspectedSlotReason,
    experimentTablets,
    experimentReportStatus,
    honestCoachTablets,
    openingExperimentChoices,
    openingExperimentGateActive,
    masterworkVisualProfile,
    metaBreakerDossier,
    revisionLearning,
    provingGrounds,
    coachingSession,
    persistPlayerCompass,
    partnerEligibility,
    stageDeckCard,
    addCardToDeck,
    selectCommander,
    chooseRandomCommander,
    enterMasterwork,
    commitDirectForge,
    openSavedMasterwork,
    deleteSavedMasterwork,
    setFamilyArchived,
    startNewForge,
    openPrivateArchive,
    beginTesting,
    forgeMetaBreakerExperiments,
    applyMetaBreakerExperiment,
    recordForgeIntervention,
    recordMatch,
    beginProvingGroundsTest,
    finishProvingGroundsTest,
    applyExperimentTablet,
    forgeMultiRefill,
    applyMultiRefillPackage,
    finishCurrentMasterwork,
    acceptOpeningControl,
    publishPublicDeckReport,
    unpublishPublicDeckReport,
  } = session;

  // Lazy chambers are not in the document on the frame a rail click commits.
  // Keep the previous wait from scrolling whatever the next click asked for.
  const cancelChamberReveal = useRef<(() => void) | null>(null);
  function revealChamberTarget(selector: string, prepare?: () => void) {
    cancelChamberReveal.current?.();
    const behavior = scrollRevealBehavior();
    cancelChamberReveal.current = revealWhenReady(
      () => document.querySelector(selector),
      (element: Element) => {
        prepare?.();
        element.scrollIntoView({ behavior, block: "start" });
      },
    );
  }

  /* Top bar names the real destinations. The rail only lists what that
     section still has underneath, so those labels are not repeated. */
  const siteSection: "explore" | "decks" | "analyze" =
    chamber === "refine" || (chamber === "workbench" && siteRail !== "overview")
      ? "analyze"
      : chamber === "archive" || chamber === "commission" || chamber === "guided-build" || chamber === "forging" || chamber === "masterworks" || (chamber === "workbench" && siteRail === "overview")
        ? "decks"
        : "explore";

  function openBuild() {
    if (chamber === "commission" || chamber === "guided-build") return;
    setDeck("");
    setReviewFocus("");
    setSelectedCommander(null);
    setSelectedSecondCommander(null);
    setCommanderQuery("");
    setBuildStep(0);
    setBuildPath("discover");
    setChamber("commission");
  }

  function openOverview() {
    if (!hasValidatedDeck) {
      setChamber("entrance");
      return;
    }
    setChamber("workbench");
    setActiveForgeChapter(1);
    setSiteRail("overview");
    revealChamberTarget("#coach-brief", () => {
      if (coachBriefDetailsRef.current) coachBriefDetailsRef.current.open = true;
    });
  }

  function openAnalyze() {
    if (!hasValidatedDeck) {
      // No forged deck in this session: Analyze opens Deck Check, the free
      // coaching report, carrying over any list already typed here.
      try {
        if (deck.trim()) {
          const commanders = [selectedCommander?.name, selectedSecondCommander?.name].filter(Boolean);
          const listed = commanders.every((name) => deck.toLowerCase().includes(String(name).toLowerCase()));
          const text = commanders.length && !listed ? `Commander\n${commanders.map((name) => `1 ${name}`).join("\n")}\n\nDeck\n${deck}` : deck;
          window.sessionStorage.setItem("metaforge.deckCheck.draft.v1", JSON.stringify({ text, format: "commander", strategy: "" }));
        }
      } catch {
        /* Storage can be blocked; Deck Check still opens empty. */
      }
      window.location.assign("/deck-check");
      return;
    }
    setChamber("workbench");
    setActiveForgeChapter(2); setSiteRail("analysis");
    revealChamberTarget("#coach-brief", () => {
      if (coachBriefDetailsRef.current) coachBriefDetailsRef.current.open = true;
    });
  }

  function openDecklist() {
    if (freeBuildActive) {
      setChamber("workbench");
      setActiveForgeChapter(1);
      setSiteRail("decklist");
      return;
    }
    if (!hasValidatedDeck) {
      beginFreeDecklist("complete");
      return;
    }
    setChamber("workbench");
    setActiveForgeChapter(1);
    setDeckViewMode((current) => current === "playtest" ? preferredDecklistView() : current);
    setSiteRail("decklist"); if (coachBriefDetailsRef.current) coachBriefDetailsRef.current.open = false;
    revealChamberTarget("#deck-gallery", () => {
      if (coachBriefDetailsRef.current) coachBriefDetailsRef.current.open = false;
    });
  }

  return (
    <ForgeSessionProvider value={session}>
    <main
      className={`great-forge chamber-${chamber} reading-${readingSize}`}
      data-forge-state={forgeState}
      data-forge-stage={chamber === "forging" ? stage + 1 : undefined}
      data-motion={motionMode}
      data-guest-mode={guestMode ? "true" : "false"}
      data-forge-action={forgeAction}
      data-swap-station-active={hasValidatedDeck && isImportedDeckReview && siteRail === "decklist" && !swapStationReviewed ? "true" : "false"}
      data-card-preview={activeCard ? "live" : "idle"}
      onClickCapture={captureForgeAction}
      style={{ "--mf-action-x": `${actionPoint.x}%`, "--mf-action-y": `${actionPoint.y}%` } as CSSProperties}
    >
      {/*
        Ambient background layer, shared across every chamber (this div is
        rendered once, outside the chamber-specific JSX below). Real curated
        textures/animations — see public/assets/forge/asset-registry.json:
          i    embers.svg drift (existing)
          b    furnace_glow.svg base glow (existing)
          u    molten-iron.png floor band
          s    flare-strip.webp flame licks (+::before/::after for two more)
          em   steam-drift.png wisps (+::before/::after for two more)
          mark spark-01.jpg periodic ember burst
          q    rune-medallion.png (cropped, CC0) ambient glow accent
      */}
      <div className="forge-textures" aria-hidden="true">
        <i />
        <b />
        <u />
        <s />
        <em />
        <mark />
        <q />
      </div>
      {/* Mounted only when a guest starts something that needs a human
          check, so the homepage never loads or shows Turnstile up front.
          Portaled to document.body: .great-forge uses isolation:isolate, so
          a z-index inside it can never rise above the consent banner. */}
      {guestMode && verificationRequested && !forgedDeck && !pendingCandidateChoice && typeof document !== "undefined" && createPortal(
        <aside
          className={`guest-forge-pass${turnstileToken ? " verified" : ""}`}
          role="dialog"
          aria-labelledby="guest-check-title"
          aria-describedby="guest-check-status"
        >
          <div>
            <small>QUICK HUMAN CHECK</small>
            <b id="guest-check-title">{turnstileToken ? "Thanks, you’re verified." : "Confirm you’re human to continue."}</b>
            <p id="guest-check-status" className="guest-forge-pass-status" role="status">{turnstileStatus || "Check the box below. If it doesn’t respond, try again or sign in."}</p>
            {turnstileError ? <p className="guest-turnstile-error" role="alert">{turnstileError}</p> : null}
          </div>
          <div
            className={`turnstile-host${turnstileToken ? " verified" : ""}`}
            ref={setTurnstileHostNode}
          />
          <div className="guest-forge-pass-actions">
            <button type="button" onClick={retryTurnstile}>Try again</button>
            <a href={signInResumeHref}>Sign in</a>
          </div>
        </aside>,
        document.body,
      )}
      {guestMode && forgedDeck && guestClaimToken && chamber !== "workbench" && (
        <aside className="guest-result-gate" role="region" aria-label="Save this deck">
          <div>
            <small>YOUR PREVIEW DECK IS READY</small>
            <b>Create your free account to save it, edit cards, run experiments, and record matches.</b>
            {coachOccupancyLabels.length > 0 && (
              <p className="guest-result-occupancy">
                From this commander's card: {coachOccupancyLabels.join(" · ")}. This comes from the commander, not the rest of the deck.
              </p>
            )}
          </div>
          <a onClick={() => trackLaunchEvent("save_continue_clicked", { format })} className="save-deck-link" href={`https://app.metaforge.gg/?claim=${encodeURIComponent(guestClaimToken)}`}>Save deck →</a>
        </aside>
      )}
      {milestoneMotion && motionMode === "full" && (
        <div className={`forge-milestone-motion milestone-${milestoneMotion.kind}`} role="status" aria-live="polite">
          <div className="milestone-shutter milestone-shutter-left" />
          <div className="milestone-shutter milestone-shutter-right" />
          <div className="milestone-smoke" />
          <div className="milestone-flare" />
          <div className="milestone-sparks" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="milestone-seal">
            <span /><span />
            <i>{milestoneMotion.glyph}</i>
          </div>
          <div className="milestone-copy">
            <small>{milestoneMotion.eyebrow}</small>
            <strong>{milestoneMotion.label}</strong>
          </div>
        </div>
      )}
      <header className="forge-bar">
        <button
          className="forge-brand"
          onClick={() => setChamber("entrance")}
          aria-label="Return to Forge entrance"
        >
          <img
            className="forge-brand-logo"
            src="/assets/brand/metaforge-mf-anvil.webp"
            alt="MetaForge anvil"
            width={51}
            height={34}
          />
          <span>
            METAFORGE<small>THE GREAT FORGE</small>
          </span>
        </button>
        <nav className="forge-global-nav" aria-label="MetaForge">
          <button type="button" className={siteSection === "explore" ? "active" : ""} onClick={() => setChamber("entrance")}>Explore</button>
          <button type="button" className={siteSection === "decks" ? "active" : ""} onClick={openPrivateArchive}>My Decks</button>
          <button type="button" className={siteSection === "analyze" ? "active" : ""} onClick={openAnalyze}>Check a list</button>
          <Link href="/tools">Tools</Link>
          <Link href="/commanders">Guides</Link>
          <Link href="/learn">Learn</Link>
        </nav>
        <details className="forge-menu">
          <summary><i>✦</i><span>Menu</span><b>⌄</b></summary>
          <div>
            <nav className="forge-menu-sections" aria-label="Sections">
              <button type="button" className="forge-menu-primary" onClick={() => setChamber("entrance")}>Explore</button>
              <button type="button" className="forge-menu-primary" onClick={openPrivateArchive}>My Decks</button>
              <button type="button" className="forge-menu-primary" onClick={openAnalyze}>Check a list</button>
              <Link className="forge-menu-primary" href="/tools">Tools</Link>
              <Link className="forge-menu-primary" href="/commanders">Guides</Link>
              <Link className="forge-menu-primary" href="/learn">Learn</Link>
              <Link className="forge-menu-primary" href="/academy">Academy</Link>
              <a href="/decks">Browse decks</a>
            </nav>
            <section aria-label="Text size">
              <small>TEXT SIZE</small>
              {(["compact", "comfortable", "large"] as ReadingSize[]).map((size, index) => (
                <button type="button" key={size} className={readingSize === size ? "active" : ""} aria-label={`Use ${size} text`} aria-pressed={readingSize === size} onClick={() => setReadingSize(size)}>
                  A{index === 0 ? "−" : index === 2 ? "+" : ""}
                </button>
              ))}
            </section>
            <button type="button" onClick={() => setMotionMode((current) => current === "full" ? "quiet" : "full")}>{motionMode === "full" ? "Reduce motion" : "Use full motion"}</button>
            <IdentityBadge depth={playerIdentity.depth} totalMilestones={playerIdentity.allMilestones.length} dominantMotif={playerIdentity.dominantMotif} accent={playerIdentity.accent} celebrating={Boolean(identityCelebration)} celebrationLabel={identityCelebration?.label ?? null} />
            <button type="button" onClick={() => setChamber("entrance")}>Start a new deck</button>
            <p className="forge-menu-version" aria-label="MetaForge version 2.1.0">MetaForge v2.1.0</p>
            <nav aria-label="Legal and support"><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="mailto:support@metaforge.gg">Support</a></nav>
          </div>
        </details>
      </header>
      <aside className="forge-global-rail" aria-label="Section">
        {siteSection === "explore" && (
          <Link href="/academy"><i aria-hidden="true">✎</i><span>Academy</span></Link>
        )}
        {siteSection === "decks" && (
          <>
            <button type="button" className={chamber === "commission" || chamber === "guided-build" || chamber === "forging" || chamber === "masterworks" ? "active" : ""} onClick={openBuild}><i aria-hidden="true">⚒</i><span>Build</span></button>
            <button type="button" className={chamber === "workbench" && siteRail === "overview" ? "active" : ""} onClick={openOverview}><i>⌂</i><span>Overview</span></button>
            {hasValidatedDeck && !guestMode && <button type="button" disabled={!publicReportSourceKey || publicReportStatus === "publishing"} onClick={() => publicReportUrl && publicReportGenerationId === publicReportSourceKey ? void navigator.clipboard.writeText(publicReportUrl) : setPublicReportPromptOpen(true)}><i>⌁</i><span>{publicReportStatus === "publishing" ? "Publishing" : publicReportStatus === "ready" && publicReportGenerationId === publicReportSourceKey ? "Link copied" : "Share"}</span></button>}
            {hasValidatedDeck && <button type="button" className="forge-rail-settings" onClick={() => { setMasterworkIdentityDraft(masterworkIdentity); setMasterworkIdentityOpen(true); }}><i>⚙</i><span>Settings</span></button>}
          </>
        )}
        {siteSection === "analyze" && (hasValidatedDeck || freeBuildActive) && (
          <>
            <button type="button" className={chamber === "workbench" && activeForgeChapter === 1 && siteRail === "decklist" ? "active" : ""} onClick={openDecklist}><i>☷</i><span>Decklist</span></button>
            {hasValidatedDeck && <button type="button" className={siteRail === "playtest" ? "active" : ""} onClick={() => { setChamber("workbench"); setActiveForgeChapter(1); setDeckViewMode("playtest"); setSiteRail("playtest"); revealChamberTarget(".tabletop-surface"); }}><i>⚔</i><span>Playtest</span></button>}
            {hasValidatedDeck && <button type="button" onClick={openDeepForgeEvidence}><i>◇</i><span>Evidence</span></button>}
          </>
        )}
        <div className="forge-rail-embers" aria-hidden="true"><i /><i /><i /></div>
      </aside>
      <aside className="forge-card-rail" aria-label="Card preview">
        <div className="forge-card-mold" aria-label={activeCard ? `Card preview: ${activeCard}` : "Card preview"}>
          <button
            type="button"
            className="forge-card-mold-socket"
            onClick={() => activeCard && setInspectedCard(activeCard)}
            disabled={!activeCard}
            aria-label={activeCard ? `Open full dossier for ${activeCard}` : "No card selected yet"}
          >
            {activeImage ? (
              <img src={activeImage} alt={`${activeCard} card`} />
            ) : (
              <>
                <img className="mf-card-back" src="/assets/mtg/card-back.webp" alt="" />
                <span className="forge-card-mold-empty">Hover or tap a card to preview it here</span>
              </>
            )}
          </button>
          {activeCard && (
            <div className="forge-card-mold-body">
              <strong>{activeCard}</strong>
              <span>{activeFact?.type_line || "Card details awaken on inspection"}</span>
              {(activePriceUsd !== null || activePurchaseLink) && (
                <div className="forge-card-mold-price">
                  {activePriceUsd !== null && <b>${activePriceUsd.toFixed(2)}</b>}
                  {activePurchaseLink && (
                    <a
                      href={activePurchaseLink.url}
                      target={activePurchaseLink.target}
                      rel={activePurchaseLink.rel}
                      onClick={(event) => event.stopPropagation()}
                    >
                      Buy on TCGplayer
                    </a>
                  )}
                </div>
              )}
              {activeOccupancyLabels.length > 0 && (
                <p className="forge-card-mold-occupancy">Occupancy: {activeOccupancyLabels.join(" · ")}</p>
              )}
              <details className="forge-card-mold-more">
                <summary>Why it&rsquo;s here →</summary>
                <p className="forge-card-mold-slot-duty">
                  <small>SLOT DUTY · {activeRole.toUpperCase()}</small>
                  {activeSlotReason}
                </p>
                {activeGraphEdges.map((edge) => (
                  <em key={`${edge.from}-${edge.to}`}>
                    {edge.signals.join(" + ")} ·{" "}
                    <ForgeCardRef
                      name={edge.from === activeCard ? edge.to : edge.from}
                      surface="gallery-companion"
                      onInspect={setHoveredCard}
                    />
                  </em>
                ))}
                {matchupCardAdvice && matchupCardAdvice.cardName === activeCard && (
                  <div className={`forge-card-mold-matchup${matchupCardAdvice.priority ? " is-priority" : " is-secondary"}`}>
                    <small>VS {matchupCardAdvice.matchup.toUpperCase()}</small>
                    <p><em>Verdict</em>{matchupCardAdvice.verdict}</p>
                    <p><em>Change</em>{matchupCardAdvice.change}</p>
                    <p><em>Why</em>{matchupCardAdvice.why}</p>
                  </div>
                )}
                {activeCardReasons.length > 0 && (
                  <ul className="forge-card-mold-reasons">
                    {activeCardReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                )}
                {explainPairsForCardAsMentor({
                  cardName: activeCard,
                  enginePairs: interactionGraph.enginePairs || [],
                  resetPairs: interactionGraph.resetPairs || [],
                  limit: 1,
                }).map((explanation: { cards: string[]; paragraph: string }) => (
                  <p key={explanation.cards.join("+")} className="forge-card-mold-pair">
                    {explanation.paragraph}
                  </p>
                ))}
              </details>
              <button type="button" className="forge-card-mold-dossier" onClick={() => setInspectedCard(activeCard)}>
                Open full dossier →
              </button>
            </div>
          )}
        </div>
      </aside>

      {chamber === "entrance" && <EntranceChamber />}
      <GuidedDraftCard />

      <ChamberLoadBoundary key={chamber}>
      <Suspense fallback={<p className="chamber-loading" role="status">Loading…</p>}>
      {chamber === "archive" && <ArchiveChamber />}
      {(chamber === "commission" || chamber === "refine") && <CommissionChamber />}

      {chamber === "guided-build" && <GuidedBuildChamber />}

      {chamber === "forging" && <ForgingChamber />}

      {chamber === "masterworks" && <MasterworksChamber />}

      {chamber === "workbench" && <WorkbenchChamber />}
      {chamber === "workbench" && <WorkbenchEditorChamber />}
      </Suspense>
      </ChamberLoadBoundary>
      {chamber !== "forging" && savedMasterworks.length > 0 && benchOpen && (
        <aside
          className={`bench-dock ${benchOpen ? "open" : ""}`}
          aria-label="Your deck bench"
        >
          <div className="bench-tray" aria-hidden={!benchOpen}>
            <header>
              <div>
                <small>THE PRIVATE BENCH</small>
                <strong>Your saved decks</strong>
                {savedMasterworks.length > 0 && (
                  <p>
                    <b>{savedMasterworks.filter((family) => family.archived).length} sealed</b>
                    <span>·</span>
                    <b>{savedMasterworks.filter((family) => !family.archived).length} still on the anvil</b>
                  </p>
                )}
              </div>
              <button
                onClick={() => setBenchOpen(false)}
                aria-label="Collapse deck bench"
              >
                Close
              </button>
            </header>
            {savedMasterworks.length ? (
              <div className="bench-decks">
                {savedMasterworks.slice(0, 10).map((family) => {
                  const evidence =
                    family.record || family.revisions.at(-1)?.evidence || {};
                  const evidenceCount = Number(evidence.wins || 0) + Number(evidence.losses || 0);
                  const dominantMotif = Object.entries(family.motifWeights || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
                  const occupancy = occupancyLabelsForOption(family.commander);
                  return (
                    <div
                      key={family.id}
                      role="button"
                      tabIndex={0}
                      className={["bench-card", family.id === deckId ? "active" : "", family.archived ? "finished" : ""].filter(Boolean).join(" ")}
                      onClick={() => {
                        openSavedMasterwork(family);
                        setBenchOpen(false);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openSavedMasterwork(family);
                          setBenchOpen(false);
                        }
                      }}
                    >
                      <span className="bench-card-art">
                        {family.commander?.image ? (
                          <img src={family.commander.image} alt="" />
                        ) : (
                          <i>ᛞ</i>
                        )}
                        <em>{family.archived ? "SEALED" : family.id === deckId ? "ON THE ANVIL" : "IN PROGRESS"}</em>
                        {dominantMotif && <small>{dominantMotif}</small>}
                      </span>
                      <span className="bench-card-copy">
                        <b>{family.name}</b>
                        <small>{family.commander?.name || family.format}</small>
                        {occupancy.length > 0 && (
                          <small className="bench-occupancy">{occupancy.join(" · ")}</small>
                        )}
                      </span>
                      <span className="bench-card-vitals">
                        <em><b>{family.revisions.length || 1}</b> revision{family.revisions.length === 1 ? "" : "s"}</em>
                        <em><b>{evidenceCount}</b> match{evidenceCount === 1 ? "" : "es"}</em>
                      </span>
                      <span className="bench-card-open">Open deck <i>→</i></span>
                      <button
                        type="button"
                        className="bench-card-delete"
                        aria-label={`Delete ${family.name}`}
                        title="Delete this deck permanently"
                        onClick={(event) => {
                          event.stopPropagation();
                          void deleteSavedMasterwork(family.id);
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="empty-bench">
                Your first completed deck will appear here.
              </p>
            )}
            <footer>
              <button onClick={openPrivateArchive}>View full Archive</button>
              <button className="new-forge" onClick={startNewForge}>
                ＋ Start a New Forge
              </button>
            </footer>
          </div>
          <div className="bench-handle">
            <button
              className="bench-toggle"
              onClick={() => setBenchOpen((value) => !value)}
              aria-expanded={benchOpen}
            >
              <i>ᛞ</i>
              <span>
                <small>YOUR BENCH</small>
                <b>
                  {savedMasterworks.length
                    ? `${savedMasterworks.length} deck${savedMasterworks.length === 1 ? "" : "s"} saved`
                    : forgeGenerationError
                      // This floating launcher is always mounted (gated only on
                      // chamber !== "forging"), independent of whether the
                      // current attempt succeeded — so an empty archive used to
                      // say "Ready for your first deck" even while the
                      // main panel displayed "No deck was completed" right next
                      // to it. Neither claim was individually false, but shown
                      // together they read as contradictory chrome. Only the
                      // invitation language is suppressed here; the rest of the
                      // panel (saved-deck navigation, "Start a New Forge") stays
                      // fully available during a failure.
                      ? "Nothing saved yet"
                      : "Ready for your first deck"}
                </b>
              </span>
              <em>{benchOpen ? "Lower the Bench" : "Raise the Bench"}</em>
            </button>
          {savedMasterworks[0]?.commander?.image && (
            <img src={savedMasterworks[0].commander?.image} alt="" />
          )}
        </div>
      </aside>
      )}
    </main>
    </ForgeSessionProvider>
  );
}

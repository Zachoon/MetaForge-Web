"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ManaRow, SetMark } from "../mana-symbols";
import { HeroAnvil } from "../hero-anvil";
import { SecondaryJourney } from "../site-chrome";
import type { MotionMode } from "./forge-ceremony";
import { ForgeRune } from "./forge-motion-flourishes";
import { PlayerCompassCard } from "./player-compass-card";
import { SampleWalkthrough } from "./sample-walkthrough";
import { useForgeSession } from "../../forge-session-context";
import { HoloField } from "../hologram-forge";

// The still forge is the first paint. The ember and aperture films are about
// 3MB, so they stay out of the document until a real gesture. Reduced motion
// never mounts them. A pointer move or a scroll does not count: those happen
// while someone is only reading.
const FILM_GESTURES = ["pointerdown", "keydown"] as const;

function EntranceFilms({ motionMode }: { motionMode: MotionMode }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (motionMode !== "full") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const arm = () => setArmed(true);
    for (const name of FILM_GESTURES) window.addEventListener(name, arm, { passive: true });
    return () => {
      for (const name of FILM_GESTURES) window.removeEventListener(name, arm);
    };
  }, [motionMode]);

  if (motionMode !== "full" || !armed) return null;

  return (
    <>
      <video
        className="entrance-ember-film"
        src="/assets/forge/vfx/entrance-embers.mp4"
        poster="/forge-hero.webp"
        preload="none"
        // React's video typings omit this hint. The browser still honors it.
        // @ts-expect-error fetchPriority is valid on HTML video elements.
        fetchPriority="low"
        autoPlay
        loop
        muted
        playsInline
      />
      <video
        className="entrance-aperture-film"
        preload="none"
        // @ts-expect-error fetchPriority is valid on HTML video elements.
        fetchPriority="low"
        autoPlay
        loop
        muted
        playsInline
      >
        {/* Phones never select this source, so the second film neither
            downloads nor autoplays. Wider screens still play it. */}
        <source
          src="/assets/forge/vfx/entrance-aperture.mp4"
          type="video/mp4"
          media="(min-width: 761px)"
        />
      </video>
    </>
  );
}

export function EntranceChamber() {
  const {
    motionMode,
    setDeck,
    setReviewFocus,
    setBuildStep,
    beginFreeDecklist,
    setBuildPath,
    setSelectedCommander,
    setSelectedSecondCommander,
    setCommanderQuery,
    setChamber,
    playerCompass,
    guestMode,
    playerCompassSynced,
    persistPlayerCompass,
  } = useForgeSession();

  return (
    <section className="forge-entrance">
      <div className="entrance-stage">
      <HoloField className="holo-hero-field holo-field-hero" />
      <HeroAnvil motionMode={motionMode} />
      <div className="entrance-copy">
        <span className="forge-eyebrow">
          <i />
          <ManaRow />
          <SetMark code="cmd" label="Commander" />
          MAGIC: THE GATHERING · DECK COACH
        </span>
        <h1>
          Understand your Magic deck.
          <br />
          <em>Build with confidence.</em>
        </h1>
        <p>For Commander players. Pick your commander and we&rsquo;ll build the deck together, one card or package at a time, with a reason for every suggestion.</p>
        <ol className="first-session-steps" aria-label="How a first deck starts">
          <li><b>1</b><span>Pick a commander</span></li>
          <li><b>2</b><span>Add the first card</span></li>
          <li><b>3</b><span>Read why it belongs</span></li>
        </ol>
        {/* The primary path is guided. An empty or partial list opens the
            decklist with coaching off until the player asks for it. */}
        <div className="entrance-actions entrance-actions-primary">
          <p className="entrance-begin-lead">
            <small>GUIDED DECK BUILDING</small>
            <strong>Start with your commander</strong>
            <span>You choose every card. The coach says why.</span>
          </p>
          <button
            type="button"
            className="decks-cta entrance-begin"
            onClick={() => {
              setDeck("");
              setReviewFocus("");
              setSelectedCommander(null);
              setSelectedSecondCommander(null);
              setCommanderQuery("");
              setBuildStep(0);
              setBuildPath("discover");
              setChamber("commission");
            }}
          >
            Begin
          </button>
        </div>
        {/* A finished deck goes to Deck Check: a read-only coaching report
            that runs in the browser for any visitor, no account needed. */}
        <a className="entrance-check-link" href="/deck-check">
          <strong>Already play a deck?</strong>
          <span>Paste it for a free coaching report: what it is trying to do, what is holding it back, and one change to test. No account needed.</span>
        </a>
        <SecondaryJourney onBuildFromList={() => beginFreeDecklist("complete")} />
        <details className="entrance-more">
          <summary>Finishing a partial list, or want an example?</summary>
          <div className="entrance-secondary">
            <button type="button" onClick={() => beginFreeDecklist("complete")}>
              Have a partial list? Review it step by step
            </button>
            <button type="button" onClick={() => beginFreeDecklist("scratch")}>
              Open an empty decklist
            </button>
          </div>
          <SampleWalkthrough />
          <PlayerCompassCard
            value={playerCompass}
            signedIn={!guestMode}
            synced={playerCompassSynced}
            onChange={(next) => { void persistPlayerCompass(next); }}
          />
        </details>
        <nav className="entrance-discovery" aria-label="Magic deckbuilding resources">
          <Link href="/tools"><strong>Free MTG deckbuilding tools</strong><span>Build, check, and analyze Commander decks with clear explanations.</span></Link>
          <Link href="/commanders"><strong>Commander deck guides</strong><span>Explore commanders and the strategies their rules text supports.</span></Link>
          <a href="/decks"><strong>Commander deck archive</strong><span>Browse commander strategy guides. Player-published decklists are coming soon.</span></a>
          <Link href="/academy"><strong>MTG deckbuilding guides</strong><span>Learn to diagnose mana, card flow, interaction, speed, and win conditions.</span></Link>
          <a href="/about"><strong>How MetaForge works</strong><span>Read the evidence-first method behind our MTG deck coaching.</span></a>
        </nav>
      </div>
      <div className="entrance-visual" aria-label="The Great Forge, ever-burning">
        <div className="entrance-living-forge" aria-hidden="true">
          <EntranceFilms motionMode={motionMode} />
          <span className="entrance-furnace-bloom" />
          <span className="entrance-heat-lens" />
          <span className="entrance-forge-rails" />
        </div>
        <div className="forge-sigil">
          <ForgeRune motionMode={motionMode} />
          <span />
          <b />
        </div>
        <p>
          A COMMANDER DECK COACH
          <small>One card at a time. A reason for every pick.</small>
        </p>
      </div>
      </div>
      <footer className="entrance-footer">
        <a href="/terms">Terms</a>
        <a href="/privacy">Privacy</a>
        <a href="mailto:support@metaforge.gg">Support</a>
      </footer>
    </section>
  );
}

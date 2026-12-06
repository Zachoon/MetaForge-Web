import Link from "next/link";
import { EXPLORE_LINKS, MENU_LINKS, TOP_NAV } from "../site-nav";
import { SECONDARY_JOURNEY } from "../secondary-journey.mjs";
import { TOOL_PAGES } from "../tools/data";

const DATABASE_LINKS = [
  { id: "mtg-deck-analyzer", label: "Analyzer", href: "/tools/mtg-deck-analyzer", icon: "◇" },
  { id: "commander-deck-builder", label: "Builder", href: "/tools/commander-deck-builder", icon: "⚒" },
  { id: "commander-deck-checker", label: "Checker", href: "/tools/commander-deck-checker", icon: "✓" },
  { id: "commander-mana-base-analyzer", label: "Mana", href: "/tools/commander-mana-base-analyzer", icon: "◈" },
  { id: "commander-land-calculator", label: "Lands", href: "/tools/commander-land-calculator", icon: "▦" },
  { id: "commander-color-source-calculator", label: "Colors", href: "/tools/commander-color-source-calculator", icon: "◉" },
  { id: "commander-power-level-checker", label: "Power", href: "/tools/commander-power-level-checker", icon: "⚡" },
  { id: "commander-bracket-checker", label: "Bracket", href: "/tools/commander-bracket-checker", icon: "▣" },
  { id: "commander-deck-optimizer", label: "Optimize", href: "/tools/commander-deck-optimizer", icon: "⚙" },
  { id: "mtg-mana-curve-analyzer", label: "Curve", href: "/tools/mtg-mana-curve-analyzer", icon: "▤" },
] as const;

const TOOL_SLUGS = new Set<string>(TOOL_PAGES.map((tool) => tool.slug));

function topCurrentFor(current?: string): string {
  if (current === "tools" || (current && TOOL_SLUGS.has(current))) return "database";
  if (current === "commanders" || current === "guides") return "guides";
  if (current === "learn") return "learn";
  if (current === "decks") return "decks";
  if (current === "analyze") return "analyze";
  if (current === "browse" || current === "community") return "browse";
  if (!current || current === "explore") return "explore";
  return "";
}

function railFor(current?: string) {
  if (current === "tools" || (current && TOOL_SLUGS.has(current))) return DATABASE_LINKS;
  if (!current || current === "explore" || current === "learn" || current === "academy" || current === "commanders" || current === "guides") {
    return EXPLORE_LINKS;
  }
  return [];
}

export function SiteHeader({ current }: { current?: string }) {
  const topCurrent = topCurrentFor(current);
  const rail = railFor(current);
  const railHrefs = new Set<string>(rail.map((item) => item.href));
  const menuRail = rail.filter((item) => !MENU_LINKS.some((entry) => entry.href === item.href) && !TOP_NAV.some((entry) => entry.href === item.href));
  return (
    <>
      <header className="mf-site-header">
        <Link className="mf-brand legal-brand" href="/">
          <img src="/assets/brand/metaforge-mf-anvil.webp" alt="MetaForge anvil" width={51} height={34} />
          <span>METAFORGE</span>
        </Link>
        <nav className="mf-site-nav" aria-label="MetaForge">
          {TOP_NAV.map((item) => (
            <Link key={item.id} href={item.href} aria-current={topCurrent === item.id ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
        <details className="mf-nav-menu">
          <summary>Menu</summary>
          <div>
            <nav aria-label="Sections">
              {TOP_NAV.map((item) => (
                <Link key={item.id} className="mf-nav-menu-primary" href={item.href} aria-current={topCurrent === item.id ? "page" : undefined}>
                  {item.label}
                </Link>
              ))}
              {MENU_LINKS.map((item) => (
                <Link
                  key={item.id}
                  className={railHrefs.has(item.href) ? "mf-nav-menu-section" : undefined}
                  href={item.href}
                  aria-current={topCurrent === item.id ? "page" : undefined}
                >
                  {item.label}
                </Link>
              ))}
              {menuRail.map((item) => (
                <Link key={item.id} className="mf-nav-menu-section" href={item.href} aria-current={current === item.id ? "page" : undefined}>
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </details>
      </header>
      {rail.length > 0 && (
        <nav className="mf-section-rail" aria-label={topCurrent === "database" ? "Tools" : "Explore"}>
          {rail.map((item) => (
            <Link key={item.id} href={item.href} aria-current={current === item.id ? "page" : undefined}>
              <i aria-hidden="true">{item.icon}</i>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}

export function SecondaryJourney({
  label = "Where to go next",
  onBuildFromList,
}: {
  label?: string;
  onBuildFromList?: () => void;
}) {
  return (
    <nav className="mf-journey" aria-label={label}>
      {SECONDARY_JOURNEY.map((item, index) => (
        <span key={item.href} className="mf-journey-item">
          {index > 0 && <span className="mf-journey-sep" aria-hidden="true">·</span>}
          <Link
            href={item.href}
            onClick={item.href === "/?intent=list" && onBuildFromList ? (event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              onBuildFromList();
            } : undefined}
          >
            {item.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}

export function PageTrail({ crumbs }: { crumbs: { href?: string; label: string }[] }) {
  return (
    <div className="mf-trail">
      <nav className="mf-crumbs" aria-label="Breadcrumb">
        <ol>
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1;
            return (
              <li key={`${crumb.label}-${index}`}>
                {crumb.href && !last ? <Link href={crumb.href}>{crumb.label}</Link> : <span aria-current="page">{crumb.label}</span>}
              </li>
            );
          })}
        </ol>
      </nav>
      <SecondaryJourney />
    </div>
  );
}

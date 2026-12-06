// One site nav. Labels name the place they open.
// Decks used to open the private archive while Community opened the public
// archive; Database opened Tools; Analyze opened Deck Check.
// A destination is in the top row or the section rail, not both.
// On a phone the top row hides and these same links sit in the Menu.

export const TOP_NAV = Object.freeze([
  { id: "explore", label: "Explore", href: "/" },
  { id: "decks", label: "My Decks", href: "/?intent=decks" },
  { id: "analyze", label: "Check a list", href: "/deck-check" },
  { id: "database", label: "Tools", href: "/tools" },
  { id: "guides", label: "Guides", href: "/commanders" },
  { id: "learn", label: "Learn", href: "/learn" },
]);

export const MENU_LINKS = Object.freeze([
  { id: "browse", label: "Browse decks", href: "/decks" },
  { id: "academy", label: "Academy", href: "/academy" },
]);

export const EXPLORE_LINKS = Object.freeze([
  { id: "academy", label: "Academy", href: "/academy", icon: "✎" },
]);

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}

function anchor(item, className, current) {
  const classAttr = className ? ` class="${className}"` : "";
  const currentAttr = item.id === current ? ` aria-current="page"` : "";
  return `<a href="${esc(item.href)}"${classAttr}${currentAttr}>${esc(item.label)}</a>`;
}

/** Shared header for standalone documents (learn articles, public decks). */
export function siteHeaderMarkup({ current = "", rail = [] } = {}) {
  const railHrefs = new Set(rail.map((item) => item.href));
  const top = TOP_NAV.map((item) => anchor(item, "", current)).join("");
  const menu = [
    ...TOP_NAV.map((item) => anchor(item, "mf-nav-menu-primary", current)),
    ...MENU_LINKS.map((item) => anchor(item, railHrefs.has(item.href) ? "mf-nav-menu-section" : "", current)),
    ...rail
      .filter((item) => !TOP_NAV.some((entry) => entry.href === item.href) && !MENU_LINKS.some((entry) => entry.href === item.href))
      .map((item) => anchor(item, "mf-nav-menu-section", current)),
  ].join("");
  const railHtml = rail.length
    ? `<nav class="mf-section-rail" aria-label="Section">${rail.map((item) => `<a href="${esc(item.href)}"${item.id === current ? ` aria-current="page"` : ""}><i aria-hidden="true">${item.icon || "·"}</i><span>${esc(item.label)}</span></a>`).join("")}</nav>`
    : "";
  return `<header class="mf-site-header"><a class="mf-brand" href="/"><img src="/assets/brand/metaforge-mf-anvil.webp" alt="MetaForge anvil" width="51" height="34"><span>METAFORGE</span></a><nav class="mf-site-nav" aria-label="MetaForge">${top}</nav><details class="mf-nav-menu"><summary>Menu</summary><div><nav aria-label="Sections">${menu}</nav></div></details></header>${railHtml}`;
}

// Phone: the inline row is hidden (it clipped) and the section rail is not
// a second bar over the page. Those links are in the Menu instead.
export const SHELL_MENU_CSS = `
.mf-nav-menu{position:relative;margin-left:auto;flex:0 0 auto}
.mf-nav-menu>summary{display:flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:0 12px;color:#f3efe6;font-size:14px;font-weight:700;list-style:none;cursor:pointer}
.mf-nav-menu>summary::-webkit-details-marker{display:none}
.mf-nav-menu>div{position:absolute;z-index:60;top:calc(100% + 6px);right:0;width:min(280px,calc(100vw - 24px));max-height:min(70vh,480px);overflow:auto;padding:8px;border:1px solid rgba(243,239,230,.14);border-radius:0;background:#101716}
.mf-nav-menu nav{display:grid}
.mf-nav-menu a{display:flex;align-items:center;min-height:44px;padding:8px 12px;border-bottom:0;color:#f3efe6;font-size:14px;font-weight:650;line-height:1.2;text-decoration:none;white-space:normal}
.mf-nav-menu a[aria-current="page"]{color:#ef8e42}
.mf-nav-menu-primary,.mf-nav-menu-section{display:none}
@media(max-width:760px){
  .mf-site-header{flex-wrap:nowrap;align-items:center;height:58px;min-height:58px;padding:0 12px}
  .mf-site-nav{display:none}
  .mf-nav-menu-primary,.mf-nav-menu-section{display:flex}
  .mf-section-rail{display:none}
  .legal-page{padding-left:16px;padding-bottom:max(28px,env(safe-area-inset-bottom,0px))}
}
`;

# ADR 0003: Frontend design system, dark cinema theme

- Status: accepted
- Date: 2026-12-01

## Context

The brief asks for a "clean, user-friendly and responsive" Angular app. The audit asks:
"Is the Neo4flix web application's interface user-friendly and intuitive?" and "Do essential
web pages [...] function as expected?". The pages work. The look is still a first draft:
tokens are used unevenly, CSS is copied between pages, and some colors fail WCAG AA.

### Problems found (current `main`, 4de6f57)

Global (`styles.css`, `app.html`):
- Error text `#b00020` on the dark background: **2.62:1** (needs 4.5:1). Success text
  `#1b5e20`: **2.44:1**. Both are left over from a light theme.
- Accent red `#e50914` used as link/text color on surface `#1c1c1c`: **3.56:1** (fails for
  normal text).
- `.auth-card` has a `#ddd` light-theme border. Its inputs have no styles, so they render as
  white browser defaults on a dark page.
- Only two places have a custom `:focus-visible`. There is no skip link to `<main>`.
- The header has 7 or 8 inline links plus Log out. Below 640px it stacks into a tall block
  that wraps over several lines. No menu, and the current page only shows as a font weight.
- `.muted`, `.error`, `.grid`, `.filters`, `.pager`, `.link` are copied into 3 to 5 page CSS
  files.
- "Loading…" is plain text on every page: no skeleton, and the layout jumps when data
  arrives.

Home / search:
- Cards are text-only boxes (title, year, genres, average) with no visual anchor, so the
  grid reads like a list. No posters in the data (see Constraints).
- The filters look like a form from a settings page, not a search bar. Title search is not
  the main element.
- The pager uses text links, with small hit targets on mobile.

Movie details:
- Everything is one flat column: title, average, watchlist, share, admin, rating. No
  hierarchy between the main actions (rate, watchlist) and the secondary ones (share,
  admin).
- Button text "In watchlist ✓ (remove)" is unclear. The rating stars use the accent red,
  the same color as the destructive actions.

My ratings:
- A list of text rows with "★★★☆☆" glyph stars. The "Remove" button has the same weight as
  the movie link. No poster or thumbnail.

Recommendations:
- Same copied filter CSS as home. The "popular movies" fallback notice is muted grey and
  easy to miss. Nothing tells the user *why* a movie is recommended.

Watchlist:
- Fine functionally. "Remove" is a red text link that looks like the Share link.

Login / Register / 2FA / Account:
- Unstyled white inputs (see above). Field errors are `<small>` without `aria-describedby`,
  so screen readers don't link them to the input.
- The register password rules use ✓/✗ plus color only. The ✗ state is the failing
  `#b00020`.
- 2FA: the setup key is a plain `<code>` with no copy button and no grouping. The code
  input has no `pattern` or `spellcheck="false"`.
- Account: "Delete account" is a default button sitting next to "Save", with no danger
  styling.

Movie form (admin): reasonable. Inherits the global problems (error color, focus).

### Constraints

- Plain CSS only. No SCSS, Tailwind, Angular Material, icon fonts or UI libraries
  (team rule: no new libraries without sign-off).
- CSP (`frontend/nginx.conf`): `img-src 'self' data: blob:`, `font-src 'self' data:`,
  `script-src 'self'`. External posters (TMDB etc.) and Google Fonts are blocked. Loosening
  the CSP is not on the table.
- The API has no poster field (`MovieSummary`: id, title, releaseYear, genres,
  averageRating, ratingCount). Adding one would change the contract and the graph model.
- Standalone, zoneless, OnPush components. Existing tests (Vitest) must keep passing.
- The audit is today (2026-12-01), and `CLAUDE.local.md` freezes work after NEO-27. See
  "Timing" below.

## Decision

### 1. Theme: dark only, tokens in `src/styles.css`

One dark theme, no light theme and no toggle. A cinema app is used in a dark room, and a
second theme doubles the contrast checks for no audit gain.

```css
:root {
  /* Surfaces */
  --color-bg:        #0b0d12;  /* page */
  --color-surface:   #161a22;  /* cards, header, panels */
  --color-surface-2: #1f2530;  /* inputs, hover, raised */
  --color-border:    #6b7487;  /* input and control borders */

  /* Text */
  --color-text:      #f2f4f8;
  --color-muted:     #a7b0bf;

  /* Brand and states */
  --color-accent:      #d90b1c;  /* fills only: primary buttons, active nav bar */
  --color-on-accent:   #ffffff;
  --color-accent-text: #ff5c69;  /* accent used as text or links */
  --color-star:        #fbbf24;  /* rating stars, never used for danger */
  --color-danger:      #f87171;  /* error text, destructive outlines */
  --color-success:     #4ade80;
  --color-focus:       #ffc857;  /* focus ring, distinct from brand red */
}
```

Contrast (WCAG 2.x formula, computed from the hex values):

| Pair | Ratio | Needs |
|---|---|---|
| text / bg | 17.65 | 4.5 |
| text / surface | 15.83 | 4.5 |
| muted / bg | 8.89 | 4.5 |
| muted / surface-2 | 7.03 | 4.5 |
| on-accent / accent (button label) | 5.23 | 4.5 |
| accent-text / bg | 6.47 | 4.5 |
| accent-text / surface-2 | 5.12 | 4.5 |
| star / surface | 10.44 | 3 (UI) |
| danger / surface | 6.30 | 4.5 |
| success / surface | 10.00 | 4.5 |
| border / surface | 3.71 | 3 (UI) |
| focus / bg | 12.63 | 3 (UI) |
| focus / accent (ring on a red button) | 3.40 | 3 (UI) |

Rule: red is for the brand and the primary action, amber is for stars, and danger is
light red text or outline. The meaning never depends on color alone: every state also
has text or an icon.

### 2. Typography

- System font stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`). No
  web font: the CSP blocks external fonts, and self-hosting one adds weight for little gain.
- Fluid scale with `clamp()`:
  `--fs-sm: .875rem`, `--fs-base: 1rem`, `--fs-lg: 1.125rem`,
  `--fs-xl: clamp(1.25rem, 1rem + 1vw, 1.5rem)`,
  `--fs-2xl: clamp(1.5rem, 1.1rem + 2vw, 2.25rem)` (page titles).
- Body line-height 1.5, headings 1.2, weight 700 for titles and 600 for card titles.
  Long titles are clamped to 2 lines on cards.

### 3. Spacing, radius, motion

- 4px base: `--space-1: .25rem` to `--space-8: 3rem` (1, 2, 3, 4, 6, 8).
- `--radius: 8px`, `--radius-lg: 12px` (cards, panels).
- `--content-width: 1280px`.
- Transitions of 150ms on color and transform only, turned off under
  `prefers-reduced-motion: reduce`.
- Touch targets of at least 44×44px (WCAG 2.5.8 asks for 24px; 44 is comfortable).

### 4. Layout and navigation

- Breakpoints: 375 (base, mobile first), `min-width: 640px`, `min-width: 1024px`,
  `min-width: 1440px`.
- Sticky top bar on `--color-surface`: brand on the left, then the main nav (Movies,
  Recommendations, Watchlist, My ratings), then an account menu (Account, Add movie for
  admins, Log out).
- Below 900px (the width all links need on one line): the brand and a hamburger "Menu"
  button (`aria-expanded`, `aria-controls`) that opens a stacked panel under the header.
  The links never wrap. The panel closes on navigation and on Escape (focus goes back to the
  button). Built with a signal and CSS. No inline scripts (CSP).
- Active link: `aria-current="page"` (`routerLinkActive` with `ariaCurrentWhenActive`) and
  a red underline bar, not only a bolder font.
- A skip link "Skip to content" as the first focusable element.
- Movie grid: `repeat(auto-fill, minmax(10rem, 1fr))`, which gives 2 columns at 375px and
  6 or 7 at 1440px.

### 5. Shared components and global classes

Global classes in `styles.css` (replace the page copies):
`.btn`, `.btn-primary`, `.btn-ghost`, `.btn-danger`, `.link`, `.field` (label + input +
hint + error), `.alert` (`.alert-error`, `.alert-info`, `.alert-success`), `.muted`,
`.page-header`, `.grid`, `.panel`, `.visually-hidden`, plus one global `:focus-visible`
ring (`2px solid var(--color-focus)`, offset 2px).

Shared components (`src/app/shared/`):

| Component | What it does | Replaces |
|---|---|---|
| `movie-card` (restyled) | 2:3 poster area + title + year + average. Actions row stays outside the link, as now. | text-only card |
| `poster` (new) | Generated poster: gradient chosen from the first genre, plus the title's initials. CSS only, no image, no API change. | nothing (no posters today) |
| `star-rating` (new) | Interactive mode: 5 toggle buttons (`aria-pressed`, label "n out of 5"). Not a radio group: native radios fire `change` on every arrow key, so arrowing from 1 to 4 would save 3 ratings. Display mode: stars + "4.3/5 (12 ratings)" text. | details page buttons, `stars()` glyph text in my-ratings |
| `.filters` (global class, not a component) | Layout for title search (home only) + genre + year + Apply / Clear. The two forms have different fields, validators and URL handling, so a shared form component would need the `FormGroup` as input: more code than it saves. | copied filter CSS in home and recommendations |
| `pager` (new) | Prev / "Page x of y" / Next as 44px buttons. | copied pager in home and recommendations |
| `state` (new) | Loading skeleton, empty state (message + action link), error alert. | "Loading…" text and `.empty` paragraphs |
| `share-button`, `icon` | Kept. Restyled. `icon` gets `star`, `menu`, `close`, `search`, `edit`, `film`. | — |

The new components use signals inputs and OnPush, with the same patterns as `movie-card`.

### 6. Forms (login, register, 2FA, account, movie form)

- Visible `<label>` on every field. Placeholders only show examples.
- Errors: `.field-error` with an `id`, the input gets `aria-describedby` and
  `aria-invalid="true"`. An error summary at the top with `role="alert"` (kept).
- Register password rules: an icon + "Done / To do" text, not color alone. The list stays
  `aria-live="polite"`.
- 2FA: key shown in groups of 4, with a "Copy key" button (same clipboard fallback as
  share-button). Code input: `inputmode="numeric"`, `pattern="[0-9]{6}"`,
  `spellcheck="false"`, `autocomplete="one-time-code"`.
- Account: "Delete account" moves to a separate "Danger zone" panel with `.btn-danger`. The
  confirm step stays.

### 7. Page order

1. Design tokens + global classes + shell (header, skip link, mobile menu)
2. Shared components: poster, movie-card, star-rating, filter-bar, pager, state
3. Home / search
4. Movie details + rating
5. Recommendations
6. Watchlist + My ratings
7. Login, Register, 2FA, Account
8. Admin movie form

### Rejected

- **Light theme or a theme toggle**: the brief does not ask for it, and it doubles the
  contrast work. A dark theme fits a cinema app.
- **Landing / marketing layout** (hero carousel, feature sections, pricing-style blocks):
  there is nothing to sell. Logged-out users only see login and register, and the home page
  must "display a list of all movies".
- **Angular Material / Tailwind / a UI kit**: new libraries, which the team rules forbid
  without sign-off. Material's theming also fights the plain-CSS tokens.
- **Real posters (TMDB, OMDb)**: needs a new property in the graph, a contract change, an
  external API key (secret) and a CSP change for `img-src`. Too much risk before the audit.
  The generated `poster` component keeps the layout ready: if a `posterUrl` appears later,
  only `poster` changes.
  *Update 2026-12-01: approved. Movies have an optional `posterUrl` (TMDB images, CSP
  `img-src https://image.tmdb.org`); the generated poster stays as the fallback.*
- **Web fonts**: blocked by the CSP from a CDN. Self-hosting adds files and gains little.
- **The ui-ux-pro-max skill**: requested, but it is not installed in this environment. The
  direction above was done by hand against WCAG 2.2 AA.

## Consequences

- `styles.css` grows (tokens + global classes). Page CSS shrinks: the copied rules go.
- 5 new shared components with their own specs. Existing specs that query classes or text
  (`movie-card.spec.ts`: `a.card`, `.card-actions`, "Not rated yet", "(1 rating)") must
  keep their selectors and texts, or change in the same commit.
- No API, backend, CSP or dependency changes.
- Contrast is checked by numbers in this ADR. A manual keyboard + screen reader pass is
  needed per page (one checklist line per page ticket).

## Timing

The audit is on 2026-12-01 and the project is frozen after NEO-27. This redesign is
**post-audit work**, unless Youssef decides that a lighter subset (phase 2 only: tokens +
contrast fixes + input styles) is worth doing before the audit. The contrast failures
(error 2.62:1, success 2.44:1, accent text 3.56:1) are the only items that could cost
points on "user-friendly"; they are a few lines in `styles.css` and page CSS.

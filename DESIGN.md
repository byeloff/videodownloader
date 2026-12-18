---
name: Video Downloader
description: A private, free Chrome extension that saves the video you're watching. Two worlds; the marketing site (docs/) uses the unprefixed tokens, the extension UI (src/popup, src/options, src/ui) uses the gm-* and ext-* tokens.
colors:
  # ── World 1: marketing site, docs/ ──
  ember: "#ff6a1a"
  ember-light: "#ffb347"
  ember-deep: "#c7430c"
  signal: "#5ae2c6"
  ink: "#0b0907"
  ink-raised: "#120f0c"
  ink-high: "#1a1613"
  bone: "#f2ece3"
  bone-dim: "#c9bfb0"
  bone-faint: "#8a8072"
  hairline: "rgba(242, 236, 227, 0.08)"
  hairline-strong: "rgba(242, 236, 227, 0.16)"
  # ── World 2: extension UI, src/popup + src/options + src/ui (source: src/ui/brand.css) ──
  gm-preto: "#000000"
  gm-grafite: "#121212"
  gm-halo: "#3a3a38"
  gm-cinza: "#777777"
  gm-cinza-claro: "#a3a29c"
  gm-off-white: "#f2f0e8"
  gm-sangue: "#b11d16"
typography:
  display:
    fontFamily: "Fraunces, Iowan Old Style, Palatino, Times New Roman, serif"
    fontSize: "clamp(44px, 8vw, 96px)"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "-0.035em"
    fontVariation: "'opsz' 144, 'SOFT' 0"
  headline:
    fontFamily: "Fraunces, Iowan Old Style, Palatino, Times New Roman, serif"
    fontSize: "clamp(32px, 4.4vw, 56px)"
    fontWeight: 400
    lineHeight: 1.02
    letterSpacing: "-0.025em"
    fontVariation: "'opsz' 72"
  title:
    fontFamily: "Fraunces, Iowan Old Style, Palatino, Times New Roman, serif"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 500
    letterSpacing: "0.08em"
  # ── Extension UI ramp ──
  ext-page-title:
    fontFamily: "Inter Tight, Helvetica Neue, Arial, sans-serif"
    fontSize: "20px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.01em"
  ext-headline:
    fontFamily: "Inter Tight, Helvetica Neue, Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  ext-wordmark:
    fontFamily: "Inter Tight, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.01em"
  ext-title:
    fontFamily: "Inter Tight, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.005em"
  ext-body:
    fontFamily: "Inter Tight, Helvetica Neue, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  ext-body-small:
    fontFamily: "Inter Tight, Helvetica Neue, Arial, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.55
  ext-control:
    fontFamily: "Inter Tight, Helvetica Neue, Arial, sans-serif"
    fontSize: "11.5px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.06em"
  ext-label:
    fontFamily: "Inter Tight, Helvetica Neue, Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    letterSpacing: "0.06em"
  ext-mono:
    fontFamily: "IBM Plex Mono, ui-monospace, Menlo, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.03em"
    fontFeature: "'tnum'"
  ext-mono-field:
    fontFamily: "IBM Plex Mono, ui-monospace, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.2
rounded:
  sm: "5px"
  md: "8px"
  lg: "14px"
  full: "999px"
  ext-none: "0px"
spacing:
  gutter: "28px"
  grid-gap: "48px"
  section: "96px"
  container: "1180px"
  ext-popup-gutter: "18px"
  ext-page-gutter: "28px"
  ext-row-gap: "12px"
  ext-popup-width: "420px"
  ext-page-measure: "460px"
components:
  button-primary:
    backgroundColor: "{colors.ember}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "14px 26px"
  button-primary-hover:
    backgroundColor: "{colors.ember-light}"
    textColor: "{colors.ink}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.bone}"
    rounded: "{rounded.md}"
    padding: "14px 26px"
  nav-cta:
    backgroundColor: "{colors.ember}"
    textColor: "{colors.ink}"
    rounded: "7px"
    padding: "9px 18px"
  booth:
    backgroundColor: "{colors.ink-raised}"
    textColor: "{colors.bone-dim}"
    rounded: "{rounded.lg}"
  code-chip:
    backgroundColor: "{colors.ink-high}"
    textColor: "{colors.ember-light}"
    rounded: "{rounded.sm}"
    padding: "3px 9px"
  # ── Extension UI components ──
  ext-button:
    backgroundColor: "transparent"
    textColor: "{colors.gm-off-white}"
    typography: "{typography.ext-control}"
    rounded: "{rounded.ext-none}"
    padding: "0 14px"
    height: "30px"
  ext-button-hover:
    backgroundColor: "{colors.gm-off-white}"
    textColor: "{colors.gm-preto}"
  ext-button-primary:
    backgroundColor: "{colors.gm-off-white}"
    textColor: "{colors.gm-preto}"
    typography: "{typography.ext-control}"
    rounded: "{rounded.ext-none}"
    padding: "0 14px"
    height: "30px"
  ext-button-primary-hover:
    backgroundColor: "transparent"
    textColor: "{colors.gm-off-white}"
  ext-button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.gm-cinza-claro}"
    typography: "{typography.ext-control}"
    rounded: "{rounded.ext-none}"
    padding: "0 14px"
    height: "30px"
  ext-button-small:
    rounded: "{rounded.ext-none}"
    padding: "0 10px"
    height: "26px"
  ext-field:
    backgroundColor: "{colors.gm-preto}"
    textColor: "{colors.gm-off-white}"
    typography: "{typography.ext-mono-field}"
    rounded: "{rounded.ext-none}"
    padding: "0 10px"
    height: "30px"
  ext-checkbox:
    backgroundColor: "transparent"
    rounded: "{rounded.ext-none}"
    size: "14px"
  ext-checkbox-checked:
    backgroundColor: "{colors.gm-off-white}"
    textColor: "{colors.gm-preto}"
  ext-video-row:
    backgroundColor: "transparent"
    padding: "14px 18px 16px"
  ext-thumbnail:
    backgroundColor: "{colors.gm-grafite}"
    rounded: "{rounded.ext-none}"
    width: "112px"
    height: "63px"
  ext-capture-meter:
    backgroundColor: "{colors.gm-halo}"
    rounded: "{rounded.ext-none}"
    height: "14px"
  ext-capture-meter-fill:
    backgroundColor: "{colors.gm-sangue}"
  ext-capture-meter-complete:
    backgroundColor: "{colors.gm-off-white}"
  ext-code:
    backgroundColor: "{colors.gm-grafite}"
    textColor: "{colors.gm-off-white}"
    rounded: "{rounded.ext-none}"
    padding: "1px 4px"
---

# Design System: Video Downloader

This file holds two visual worlds. They do not share tokens, faces or rules; pick the world by file path before applying anything.

| World | Applies to | Tokens | Sections |
| --- | --- | --- | --- |
| **The Signal Booth** (marketing site) | `docs/` (`docs/index.html` and anything served from GitHub Pages) | Unprefixed: `ember*`, `signal`, `ink*`, `bone*`, `hairline*`, `display` … `label`, `button-primary`, `booth` … | The eight sections directly below |
| **The gabrielmaia.dev Object** (extension UI) | `src/popup/` (popup, terms screen), `src/options/` (settings page), `src/ui/brand.css` (shared tokens and controls), `icons/` (toolbar icon), `brand/gm-mark.svg` | Prefixed: `gm-*` colors, `ext-*` typography, rounding, spacing and components | "Extension UI world" further down |

The marketing site's booth is a schematic of the popup drawn in the marketing palette; it does not need to match the extension world.

## Overview

**Creative North Star: "The Signal Booth"**

A broadcast control room after hours, written up by a good magazine. The page is ink-dark and warm; a single ember accent marks what is live and what to press, and a teal signal light confirms that things are working. Serif headlines carry editorial authority and trust; small mono readouts carry the technical precision of a capture in progress. Atmosphere comes from the room itself (a faint ember wash in the corners, fine scanlines over everything), never from glowing components.

Density is calm: one idea per section, generous vertical rhythm, hairlines doing the structural work. Components are refined and restrained: flat surfaces, hairline borders, the accent reserved for the one primary action and for live data.

**Key Characteristics:**
- Dark, warm ink ground with ember as the only saturated hue; teal appears only as a "live / OK" signal.
- Fraunces display with an italic ember accent word in each headline; Figtree body; JetBrains Mono for readouts and labels only.
- Hairline ledgers instead of card grids.
- The booth panel (a schematic of the popup mid-download) is the signature object.
- No glows, no gradient text, no eyebrow labels above headings.

## Colors

One warm accent on warm darkness, with a cool signal for status.

### Primary
- **Ember** (#ff6a1a): Primary buttons, the nav Download button, filled segments in the booth meter, step numerals, FAQ toggles. The color of "press this" and "this is capturing".
- **Ember Light** (#ffb347): The italic accent word in headlines, inline prose links, code text, booth tags, hover state of primary buttons.
- **Ember Deep** (#c7430c): Ambient wash in the page background and scrollbar hover only. Never behind text.

### Secondary
- **Signal Teal** (#5ae2c6): Live/OK status only: the booth LED, "42% done", "3 found", hero-meta bullets, and the ethics block heading.

### Neutral
- **Ink** (#0b0907): Page background.
- **Ink Raised** (#120f0c): Booth, use-case panels, ethics and author blocks.
- **Ink High** (#1a1613): Inline code chips and the scrollbar thumb.
- **Bone** (#f2ece3): Headlines and primary text.
- **Bone Dim** (#c9bfb0): Body copy, ledes, card text.
- **Bone Faint** (#8a8072): Meta labels, footer, booth secondary text. Darkest neutral allowed for text (4.5:1+ on Ink).
- **Hairline / Hairline Strong** (8% / 16% Bone): Section dividers, ledger rules, panel borders.

### Named Rules
**The Ember Means Action Rule.** Ember (#ff6a1a) is reserved for things that act or advance: primary buttons, live capture data (the segment meter), sequence numerals, and disclosure toggles. Only primary buttons may use Ember behind text. Never use it for decoration or large fills. Everything else is ink, bone, or hairline.

**The Signal Is Status Rule.** Teal means "working / found / OK". Never use it for decoration or emphasis.

## Typography

**Display Font:** Fraunces (with Iowan Old Style, Palatino, serif)
**Body Font:** Figtree (with system-ui)
**Label/Mono Font:** JetBrains Mono (with ui-monospace)

**Character:** An editorial, slightly soft optical-size serif set tight and large against a friendly, neutral sans. Mono is the voice of the instrument panel, used only for readouts, tags, and code.

### Hierarchy
- **Display** (400, clamp(44px, 8vw, 96px), 0.98): The hero headline only. One italic light-weight accent phrase in Ember Light.
- **Headline** (400, clamp(32px, 4.4vw, 56px), 1.02): Section titles, with one italic accent word. Final CTA runs larger (up to 72px).
- **Title** (500, 22px, 1.2): Feature, step, use-case, and FAQ headings in Fraunces. Lead features step up to 30px at weight 400.
- **Body** (400, 15–19px, 1.55–1.7): Figtree in Bone Dim. Measure capped at 52–68ch.
- **Label** (500, 11–12px, 0.08–0.14em, uppercase): JetBrains Mono for hero meta, booth header and tags. Tabular numerals in readouts.

### Named Rules
**The No Kicker Rule.** Headings stand alone. No eyebrow, section number, or mono label above a heading.

**The Mono Means Measurement Rule.** Mono only for code, data, and readouts, never as "technical" costume on prose.

## Layout

Single 1180px container with 28px gutters; navigation shares the same gutter. Sections are separated by a full-width hairline and 96px of vertical padding (hero 112px top). The hero is a full-width headline over a two-column split (copy left, booth right) that stacks under 960px. Features use a six-column ledger: two lead items spanning three columns, then six items spanning two; it becomes two columns under 900px and one under 620px. Short sequences (How it works) read across in three columns; longer procedures (Install) read down with an italic numeral column (72px, 56px on mobile). Headings get more space above than below.

## Elevation & Depth

Flat by default with tonal layering: Ink, then Ink Raised panels, then Ink High chips. Depth comes from hairline borders and tone, not shadow. Two neutral shadows exist, both offset downward and black, never colored.

### Shadow Vocabulary
- **Button lift** (`box-shadow: 0 10px 24px -14px rgba(0, 0, 0, 0.9)`): Primary button only.
- **Booth float** (`box-shadow: 0 30px 60px -30px rgba(0, 0, 0, 0.8)`): The hero booth panel only.

### Named Rules
**The No Halo Rule.** No zero-offset or colored glow on any element. Atmosphere belongs to the page background (ember wash, scanlines), not to components.

## Shapes

Gently rounded rectangles: 14px for panels, 8px for buttons, 5–6px for chips and inline code, full round only for status dots. Borders are 1px hairlines. No left/right accent borders, no clipped or angled silhouettes.

## Components

### Buttons
- **Shape:** Gently rounded (8px).
- **Primary:** Solid Ember with Ink text, 14px × 26px, weight 600, optional 17px stroke icon. Button lift shadow.
- **Hover / Focus:** Fills to Ember Light and rises 1px (ease-out 200ms); focus is a 2px Ember Light outline offset 3px.
- **Secondary:** Transparent with Hairline Strong border and Bone text; hover darkens the border to Bone Dim and adds a 4% bone wash.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** Ink Raised.
- **Shadow Strategy:** None (see Elevation), except the booth.
- **Border:** 1px Hairline; the booth uses Hairline Strong.
- **Internal Padding:** 32–44px for content panels, 18–20px for booth rows.

### Navigation
Sticky, 72% Ink with an 18px backdrop blur and a bottom hairline. Fraunces wordmark with the extension icon; Figtree 14px links in Bone Dim brightening to Bone on hover; a compact solid-Ember Download button. Under 780px only the wordmark and Download remain.

### FAQ disclosure
Hairline-separated `<details>` rows with 21px Fraunces questions. The toggle is a drawn 14px plus in Ember whose vertical bar collapses to a minus when open. Answers cap at 68ch.

### Signal Booth (signature)
A schematic of the extension popup mid-download, not a screenshot. Mono header ("This page · 3 found") with a static teal LED; rows for a downloading video (title, quality tag, segment meter, readout with Pause chip), an embedded player with a "Resolve Stream" action, and a slide deck. The segment meter is one bar per segment: filled Ember bars pulse for saved segments, dim hairline bars mark what remains. Motion stops under `prefers-reduced-motion`.

## Do's and Don'ts

### Do:
- **Do** keep Ember (#ff6a1a) to actions, live capture data, sequence numerals, and toggles (The Ember Means Action Rule).
- **Do** use hairline ledgers (1px, 16% Bone) to structure feature lists instead of boxed cards.
- **Do** give each headline exactly one italic Ember Light accent word or phrase.
- **Do** keep text at Bone Faint (#8a8072) or brighter on Ink.
- **Do** theme browser surfaces: Bone selection with Ink text, ink scrollbars, Ember Light focus outlines.

### Don't:
- **Don't** add glows or colored shadows to buttons, logos, dots, or avatars (The No Halo Rule).
- **Don't** use gradient text; the accent word is a solid color.
- **Don't** put kickers, eyebrows, or section numbers above headings (The No Kicker Rule).
- **Don't** add pulsing or looping decoration; the booth meter is the one authored motion.
- **Don't** style the booth as a literal screenshot of the popup, whose real palette differs.

---

# Extension UI world: The gabrielmaia.dev Object

Applies to `src/popup/popup.html` + `popup.css` + `popup.js`, `src/popup/terms.html` + `terms.css`, `src/options/options.html` + `options.css`, the shared `src/ui/brand.css`, the toolbar icon (`icons/icon16|32|48|128.png`) and the mark `brand/gm-mark.svg`. Tokens: the `gm-*` colors and `ext-*` entries in the frontmatter; `src/ui/brand.css` is their CSS source (`--gm-*` custom properties). Brand source: the Gabriel Maia identity kit (`~/Code/identidades visuais/gabrielmaia-identidade`, README "Regras fixas"). Nothing from the marketing world (ember, teal, Fraunces, Figtree, JetBrains Mono, rounded corners, shadows) enters these files.

## Overview

**Creative North Star: "The gabrielmaia.dev Object"**

The extension's pages are objects of Gabriel Maia's personal identity, not a generic extension: a black, grained sheet where off-white type does the work and red appears only where something is being captured. Black ground with the kit's fine monochrome grain, hairline halo rules dividing the sheet into strips, square corners everywhere, Inter Tight uppercase for names and controls, IBM Plex Mono for every measurement. It refuses the rounded, purple, card-stack extension template.

Density is operational: a 420px popup read top to bottom (wordmark and settings, one mono status line, the save-to row, one full-width solid control, hairline-separated video rows), and settings and terms pages that keep the same strips and controls at a slightly larger size. The one authored moment is the capture meter: the brand's red waveform bars filling over halo bars while a video downloads. UI copy is pt-BR.

**Key Characteristics:**
- Black (#000) grained ground; grafite strips and frames; halo hairlines; off-white type; the kit's neutrals cover essentially every pixel.
- Sangue red is a capture signal, never text and never a fill behind text.
- Square corners (0px) on every control, field, frame and meter.
- Inter Tight 500 uppercase for headings and controls; titles that come from the page keep their own case.
- IBM Plex Mono for status, metadata, progress, paths and the footer, with "/" separating measurements.
- Exactly one solid off-white control per screen; everything else is outlined.
- The GM secondary sigil (off-white) is the mark in headers, the empty state and the toolbar icon.

## Colors

The identity kit's monochrome palette, with one blood red held back for capture.

### Primary
- **Sangue** (gm-sangue): The capture signal. Only three places: the filled bars of the capture meter while a download runs, the 6px square that leads an error line, and the 5px square after a live-stream badge (the kit hero's ONLINE mark). Decorative on black: the kit rules it out as text.

### Neutral
- **Preto** (gm-preto): The page ground (under the grain), field backgrounds, the duration chip on thumbnails, text on the solid off-white control.
- **Grafite** (gm-grafite): Raised surfaces: thumbnail frames and placeholders, inline code, select option lists. Row hover is grafite at 85% opacity over the grain.
- **Halo** (gm-halo): Every hairline (header and section rules, row separators, footer rule), the unfilled waveform bars, secondary-button and field borders, the "/" separators in metadata, disabled control borders, the scrollbar thumb.
- **Cinza** (gm-cinza): Rules, icons and borders only: checkbox stroke, field hover border, link underlines, disabled labels. Never small text: on the grained ground it falls to about 4.3:1.
- **Cinza Claro** (gm-cinza-claro): The small-text grey. Metadata, status sublines, hints, section labels, terms prose, footer credit, secondary-button labels, placeholders. Added for legibility because the kit's cinza fails 4.5:1 on the grain at 11–13px; it is the darkest neutral allowed for text.
- **Off-white** (gm-off-white): Primary text, headings, video titles, the one solid control, outlined-button labels and borders, focus rings, the completed meter, selection background, the mark.

### Named Rules
**The Blood Is Capture Rule.** Sangue marks something being captured or failing to be: meter fill, error square, live square. It is never text, never a button, never a background behind words, and never decoration.

**The Small Text Is Cinza Claro Rule.** Text smaller than 14px on the grained black is off-white or cinza claro. Cinza (#777) draws lines, not letters.

## Typography

**Display Font:** Inter Tight (with Helvetica Neue, Arial, sans-serif), variable 100–900, bundled in `fonts/InterTight.ttf`
**Body Font:** Inter Tight (same file)
**Label/Mono Font:** IBM Plex Mono 400/500 (with ui-monospace, Menlo), bundled in `fonts/IBMPlexMono-*.ttf`

**Character:** A tight grotesque set in uppercase for names and actions against a typewriter mono for everything measured, the kit's display/metadata pairing at interface scale. Fonts load from the extension with `font-display: block`; no remote font requests.

### Hierarchy
- **Page title** (500, 20px, 1, -0.01em, uppercase): The settings page heading, CONFIGURAÇÕES.
- **Headline** (500, 17px, 1.15, -0.01em, uppercase): The terms heading and the empty-state line.
- **Wordmark** (500, 15px, 1, 0.01em, uppercase): VIDEO DOWNLOADER beside the sigil in the popup header.
- **Title** (500, 14px, 1.25): Video titles in the popup, in the page's own case, one line with ellipsis. Settings section headings use the same size in uppercase.
- **Body** (400, 13px, 1.45–1.55): The popup's base size and settings hints and checkbox labels.
- **Body small** (400, 12.5px, 1.5–1.55): Terms prose, the empty-state hint (30ch), the terms subline, in cinza claro.
- **Control** (500, 11.5px, 0.06em, uppercase): Button labels; 12px on full-width bars, 11px on small buttons and text links.
- **Label** (500, 11–12px, 0.06em, uppercase): Section titles (SLIDES, PLAYERS INCORPORADOS), SELECIONAR TODOS, terms subheads, settings field labels (12px).
- **Mono** (400, 11px, 1.4, 0.02–0.03em, tabular numerals): Status line, metadata row (uppercase), progress readout, save-to path, footer, OS labels.
- **Mono field** (400, 12–13px): Text inputs, selects, inline and block code, the settings save status.

### Named Rules
**The Page Keeps Its Case Rule.** Controls, headings, labels and the wordmark are uppercase. Titles that come from the page (video and slide names) stay in mixed case: they are scanned, truncated at one line, and uppercase would cost scanability in an operate surface.

**The Slash Ledger Rule.** Measurements read as one uppercase mono line separated by a halo "/": M3U8 / STREAM / 1080P / 42 MB. No pills, no badges with fills; only the encrypted marker brightens to off-white and the live marker gains a red square.

**The Eleven Pixel Floor Rule.** Functional text is 11px or larger. Nothing a user must read goes smaller.

## Layout

The popup is a fixed 420px column (max height 580px, scrolling) built from full-width strips separated by halo hairlines, with an 18px horizontal gutter. A sticky header holds the wordmark row (sigil + VIDEO DOWNLOADER left, settings icon right), the mono status line and the save-to row. Below it, the batch bar (SELECIONAR TODOS, then one full-width 36px solid bar), then the rows. Each row is a 112×63 (16:9) frame with a mono duration chip in its corner, the title and metadata beside it at a 12px gap, then a control row (quality select, BAIXAR, COPIAR LINK) and the capture meter beneath; when batch selection is available a square checkbox sits to the left and controls indent 26px to align with the frame. The footer closes every page.

The terms screen uses the same 420px width with an 18px gutter; the settings page is a single column with a 460px measure and a 28px page gutter, sections separated by halo rules at 20px vertical padding.

The footer is constant across popup and settings: GABRIELMAIA.DEV (off-white, uppercase mono, 0.08em) at left and the version at right, then the credit line "Baseado no Video Downloader de Rich Crane" with the project linked. The terms screen footer carries the original copyright and the version.

## Elevation & Depth

Flat. There are no shadows anywhere in this world. Depth comes from tone (preto ground, grafite frames) and halo hairlines; the only texture is the kit's fine monochrome grain, fixed on the body and repeated under the sticky header so scrolled rows pass beneath a matching surface.

### Named Rules
**The Grain Is The Only Atmosphere Rule.** No shadows, glows, gradients or blur. If a surface needs separation, give it a halo rule or a grafite fill.

## Shapes

Square. Every control, field, checkbox, thumbnail, code block, meter and banner has 0px corners and a 1px border. Marks are small solid squares (5–6px red, 8px check). The capture meter is a repeating 60×14 waveform mask of 2px bars of varying height. The only organic shape is the GM sigil.

## Components

### Buttons
Outlined, uppercase, square; the solid control is rationed.
- **Shape:** Square (0px), 1px border, 30px tall, 14px side padding.
- **Default (outlined):** Off-white border and label on transparent. Hover fills off-white with a preto label; active nudges down 1px. Used for BAIXAR on rows, PROCURAR DE NOVO, retries.
- **Primary (solid):** Off-white fill, preto label: the one solid control per screen (BAIXAR TODOS / BAIXAR SELECIONADOS in the popup, CONCORDO E CONTINUAR on terms, SALVAR in settings). Hover inverts to outlined.
- **Secondary:** Halo border, cinza claro label; hover brightens border and label to off-white. COPIAR LINK, PAUSAR, CANCELAR, RECUSAR, VERIFICAR AGORA.
- **Small:** 26px tall, 10px padding, 11px label, for in-row and in-progress actions.
- **Text link:** Uppercase 11px off-white with a halo underline that turns off-white on hover (ALTERAR).
- **Icon button:** 28px square, cinza claro icon, transparent border that becomes halo on hover. Icons are 1.5px square-capped line drawings.
- **Disabled:** Halo border, cinza label, no fill.
- **Focus:** 1px off-white outline at 2px offset, everywhere.

### Inputs / Fields
- **Style:** Preto fill, 1px halo border, square, 30px (36px on settings), IBM Plex Mono 12–13px off-white; placeholder in cinza claro.
- **Hover / Focus:** Border to cinza on hover, off-white on focus; no glow.
- **Select:** Same box with a drawn off-white chevron; options on grafite.
- **Checkbox:** 14px square, cinza stroke; checked or indeterminate fills off-white with a preto check (or bar). Hover brightens the stroke to off-white.

### Video row
- Hairline-separated, no card. Grafite frame with halo border holds the poster (`object-fit: cover`) or a file-type glyph drawn as a page outline with the extension in mono; duration in a preto mono chip at the bottom right.
- Title in Title type, page case; metadata in the Slash Ledger.
- Hover lays grafite at 85% over the row.

### Capture meter (signature)
The identity's red waveform as the download meter. A 14px strip masked into a repeating waveform of thin bars: unfilled bars are halo; progress fills them with sangue from the left (width eases over 320ms). On completion the whole meter turns off-white. On error the fill clears (bars stay empty), and the readout below turns off-white, led by a 6px sangue square. The readout is mono 11px cinza claro with tabular numerals, separated by middle dots ("Segmento 31/50 · 62% · 1,2 MB/s · faltam 8s"); PAUSAR and CANCELAR sit right-aligned beneath it.

### Header and mark
The off-white GM secondary sigil (`brand/gm-mark.svg`) at 10×23 in the popup, 14×32 on terms, 12×28 on settings and 24×55 in the empty state, always beside or above uppercase Inter Tight. The toolbar icon is the same sigil, off-white on black.

### Empty state
Centered sigil, an uppercase headline (NENHUM VÍDEO NESTA PÁGINA), a 30ch cinza claro hint and one outlined button.

## Do's and Don'ts

### Do:
- **Do** take every color from the gm-* tokens via `src/ui/brand.css` custom properties.
- **Do** keep sangue (#b11d16) to the capture meter fill, error squares and live squares (The Blood Is Capture Rule).
- **Do** use cinza claro (#a3a29c) or off-white for all small text; keep cinza (#777777) for rules, icons and borders.
- **Do** keep one solid off-white control per screen and outline everything else.
- **Do** set controls, headings and labels in uppercase Inter Tight; leave page-sourced titles in their own case.
- **Do** put measurements in IBM Plex Mono, uppercase in the metadata row, separated by a halo "/".
- **Do** keep corners at 0px and structure with 1px halo hairlines.
- **Do** keep functional text at 11px or larger and UI copy in pt-BR.
- **Do** end each page with the footer: GABRIELMAIA.DEV, version, and "Baseado no Video Downloader de Rich Crane".

### Don't:
- **Don't** set any text, button or fill behind text in sangue.
- **Don't** use cinza (#777777) for text smaller than 14px on the grained ground.
- **Don't** round corners, add shadows or glows, or use gradients.
- **Don't** bring marketing-world tokens (ember, signal teal, ink, bone, Fraunces, Figtree, JetBrains Mono) into extension files, or extension tokens into `docs/`.
- **Don't** load fonts or icons from the network; they ship with the extension.
- **Don't** turn metadata into filled pills or badges.

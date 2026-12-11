# echo-timemap -- Style Guide & Cheatsheet

Use this to replicate the project's visual language across all UI work.

The visual language is defined in `frontend/src/features/timemap/timemap.css`: every rule is scoped under the `.tm` root, and colors are CSS variables set for the light theme and overridden under `.tm[data-theme="dark"]`. Components use class names from that file, not inline styles. There is no UI framework. The map's own colors (land, coast, path) are in `SKIN` in `flatMap.js`, and heritage-layer colors in `LAYERS` in `records.ts`. Theme choice persists in `localStorage` key `tm-theme`; light is the default.

---

## Color Palette

### Primary
| Token       | Hex       | Use                              |
|-------------|-----------|----------------------------------|
| primary.50  | `#{{HEX}}` | Light backgrounds, hover states  |
| primary.100 | `#{{HEX}}` | Subtle highlights                |
| primary.200 | `#{{HEX}}` | Borders, dividers                |
| primary.300 | `#{{HEX}}` | Secondary buttons                |
| primary.400 | `#{{HEX}}` | Links, active states             |
| primary.500 | `#{{HEX}}` | **Primary buttons, key actions** |
| primary.600 | `#{{HEX}}` | Dark accents, active nav         |
| primary.700 | `#{{HEX}}` | Dark accents                     |
| primary.800 | `#{{HEX}}` | Very dark accents                |
| primary.900 | `#{{HEX}}` | Near-black                       |

### Accent
| Token       | Hex       | Use                              |
|-------------|-----------|----------------------------------|
| accent.50   | `#{{HEX}}` | Light highlight background       |
| accent.300  | `#{{HEX}}` | Badges, tags                     |
| accent.500  | `#{{HEX}}` | **Accent actions, highlights**   |
| accent.700  | `#{{HEX}}` | Dark accent text                 |

<!--
  Add more color groups as needed:
  - Brand-specific (e.g., EU blue/yellow, client brand)
  - Semantic (success green, error red, warning amber)
  - Grays (page bg, card borders, muted text, headings)
-->

### Theme variables (`timemap.css`)

Dark is the default theme. The header toggle switches to light, and that choice is remembered in the browser (`theme.ts`).

Immersive ECHO palette. Brand colors: charcoal `#202124`, cream `#F7F3E0`, lilac `#DA80FF`, purple `#8843A3`.

| Variable | Light | Dark | Use |
|----------|-------|------|-----|
| `--ivory` | `#FBF9F2` | `#1E1F22` | Page background, quiet surfaces |
| `--paper` | `#FFFFFF` | `#26272B` | Surfaces: header, side menu, panel, cards |
| `--ink` | `#202124` | `#F7F3E0` | Text, primary buttons, path |
| `--body` | `#3A4352` | cream at 86% | Running text |
| `--muted` | `#5C6676` | cream at 66% | Small labels |
| `--brand` | `#8843A3` | `#DA80FF` | Label accent, chevrons, focus ring |
| `--hi` | `#EAD7F7` | `#4B2F60` | Highlight: current stop, focus ring of fields |
| `--band` | `#F6F7FA` | `#2C2D32` | Alternate band of the side menu, header data band |
| `--tint` | `#F7EFFC` | `#33263D` | Journey section, "Did you know?" cards |
| `--line`, `--line-2` | `#E7E2D9`, `#D5DAE2` | cream at 11%, 24% | Dividers (decorative) |
| `--field` | `#8A8F98` | cream at 45% | Borders of inputs and controls (3:1 or more) |
| `--sea-1`, `--sea-2`, `--sea-dot` | `#FCFAFE`, `#F7F4FB`, `#E9E1F2` | `#1B1C1F`, `#161719`, lilac at 14% | The dotted sea behind the map; the dot layer is fixed to the window (`background-attachment: fixed`), so panels opening beside the map do not move it |

Map (`SKIN` in `flatMap.js`): land `#FFFEFA` / `#35363D`, land shadow `#E7DEF1` / `#0F1012`, coast `#A796BD` / `#7D6C97`.

### Grays
| Usage                | Token        |
|----------------------|--------------|
| Page background      | `gray.50`    |
| Card borders         | `gray.200`   |
| Muted text           | `gray.400`   |
| Secondary text       | `gray.500`   |
| Body text            | `gray.600`   |
| Headings             | `gray.700`   |

---

## Typography

| Use | Font | Variable |
|-----|------|----------|
| Titles, buttons, chips, small uppercase labels, side-menu rows, inputs | Montserrat 500 to 800 | `--title` |
| Body text, paragraphs | Roboto 400, 500, 700 | `--sans` |

In CSS they are the variables `--title` and `--sans`. The fonts are the ones echoimmersive.eu uses, self-hosted via Fontsource; never load fonts from a third-party CDN.

| Element              | Size    | Weight     | Color       |
|----------------------|---------|------------|-------------|
| Page heading (h1)    | `2xl`   | `bold`     | gray.700    |
| Section heading (h2) | `lg`    | `bold`     | gray.700    |
| Card heading (h3)    | `md`    | `semibold` | gray.700    |
| Body text            | `sm`    | `normal`   | gray.600    |
| Muted / helper text  | `xs`    | `normal`   | gray.500    |

<!--
  Adjust sizes and weights to match your UI framework's scale.
  These examples use Chakra UI sizing tokens. Adapt for Tailwind, MUI, etc.
-->

---

## Spacing & Layout

| Concept              | Value   | Notes                          |
|----------------------|---------|--------------------------------|
| Page padding         | `24px`  | inline styles `padding: 24`      |
| Card padding         | `20px`  | inline styles `padding: 20`      |
| Gap between cards    | `16px`  | inline styles `gap: 16`    |
| Gap between sections | `24px`  | inline styles `gap: 24`    |
| Border radius (cards)| `lg`    | ~8px                           |

<!--
  Add layout constants relevant to your project:
  - Sidebar width (expanded/collapsed)
  - Top nav height
  - Max content width
  - Border radius for pills/tags
-->

| Layout constant      | Value   | Notes                          |
|----------------------|---------|--------------------------------|
| Filters panel width  | `222px` | Fixed (see Reflow TODO)        |
| Detail panel width   | `312px` | Fixed (see Reflow TODO)        |
| Timeline target      | `46px` tall | Click anywhere on the track; moves the nearer handle |
| Timeline start handle | `24px` | A bar, so it reads apart from the round sweep handle |
| Journey bar (details panel) | `← Previous`, `Play`, `Next →`, `×` | `.btn`; `×` is `.btn.quit`: pushed to the right end, at least 36 px wide, `aria-label="End journey"`; no stop dots |
| Era button, only this era | filled `--ink`, text `--paper` | Second press, and every era in a span made with Shift/Cmd/Ctrl; first press uses `--hi` |
| Minimum target size  | `24px`  | WCAG 2.5.8                     |

---

## Component Patterns

<!--
  Document the reusable component patterns for your project.
  Use actual code snippets from your UI framework.

  Examples for Chakra UI:

  ### Cards
  ```jsx
  <Box bg="white" p="5" borderRadius="lg" shadow="sm" border="1px solid" borderColor="gray.200">
    <Heading size="md" mb="3">Title</Heading>
    <Text color="gray.500" fontSize="sm">Content</Text>
  </Box>
  ```

  ### Primary Button
  ```jsx
  <Button colorPalette="blue" size="lg">Action</Button>
  ```

  ### Form Field
  ```jsx
  <Box>
    <Text fontSize="sm" fontWeight="medium" mb="1">Label</Text>
    <Input size="lg" placeholder="..." />
  </Box>
  ```
-->

---

## Page Backgrounds

| Context              | Background  |
|----------------------|-------------|
| Auth pages           | `gray.50`   |
| Main content area    | `gray.50`   |
| Cards / panels       | `white`     |

<!--
  Add context-specific backgrounds:
  - Sidebar, top nav, footer
  - Hero sections, gradients
  - Dark mode variants
-->

---

## Borders & Shadows

| Element              | Border                         | Shadow   |
|----------------------|--------------------------------|----------|
| Cards                | `1px solid gray.200`           | `sm`     |
| Modals               | none                           | `2xl`    |
| Top nav              | bottom `1px solid gray.200`    | none     |

---

## Responsive Breakpoints

| Breakpoint | Width    | What changes                                   |
|------------|----------|------------------------------------------------|
| base       | 0px+     | Single column, compact nav                     |
| md         | 768px+   | Wider cards, more info visible                 |
| lg         | 1024px+  | Full layout, sidebar visible                   |

---

## Accessibility Checklist

- Skip-to-content link
- Semantic landmarks: `<aside>`, `<header>`, `<main>`, `<footer>`
- All interactive elements keyboard-accessible
- Color contrast: minimum 4.5:1 ratio
- `aria-label` on icon-only buttons
- Focus visible on all interactive elements

<!--
  Add project-specific accessibility requirements:
  - Language attribute updates (for i18n)
  - Screen reader testing approach
  - WCAG compliance level target
-->

- Target: WCAG 2.2 AA (public Creative Europe deliverable D5.6)
- The map has a screen-reader and keyboard-reachable data table as its text alternative (`SitesTable.tsx`); every new data source must appear in it
- Map pointer controls: drag moves, wheel zooms. The map is flat and never turns. A click on a marker selects it on release; a drag that starts on a marker moves the map instead.
- Map keys: arrows move, +/- zoom (only while the map has focus)
- Wherever the controls are described (the map hint, the help dialog, the map's `aria-label`, the tutorial, this list) they must say the same thing; change them together
- Not yet met: the pointer controls have no on-screen single-pointer equivalent (WCAG 2.5.7); see TODO and the audit addendum
- Toggle state never relies on color alone (filled vs hollow markers, `aria-pressed`)
- The splash screen (`TimeMapPage.tsx`) is always dark (`#161719`, also the page background in `index.html`), announces loading with `role="status"`, and has no hold or fade under `prefers-reduced-motion`; its timings are the constants at the top of `TimeMapPage.tsx`; the texts come in once the fonts and logo are loaded, the map code is fetched after that on the first view, and on leaving the texts go before the dark dissolves; the welcome card waits until the splash is gone (`revealed` on `TimeMap`). The error screen uses `role="alert"` and the visitor's theme
- The map comes first: the page opens on continental Europe with the side menu closed. After 2 seconds the welcome card (`.welcome`) appears centered over a lightly dimmed page; it is modal and closes with Escape. "I’ll explore myself" opens the side menu and the timeline and explains both with two tips (`EXPLORE_TIPS`)
- Curated stories (2026-12-11) have their own section on the journey search card, below the theme chips: a small uppercase heading (`.kicker`, "Curated stories", an `h3` that labels the section) and one full-width card per story (`.storycard`: title in Montserrat 700 in the text color, "8 stops, chosen by hand" in the body color, on `--tint` with a `--tint-line` border, ink border on hover). Themes are chips, stories are cards, so the two never look alike. At a story stop the note (`.storynote`, 14 px, text color, 3 px `--hi-line` rule on the left) comes before the description, in place of the "Matched:" line
- Modal dialogs (journey search, tutorial, help) keep Tab inside with `trapTab` from `focusTrap.ts`, close with Escape, and send focus somewhere sensible when they close
- On/off choices are a native checkbox with `role="switch"`, drawn as a 40 x 24 px switch (`.tutor` in `timemap.css`), with its label clickable; forced-colors mode falls back to the plain checkbox
- Buttons and links are at least 24 px high; a photo slideshow that advances by itself has a pause button and stays still under `prefers-reduced-motion`
- Audit reference: [wcag-audit-5d-timemap.md](research/wcag-audit-5d-timemap.md)

---

## Planned redesign (Phase 5)

Built on 2026-11-24 as the live page, including the flat map and flat markers; the sections above describe it. What follows is the agreed specification, kept for reference. Agreed in the mock-up of 2026-11-23; full description in [guided-discovery-analysis.md](research/guided-discovery-analysis.md) section 9.

**Typography** (the fonts echoimmersive.eu uses; self-host through Fontsource):

| Use | Font |
|-----|------|
| Titles, buttons, chips, small uppercase labels, side-menu rows, inputs | Montserrat 500 to 800 |
| Body text, paragraphs | Roboto 400 to 700 |

**Brand colors** (Immersive ECHO): charcoal `#202124`, cream `#F7F3E0`, lilac `#DA80FF`, purple `#8843A3`.

| Token | Light | Dark |
|-------|-------|------|
| Surface | `#FFFFFF` | `#26272B` |
| Page background | `#FBF9F2` | `#1E1F22` |
| Text | `#202124` | `#F7F3E0` |
| Label accent | `#8843A3` | `#DA80FF` |
| Highlight | `#EAD7F7` | `#4B2F60` |
| Alternate band | `#F6F7FA` | `#2C2D32` |
| Tinted band (journey, notes) | `#F7EFFC` | `#33263D` |
| Sea | `#FCFAFE` to `#F7F4FB`, dots `#E9E1F2` | `#1B1C1F` to `#161719` |
| Land | `#FFFEFA` | `#35363D` |
| Land shadow | `#E7DEF1` | `#0F1012` |
| Borders and coast | `#A796BD` | `#7D6C97` |

**Heritage-layer tints** (`LAYERS` in `records.ts`: the tint colors the swatches, chips and facts; layer names are always written in the text color, never in the tint. Markers use the same hue with saturation +0.3 and lightness -0.17; military and other stay neutral gray):

| Layer | Tint | Layer | Tint |
|-------|------|-------|------|
| architecture | `#F4C3AE` | music | `#B56A92` |
| art | `#EBB5E4` | politics/government | `#F2A9A6` |
| commerce | `#F4E3A8` | religion | `#C6BEF0` |
| food/agriculture | `#E0CBAA` | technology | `#D6E5A0` |
| language | `#AFC8F2` | urban | `#A3E0E4` |
| military | `#CCD2DB` | natural | `#B4E3B0` |

Music is the one layer that is not a pale tint; with twelve layers it is the only way to keep it apart from art and politics.

**Markers** (flat dots with a white rim, constant size on screen): 18 px; 13 px and faded (10% opacity, 5% during a journey, 50% on hover) when the record has not begun at the chosen year (never for a source with no dated record, such as the ECHO Consortium); ring when the period is not standardized; 27 px for journey stops; 32 px when selected.

**Focus state** for side-menu fields: border in the label accent with a 3 px highlight ring, in place of the browser outline.

---

## Quick Reference: Framework Usage

<!--
  If you use multiple styling approaches, document the division of labor.
  Example for Chakra + Tailwind:

  | Use Chakra for...              | Use Tailwind for...          |
  |--------------------------------|------------------------------|
  | Buttons, Inputs, Modals        | Page-level flex/grid layout  |
  | Cards (Box with props)         | Responsive hiding            |
  | Typography (Heading, Text)     | Quick spacing utilities      |
  | Theme tokens (colors, fonts)   | One-off utility classes       |

  Rule of thumb: If it's a **component**, use Chakra. If it's **layout glue**, either works.
-->

New UI reads colors from the active theme object (`T`) rather than hard-coded hex values, so dark and light stay in step.

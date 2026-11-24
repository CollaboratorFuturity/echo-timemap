# echo-timemap -- Style Guide & Cheatsheet

Use this to replicate the project's visual language across all UI work.

The visual language is defined by the `THEMES` object (`dark`, `light`) at the top of `frontend/src/features/timemap/TimeMap.jsx`. Styling is inline React `style` props plus one scoped `<style>` block in the component; there is no UI framework. Theme choice persists in `localStorage` key `tm-theme`.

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

### Theme tokens (current, from `THEMES`)

Immersive ECHO palette since 2026-11-24. Brand colors: charcoal `#202124`, cream `#F7F3E0`, lilac `#DA80FF`, purple `#8843A3`. Light is the default theme; the visitor's choice is stored under `tm-theme`.

| Token | Light | Dark | Use |
|-------|-------|------|-----|
| bg | `#FBF9F2` | `#1E1F22` | Page background |
| header, footer, panel, panelSolid | `#FFFFFF` | `#26272B` | Surfaces |
| popover, tooltip | `#FFFFFF` | `#2C2D32` | Dialogs, tooltips |
| text | `#202124` | `#F7F3E0` | Primary text |
| body | `#33353A` | `#DDD9C8` | Body text |
| muted | `#5A5C63` | `#A9A69A` | Sub-labels (5.9:1 or more on every surface) |
| accent | `#8843A3` | `#DA80FF` | Focus ring, links, active states, journey path |
| accentBg | `#F7EFFC` | `#33263D` | Tinted band (journey strip) |
| highlight | `#EAD7F7` | `#4B2F60` | Focus ring of side-menu fields |
| chipBg, barBg | `#F6F7FA` | `#2C2D32` | Chips, photo placeholder |
| danger | `#b01c28` | `#F2787F` | Errors |

3D scene (`THEMES.*.scene`): sea `#EFE9F7` / `#1B1C1F`, land `#FFFEFA` / `#35363D`, coast `#A796BD` / `#7D6C97`, sweep plane in the accent color.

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

| Use | Font | Constant |
|-----|------|----------|
| Titles, buttons, chips, small uppercase labels, side-menu rows, inputs | Montserrat 500 to 700 | `FONT_UI` |
| Body text, paragraphs | Roboto 400, 500, 700 | `FONT_BODY` |

Both constants are in `frontend/src/features/timemap/panelTheme.ts`. The fonts are the ones echoimmersive.eu uses, self-hosted via Fontsource; never load fonts from a third-party CDN.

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
| Timeline target      | `46px` tall | Click anywhere on the track |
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
- The 3D scene has a screen-reader and keyboard-reachable data table as its text alternative; every new data source must appear in it
- Canvas pointer controls: left-drag pans, right-drag rotates (Alt-drag or Ctrl-drag for trackpads), wheel zooms. Elevation is locked at 45°. A click on a marker selects it on release; a drag that starts on a marker pans instead.
- Canvas keys: arrows pan, Shift+Left/Right rotates, +/- zoom (only while the canvas has focus)
- Wherever the controls are described (header hint, help dialog, canvas `aria-label`, this list) all four must say the same thing; change them together
- Not yet met: the pointer controls have no on-screen single-pointer equivalent (WCAG 2.5.7); see TODO and the audit addendum
- Toggle state never relies on color alone (filled vs hollow markers, `aria-pressed`)
- Loading and error screens (`TimeMapPage.tsx`) use `role="status"` and `role="alert"` and the same dark/light background as the map
- Modal dialogs (welcome card, tutorial, help) keep Tab inside with `trapTab` from `focusTrap.ts`, close with Escape, and send focus somewhere sensible when they close
- Text buttons are at least 24 px high; layer-colored text on light panels goes through `darkenForLight`
- Audit reference: [wcag-audit-5d-timemap.md](research/wcag-audit-5d-timemap.md)

---

## Planned redesign (Phase 5)

Fonts, colors and the layout (header bands, folding side menu, country dropdown, folded timeline, tutorial) are built (2026-11-24); the flat map and flat markers are not, because journeys were built on the 45° map. Agreed in the mock-up of 2026-11-23; full description in [guided-discovery-analysis.md](research/guided-discovery-analysis.md) section 9. The sections above describe the live map.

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

**Heritage-layer tints** (built: `LC_TINT` is the layer text color on dark panels, `LC` the marker colors derived from it; on light panels text uses the marker color darkened. Markers use the same hue with saturation +0.3 and lightness -0.17; military and other stay neutral gray; music text on dark is `#D48CB3` for contrast):

| Layer | Tint | Layer | Tint |
|-------|------|-------|------|
| architecture | `#F4C3AE` | music | `#B56A92` |
| art | `#EBB5E4` | politics/government | `#F2A9A6` |
| commerce | `#F4E3A8` | religion | `#C6BEF0` |
| food/agriculture | `#E0CBAA` | technology | `#D6E5A0` |
| language | `#AFC8F2` | urban | `#A3E0E4` |
| military | `#CCD2DB` | natural | `#B4E3B0` |

Music is the one layer that is not a pale tint; with twelve layers it is the only way to keep it apart from art and politics.

**Markers** (flat dots with a white rim, constant size on screen): 18 px; 13 px and faded when the record has not begun at the chosen year; ring when the period is not standardized; 27 px for journey stops; 32 px when selected.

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

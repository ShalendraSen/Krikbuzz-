# Krikbuzz — Stadium Editorial Design System

## 1. Visual Direction
**Stadium Editorial** blends broadcast match centres, modern cricket journalism, and compact analytics ledgers. It prioritizes high readability, clear score hierarchy, hairline borders, and restrained accent usage over generic SaaS dashboards, gradients, or glassmorphism.

## 2. Central Colour Tokens (`web/src/index.css` & `tailwind.config.ts`)
| Token | CSS Variable | Hex | Usage |
| --- | --- | --- | --- |
| Main background | `--color-bg` | `#101C2C` | Global page background, sticky header |
| Primary surface | `--color-surface` | `#19283A` | Match panels, tables, chat, modal surfaces |
| Elevated surface | `--color-elevated` | `#223247` | Table headers, hover states, over digests |
| Primary text | `--color-text` | `#F3F0E8` | Scores, headings, commentary prose |
| Secondary text | `--color-text-muted` | `#A5B0BD` | Labels, metadata, overs, timestamps |
| Primary cricket green | `--color-green` | `#267653` | Primary buttons, active tab underlines, Team A bars |
| Positive / winning | `--color-green-soft` | `#91B7A0` | Results, positive NRR, wicket totals, winning deltas |
| Live / attention | `--color-live` | `#E5B95C` | Live status indicator, chase targets, open prediction window, focus rings |
| Border | `--color-border` | `#304052` | Hairline rules, horizontal dividers, table grids |
| Danger / wicket | `--color-danger` | `#D66B6B` | Wicket alerts, error messages, negative NRR |
| Secondary blue | `--color-blue` | `#739BCB` | Team B comparison series, pace split, rain probability |

Note on `LiveTab.tsx`: The `4`, `6`, and `W` delivery chips retain the Tailwind classes `bg-emerald-600`, `bg-purple-600`, and `bg-red-600` to keep compatibility with the existing regression check in `tests/step5-ui.test.ts`.

## 3. Typography & Numerals
- **Font family**: Self-hosted `Inter` (`@fontsource/inter` weights 400, 500, 600, 700, 800) with system sans fallback.
- **Tabular numerals**: `.tabular-nums` (`font-variant-numeric: tabular-nums`) applied to all scores, overs, run rates, points tables, leaderboards, and chart axes so live updates never cause horizontal layout jitter.
- **Hierarchy**:
  - Oversized match scores: `20px–30px`, bold (`700`), tight tracking.
  - Editorial section rules: `11px–12px`, uppercase, `0.12em–0.14em` tracking with hairline rule (`.section-rule`).
  - Commentary prose: `14px`, relaxed line height (`1.625`) in warm ivory (`#F3F0E8`).
  - Supporting labels & metadata: `10px–11px` muted (`#A5B0BD`).

## 4. Layout & Navigation Patterns
- **Asymmetric hierarchy**: The featured live match leads the homepage with a left amber accent (`#E5B95C`), while secondary live matches, competition ledgers, results, and upcoming fixtures use distinct compact layouts instead of identical cards.
- **Editorial underline tabs**: Match sections (`Live`, `Scorecard`, `Analytics`, `Match Info`, `Predict`, `Chat`, `Ask`) and competition sub-tabs use subtle bottom borders (`border-[#267653]`) with horizontal scroll on narrow mobile screens.
- **Responsive navigation**: Desktop/tablet (`≥ 640px`) displays inline top navigation inside the sticky header; mobile (`< 640px`) displays a solid, edge-to-edge bottom navigation bar.
- **Reduced motion & accessibility**: Respects `prefers-reduced-motion`, uses high-contrast amber `:focus-visible` outlines, keyboard-navigable `role="tablist"` tabs (`ArrowLeft`/`ArrowRight`), and `aria-live="polite"` announcements for wickets, boundaries, and overs.

## 5. Data Visualization Conventions
- Every chart includes a clear title, legend, axis labels/bounds, and SVG `<title>` tooltips for hover inspection.
- Consistent two-team comparison pairing: `#267653` (primary green) vs `#739BCB` (secondary blue).
- Wicket highlights use `#D66B6B`; sixes on the Wagon Wheel use `#E5B95C` and fours use `#91B7A0`.
- All visualizations render strictly from real stored ball records (`overSummaries`, `winProbabilityHistory`, `shotHistory`).

## 6. PWA & Offline Coherence
- `web/index.html` and `web/public/manifest.webmanifest` both use `#101C2C` for theme/background colour.
- Cached offline banner uses the amber editorial accent (`#E5B95C`) with timestamp and last known score in the sticky header and Scorecard tab.

# Design tokens from miiclub.org

Measured from computed styles on `/` and `/uic` on 2026-12-28, at a viewport about 1211px wide.
Section themes on `/about`, `/placement` and `/prospective-members` were listed but not measured.
The site is built on Squarespace, so sizes are fluid and will differ at other widths.

## Color

| Token | Value | Where the site uses it |
| --- | --- | --- |
| `black` | `#000000` | Hero, header and footer sections; text on light sections |
| `white` | `#ffffff` | Content sections; text and outlines on dark sections |
| `stone` | `#e0e0db` | Alternate light section (`--lightAccent-hsl`) |
| `charcoal` | `#2a2829` | Alternate dark section (`--darkAccent-hsl`) |
| `red` | `#d7191c` | Only the chart line for a changed portfolio (a stock added, or a challenge entry), at the owner’s request |

`--accent-hsl` is black. No navy was found in any theme color or measured section.
The blue and purple in the UIC logo belong to that image and are not site colors.

## Typography

| Role | Family | Size / line height | Weight |
| --- | --- | --- | --- |
| Section heading (h2) | garamond-premier-pro-display | 37.7px / 45.8px | 400 |
| Subheading (h3) | garamond-premier-pro-display | 27.8px / 35.0px | 400 |
| Small heading (h2) | garamond-premier-pro-display | 20.5px / 24.9px | 400 |
| Lead paragraph | garamond-premier-pro-display | 22.9px / 32.1px | 400 |
| Body | garamond-premier-pro-display | 16.2px / 22.7px (1.4) | 400 |
| Navigation | aktiv-grotesk | 16.2px / 22.7px | 500 |
| Button | aktiv-grotesk | 16.2px, letter spacing 0.02em | 500 |

Headings are regular weight and sentence or title case, never bold or uppercase.

Both typefaces are served by Adobe Fonts through the club's Squarespace site. A new
domain needs its own Adobe Fonts web project. Until one exists, the app needs a
fallback; the choice of fallback is ours, not the site's.

## Shape and elevation

- Radius: `7.2px` on the header button and some section buttons; `0` on others. Everything else is square.
- Shadows: none.
- Buttons: 1.6px solid outline, transparent fill, padding about `19.4px 29.2px`.

## Spacing

Measured vertical section padding: 20.5px, 25.6px and 33.8px. Sections span the full
width and are separated by background color, not by cards or borders.

## Rules for the app

These are our decisions, derived from the measurements above.

- Every page opens with a black band holding the club site's lattice photo under a 65% black layer, then white and stone bands.
- The bear-and-bull logo is white and only goes on black.
- Bars in charts are black, or outlined for the "before" state.
- On a black band, the club or the best result is solid white and whatever it is compared with is white at 45%. Industries are white at 100, 72, 55, 40 and 24%. Diagonal stripes mean a short.
- On a black band, hairlines are white at 25% and small notes are white at 75%.
- The fund page shows everything under its chart in one black band, about one screen tall: four figures, three charts side by side, and the full tables closed behind a plus sign.
- Lines for several people are told apart by weight, dashes and a name at the end of each, never by color.
- Full-width bands of black, white, stone and charcoal organize a page. No card grids.
- No shadows, gradients or blur.
- Motion is short and happens once: headings ease in, charts draw left to right, bars grow. None of it runs for people who ask for less motion.
- Garamond for headings and prose; the grotesque for navigation, buttons, tables and figures.
- Gains and losses are shown with a sign, not with an added color.

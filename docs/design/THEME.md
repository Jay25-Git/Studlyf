# STUDLYF design language

Taken from the approved Claude Design artifact ("STUDLYF Receipts",
https://claude.ai/artifact/4Z6wm9jTL424WWRxcCM1Nh). Use it as a style guide, not a page to copy.

## Idea

**"Receipts, not resumes."** Paper and ink. Green means *proof* (something verified, submitted,
checked). Red-orange means *a claim* (unverified, late, rejected, struck through). One light theme
only. Lots of whitespace, one idea per screen, plain and direct copy.

## Tokens

```css
:root {
  --paper:  #F4F1EA;  /* page background */
  --paper2: #ECE7DC;  /* subtle bands, hover rows */
  --white:  #FFFDF8;  /* cards, inputs, "receipts" */
  --ink:    #121212;  /* text, borders, primary dark button */
  --soft:   #5E5B55;  /* secondary text, labels */
  --line:   rgba(18,18,18,.12);  /* hairlines, dividers */

  --green:      #1F8A4C;  /* proof: brand, primary CTA, success, verified */
  --green-soft: #DCEFE2;
  --red:        #E2531F;  /* claims only: strike-through, late, rejected, errors */
  --red-soft:   #F9E1D6;

  --chalk:     #F1EEE6;             /* text on the chalkboard (ink background) */
  --chalk-dim: rgba(241,238,230,.62);
  --chalk-green: #7FD3A0;           /* highlight on chalkboard */

  --display: "Anton", Impact, "Arial Narrow Bold", sans-serif;   /* big uppercase headlines */
  --body:    "Manrope", "Segoe UI", system-ui, sans-serif;         /* everything else */
  --mono:    "JetBrains Mono", ui-monospace, Menlo, monospace;     /* labels, ids, numbers, codes */
  --chalkd:  "Cabin Sketch", "Kalam", cursive;                     /* chalkboard headline */
  --chalkb:  "Kalam", cursive;                                     /* chalkboard body */

  /* 34px graph-paper grid, used behind hero/gate/final sections */
  --grid: linear-gradient(rgba(18,18,18,.055) 1px, transparent 1px) 0 0/34px 34px,
          linear-gradient(90deg, rgba(18,18,18,.055) 1px, transparent 1px) 0 0/34px 34px;
}
```

Fonts (Google Fonts): Anton; Manrope 400–800; JetBrains Mono 400/500/700; Cabin Sketch 400/700;
Kalam 400/700.

## Type

| Use | Style |
|---|---|
| Section headline (`.h2`) | Anton, `clamp(2.6rem, 6vw, 5rem)`, line-height .98, UPPERCASE |
| Wordmark | Anton, very large (`clamp(4.4rem,17vw,13rem)`), letters rise in one by one |
| Lede | Manrope 1.12rem, `--soft`, max 34em |
| Body | Manrope 17px / 1.55 |
| Label (`.label`) | JetBrains Mono 500 12px, letter-spacing .12em, UPPERCASE, `--soft`, preceded by a 22px × 1.5px rule |
| Big numbers (stats) | Anton `clamp(2.6rem,5vw,4rem)`, tabular numbers |
| Chalkboard headline | Cabin Sketch 700 `clamp(2.8rem,6.4vw,5.6rem)`; key word in `--chalk-green` with a hand-drawn SVG circle |

## Shape and components

- **Buttons:** pill (`border-radius: 999px`), 1.5px ink border, Manrope 700 15px, padding 14px 20px,
  lift 1px on hover. Variants: outline (default), `g` green filled (primary), `ink` black filled,
  `sm` smaller.
- **Cards / receipts:** `--white` background, 1.5px ink border, radius 18px. Large panels radius
  22–24px.
- **Proof levels** (three stacked cards, growing taller): *said it* = dashed `--soft` border;
  *showed it* = solid ink border on white; *someone checked it* = filled green, white text.
- **Stamp:** Anton, 2px currentColor border, radius 8px, rotated −8°, set in a card's corner
  (e.g. VERIFIED, SUBMITTED, LATE).
- **Chips:** mono uppercase, pill. `g` filled green, `o` ink outline, `d` dashed soft (pending).
- **Rows / ledgers:** label left, value right, separated by 1px `--line` (stats, receipt lines).
- **Inputs:** 1.5px ink border, radius 12px, `--white`, Manrope 500 16px; codes and ids in mono.
- **Toggle switch:** 50×28 pill, ink outline; on = green fill, white knob.
- **FAQ:** `<details>` rows with hairlines; "+" in Anton.
- **Focus:** 2.5px green outline, 3px offset.
- **Chalkboard panel:** `--ink` background, radius 22px, chalk text, dashed chalk dividers;
  hand-drawn underline appears on hover. Used for the home hero and nav ("I build / I host / I hire").
- **Footer:** hairline top, Anton wordmark, mono uppercase column headings, green link hover.

## Motion

Short and purposeful: letters rising (`.8s cubic-bezier(.2,.9,.25,1)`), fade-up 8px, a red strike
drawn through "resumes" (scaleX), SVG pen strokes drawing in (stroke-dashoffset). Scroll-pinned
stories in the intro. Everything off under `prefers-reduced-motion`. Must stay smooth on a
mid-range Android phone: animate transform/opacity only.

## Layout

Max width 1180px, 16px side gutters (safe-area aware), sections spaced `clamp(90px,12vw,150px)`.
Mobile: single column, doors become simple rows, footer stacks.

## Mapping to the hackathon product

| Product state | Treatment |
|---|---|
| Submitted on time, verified certificate, approved | green chip / green stamp ("SUBMITTED", "VERIFIED") |
| Draft, pending approval, not submitted | dashed chip ("PENDING") |
| Late, rejected, revoked, errors | red-orange, struck through or stamped ("LATE", "REVOKED") |
| Deadline | mono countdown in a receipt row; turns red-orange in the last hour |
| Scores and ranks | Anton numbers, ledger rows |

Don't use: the old celebrity quote wall, big-tech logo cloud, purple/pink gradients, founder splash.

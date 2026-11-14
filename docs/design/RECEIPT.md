# STUDLYF "Receipt" design language

The site-wide look, built on STUDLYF's own line: **Receipts, not resumes.** It replaces the earlier
paper/ink theme in `THEME.md` (kept for history). Screens: `docs/design/screens/`.

## Idea
- **Claims vs proof.** Résumé claims get a red strike; proof lands in green with a stamp.
- **Receipts and tickets.** Real work is itemised on a printed receipt (dotted leaders, total,
  barcode, VERIFIED stamp). Hackathons are admission tickets with a tear-off stub.
- **The bill.** Every product section is a line item that opens to its features.
- **Highlighters.** Each section has a study-highlighter colour; text on top always stays ink.

## Tokens (`apps/web/receipt.css`)
| Token | Value | Use |
|---|---|---|
| `--r-paper` | `#F6F4EE` | page (faint ruled lines) |
| `--r-slip` | `#FFFEFA` | receipts, cards, inputs |
| `--r-ink` | `#141414` | text, borders |
| `--r-soft` | `#4A4741` | secondary text (8:1 on paper) |
| `--r-proof` | `#157A45` | verified, primary action |
| `--r-claim` | `#D13B29` | struck claims, urgency |
| highlighters | yellow `#FFE24D`, green `#B8F0C8`, blue `#BFE0FF`, pink `#FFC9DA`, orange `#FFD3A8`, lilac `#DCD2FF` | section colour coding |

Sections: Learn = blue, Job prep = orange, Hackathons = green, Opportunities = pink,
Community = lilac, STUDOTT = yellow.

## Type
- Display: **Archivo** 900, `font-stretch` 112–125% (wide and heavy), uppercase. All `<h1>` app-wide.
- Body: Manrope, 17–18px, line-height 1.6, ≤ 65ch.
- Receipts and labels: JetBrains Mono.
- Handwritten notes: Caveat (decorative only).

## Components (`apps/web/components/receipt`)
`TopBar`, `ReceiptFooter`, `Bill`, `Item` (receipt line), `Stamp`, `Reveal`, `SmoothScroll` (Lenis),
`prefetch` / `useIdlePrefetch`. Front page: `apps/web/pages/Front.tsx`.

## Readability rules
Decoration lives in headlines, stamps and highlighter swipes. Reading text is solid ink, 17px+,
never outlined, never on a busy background. All motion respects `prefers-reduced-motion`.

## Speed
No splash screen or app fade-in; section code is prefetched on hover and when the browser is idle;
heavy libraries (three, fabric, pdf) are split into their own chunks.

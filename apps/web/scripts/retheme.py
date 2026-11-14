"""One-off codemod: move the legacy purple STUDLYF palette onto the "Receipts" theme.

    python scripts/retheme.py          # rewrite files in place, print a summary
    python scripts/retheme.py --dry    # only count

Maps hard-coded hex / rgba colours and the Poppins font to the tokens in docs/design/THEME.md.
Tailwind's named purple/violet/indigo/fuchsia/pink scales are remapped in styles.css (@theme), so
classes like bg-purple-600 need no rewrite. Skips node_modules, dist, data (company brand colours)
and hack/ (already in the new design).
"""
from __future__ import annotations

import colorsys
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP = {"node_modules", "dist", "data", "hack", "public", "scripts"}
EXTS = {".tsx", ".ts", ".css", ".jsx", ".js"}

GREEN, GREEN_DK, GREEN_LT, GREEN_SOFT = "#1F8A4C", "#166B3A", "#7FD3A0", "#DCEFE2"
INK, SOFT, PAPER, PAPER2, LINE = "#121212", "#5E5B55", "#F4F1EA", "#ECE7DC", "#DDD6C8"

HEX = {
    # brand purples -> proof green
    **dict.fromkeys(["7C3AED", "6C3BFF", "6C2BFF", "6C4DFF", "8B5CF6", "6D3FF0", "6366F1", "7B61FF", "7C4DFF", "9333EA", "A855F7"], GREEN),
    **dict.fromkeys(["6D28D9", "5A2EE5", "5B21B6", "4F46E5", "4338CA", "4C1D95", "3730A3", "312E81", "581C87", "7E22CE", "6B21A8"], GREEN_DK),
    # pink / fuchsia accents (used in purple->pink gradients)
    **dict.fromkeys(["EC4899", "DB2777", "D946EF", "C026D3", "F472B6"], GREEN_DK),
    # light purples
    **dict.fromkeys(["A78BFA", "A88CFF", "C4B5FD", "B794F4", "C084FC", "D8B4FE", "818CF8", "A5B4FC"], GREEN_LT),
    **dict.fromkeys(["DDD6FE", "E9D5FF", "C7D2FE", "E0E7FF", "EDE9FE", "F3E8FF"], GREEN_SOFT),
    # lavender tints -> warm paper
    **dict.fromkeys(["E8E3F5", "F0ECFA", "E9E4F7", "E6E0F5"], PAPER2),
    **dict.fromkeys(["F6F3FF", "F5F3FF", "FBFAFF", "EEF2FF", "FAF5FF", "F8F5FF", "F7F5FF", "FDFCFF", "F9F7FF"], PAPER),
    # purple-tinted darks / greys -> ink / soft
    **dict.fromkeys(["14102B", "1A1A2E", "05050A", "1E1B4B", "0F0A1F", "120E24", "1A1530"], INK),
    **dict.fromkeys(["5B5675", "6E6A85", "4A4560"], SOFT),
}

RGB = {  # rgba(r,g,b,a) of the purples above
    (124, 58, 237): (31, 138, 76), (108, 59, 255): (31, 138, 76), (108, 43, 255): (31, 138, 76),
    (139, 92, 246): (31, 138, 76), (99, 102, 241): (31, 138, 76), (109, 40, 217): (22, 107, 58),
    (167, 139, 250): (127, 211, 160), (196, 181, 253): (127, 211, 160), (236, 72, 153): (22, 107, 58),
    (30, 27, 75): (18, 18, 18), (20, 16, 43): (18, 18, 18), (245, 243, 255): (244, 241, 234),
    (168, 85, 247): (31, 138, 76), (147, 51, 234): (31, 138, 76),
    (76, 29, 149): (22, 107, 58), (196, 168, 255): (127, 211, 160), (91, 33, 182): (22, 107, 58),
}

hex_re = re.compile(r"#(" + "|".join(sorted(HEX, key=len, reverse=True)) + r")(?=[0-9A-Fa-f]{2}\b|\b)", re.I)
rgb_re = re.compile(r"rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(\s*[,/)])")
font_re = re.compile(r"(['\"]?)Poppins\1")


def by_hue(r: int, g: int, b: int):
    """Any other purple/violet/magenta colour, mapped by lightness. Blues and other hues are left alone."""
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    if not (0.68 <= h <= 0.95 and s > 0.12):
        return None
    if l >= 0.94:
        return PAPER
    if l >= 0.85:
        return PAPER2
    if l >= 0.62:
        return GREEN_LT
    if l >= 0.35:
        return GREEN
    if l >= 0.2:
        return GREEN_DK
    return INK


any_hex_re = re.compile(r"#([0-9A-Fa-f]{6})(?=(?:[0-9A-Fa-f]{2})?(?![0-9A-Fa-f]))")


def rewrite(text: str) -> tuple[str, int]:
    n = 0

    def h(m):
        nonlocal n
        n += 1
        return HEX[m.group(1).upper()]

    def r(m):
        nonlocal n
        key = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
        if key in RGB:
            a, b, c = RGB[key]
        else:
            new = by_hue(*key)
            if not new:
                return m.group(0)
            a, b, c = (int(new[i:i + 2], 16) for i in (1, 3, 5))
        n += 1
        return m.group(0)[: m.group(0).index("(") + 1] + f"{a}, {b}, {c}{m.group(4)}"

    def f(m):
        nonlocal n
        n += 1
        q = m.group(1)
        return f"{q}Manrope{q}"

    def h2(m):
        nonlocal n
        v = m.group(1) or m.group(2)
        new = by_hue(int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16))
        if not new:
            return m.group(0)
        n += 1
        return new

    text = hex_re.sub(h, text)
    text = any_hex_re.sub(h2, text)
    text = rgb_re.sub(r, text)
    text = font_re.sub(f, text)
    return text, n


def main():
    dry = "--dry" in sys.argv
    total, files = 0, 0
    for p in ROOT.rglob("*"):
        if p.suffix not in EXTS or any(part in SKIP for part in p.relative_to(ROOT).parts):
            continue
        src = p.read_text(encoding="utf-8")
        out, n = rewrite(src)
        if n:
            files += 1
            total += n
            if not dry:
                p.write_text(out, encoding="utf-8", newline="")
    print(f"{'would change' if dry else 'changed'} {total} colour/font values in {files} files")


if __name__ == "__main__":
    main()

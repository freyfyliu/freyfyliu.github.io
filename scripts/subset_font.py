#!/usr/bin/env python3
"""Regenerate assets/fonts/kinghwa-subset.woff2 from the full KingHwa_OldSong font.

Usage (from the repo root):  python3 scripts/subset_font.py /path/to/京華老宋体v2.002.ttf

Keeps every character the site uses (all *.html and js/*.js, excluding panorama-data)
with codepoint >= U+2000 except arrows U+2190-21FF, plus CJK punctuation U+3000-303F
and full-width forms U+FF01-FF5E. The full font itself is never committed.
"""
import glob
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "fonts", "kinghwa-subset.woff2")


def site_chars():
    files = glob.glob(os.path.join(ROOT, "*.html")) + glob.glob(os.path.join(ROOT, "js", "*.js"))
    chars = set()
    for p in files:
        if "panorama-data" in p:
            continue
        with open(p, encoding="utf-8") as f:
            for ch in f.read():
                o = ord(ch)
                if o >= 0x2000 and not (0x2190 <= o <= 0x21FF):
                    chars.add(o)
    return chars


EXTRA = set(range(0x3000, 0x3040)) | set(range(0xFF01, 0xFF5F))


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    font = TTFont(sys.argv[1])
    cmap = font.getBestCmap()
    used = site_chars()
    wanted = used | EXTRA
    keep = sorted(c for c in wanted if c in cmap)

    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=keep)
    sub.subset(font)
    font.flavor = "woff2"
    font.save(OUT)

    # Verify: no CJK character used on the site is missing from the new subset
    new = set(TTFont(OUT).getBestCmap())
    cjk = lambda o: 0x2E80 <= o <= 0x9FFF or 0xF900 <= o <= 0xFAFF or 0xFE30 <= o <= 0xFE4F or 0xFF00 <= o <= 0xFFEF
    missing = [chr(c) for c in sorted(used) if cjk(c) and c not in new]
    print("chars kept", len(new), "size", os.path.getsize(OUT), "CJK missing", len(missing), "".join(missing))
    print("used on site but not in the full font (fallback):", "".join(chr(c) for c in sorted(used - set(cmap))))


if __name__ == "__main__":
    main()

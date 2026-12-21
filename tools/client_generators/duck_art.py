#!/usr/bin/env python3
"""Draw the mallard set in code (Tony, Dec 21 2026: "one duck, every moment"): flat colours, no outline, no gradient, no filter.
One duck, two palettes. GREEN = the verdict card's drawn mallard; GOLD = the legendary drop.
Writes client/rewards/icons/duck8-<mood>.webp (256 px: start, landmark, twist, late, legend = the row toast's ducks, toast.js rowPut)
and duck_color.svg (the legendary slot reel; then run rw_icons.py, which inlines it into rewards/icons.js).
Needs cairosvg + Pillow, only to redraw: the outputs are committed.
usage: python3 tools/client_generators/duck_art.py"""
import io
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "client", "rewards", "icons")
GREEN = dict(body="#efedf7", belly="", head="#5a9440", chest="#8d544b", collar="#efedf7", wing="#cbc4da", beak="#f7ca57", eye="#16110d")
GOLD = dict(body="#ffcf24", belly="#ffba14", head="#ffa90f", chest="#df6808", collar="#fff0a3", wing="#ffa90f", beak="#ffe884", eye="#3a1a04")
ORANGE, CREAM, TAN, BLUE, FOAM = "#ffa63e", "#ffdcc0", "#c9a37d", "#5aa9ff", "#a9d1ff"
LINE = 'fill="none" stroke-linecap="round" stroke-linejoin="round"'


def duck(p, happy=False, cheer=False, tilt=0, look=0):
    """The one duck, about 104 x 104, facing right (toward the toast's words)."""
    o = '<clipPath id="b"><ellipse cx="46" cy="76" rx="38" ry="25"/></clipPath>'
    if cheer:   # the far wing, behind the chest
        o += f'<path d="M66 82C88 90 108 80 110 64C110 57 103 55 99 60C92 68 80 70 66 66Z" fill="{p["wing"]}"/>'
    o += f'<ellipse cx="46" cy="76" rx="38" ry="25" fill="{p["body"]}"/><g clip-path="url(#b)">'
    if p["belly"]:
        o += f'<path d="M0 82Q30 100 70 90V110H0Z" fill="{p["belly"]}"/>'
    o += f'<path d="M60 50C56 72 58 90 66 104H96V50Z" fill="{p["chest"]}"/><circle cx="62" cy="40" r="29.5" fill="{p["collar"]}"/></g>'
    if cheer:
        o += f'<path d="M20 78C4 66 -4 48 1 30C3 24 10 24 12 30C18 46 32 54 48 62C46 78 32 84 20 78Z" fill="{p["body"]}"/>'
        o += f'<path d="M48 62C46 78 32 84 20 78" {LINE} stroke="{p["wing"]}" stroke-width="5"/>'
        beak = '<path d="M84 33L103 27L87 42Z"/><path d="M85 41L101 51L82 50Z"/>'
    else:
        o += f'<path d="M22 74q15 13 31 0" {LINE} stroke="{p["wing"]}" stroke-width="5"/>'
        beak = '<path d="M84 36l18 6-18 8z"/>'
    eye = f'<path d="M56 39q6-9 12 0" {LINE} stroke="{p["eye"]}" stroke-width="4.5"/>' if happy else f'<circle cx="{61 + look}" cy="38" r="4.5" fill="{p["eye"]}"/>'
    return o + f'<g transform="rotate({tilt} 62 58)"><circle cx="62" cy="40" r="25" fill="{p["head"]}"/><g fill="{p["beak"]}">{beak}</g>{eye}</g>'


def star(x, y, r, c):
    k = r * .12
    return (f'<path d="M{x} {y - r}Q{x + k:.2f} {y - k:.2f} {x + r} {y}Q{x + k:.2f} {y + k:.2f} {x} {y + r}'
            f'Q{x - k:.2f} {y + k:.2f} {x - r} {y}Q{x - k:.2f} {y - k:.2f} {x} {y - r}Z" fill="{c}"/>')


def at(x, y, art, more=""):
    return f'<g transform="translate({x} {y}){more}">{art}</g>'


def confetti():
    bits = ((22, 16, ORANGE, 30), (41, 7, BLUE, -20), (28, 33, CREAM, 60), (96, 12, ORANGE, -35), (113, 18, BLUE, 40), (70, 6, CREAM, 12))
    return "".join(f'<rect x="{x - 6}" y="{y - 3}" width="12" height="7" rx="2.5" fill="{c}" transform="rotate({a} {x} {y})"/>' for x, y, c, a in bits)


BULB = (f'<circle r="20" fill="{ORANGE}"/><path d="M-9 13H9V24H-9Z" fill="{ORANGE}"/><path d="M-6 -3L0 4L6 -3M0 4V16" {LINE} stroke="{CREAM}" stroke-width="4"/>'
        f'<rect x="-9" y="21" width="18" height="10" rx="3" fill="{TAN}"/>')
WAVE = (f'<path d="M2 88Q12 78 22 86T42 86T62 86T82 86T102 86T118 84V98Q118 110 106 110H14Q2 110 2 98Z" fill="{BLUE}"/>'
        f'<path d="M14 98Q24 91 34 98T54 98T74 98" {LINE} stroke="{FOAM}" stroke-width="4.5"/><path d="M8 60Q2 69 8 73Q14 69 8 60Z" fill="{BLUE}"/>')
BLOCK = f'<path d="M4 114V90Q4 85 9 87L78 114Z" fill="{TAN}"/><path d="M4 92Q4 84 11 87L82 114H66L4 92Z" fill="{ORANGE}"/>'
BOX = 112   # one box for all: the duck has the same size and the same place in each, so the toasts line up; only the props differ
SPOT = (1, 4)
MOODS = {
    "start": at(*SPOT, duck(GREEN), " rotate(9 54 58)") + at(-2, -3, BLOCK),
    "landmark": at(-7, -1, confetti()) + at(*SPOT, duck(GREEN, happy=True, cheer=True, tilt=-6)),
    "twist": at(*SPOT, duck(GREEN, tilt=-8, look=-2)) + at(17, 20, BULB, " scale(.82)"),
    "late": at(*SPOT, duck(GREEN)) + at(-1, 7, WAVE, " scale(.95)"),
    "legend": at(*SPOT, duck(GOLD, happy=True)) + star(14, 27, 12, GOLD["collar"]) + star(31, 10, 6, GOLD["body"]),
}


def svg(mood):
    return (f'<svg width="32" height="32" viewBox="0 0 {BOX} {BOX}" fill="none" xmlns="http://www.w3.org/2000/svg">'
            f'{MOODS[mood]}</svg>\n')


if __name__ == "__main__":
    import cairosvg
    from PIL import Image
    for m in MOODS:
        big = Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg(m).encode(), output_width=1024, output_height=1024))).convert("RGBA")
        big.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, f"duck8-{m}.webp"), "WEBP", quality=92, method=6, exact=False)
    with open(os.path.join(OUT, "duck_color.svg"), "w", encoding="utf-8") as f:   # the slot reel is near-white: a deeper beak, no pale stars, a bigger duck
        f.write(f'<svg width="32" height="32" viewBox="-1 4 108 108" fill="none" xmlns="http://www.w3.org/2000/svg">{duck({**GOLD, "beak": "#f08c10"}, happy=True)}</svg>\n')

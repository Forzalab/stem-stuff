# Figure design language

Reference build: `design/specimen.html`. Every number in its script's top block (`SW`, `DASH`, `HATCH`, `OFF`, `PAD`, `FILL`) comes from this page. Contrast is WCAG 2.x against sheet `#1d2839`. Since Oct 3 the figure sits on the question box `--qbox` `#192232` (darker, so every ratio below only rises); fills and label knockouts use `--body` / `--knock`, which follow the box. Style: clean technical textbook line drawing. The figure sits straight on the card with no frame, border or background of its own.

## 1. Color tokens

| token | hex | vs sheet | use |
|---|---|---|---|
| ink | #e7edf6 | 12.61 | outlines, surfaces, springs, ropes, default labels |
| muted | #a2b3cb | 6.96 | axes, hatch, angle arcs, guides, trajectories, ticks |
| c1 | #7ab8ff | 7.16 | **every force** (one blue, locked), first series |
| c2 | #ffb86b | 8.71 | velocity, second series |
| c3 | #ff8fc8 | 7.08 | acceleration, third series (was #d59cff: it merged with c1 under red-green color blindness) |
| grid | = line #34445d | 1.51 | grid lines only (decorative) |
| mark | #ffd84a | 10.72 | highlight only, never a series next to c2 |
| ok / bad | #5fd394 / #ff7a7a | 7.94 / 5.88 | right / wrong answers |
| edge | #6b7f9e | 3.64 | input boundaries (explain box) |
| hint | #7d8ea8 | 5.33 on field | placeholder text |

Rules:
- **Forces are all c1.** The color says "force"; the label says which one. The site `--blue` #3a67d8 (2.91) fails 3:1 and stays a button fill. Force blue is locked at c1 #7ab8ff.
- Kind is carried by color and head together, so it survives grayscale: force c1 + filled head, velocity c2 + open head, acceleration c3 + double head.
- Never c2 and mark in the same figure as two series.

## 2. Strokes (px, never scale with the figure)

| thing | width |
|---|---|
| grid | 1 |
| axis, construction (arcs, hatch, guides), rope | 1.5 |
| outline (bodies, surfaces, springs, incline) | 2 |
| curve, velocity, acceleration | 2.5 |
| force | 3 |
| dashed force (not acting on the body) | 2 |
| trajectory (dotted) | 3 |

`vector-effect: non-scaling-stroke`, round caps and joins everywhere.

## 3. Arrowheads

One geometry: length `L = max(8, 4w)`, width `0.75 L`, where `w` is the shaft width. On short arrows `L` shrinks to `len / 1.6`.
- filled wedge (force): shaft stops `0.6 L` short of the tip so the round cap does not poke through.
- open chevron (velocity): two strokes at shaft width.
- double wedge (acceleration): second wedge `0.75 L` behind the first.
- axes: filled wedge at axis width, muted.

## 4. Dashes

| dash | array | meaning |
|---|---|---|
| asymptote | 6 4 | asymptotes, reference lines on graphs |
| guide | 2 4 | construction: vertical reference, radius |
| ghost force | 8 5 | **a force that does NOT act on this body**: a component, the other half of a third-law pair, a force on a different body. |
| trajectory | 0 7 (dots) | path traced by a moving object |

A force that acts on the body is always solid. Enforced by `tests/schema.test.mjs` (a dashed force at a `body` mark's `at` fails).

## 5. Labels

- HTML layer over the SVG, KaTeX, 16px (ticks 14px muted, tabular numbers).
- Color: same as the mark for c1/c2/c3/ok/bad/mark; ink otherwise.
- Gap 6px from the anchor point (4.2px on diagonals). `anchor` is one of c + 8 compass points; forces default to the side the arrow points.
- Knockout: `rgb(29 40 57 / 0.85)` background, 3px side padding, 3px radius, so a label can cross a line and stay readable. No text stroke/halo.
- Layout pass measures labels and grows figure padding (min 16px) until nothing is clipped, max 3 passes.

## 6. Bodies

Outline only (Tony picked variant B): 2px ink outline, no fill. The body is filled with the sheet color, so the sheet shows through and the body still covers lines behind it. The incline uses the same sheet fill.

`fill: true` on a body overrides the default: its color at 22% opacity (same as shaded regions). Stepper anchors (Nov 8, iteration 2): a filled `poly` / `rect` is its hue at 22% for layer 2/3 and **40% for a lit layer-1 face**, mixed onto the sheet (opaque, so a line behind stays hidden); an unlit part takes its layer-3 shade, never opacity. Dot bodies are solid ink, radius at least 6px. Disk and pulley get a 2.5px center dot; ring adds an inner circle 5px in.

## 7. Scene primitives

- **surface**: 2px line + hatch on `side` (right of from→to; a left-to-right floor with `right` hatches below). Hatch: 1.5px muted, 10px long, every 8px, 45° leaning back toward `from`, 4px inset.
- **incline**: triangle, body fill, hatch under the base, angle arc radius 30px muted at the acute vertex, label outside the arc.
- **pivot**: triangle from the pin to the nearest surface within 40px (flush base, half-width `max(8, 0.6 h)`); pin is a 3.5px open circle.
- **spring**: 2px zigzag, amplitude 5–10px, straight leads 6–16px.
- **pulley**: body fill, 2px rim, inner 1.5px muted ring 4px in, 3.5px axle; mount is a triangle to the mount point.
- **point**: 4.5px radius, filled or open (sheet fill + 2px ring).
- Layers bottom to top: surface, incline, seg/arc, path, rope/spring, pulley, body, pivot, point/axes, force/arrow, text.

## 8. Graphs

Grid 1px, axes 1.5px muted with filled heads, tick marks 6px, tick step from 1-2-5 at about 56px spacing. Shade at 22% of the curve's color. Bars: 20–48px wide, 8px gap, 24px between groups, zero line in ink.

## 9. Problem figures: colorway and angle room (Tony, Oct 3)

Picked from five mockups (A–E); this is variant C, "pure ink". Tony first chose B (one accent) and then switched to C.
- No accent color on problem scenes. Arrowheads, dashes and labels carry the meaning: velocity is labelled v, a dashed line is a guide, a force is labelled F or by name.
- Dashed guides (orbits, reference lines, "to center") are `muted`; everything else (bodies, planets, pucks, seats, springs, ropes, arrows, angle and ω arcs, labels) stays default ink or muted, with no fills.
- Do not color by mark type: a pink arc reads as acceleration, an orange block as velocity, a blue velocity arrow as a force. Section 1 colors stay for graphs (series) and for figures whose only job is to compare kinds of vectors.
- Angle room: an angle arc's radius is about half its arrows' length or more. Two angles at one point use clearly different radii, so their labels do not stack. The label sits outside the arc and clear of the arrow labels. Check at 390px before shipping.
- A label never states a value the question asks the student to find.
- Stepper exception (Tony, Nov 8): inside a `Steps` anchor every labelled quantity gets its own hue (auto-hue W163 or `tone=`), one hue per quantity, the same hue on its symbol in the step formula. Problem figures stay pure ink.

## 10. Step page fills (Tony, Dec 22 2026; tokens in app.css `html.ui-v7`)

The verdict line of the step page has one box fill per state: idle `--step-idle-box` #070d24, wrong `--step-bad-box` #1a090f, right `--step-ok-box` #01120b. Button, Skip and the two text colours of each state are the `--step-<idle|bad|ok>-<btn|skip|title|text>` tokens beside them. Flat fills: no glow, border, gradient or shadow.

The blue information fill is `--action-fill` #102542 (picked choice tile, ladder hint card).

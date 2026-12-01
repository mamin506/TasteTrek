# Art style: Q1 圆一点

Every item and generator icon follows these rules. The reference set is the rice chain in `public/art/styles/q1/`. Copy a file from it when you start a new icon.

## File

- An icon is one SVG file with `viewBox="0 0 100 100"` and no `width` or `height`.
- The background is transparent. The game tile draws the cream square.
- The main body spans about 10 to 90 on its longer axis and sits in the middle. Only a sparkle may reach closer to the edge.
- Draw with shapes only. Do not use text, emoji, embedded images, or filters.
- Keep a file under 3 KB and readable by hand. Start it with one comment that names the item and its level.
- Prefix every `id` with the style and file name, as in `q1-rice-3-leaf`. Many icons share one page.
- Name an item `<chain>-<level>.svg`, as in `rice-3.svg`. Name a generator `<chain>-<container>.svg`, as in `rice-basket.svg`.

Run `node scripts/shoot-styles.ts <out-dir>` after every change. It fails on a wrong viewBox, text, emoji, an id without its prefix, a drawing outside the box, a fill under 72%, or a centre more than 10 units off. It also writes screenshots of `public/styles.html` at 85px and 44px.

## Palette

Use these colours. Add a colour only for a new food, and then add it here.

| Use | Hex |
| --- | --- |
| Outline | `#a0684c` |
| Eyes, mouth | `#5a3a28` |
| Eye shine | `#fffaf2` |
| Blush on white, red, or wood bodies | `#ffb3a0` at opacity 0.9 |
| Blush on yellow bodies | `#ff9e8a` at opacity 0.8 |
| Tongue | `#ff8a7a` |
| Rice | `#fffdf6`, `#fffdf8`, grain marks `#efe2cf` |
| Grain gold | `#ffd668` body, `#f5bd4a` grains, `#fff4cc` highlight |
| Leaf and stem | `#8fd07a` leaf, `#79b862` stem, `#6cb35c` vein, `#5fb85c` broccoli |
| Bowl red | `#f27a5e` body, `#f68f74` rim, `#dc5442` foot |
| Lacquer | `#f06a52` top, `#c9443a` side |
| Cream inside a box | `#fff1dc` |
| Salmon | `#ff9566`, stripes `#ffd9c4` |
| Egg | `#ffd65c`, seam `#f2b636` |
| Pickled plum | `#e8475f` |
| Nori | `#34493c`, shine `#53705f` |
| Wood and basket | `#e0a66a`, `#efc28c`, `#c98a4a`, `#e8ad66`, `#d48f4e`, `#d1914e` |
| Ribbon | `#ff8fa6`, knot `#ff6f8e` |
| Sparkle | `#ffd65c` |

The game UI uses `#5a3a28` for ink and `#f27a5e` for the bowl in `public/icon.svg`, so icons and UI share a palette.

## Outline

- Outline every silhouette shape with `stroke="#a0684c"`, `stroke-width="3"`, and `stroke-linejoin="round"`.
- Outline small add-ons (a ribbon, a sparkle) with width 2 to 2.5.
- Do not outline interior details: grain marks, stripes, the face, highlights, or compartments inside a box.
- To outline a cluster of overlapping shapes as one blob, draw the shapes twice. First draw them all with `fill` and `stroke` set to `#a0684c` and `stroke-width="6"`. Then draw them again on top with their colour and no stroke. `q1/rice-1.svg` does this for the grains.
- To outline a stem or handle, draw the path twice. Draw it in `#a0684c` with a width 5.5 more than the line, then in its colour on top.

## Face

Put the face on the biggest plain area. A face sits level unless the whole body tilts.

- **Eyes.** Two ellipses with `rx="4.4"` and `ry="5.2"`, filled `#5a3a28`, 16 to 20 units apart.
- **Shine.** One circle in each eye with `r="1.7"`, at +1.4 x and -1.8 y from the eye centre. Every eye has a shine.
- **Blush.** Two ellipses with `rx="5.5"` and `ry="3.5"`, 6 to 7 units below the eye line and 10 units outside each eye. When the body is narrower than 45 units, use `rx="4.4"` and `ry="3"`, 5.5 units outside each eye.
- **Smile.** A path `M-4 0 Q0 4 4 0` from the mouth centre, stroked `#5a3a28`, width 2.6, round caps. The smile starts 6 to 7 units below the eye line.
- **Open smile.** A filled `#5a3a28` path, flat on top and round below, with its top edge 6 units below the eye line. It is 9 units wide and 6.5 deep at level 3, and 11 to 12 wide and 7.5 to 8.5 deep above that. Put a `#ff8a7a` tongue ellipse in its lower part.

## Shading

- Use flat fills. Do not use gradients.
- Give a glossy body one highlight on its upper left. Use a white stroke at opacity 0.45 on a bowl, a white ellipse on fish, and `#fff4cc` on gold. Rice, wood, and wicker get no highlight.
- Show depth with a second, darker copy of the shape offset 6 units down, as the bento box does.

## How a higher level shows that it is better

Each level must add at least two of these over the level below it:

- More parts. A rice ball adds a nori wrap and a plum to plain rice. A bento box adds four foods.
- A stand, leaf, or plate under the item.
- A happier face. Levels 1 and 2 use the smile. Level 3 and up use the open smile, and it gets bigger after level 3.
- A gloss highlight on the top food from level 4.
- For the top level of a chain, a ribbon bow and one `#ffd65c` four-point sparkle in a corner.

Keep the silhouette about the same size at every level, so higher levels do not just look bigger.

## Generators

- The generator is a container, such as a basket, with a smile face. It never has an open smile.
- Show the level 1 item of its chain sticking out of the container, so the player can see what it makes.
- Do not draw a sparkle. The game tile adds its own.

## Do and don't

- Do check the 44px row in the screenshots. If you cannot tell the item or see both eyes at 44px, make the main body bigger.
- Do round every corner. Use `rx` on rectangles and round joins and caps on paths.
- Do tilt a small body up to 22 degrees when that makes it read as alive. The rice ear tilts.
- Don't put more than four foods in one icon.
- Don't draw a face smaller than the sizes above to fit a small area. Move the face instead.
- Don't use pure black, or grey outlines.
- Don't add arms or feet. Those belong to the Q2 超Q版 style that was not chosen.

## Not chosen

Q2 超Q版 is in `public/art/styles/q2/` for comparison. It has squat bodies, eyes of `rx="5.6"` with two shines, round blush, stub arms and feet, and a leaf tuft for hair. Its faces read better at 44px, but its rice ear reads as a flower and its bento box reads as a pot. Reuse its bigger eyes in Q1 if 44px faces turn out to be too small in the game.

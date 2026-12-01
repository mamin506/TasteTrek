# Art style: Q1 圆一点

Every item and generator icon follows these rules. The game's icons live in one folder per city, `public/art/tokyo/` and `public/art/paris/`, and each city's content doc (`docs/content-tokyo.md`, `docs/content-paris.md`) names its icons. Copy the nearest icon of the same kind when you start a new one: a bowl from `tokyo/fish-7.svg`, a boat from `tokyo/rice-14.svg`, a rod from `tokyo/fishingRod-2.svg`, a plated pastry from `paris/bread-6.svg`, a cake stand from `paris/bread-12.svg`, a pot from `paris/dairy-11.svg`. The first samples are in `public/art/styles/q1/`.

## File

- An icon is one SVG file with `viewBox="0 0 100 100"` and no `width` or `height`.
- The background is transparent. The game tile draws the cream square.
- The main body spans about 10 to 90 on its longer axis and sits in the middle. Only a sparkle, a glow, or a boat's prow may reach closer to the edge, and nothing passes 0 or 100.
- Draw with shapes only. Do not use text, emoji, embedded images, or filters.
- Keep a file under 3 KB and readable by hand. A level 13 to 15 showpiece may reach 5 KB. Start the file with one comment that names the item, its level, and what it shows.
- Write well-formed XML. An `img` tag draws nothing when an attribute repeats, though a browser page forgives it.
- Prefix every `id` with the folder and file name, as in `tokyo-rice-3-leaf`. Many icons share one page.
- Name an item `<chain>-<level>.svg`, as in `rice-3.svg`, and a generator `<generator>-<level>.svg`, as in `riceBasket-2.svg`.

Run `node scripts/shoot-gallery.ts <out-dir>` after every change. It fails on a file the content doc does not list, a wrong viewBox, text, emoji, an id without its prefix or used twice, XML an `img` tag cannot draw, a colour not in the palette below, a file over 5 KB, a drawing outside the box, a fill under 72%, or a centre more than 10 units off. It then screenshots `public/gallery.html` (图鉴预览) on an iPad and an iPhone, with every level of every city at 85px and in a 44px strip, and each generator's section on its own as `gallery-<city>-<device>-<generator>.png`. Look at the screenshots: the checks cannot tell a fish from a bowl. `node scripts/shoot-styles.ts <out-dir>` does the same for the style samples.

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
| Highlight on lacquer, bowls, fish, ikura | `#ffffff` |
| Gold rim (level 10 and up) | `#f5c04a`, shine `#ffe08a` |
| Glow behind a showpiece | `#fff0b3` disc, `#ffe08a` or `#ffd65c` rays |
| Glow behind a hi-tech generator | `#a8ecf2` rays, light `#6fe0e8` |
| Screen | `#2f4a5a`, `#3c6274`; small display `#3c5a62` with digits `#8ff0c0` |
| Hi-tech body | `#f7fbff`, `#eaf6fb`, metal `#d9e6ee` |
| Metal band | `#ddd5c8`, shine `#f6f2ea` |
| Straw | `#f0cf86`, `#e3b867`, weave `#d9ad5c` |
| Bamboo | `#ecc883`, `#d4b062`, `#e8c47c`, weave `#cfa45a`, green `#a9c46c`, pole `#c8d27a` |
| Copper | `#e8915a`, brim `#d0743e`, shine `#f5b07a`, `#ffd2b0` |
| Celadon glaze | `#d7ece6` |
| Glaze white | `#fffaf0` |
| Indigo pattern | `#5b7fbf` |
| Blue bowl | `#7fb0d8`, rim `#5b8fc4`, plate side `#c9d8ec` |
| Sakura lacquer | `#ff9fb5`, side `#e9708c`, blossom `#ffc2d1`, sakura rice `#ffeef2` |
| Cast iron | `#6b5048`, rim `#5a4038` |
| Carbon rod | `#3f4f6e`, grip `#5a6a8c`, shine `#8aa0c8` |
| Cork grip | `#e8c49a` |
| Net mesh | `#c9a06e` |
| Little fish | `#8cc4ec`, fin `#6aa8dc`, belly `#e6f4ff` |
| Water | `#8cc4ec`, foam `#e6f4ff` |
| Saury | `#9fbfe0`, back `#6f93c0`, belly `#eef5fb`, grill marks `#8a5a3a` |
| Fish skin | `#e6edf2` |
| Tuna | `#f0606a`, stripes `#ff9aa0` |
| White fish | `#fff1ea`, edge `#ffc2c8` |
| Salmon roe | `#ff8a3c` |
| Shrimp | `#ff8a6a` |
| Tempura batter | `#ffcf6e`, crumbs `#ffe7a8` |
| Grilled eel | `#b8622e`, grill `#8a4520`, glaze `#e89a58` |
| Fish cake | `#ff9fb0` |
| Fish ball | `#f6e7cf`, spots `#e8c9a0` |
| Chicken | `#f0b87a` |
| Pork slice | `#f2c2a0`, rim `#c98a5a` |
| Soft-egg yolk | `#ffb03a` |
| Boiled egg in broth | `#f5d8a8` |
| Beef | `#f0909a` |
| Shiitake | `#a8673e` |
| Konjac | `#b4a6bc`, dots `#8f7f99` |
| Fish-cake tube | `#e8b878` |
| Radish in broth | `#fff4dc` |
| Ramen noodles | `#ffe08a` |
| Broth | miso `#e0a868`, ramen `#f0b46a`, pork bone `#fff0d6`, udon `#f2cf96`, oden `#f6c878`, sukiyaki `#c9773e` |
| Seaweed | `#5f9a5a` |
| Cucumber flesh | `#d9f2c8` |
| Sudachi | `#b8e06a`, flesh `#e6f5b0` |
| Rice paddle | `#f6d6a8` |
| Bread crust | `#eba55a`, deep bake `#d28a3e`; scores and crumb use tempura crumbs `#ffe7a8` |
| Dough | `#ffe9c4` |
| Chocolate | `#7a4a32`, shine `#a26a4c` |
| Macaron | pink is sakura `#ff9fb5`, lemon is gold shine `#ffe08a`, pistachio `#c5e8a8`, lavender `#cdb8f0` |
| Linen sack | `#f3e4c8`, seam `#e2cda6` |
| Stone | `#d8cfc2`, joint `#bcb1a2`, top `#ece6dc` |
| Brick | `#e0855f`, joint `#c96a48`; mortar and oven glow reuse rice paddle and egg yolk |
| Butter | `#fff0a8`, top `#fff4cc`, side `#ffe08a`; cheese is grain gold `#ffd668` with holes `#f5bd4a` |
| Red-wine stew | `#b4503c` |
| Saffron broth | `#f5a03c` |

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
- **Open smile.** A filled `#5a3a28` path, flat on top and round below, with its top edge 6 units below the eye line. It is 9 units wide and 6.5 deep at level 3, 11 wide and 7.5 deep at levels 4 to 9, and 12 wide and 8.5 deep from level 10. Put a `#ff8a7a` tongue ellipse in its lower part.
- **Starry eyes.** From level 13, each eye gets a second shine, a circle with `r="0.9"` at -1.5 x and +2 y from the eye centre.
- **Dark body.** On nori or cast iron, ring each eye and the mouth with a `#fffaf2` stroke 2 wide (1.5 on the mouth), and draw a plain smile in `#fffaf2`. The blush stays as it is. `rice-8.svg` and `fish-13.svg` do this.
- **Tilted body.** When the whole body tilts, as a tempura shrimp does, draw the face inside the body's rotated group so it tilts with it.

### Where the face goes on food with no face of its own

- A soup or noodle bowl wears the face on the bowl, under the rim, with the food heaped above it.
- A box, a pot, or a boat wears it on its front side.
- A plate of several foods puts it on the biggest piece in front: the salmon nigiri, the tuna block.
- A roll or a rice cone puts it on the rice, and moves a filling above the face.
- A long thin fish puts it on the head end, and the body grows plump enough to hold it.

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
- A gold rim, a sparkle, a glow, or starry eyes, as the ladder below sets out.

A chain has 15 levels, so the extras come in steps:

| Levels | What they show |
| --- | --- |
| 1 to 2 | The food alone or on a leaf. Smile. |
| 3 | Open smile, 9 wide. |
| 4 to 6 | A leaf, board, stand, or plate, and a gloss highlight on glossy food. Open smile, 11 wide. |
| 7 to 9 | Lacquer or ceramic ware, more foods (up to four), garnish, steam. |
| 10 to 12 | A gold rim on the vessel and one `#ffd65c` four-point sparkle in a corner. Open smile, 12 wide. |
| 13 to 15 | Showpieces: a glow of rays behind, two or three sparkles, starry eyes, and a bow, flag, or blossoms. Level 15 gets the brightest glow, with 16 gold rays. |

Keep the silhouette about the same size at every level, so higher levels do not just look bigger. Two chains may both end in a boat. Tell them apart by colour and cargo: the 寿司船 is plain wood with nigiri, the 豪华刺身船 is red lacquer and gold with sashimi.

## Generators

- The generator is a machine that makes things: a container, a rod, a boat. It wears a calm smile and never an open one.
- Show the level 1 item of its chain, so the player can see what it makes. A basket or jar holds an ear of rice. A rod has the little fish on its line, and the fish wears the face, because a rod has no room for one.
- Its seven levels go from humble to fancy to hi-tech. Levels 1 to 3 are plain straw, bamboo, wood, or a simple pole. Levels 4 and 5 are glazed, copper, or carbon, with a gloss highlight. Levels 6 and 7 are machines with a display, buttons, and lights.
- Level 7 glows with cyan rays (`#a8ecf2`) and has no face. A screen shows the chain's level 1 item instead.
- Do not draw a sparkle. The game tile adds its own.

## Do and don't

- Do check the 44px row in the screenshots. If you cannot tell the item or see both eyes at 44px, make the main body bigger.
- Do round every corner. Use `rx` on rectangles and round joins and caps on paths.
- Do tilt a small body up to 22 degrees when that makes it read as alive. The rice ear tilts.
- Don't put more than four foods in one icon.
- Don't draw a face smaller than the sizes above to fit a small area. Move the face instead.
- Don't use pure black, or grey outlines.
- Don't add arms or feet. Those belong to the Q2 超Q版 style that was not chosen.
- Don't put small round bits, such as loose grains, beside a face body at its middle height. They read as hands. Lay them in front of it or on the ground.
- Don't put two small round shapes above a round face body. They read as a bear's ears. 细卷 moved its side rolls down beside the board.
- Do put a boat on a strip of waves. Without water a hull reads as a basket.
- Don't ring a round face body with smaller rounds of the same food. Puffs around one big puff, or a drumstick and a bread slice on top of a roast chicken, read as a bear with ears and paws. 泡芙塔 sets its puffs on a cone of cream, and 法式大餐拼盘 lays its sides on the platter in front.
- Don't stack a soft food in tiers that narrow to a tip. A cream swirl reads as a poop swirl, so 奶油 sits in a pot.
- Don't make both ends of a food dark beside the face. Chocolate-dipped croissant tips read as arms, so 巧克力可颂 wears its chocolate on top.
- Don't draw a point-down triangle with toppings on a plate. It reads as pizza, so 可丽饼 is a cone in a paper wrap.
- Do tell look-alike foods apart by container and shape. 面粉 is a heap with a wheat ear, 牛奶 a bottle, 奶油 a pot. 黄油 is a pale block with a curl on its wrapper, 奶酪 a wedge with holes.
- Do stand a generator's level 1 item in front of the body or above it. Tucked behind, only a sliver shows and it reads as a scrap.

## Not chosen

Q2 超Q版 is in `public/art/styles/q2/` for comparison. It has squat bodies, eyes of `rx="5.6"` with two shines, round blush, stub arms and feet, and a leaf tuft for hair. Its faces read better at 44px, but its rice ear reads as a flower and its bento box reads as a pot. Reuse its bigger eyes in Q1 if 44px faces turn out to be too small in the game.

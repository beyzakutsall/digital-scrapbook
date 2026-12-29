# Progress log

| Milestone | Status |
|---|---|
| Repo, Capacitor Android shell, signed APK workflow (rolling `latest` release) | ✅ |
| Phase 1 — canvas, gestures, paper, layers, text, shapes, palettes, storage, backup | ✅ |
| Journal overview (3D page carousel) & read mode with page turns | ✅ |
| Phase 2 — inventory, offline background removal, die-cut stickers, share-to-app import | ✅ |
| Phase 3 — interactive engine: channels, springs, splines, particles, tilt | ✅ |
| Behaviours: pull-tab, follow-path, appear, spin, flap, 2.5D pop-up, parallax, ambient, burst, peel, scratch-off, sound, shaker | ✅ |
| Modules: aquarium, lava lamp, snow globe | ✅ |
| Pre-loaded Showcase journal | ✅ |
| Editor UI for behaviours / modules / path drawing, voice memo recording | ✅ |
| Pinterest: Share → Scrapbook or paste a pin link (native HTTP, no login) | ✅ |
| Flaps show a real paper back side; shared items filed by source app (Canva / Pinterest) | ✅ |
| SVG / audio assets served as blob URLs on device (correct MIME) | ✅ |
| MORNING_REPORT.md | ✅ |
| Music box module + showcase page 8; cover photo picker | ✅ |

## Phase 4 — book, pop-ups, pens, text, lights (plan: “Dijital Scrapbook — Faz 4 planı”)

| Milestone | Status |
|---|---|
| M0 — over-the-air web updates (Capawesome Live Update, `web-latest` release, rollback), bridge APK with camera / haptics / in-app browser / deep link, settings sheet (sound off by default, haptics, quality, updates), synthesised sound effects | ✅ build 9 |
| M1 — data model v2 (two-page spreads, binding, pop-ups, window cut-outs, night mode), non-destructive migration, “two-page copy” of old journals, page snapshot rasteriser | ✅ |
| M2 — two-page book reader: WebGL page curl (drag any corner, flick, arrows), closed cover that slides to centre, page-edge stacks, stitched spine, shadows; live DOM between turns so everything stays interactive | ✅ |
| M3a — gutter pop-ups: folded book-page vase + bouquet that unfolds with the opening angle (also while the cover opens), sways, reacts to taps and tablet tilt; detailed new flower art (rose, peony, tulip, daisy, eucalyptus, lavender, baby's breath); Showcase book with the bouquet spread | ✅ |
| M3b — Pop-ups panel in the editor (spreads): add vase bouquet / standing card / tunnel, vase shape · height · width · colour, flowers from the inventory with across · rise · size · tilt · timing · sway, live 3D preview with an opening-angle slider; dashed outline shows where a pop-up stands; paper panel edits left / right / both pages | ✅ |
| M4 — pens: 16 pens (ballpoint, fineliner, gel, brush, marker, highlighter, pencil, crayon, chalk, watercolour, glitter gel, neon, metallic, calligraphy nib, stitches, spray), rainbow ink in 4 kinds (rainbow along the line, ribbon bands, palette, shimmering “live”), S Pen pressure, coalesced + predicted points for low latency, palm rejection, S Pen side button erases, stroke eraser, per-pen width memory | ✅ |
| M5 — text: 44 bundled fonts (all checked for Turkish ğ ş ı İ; the few without are marked), font picker showing each font in itself by category, Text tool (tap the page and type right there), double-tap any text to edit in place, 13 lettering looks (label maker, typewriter strip, cut-out letters, rubber stamp, flickering neon, chalk, sticker, highlighted, washi tape, glitter, retro shadow, rainbow) | ✅ |
| M6 — scissors (draw around what to keep: straight, pinking, wavy or deckle blades; “snip… snip…” sound and haptics as you cut), tearing a picture in two along a ragged line with a white paper core, 8 fasteners (staple, paper clips, heart clip, brad, push pin, binder clip, safety pin) that click into place with sound | ✅ |
| M7 — lights: fairy-light strings (twinkle, chase, breathe, party, steady; 5 palettes; tap to switch), marquee bulb frame, candle (tap to blow out — smoke — and relight), sparkles; ☾ lights-off reading mode where everything dims except lights, neon text and neon ink; Showcase book gets a “little lights” spread | ✅ |
| M8 — “Photos” sheet: gallery (multi-select, Android photo picker), camera, files; Pinterest search opens the Pinterest app/browser and pins come back via Share → Scrapbook or a pasted link; Canva picker (Connect API with PKCE — browse your own designs and export only the one you tap; needs the one-time helper in `canva-proxy/`); public-domain museum art search (The Met Open Access, CC0); photo looks (vintage, faded, B&W, warm, cool, film, dreamy) and frames (polaroid, instax, film strip, white border) | ✅ |
| M9 — magic boxes: sandboxed mini-programs on the page (sealed iframe + small SDK: size, saved state, sounds, haptics, tilt); 5 built in (bubble wrap, firefly jar, rainy window you wipe, confetti popper, make-a-wish dandelion); “Copy a prompt for Claude” + paste-and-run code editor; content packs from the repo’s `packs/` folder appear in the app with no update at all (first: wind chime); Showcase book gets a magic-box spread; page turns never get stuck on pages that can’t be pictured | ✅ |
| M3c — peek-through windows (circle, heart, arch, rectangle, star) cut in a right-hand page: you see the next page through it, and after turning the same hole shows the page you came from; they stay see-through while the page turns; softer gutter shading | ✅ |
| Polish — tape tool (pull a strip of washi tape across the page, with sound), ribbon bookmark with a swinging heart charm, WebGL layer idles when nothing moves, Showcase book gets a “pens & letters” sampler spread (existing Showcase books receive it without losing changes) | ✅ |

## Phase 5 — paper engineering & 3D (plan: “Dijital Scrapbook — Faz 5 Gelişim Raporu ve Yol Haritası”)

### Faz 5.1 — paper material, cutting and sticking down (DOM engine)

| Milestone | Status |
|---|---|
| M1 — data model v3: `lift`, `mount`, `material` (kind, thickness, back colour, curled corner), `cut` (outlines + torn stretches), `holes`, `attachTo`, `fastener`; migration keeps old pages pixel-identical (only names which picture is a metal fastener); unit tests for migration, cut geometry and fasteners (30 tests) | ✅ |
| M2 — paper on the page: two-part shadow (sharp contact + soft cast, always falling away from the top-left light whatever the rotation), cut edge with thickness (cardstock shows its edge), pop-dots that slide and shift their shadow when the tablet tilts, corner tape and photo corners, peeled-up corners showing the paper’s back, puffy and epoxy stickers with a dome of light that moves with tilt | ✅ |
| M3 — non-destructive scissors for everything (photos, paper, stickers, writing, drawings, groups): scissors keep the inside (4 blades), the craft knife lifts out a piece and leaves a window, tearing splits anything in two with a fibrous white core; cut outlines are editable with handles (drag a point, drag a midpoint to add one), one undo takes a cut back, “remove last / all cuts”, optional flatten for photos; windows (circle, heart, arch, rectangle, star, free) on any paper layer, on either page | ✅ |
| M4 — washi tape: see-through (multiplies into the paper), soft creases, torn ends that are never the same twice; clips in two parts — the back leg goes under the paper, the front lies on top; dropped on a paper’s edge a clip grips it and follows it when the paper moves or turns | ✅ |
| Showcase book gets a “kağıt & makas” spread (existing books receive it without losing changes) | ✅ |
| M5 — the whole interface in Turkish (rail, panels, inspector, library, settings, reader, notices, interactions, modules, pens, lettering looks); the Inspector in three tabs (Stil · Kağıt · Etkileşim), the Pop-up panel in Pop-up’lar / Sayfa penceresi and Şekil · Parçalar · Zamanlama (with “spread the timing” for a whole bouquet); handles on the page: peel a corner (paper rustle and haptic ticks that follow the pen’s speed) and lift a piece off the page; cut-away parts and windows let touches through to what is underneath; ring binding as a second Cover option (holes along the inner edges, metal rings over the gutter, no ribbon) — 3D rings follow in 5.3 | ✅ |
| Deferred on purpose: moving pop-up pieces directly on the page → Faz 5.3 (pop-up editing moves onto the main canvas in 3D there) | — |

### Faz 5.2 — live 3D page, no whole-spread snapshots

| Milestone | Status |
|---|---|
| Layer rasterizer: every layer is its own picture, keyed by a hash of its content (moving, turning or resizing never re-draws it); pictures are made in batches (laid side by side off-screen, captured once, cut apart) and kept in a 180 MB least-recently-used cache; warm-ups pause while a page is turning | ✅ |
| Spread composer: paper + layer pictures put together with canvas drawing (blend modes, opacity, page-space lift shadows, windows cut through); a turn starts at once with what is ready and fills in as pictures arrive | ✅ |
| 3D stage: pop-dots, high lifts and flaps are rigid cards standing off the paper — on the curling leaf (both sides) and on the pages under it — each with a soft contact shadow on the paper below; the light follows the tablet's tilt (folds and curls change tone, a flat page keeps its colour) | ✅ |
| Magic boxes send a picture of themselves (their canvases over a picture of their page) every few seconds and on touch, so a turn shows their latest look instead of a placeholder | ✅ |
| Developer counter (Settings → Performans): frame rate while turning, texture memory, pictures made / served from cache, last batch time | ✅ |
| Edit → Canlı 3D önizleme (cube button): the page in 3D over the editing canvas, pieces at their heights with shadows, pop-ups standing; drag to turn the book, double-tap to look from above, “Kitap açısı” folds the left page from 90° to 180°; closing keeps selection and zoom | ✅ |
| Note: the leaf curl stays on the CPU (616 vertices, well under a millisecond); the plan's shader move gave nothing measurable, so it was left out | — |


### Faz 5.3 — paper engineering

| Milestone | Status |
|---|---|
| Fold solver (`book/paper-eng/folds.ts`): box pleat (walls stay parallel to the middle of the opening, the front folds at its crease and lies flat when the book shuts), shadow-box layer spacing, accordion bellows, staged sequences; 7 unit tests | ✅ |
| Box pleat pop-up: a box standing across the gutter, its front picture running over both halves of the crease, each face lit on its own; leans a little with the tablet | ✅ |
| Shadow box and accordion tunnel: cut-out layers standing one behind another inside walls (solid or folding bellows), on either page; they spread out as the book opens and collapse as it closes; tilting slides the layers against each other | ✅ |
| Paper mechanisms on the page: pull-tab waterfall (cards fall over one after another), envelope (flap opens, card slides out), petal album (4/6/8 petals open in turn around a photo); flaps get a picture on their back and a visible paper edge | ✅ |
| Pop-up editing in 3D: Pop-up → “3D’de düzenle” opens the full-size 3D scene; drag a piece to move it, drag a box to move the whole structure, drag empty space to turn the book; one undo takes a move back | ✅ |
| 3D metal rings when the binding is rings | ✅ |
| Showcase book gets three spreads — “kutular” (koi pond shadow box + three box pleats), “çay saati” (tea-time tunnel with bellows, an envelope, a lift-up menu flap), “çek · aç · çevir” (waterfall + petal album); all artwork original | ✅ |
| Fixes found on the way: a piece lying on a lifted card (words on a flap) now rides with it in 3D instead of being hidden; taps on words or stickers lying over a flap reach the flap; two-sided paper (envelope lining, petals, waterfall backs) shows the right side in turning pictures too | ✅ |

### Faz 5.4 — 3D models, unfolding, past the edges, animation studio

| Milestone | Status |
|---|---|
| 3D library (Ekle → 3D modeller): four shelves — Kitaplığım (on the tablet), Uygulama (the repo’s `packs/3d`, appears without an update; a copy ships with the app for offline), Poly Pizza (API v1.1, the user’s own key in Ayarlar → 3D modeller) and Icosa Gallery (no key) — with search, categories, a turning preview, credit line and an “anim” badge; downloads are kept on the tablet as .glb with their author and licence, so they open offline | ✅ |
| Bring your own: .glb, .gltf (+ .bin and textures), .obj (+ .mtl and textures) from files or a link; everything is stored as one .glb. Loaders: GLTFLoader with Draco (decoder shipped in the app) and meshopt, OBJ/MTL; models are centred and sized the same way; thumbnails drawn off-screen | ✅ |
| Eight original models made in code (`tools/makeModels.ts`, CC0): butterfly and bird with a wing-flap clip, blossom branch, mushroom, hot-air balloon, paper boat, teacup, star | ✅ |
| Model layer on the page: front faces the reader, depth comes out of the paper; poses (Karşıdan, Ayakta, Yatık, Yandan, Üstten) and three turn sliders, height above the paper; drawn straight-on in the editor, as real 3D in the reader, the live 3D preview and while pages turn | ✅ |
| Unfold: flat while the book is shut, rising as it opens and in step with every page turn (on the leaf, the angle between its two sides decides) | ✅ |
| Out of the edges: a model may reach past the page, casting its shadow on the desk; as the book closes it is pulled back inside the page and folds flat | ✅ |
| 3D pop-up’a çevir (Inspector): a photo, cut paper, drawing or words becomes a thick card (outline traced from the picture, picture on the front, paper back and edges), a layered V-fold, or — with several pieces selected — a free scene in depth | ✅ |
| Animation Studio: clips inside the model, six moves (spin, float, sway, spring, pulse, orbit) with speed, amount and delay, a path drawn with the S Pen, triggers (book open past an angle, always, tap, tilt), together or one after another, repeat | ✅ |
| Backups include the 3D library; 10 new unit tests (moves, paths, triggers) — 47 in all | ✅ |
| Showcase book gets a “üç boyut” spread: a butterfly that lifts off and follows its drawn path, a mushroom that springs when tapped, a blossom branch over the top edge, a floating balloon, a teacup, a photo made into a thick card and a rose as a layered V-fold | ✅ |

### Faz 5.5 — things that move when you poke them, and the stamp punch

Ideas taken from an open-source yearbook (“dokununca açılan çiçek”) and a journal app’s stamp punch; all code and artwork are new and original.

| Milestone | Status |
|---|---|
| Açan kağıt çiçek (module `bloom`): a bud of cut-paper petals (5/6/8 petals, 2 or 3 rings, round / heart / pointed tips) that unfurls ring by ring on its own springs when tapped, revealing a hexagonal or round card with a photo or words; folds shut inner petals first. 3D with paper grain, pale undersides, soft shadow on the page; can open by itself when the page is shown | ✅ |
| Shared off-screen paper renderer (`engine/modules/paper3d.ts`): one WebGL context with shadows for every 3D paper module on a page, each copied into its own 2D canvas so page pictures for turning see an ordinary canvas | ✅ |
| Buruşuk kağıt (module `crumple`): a crumpled paper ball that opens out — middle first, corners last, folds fading — into a flat photo, and scrunches back up | ✅ |
| Yırtma şeridi (module `tearstrip`): a photo with a perforated strip; drag down to tear it off (ragged edges with the white paper core, the loose end curling), let go past two thirds and it tears through, the halves part and the picture underneath is revealed | ✅ |
| Uçak penceresi (module `planewindow`): the blind slides up on a tap or a push to show the view (a photo, or sky and clouds); it nudges now and then while shut | ✅ |
| Döner telefon içindekiler (module `dial`): turn a finger hole to the stop, it whirs back clicking and the book riffles leaf by leaf to the spread set for that number | ✅ |
| Behaviours: Çevrilen kart (`flip`, a two-sided card turning about its middle, postcard back with lines and a stamp box, or a picture) and Asılı salınım (`swing`, pendulum on a pin with an elastic string, push it or tap it, breeze and tilt) | ✅ |
| Envelope holds up to three cards that come out one after another and fan open | ✅ |
| Lettering: Boncuk harfler (each letter on a pearly bead on a thread) and Kağıt fişler (each word on a little paper slip) | ✅ |
| Pul zımbası (Ekle → Pul zımbası, or Inspector → “Pul zımbasına koy” on a photo): the photo slides into a craft punch; drag and pinch it in the window, choose square / portrait / landscape / round, paper border, thin frame, a value and a postmark with the date; press and the stamp drops onto the page with a perforated edge and a shadow (PNG kept in Stickers) | ✅ |
| Fix: flaps and flip cards show the right side by hand (Chrome’s backface-visibility was unreliable on paper with filters) and no longer wipe the paper’s shadow while turning | ✅ |
| Showcase book gets two spreads — “DOKUN” (the flower, tear strip, plane window) and “içindekiler” (the dial, crumpled note, postcard, swinging tag, a punched stamp); 4 new unit tests — 51 in all | ✅ |

### Faz 5.6 — realistic elements, real-looking papers, pins into stickers

| Milestone | Status |
|---|---|
| Element studio (`tools/elements`): each element is built in code (three.js: metal, wax, plastic, felt, paper with fibres and folds, twine, satin) and photographed straight from above with soft window light and its shadow; `pack.py` writes WebP files and an index into `public/elements` (49 elements, ~2 MB). All original, free to use | ✅ |
| The pack: wax seals (red, gold), sewing buttons (wood, white, red), paper clips, binder clip, push pins, safety pins, brad, staple, paper roses and peony, five paper flowers, pressed daisy / flowers / fern / lavender, felt heart, puffy heart, seashell, starfish, tickets, kraft tags with twine, labels, envelopes, sticky note, notebook page, polaroid frame, lace doily, film strip, four washi strips, bouquet wrap with a satin bow, folded paper leaves | ✅ |
| On start the pack goes into the inventory (Stickerlar · Washi · Çerçeveler, tag #gerçekçi) once per pack version; the Showcase's old drawings (bouquet flowers, wrap and leaves, roses, peony, daisy, lavender, pressed flowers, heart, shell, starfish, gift tag) are swapped for the new pictures with the same proportions, so every page using them changes in place | ✅ |
| Fasteners on the page are photographed too, in two parts (a clip's back leg still goes under the paper it holds) | ✅ |
| Papers redone: each texture is a lit relief (pulp, fibres, weave, tooth, creases) with its own tones and printing, 1024 px tiles; new: Eski mektup (old handwriting), Pötikare, Çizgili kumaş, Buruşuk, Mantar pano | ✅ |
| Washi tape gets mulberry-paper fibres | ✅ |
| Pins into stickers: a pin that arrives (share or link) has its background removed — a flood fill for plain backgrounds, the on-device model for photos, kept as is if already cut out — and a sheet of many elements is split into one sticker per piece (Stickerlar); optional white edge. Settings → Pinterest; any picture in the inventory: “Parçalara ayır” | ✅ |

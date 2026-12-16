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


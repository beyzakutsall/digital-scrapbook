# Digital Scrapbook

A personal, offline-first scrapbooking & interactive art-journal app for an Android tablet.

## Install on the tablet
Every push to `main` builds a signed APK. On the tablet open
**https://github.com/beyzakutsall/digital-scrapbook/releases/latest/download/scrapbook.apk**,
then tap Install (allow "install unknown apps" for your browser once).
New builds install over the old one and keep your journals.

## Stack
Capacitor 9 (Android shell) · React 19 + TypeScript · Vite · zustand.
Pages render as a GPU-composited DOM scene graph (CSS transforms, blend modes,
SVG clip masks, CSS 3D). Interactive pieces are self-contained plug-in modules
(`src/engine/modules.ts`) that can host their own canvas / WebGL / physics.

## Layout
- `src/model` — JSON document model (journal → pages → layers)
- `src/storage` — local files (Capacitor Filesystem / IndexedDB on desktop), zip backup
- `src/render` — page, layer, paper, cover rendering
- `src/editor` — gesture canvas, selection handles, panels
- `src/overview` — 3D page carousel; `src/reader` — book mode with page turns
- `src/engine` — interactive module registry (Phase 3)

## Develop
```
npm install
npm run dev          # desktop browser
npm run build && npx cap sync android
```

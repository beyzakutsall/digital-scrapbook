import { create } from 'zustand';
import { canvasW, cloneLayer, groupLayer, inkLayer, isSpread, newJournal, newPage, uid } from '../model/factory';
import { toSpreadCopy } from '../model/migrate';
import type { Blade, InkLayer, Journal, JournalSummary, Layer, Page, Palette, Stroke, Transform } from '../model/types';
import { rot } from '../lib/geometry';
import { followAttached } from '../lib/attach';
import { DEFAULT_SETTINGS, journalsRepo, palettesRepo, settingsRepo, summarize, type Settings } from '../storage/repo';

export type Tool = 'select' | 'eyedropper' | 'draw' | 'erase' | 'text' | 'tape';
export type Mode = 'edit' | 'play';
export type Panel = 'none' | 'assets' | 'layers' | 'paper' | 'text' | 'shapes' | 'palettes' | 'pages' | 'cover' | 'inspector' | 'popups' | 'import' | 'models' | 'anim3d';

export interface View {
  zoom: number;
  x: number;        // screen-space offset of page centre from viewport centre
  y: number;
  rotation: number; // degrees
}

interface State {
  screen: 'library' | 'overview' | 'editor';
  library: JournalSummary[];
  journal: Journal | null;
  pageIndex: number;
  selection: string[];
  tool: Tool;
  mode: Mode;
  panel: Panel;
  view: View;
  palettes: Palette[];
  settings: Settings;
  activeColor: string;
  past: Journal[];
  future: Journal[];
  toast: string | null;
  /** Full-screen progress message for long on-device jobs (background removal…). */
  busy: string | null;
  /** Bumped whenever the asset inventory changes, so views can reload it. */
  assetsVersion: number;
  saving: boolean;
  /** Called when the eyedropper picks a colour; null = just set activeColor. */
  eyedropTarget: ((c: string) => void) | null;
  /** Drawing a motion path for a behaviour: points are page coordinates. */
  pathEdit: { layerId: string; behaviorId: string; points: [number, number][] } | null;
  /** Drawing a 3D model's motion path with the pen: the next stroke becomes its path. */
  motionDraw: { layerId: string; z: number } | null;
  /** The stamp punch is open: a photo to punch (and a picture on the page it replaces). */
  punch: { assetId?: string; replace?: string } | null;
  /** Text box being typed into right on the page. */
  editingText: string | null;
  /** Scissors / tearing a picture: the next stroke on the page is the cut. */
  scissors: { layerId: string; mode: 'cut' | 'knife' | 'tear'; blade: Blade } | null;
  /** Canlı 3D önizleme over the editing canvas ('popups': pieces can be dragged). */
  preview3d: null | 'view' | 'popups';
  /** Editing the handles of a cut outline (index into layer.cut.keep). */
  cutEdit: { layerId: string; index: number } | null;
}

interface Actions {
  boot(): Promise<void>;
  /** Write the open journal now (app going to background). */
  flushSave(): Promise<void>;
  refreshLibrary(): Promise<void>;
  createJournal(title: string, w: number, h: number, layout?: Journal['layout']): Promise<void>;
  makeSpreadCopy(id: string): Promise<void>;
  openJournal(id: string): Promise<void>;
  closeJournal(): void;
  deleteJournal(id: string): Promise<void>;
  duplicateJournal(id: string): Promise<void>;

  /** Snapshot for undo. Call once at the start of a gesture, then mutate live. */
  checkpoint(): void;
  /** Mutate the open journal. `snapshot` pushes an undo step first. */
  mutate(fn: (j: Journal) => void, snapshot?: boolean): void;
  undo(): void;
  redo(): void;

  page(): Page | null;
  setPage(i: number): void;
  addPage(after?: number): void;
  duplicatePage(i: number): void;
  deletePage(i: number): void;
  movePage(from: number, to: number): void;

  findLayer(id: string): Layer | null;
  addLayer(l: Layer): void;
  updateLayer(id: string, patch: Partial<Layer> | ((l: Layer) => void), snapshot?: boolean): void;
  /** Fast path for gestures: replaces top-level layer transforms without deep-cloning the journal. */
  /** Cheap per-frame patch of top-level layers (no undo step, no deep copy). */
  liveTransforms(updates: Record<string, Partial<Layer>>): void;
  deleteSelection(): void;
  duplicateSelection(): void;
  reorder(id: string, dir: 'up' | 'down' | 'top' | 'bottom'): void;
  moveLayerTo(id: string, index: number): void;
  groupSelection(): void;
  ungroup(id: string): void;

  select(ids: string[]): void;
  setTool(t: Tool): void;
  setMode(m: Mode): void;
  setPanel(p: Panel): void;
  setView(v: Partial<View>): void;
  fitView(viewportW: number, viewportH: number): void;
  setActiveColor(c: string): void;
  savePalettes(p: Palette[]): void;
  updateSettings(s: Partial<Settings>): void;
  notify(msg: string): void;
  startEyedrop(target: ((c: string) => void) | null): void;
  /** Adds a finished stroke to the ink layer on top of the page (making one if needed). */
  addStroke(stroke: Stroke): void;
  /** Removes strokes (by id) from the current page's ink layers. */
  eraseStrokes(ids: string[], snapshot: boolean): void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
/** Bump when the Showcase book gains a spread (5: pens & letters, 6: paper & scissors). */
const SHOWCASE_VERSION = 9;
let bootPromise: Promise<void> | null = null;
const HISTORY = 80;

/** Walk a layer tree. */
function findIn(layers: Layer[], id: string): { list: Layer[]; index: number } | null {
  for (let i = 0; i < layers.length; i++) {
    if (layers[i].id === id) return { list: layers, index: i };
    const l = layers[i];
    if (l.kind === 'group') {
      const r = findIn(l.children, id);
      if (r) return r;
    }
  }
  return null;
}

export const useStore = create<State & Actions>((set, get) => {
  const scheduleSave = () => {
    clearTimeout(saveTimer);
    set({ saving: true });
    saveTimer = setTimeout(async () => {
      const j = get().journal;
      if (j) await journalsRepo.save(j);
      set({ saving: false });
    }, 600);
  };

  const curPage = () => {
    const { journal, pageIndex } = get();
    return journal?.pages[pageIndex] ?? null;
  };

  return {
    screen: 'library',
    library: [],
    journal: null,
    pageIndex: 0,
    selection: [],
    tool: 'select',
    mode: 'edit',
    panel: 'none',
    view: { zoom: 0.5, x: 0, y: 0, rotation: 0 },
    palettes: [],
    settings: { ...DEFAULT_SETTINGS },
    activeColor: '#d98e73',
    past: [],
    future: [],
    toast: null,
    busy: null,
    assetsVersion: 0,
    saving: false,
    eyedropTarget: null,
    pathEdit: null,
    motionDraw: null,
    punch: null,
    editingText: null,
    scissors: null,
    cutEdit: null,
    preview3d: null,

    boot() {
      bootPromise ??= (async () => {
      const [palettes, settings] = await Promise.all([palettesRepo.list(), settingsRepo.load()]);
      set({ palettes, settings });
      await get().refreshLibrary();
      if (settings.showcaseMade && settings.showcaseVersion >= 4 && settings.showcaseVersion < SHOWCASE_VERSION) {
        // newer spreads go into the existing Showcase book, keeping any changes made to it
        try {
          const { upgradeShowcaseBook } = await import('../showcase/showcase');
          for (const j of get().library) {
            if (j.title !== 'Showcase book') continue;
            const full = await journalsRepo.load(j.id);
            if (full) await upgradeShowcaseBook(full);
          }
          get().updateSettings({ showcaseVersion: SHOWCASE_VERSION });
          await get().refreshLibrary();
        } catch (e) {
          console.warn('showcase upgrade', e);
        }
      } else if (!settings.showcaseMade || settings.showcaseVersion < 4) {
        const { createShowcaseBook } = await import('../showcase/showcase');
        try {
          // replace an older, untouched Showcase book instead of adding a second one
          for (const j of get().library) {
            if (j.title === 'Showcase book') {
              const full = await journalsRepo.load(j.id);
              if (full && full.updatedAt - full.createdAt < 5000) await journalsRepo.remove(j.id);
            }
          }
          await createShowcaseBook();
          get().updateSettings({ showcaseMade: true, showcaseVersion: SHOWCASE_VERSION });
          await get().refreshLibrary();
        } catch (e) {
          console.error('showcase', e);
        }
      }
      // the realistic element pack (and the redrawn Showcase pictures) into the inventory
      try {
        const { syncElementPack } = await import('../lib/elementPack');
        const v = await syncElementPack(get().settings.elementsVersion ?? 0);
        if (v != null) {
          get().updateSettings({ elementsVersion: v });
          set((st) => ({ assetsVersion: st.assetsVersion + 1 }));
        }
      } catch (e) {
        console.warn('element pack', e);
      }
      })();
      return bootPromise;
    },
    async flushSave() {
      clearTimeout(saveTimer);
      const j = get().journal;
      if (j) await journalsRepo.save(j);
      set({ saving: false });
    },
    async refreshLibrary() {
      set({ library: await journalsRepo.list() });
    },
    async createJournal(title, w, h, layout = 'spread') {
      const j = newJournal(title || 'Untitled journal', w, h, layout);
      await journalsRepo.save(j);
      await get().refreshLibrary();
      await get().openJournal(j.id);
    },
    async openJournal(id) {
      const j = await journalsRepo.load(id);
      if (!j) return;
      set({ journal: j, pageIndex: 0, selection: [], past: [], future: [], screen: 'overview', mode: 'edit', panel: 'none' });
    },
    closeJournal() {
      const j = get().journal;
      clearTimeout(saveTimer);
      if (j) void journalsRepo.save(j).then(() => get().refreshLibrary());
      set({ journal: null, screen: 'library', selection: [] });
    },
    async deleteJournal(id) {
      await journalsRepo.remove(id);
      await get().refreshLibrary();
    },
    async makeSpreadCopy(id) {
      const j = await journalsRepo.load(id);
      if (!j || isSpread(j)) return;
      await journalsRepo.save(toSpreadCopy(j));
      await get().refreshLibrary();
    },
    async duplicateJournal(id) {
      const j = await journalsRepo.load(id);
      if (!j) return;
      const copy: Journal = { ...structuredClone(j), id: uid(), title: `${j.title} (copy)`, updatedAt: Date.now() };
      copy.cover = { ...copy.cover, title: copy.title };
      await journalsRepo.save(copy);
      await get().refreshLibrary();
    },

    checkpoint() {
      const j = get().journal;
      if (!j) return;
      set((s) => ({ past: [...s.past.slice(-HISTORY + 1), structuredClone(j)], future: [] }));
    },
    mutate(fn, snapshot = true) {
      const j = get().journal;
      if (!j) return;
      if (snapshot) get().checkpoint();
      const next = structuredClone(j);
      fn(next);
      next.updatedAt = Date.now();
      set({ journal: next });
      scheduleSave();
    },
    undo() {
      const { past, journal } = get();
      if (!past.length || !journal) return;
      const prev = past[past.length - 1];
      set((s) => ({
        past: s.past.slice(0, -1), future: [structuredClone(journal), ...s.future],
        journal: prev, pageIndex: Math.min(s.pageIndex, prev.pages.length - 1),
      }));
      scheduleSave();
    },
    redo() {
      const { future, journal } = get();
      if (!future.length || !journal) return;
      const next = future[0];
      set((s) => ({
        future: s.future.slice(1), past: [...s.past, structuredClone(journal)],
        journal: next, pageIndex: Math.min(s.pageIndex, next.pages.length - 1),
      }));
      scheduleSave();
    },

    page: curPage,
    setPage(i) {
      const j = get().journal;
      if (!j) return;
      set({ pageIndex: Math.max(0, Math.min(j.pages.length - 1, i)), selection: [] });
    },
    addPage(after) {
      const at = (after ?? get().pageIndex) + 1;
      get().mutate((j) => {
        const prev = j.pages[at - 1];
        j.pages.splice(at, 0, newPage(prev ? { texture: prev.paper.texture, color: prev.paper.color, edge: prev.paper.edge } : {}, isSpread(j)));
      });
      set({ pageIndex: at, selection: [] });
    },
    duplicatePage(i) {
      get().mutate((j) => {
        const copy = structuredClone(j.pages[i]);
        copy.id = uid();
        copy.layers = copy.layers.map(cloneLayer);
        j.pages.splice(i + 1, 0, copy);
      });
      set({ pageIndex: i + 1 });
    },
    deletePage(i) {
      const j = get().journal;
      if (!j || j.pages.length <= 1) return;
      get().mutate((jj) => void jj.pages.splice(i, 1));
      set((s) => ({ pageIndex: Math.min(s.pageIndex, (s.journal?.pages.length ?? 1) - 1), selection: [] }));
    },
    movePage(from, to) {
      get().mutate((j) => {
        const [p] = j.pages.splice(from, 1);
        j.pages.splice(to, 0, p);
      });
      set({ pageIndex: to });
    },

    findLayer(id) {
      const p = curPage();
      if (!p) return null;
      const r = findIn(p.layers, id);
      return r ? r.list[r.index] : null;
    },
    addStroke(stroke) {
      const { pageIndex, journal } = get();
      if (!journal) return;
      const CW = canvasW(journal), H = journal.pageH;
      get().mutate((j) => {
        const pg = j.pages[pageIndex];
        const top = pg.layers[pg.layers.length - 1];
        const fits = top && top.kind === 'ink' && !top.locked && !top.hidden && top.t.rotation === 0 && top.t.scale === 1
          && Math.abs(top.t.x - top.w / 2) < 0.5 && Math.abs(top.t.y - top.h / 2) < 0.5 && top.w === CW && top.h === H;
        if (fits) (top as InkLayer).strokes.push(stroke);
        else pg.layers.push(inkLayer(CW, H, [stroke]));
      });
    },
    eraseStrokes(ids, snapshot) {
      if (!ids.length) return;
      const { pageIndex } = get();
      const gone = new Set(ids);
      get().mutate((j) => {
        const pg = j.pages[pageIndex];
        const walk = (ls: Layer[]) => {
          for (const l of ls) {
            if (l.kind === 'ink') l.strokes = l.strokes.filter((st) => !gone.has(st.id));
            if (l.kind === 'group') walk(l.children);
          }
        };
        walk(pg.layers);
        pg.layers = pg.layers.filter((l) => l.kind !== 'ink' || l.strokes.length > 0);
      }, snapshot);
    },
    addLayer(l) {
      const { pageIndex } = get();
      get().mutate((j) => void j.pages[pageIndex].layers.push(l));
      set({ selection: [l.id], tool: 'select' });
    },
    updateLayer(id, patch, snapshot = true) {
      const { pageIndex } = get();
      get().mutate((j) => {
        const r = findIn(j.pages[pageIndex].layers, id);
        if (!r) return;
        const t0 = r.list[r.index].t;
        if (typeof patch === 'function') patch(r.list[r.index]);
        else r.list[r.index] = { ...r.list[r.index], ...patch } as Layer;
        // whatever is clipped to it comes along
        const follow = followAttached(r.list, id, t0, r.list[r.index].t);
        for (const l of r.list) if (follow[l.id]) l.t = follow[l.id];
      }, snapshot);
    },
    liveTransforms(updates) {
      const { journal, pageIndex } = get();
      if (!journal) return;
      const page = journal.pages[pageIndex];
      const moving = new Set(Object.keys(updates));
      const follow: Record<string, Transform> = {};
      for (const l of page.layers) {
        const t1 = updates[l.id]?.t;
        if (t1) Object.assign(follow, followAttached(page.layers, l.id, l.t, t1, moving));
      }
      const layers = page.layers.map((l) => (updates[l.id] ? ({ ...l, ...updates[l.id] } as Layer)
        : follow[l.id] ? ({ ...l, t: follow[l.id] } as Layer) : l));
      const pages = journal.pages.slice();
      pages[pageIndex] = { ...page, layers };
      set({ journal: { ...journal, pages, updatedAt: Date.now() } });
      scheduleSave();
    },
    deleteSelection() {
      const { selection, pageIndex } = get();
      if (!selection.length) return;
      get().mutate((j) => {
        for (const id of selection) {
          const r = findIn(j.pages[pageIndex].layers, id);
          if (r && !r.list[r.index].locked) r.list.splice(r.index, 1);
        }
      });
      set({ selection: [] });
    },
    duplicateSelection() {
      const { selection, pageIndex } = get();
      const ids: string[] = [];
      get().mutate((j) => {
        for (const id of selection) {
          const r = findIn(j.pages[pageIndex].layers, id);
          if (!r) continue;
          const c = cloneLayer(r.list[r.index]);
          c.t = { ...c.t, x: c.t.x + 40, y: c.t.y + 40 };
          c.locked = false;
          r.list.splice(r.index + 1, 0, c);
          ids.push(c.id);
        }
      });
      set({ selection: ids });
    },
    reorder(id, dir) {
      const { pageIndex } = get();
      get().mutate((j) => {
        const r = findIn(j.pages[pageIndex].layers, id);
        if (!r) return;
        const [l] = r.list.splice(r.index, 1);
        const to = dir === 'up' ? r.index + 1 : dir === 'down' ? r.index - 1 : dir === 'top' ? r.list.length : 0;
        r.list.splice(Math.max(0, Math.min(r.list.length, to)), 0, l);
      });
    },
    moveLayerTo(id, index) {
      const { pageIndex } = get();
      get().mutate((j) => {
        const r = findIn(j.pages[pageIndex].layers, id);
        if (!r) return;
        const [l] = r.list.splice(r.index, 1);
        r.list.splice(Math.max(0, Math.min(r.list.length, index)), 0, l);
      });
    },
    groupSelection() {
      const { selection, pageIndex } = get();
      const p = curPage();
      if (!p || selection.length < 2) return;
      // only top-level layers, kept in stacking order
      const picked = p.layers.filter((l) => selection.includes(l.id));
      if (picked.length < 2) return;
      const g = groupLayer(picked);
      get().mutate((j) => {
        const layers = j.pages[pageIndex].layers;
        const at = layers.findIndex((l) => l.id === picked[picked.length - 1].id);
        j.pages[pageIndex].layers = layers.filter((l) => !selection.includes(l.id));
        j.pages[pageIndex].layers.splice(at - picked.length + 1, 0, g);
      });
      set({ selection: [g.id] });
    },
    ungroup(id) {
      const { pageIndex } = get();
      const ids: string[] = [];
      get().mutate((j) => {
        const r = findIn(j.pages[pageIndex].layers, id);
        if (!r) return;
        const g = r.list[r.index];
        if (g.kind !== 'group') return;
        // bake the group transform into each child
        const kids = g.children.map((c) => {
          const [dx, dy] = rot(c.t.x * g.t.scale, c.t.y * g.t.scale, g.t.rotation);
          ids.push(c.id);
          return {
            ...c,
            opacity: c.opacity * g.opacity,
            t: { ...c.t, x: g.t.x + dx, y: g.t.y + dy, rotation: c.t.rotation + g.t.rotation, scale: c.t.scale * g.t.scale },
          } as Layer;
        });
        r.list.splice(r.index, 1, ...kids);
      });
      set({ selection: ids });
    },

    select(ids) {
      // handles of a cut outline belong to the layer being edited
      set((s) => ({ selection: ids, cutEdit: s.cutEdit && ids.includes(s.cutEdit.layerId) ? s.cutEdit : null }));
    },
    setTool(tool) {
      set({ tool });
    },
    setMode(mode) {
      set({ mode, selection: [], panel: 'none', tool: 'select' });
    },
    setPanel(panel) {
      set((s) => ({ panel: s.panel === panel ? 'none' : panel }));
    },
    setView(v) {
      set((s) => ({ view: { ...s.view, ...v } }));
    },
    fitView(vw, vh) {
      const j = get().journal;
      if (!j) return;
      const zoom = Math.min((vw - 48) / canvasW(j), (vh - 48) / j.pageH);
      set({ view: { zoom, x: 0, y: 0, rotation: 0 } });
    },
    setActiveColor(c) {
      set((s) => {
        const recent = [c, ...s.settings.recentColors.filter((x) => x !== c)].slice(0, 12);
        const settings = { ...s.settings, recentColors: recent };
        void settingsRepo.save(settings);
        return { activeColor: c, settings };
      });
    },
    savePalettes(p) {
      set({ palettes: p });
      void palettesRepo.save(p);
    },
    updateSettings(s) {
      const settings = { ...get().settings, ...s };
      set({ settings });
      void settingsRepo.save(settings);
    },
    notify(msg) {
      set({ toast: msg });
      setTimeout(() => set((s) => (s.toast === msg ? { toast: null } : {})), 2600);
    },
    startEyedrop(target) {
      set({ tool: 'eyedropper', eyedropTarget: target });
    },
  };
});

export { summarize };

// dev builds: let automated checks poke at the state
if (import.meta.env.DEV) (window as unknown as { __store: typeof useStore }).__store = useStore;

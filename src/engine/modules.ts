// Plug-in interactive modules. Each module is a self-contained mini-scene that
// owns a DOM element on the page (it can put a canvas, WebGL, SVG… inside).
// Adding a new one = one file that calls registerModule(); nothing else in the
// app needs to change. Phase 3 adds the aquarium, snow globe, etc.

export interface ModuleContext {
  /** true while the page is in Play mode (interactions live); false while editing. */
  playing: boolean;
  /** Element size in CSS pixels at the current zoom. */
  width: number;
  height: number;
  config: Record<string, unknown>;
  /** The layer this module lives in. */
  layerId?: string;
  /** Persist interactive state (e.g. a scratched-off mask) into the layer config. */
  saveConfig(patch: Record<string, unknown>): void;
  /** In the book reader: turn to a spread (0-based). */
  navigate?(spread: number): void;
}

export interface ModuleInstance {
  update?(ctx: ModuleContext): void;
  destroy(): void;
}

export interface ModuleDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  defaultSize: [number, number];
  defaultConfig: Record<string, unknown>;
  /** Glows: stays bright when the book is read with the lights off. */
  emitsLight?: boolean;
  /** Not listed with the other modules (added another way, e.g. magic boxes). */
  hidden?: boolean;
  mount(el: HTMLElement, ctx: ModuleContext): ModuleInstance;
}

const registry = new Map<string, ModuleDefinition>();

export function registerModule(def: ModuleDefinition) {
  registry.set(def.id, def);
}

export const getModule = (id: string) => registry.get(id);
export const listModules = () => [...registry.values()].filter((m) => !m.hidden);

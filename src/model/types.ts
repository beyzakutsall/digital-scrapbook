// Core document model. Everything a journal contains is plain JSON so it can be
// saved, diffed for undo, and zipped for backup. Binary data (images, fonts,
// audio) lives in the blob store and is referenced by assetId.

export type BlendMode =
  | 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten'
  | 'color-burn' | 'color-dodge' | 'soft-light' | 'hard-light'
  | 'difference' | 'luminosity' | 'color' | 'hue' | 'saturation';

export interface Transform {
  x: number;        // centre of the layer, in page units
  y: number;
  rotation: number; // degrees
  scale: number;    // uniform scale on top of w/h
  flipX?: boolean;
}

export type MaskShape = 'none' | 'circle' | 'rounded' | 'heart' | 'star' | 'scallop' | 'torn' | 'stamp';

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  color: string;
}

/** Attach-anywhere interactive behaviour. Phase 3 fills in the runtime; the
 *  model already carries it so older pages keep working as the engine grows. */
export interface BehaviorSpec {
  id: string;
  type: string;                       // e.g. 'pull-tab', 'flap', 'scratch', 'popup'
  params: Record<string, unknown>;
}

interface LayerBase {
  id: string;
  name: string;
  w: number;
  h: number;
  t: Transform;
  opacity: number;          // 0..1
  blend: BlendMode;
  locked?: boolean;
  hidden?: boolean;
  mask?: MaskShape;
  maskSeed?: number;
  shadow?: Shadow;
  behaviors?: BehaviorSpec[];
}

export interface ImageLayer extends LayerBase {
  kind: 'image';
  assetId: string;
  outline?: { width: number; color: string }; // die-cut sticker border
}

export interface TextLayer extends LayerBase {
  kind: 'text';
  text: string;
  font: string;
  size: number;
  color: string;
  weight: number;
  align: 'left' | 'center' | 'right';
  curve: number;            // -100..100; 0 = straight
  letterSpacing: number;
  lineHeight: number;
  background?: string;
}

export type ShapeType = 'rect' | 'circle' | 'heart' | 'star' | 'scallop' | 'tape' | 'blob' | 'ticket';

export interface ShapeLayer extends LayerBase {
  kind: 'shape';
  shape: ShapeType;
  fill: string;
  stroke: string;
  strokeWidth: number;
  radius: number;
  pattern?: 'none' | 'stripes' | 'dots' | 'grid' | 'gingham';
  patternColor?: string;
  seed: number;
}

export interface GroupLayer extends LayerBase {
  kind: 'group';
  children: Layer[];        // child transforms are relative to the group centre
}

/** A self-contained plug-in (aquarium, snow globe, music box…). */
export interface ModuleLayer extends LayerBase {
  kind: 'module';
  moduleId: string;
  config: Record<string, unknown>;
}

export type Layer = ImageLayer | TextLayer | ShapeLayer | GroupLayer | ModuleLayer;
export type LayerKind = Layer['kind'];

export type PaperTexture =
  | 'plain' | 'kraft' | 'watercolor' | 'dotgrid' | 'grid' | 'lined' | 'vintage' | 'linen' | 'cardstock';

export interface PaperSpec {
  texture: PaperTexture;
  color: string;
  edge: 'clean' | 'torn' | 'deckle';
  seed: number;
}

export interface Page {
  id: string;
  paper: PaperSpec;
  layers: Layer[];          // bottom → top
}

export interface CoverSpec {
  material: 'linen' | 'leather' | 'kraft' | 'velvet' | 'paper';
  color: string;
  title: string;
  titleFont: string;
  titleColor: string;
  imageAssetId?: string;
  strap?: boolean;
}

export interface Journal {
  id: string;
  title: string;
  pageW: number;
  pageH: number;
  cover: CoverSpec;
  pages: Page[];
  createdAt: number;
  updatedAt: number;
}

export interface JournalSummary {
  id: string;
  title: string;
  cover: CoverSpec;
  pageW: number;
  pageH: number;
  pageCount: number;
  updatedAt: number;
}

export interface Palette {
  id: string;
  name: string;
  colors: string[];
  builtIn?: boolean;
}

export interface AssetMeta {
  id: string;
  name: string;
  mime: string;
  kind: 'image' | 'font' | 'audio';
  w?: number;
  h?: number;
  folder?: string;
  tags?: string[];
  source?: 'local' | 'canva' | 'camera' | 'clipboard' | 'generated';
  createdAt: number;
}

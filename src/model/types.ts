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

export type PhotoFilter = 'none' | 'vintage' | 'faded' | 'bw' | 'warm' | 'cool' | 'film' | 'dreamy';
export type PhotoFrame = 'none' | 'polaroid' | 'instax' | 'film' | 'border';

export interface ImageLayer extends LayerBase {
  kind: 'image';
  assetId: string;
  outline?: { width: number; color: string }; // die-cut sticker border
  filter?: PhotoFilter;
  frame?: PhotoFrame;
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
  /** Scrapbook lettering look (label maker, typewriter strip, ransom note…). */
  look?: TextLook;
}

export type TextLook =
  | 'plain' | 'label' | 'typewriter' | 'ransom' | 'stamp' | 'neon' | 'chalk' | 'sticker'
  | 'highlight' | 'washi' | 'glitter' | 'retro' | 'rainbow';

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

export type PenType =
  | 'ballpoint' | 'fineliner' | 'gel' | 'brush' | 'marker' | 'highlighter' | 'pencil' | 'crayon'
  | 'chalk' | 'watercolor' | 'glitter' | 'neon' | 'metallic' | 'calligraphy' | 'stitch' | 'spray';

/** How a stroke is coloured: one colour, or a rainbow that changes as you write. */
export type RainbowMode = 'length' | 'bands' | 'palette' | 'live';

export interface Stroke {
  id: string;
  pen: PenType;
  color: string;
  size: number;             // page units
  opacity: number;          // 0..1
  /** x, y, pressure triples in layer units. */
  pts: number[];
  rainbow?: RainbowMode;
  palette?: string[];       // for rainbow 'palette'
  hue?: number;             // rainbow start hue (deg)
  seed: number;
}

/** Hand-drawn ink: strokes laid over the page (or moved like any other layer). */
export interface InkLayer extends LayerBase {
  kind: 'ink';
  strokes: Stroke[];
}

export type Layer = ImageLayer | TextLayer | ShapeLayer | GroupLayer | ModuleLayer | InkLayer;
export type LayerKind = Layer['kind'];

export type PaperTexture =
  | 'plain' | 'kraft' | 'watercolor' | 'dotgrid' | 'grid' | 'lined' | 'vintage' | 'linen' | 'cardstock';

export interface PaperSpec {
  texture: PaperTexture;
  color: string;
  edge: 'clean' | 'torn' | 'deckle';
  seed: number;
}

/** A paper engineering piece standing up from the gutter of a spread. */
export interface PopupPiece {
  assetId: string;
  /** Position on the standing card, in page units: x across (0 = gutter), y up from the page. */
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
  sway?: number;            // 0..1 how much it sways on its spring
  delay?: number;           // 0..1 when in the opening it appears
}

export interface Popup {
  id: string;
  type: 'vase' | 'vfold' | 'parallel' | 'tunnel';
  /** Where along the gutter it stands (page units from the top). */
  y: number;
  params: Record<string, unknown>;
  pieces: PopupPiece[];
}

export interface WindowCut {
  id: string;
  shape: 'circle' | 'heart' | 'arch' | 'rect' | 'star';
  side: 'left' | 'right';
  x: number; y: number; w: number; h: number;   // page units within the spread canvas
}

export interface Page {
  id: string;
  paper: PaperSpec;
  /** Spread layout: the right-hand page's paper (paper = left page). */
  paperRight?: PaperSpec;
  layers: Layer[];          // bottom → top
  popups?: Popup[];
  windows?: WindowCut[];
  /** Night mode: 0 = daylight, 1 = dark; lights glow through. */
  darkness?: number;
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

export type JournalLayout = 'single' | 'spread';
export type Binding = 'stitched' | 'rings' | 'spiral';

export interface Journal {
  id: string;
  title: string;
  schema?: number;          // 2 = current
  /** single: one page per screen. spread: each entry of `pages` is a two-page spread 2*pageW wide. */
  layout?: JournalLayout;
  binding?: Binding;
  pageW: number;            // width of ONE page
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
  layout?: JournalLayout;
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
  source?: 'local' | 'canva' | 'camera' | 'clipboard' | 'generated' | 'museum' | 'pinterest';
  createdAt: number;
}

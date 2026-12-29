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

/** How a piece is stuck to the page. */
export type MountKind = 'glued' | 'popDot' | 'cornerTape' | 'photoCorners';

/** What a piece is made of: decides its edge, its thickness and its shine. */
export type MaterialKind = 'paper' | 'cardstock' | 'vellum' | 'photo' | 'sticker' | 'puffy' | 'epoxy' | 'acetate';

export type Corner = 'tl' | 'tr' | 'bl' | 'br';

export interface Material {
  kind: MaterialKind;
  /** Visible edge thickness in page units (0 = hairline). */
  thickness?: number;
  /** Colour of the back side (seen on a curled corner or a torn edge). */
  back?: string;
  /** A corner peeled up and folded over, `size` page units along each edge. */
  curl?: { corner: Corner; size: number };
}

export type Blade = 'straight' | 'pinking' | 'wavy' | 'deckle';

/** One outline to keep, in unit coordinates of the layer box (x, y, x, y…). */
export interface CutPath {
  pts: number[];
  blade: Blade;
  seed: number;
}

/** Non-destructive scissors: the original stays, the outlines only hide what was cut away. */
export interface CutSpec {
  /** Every outline is applied (a piece cut from a piece keeps both). */
  keep: CutPath[];
  /** Torn stretches, drawn with the white paper core showing. */
  tears?: { pts: number[]; seed: number; core?: number }[];
}

export type HoleShape = 'circle' | 'heart' | 'arch' | 'rect' | 'star' | 'free';

/** A window cut into a piece; whatever lies under it shows through. Unit coordinates. */
export interface LayerHole {
  id: string;
  shape: HoleShape;
  x: number; y: number; w: number; h: number;
  /** Outline of a free cut, unit coordinates of the layer box. */
  pts?: number[];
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
  /** Height above the paper in page units: draws a contact shadow plus a soft cast one. */
  lift?: number;
  mount?: MountKind;
  material?: Material;
  cut?: CutSpec;
  holes?: LayerHole[];
  /** The layer this one is clipped/pinned to: it follows that layer around. */
  attachTo?: string;
}

export type PhotoFilter = 'none' | 'vintage' | 'faded' | 'bw' | 'warm' | 'cool' | 'film' | 'dreamy';
export type PhotoFrame = 'none' | 'polaroid' | 'instax' | 'film' | 'border';

export interface ImageLayer extends LayerBase {
  kind: 'image';
  assetId: string;
  outline?: { width: number; color: string }; // die-cut sticker border
  filter?: PhotoFilter;
  frame?: PhotoFrame;
  /** A metal fastener (key into FASTENERS): drawn in two parts, the back one under the paper it holds. */
  fastener?: string;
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
  | 'highlight' | 'washi' | 'glitter' | 'retro' | 'rainbow' | 'beads' | 'chips';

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

/**
 * A 3D model on the page (Faz 5.4). The model is fitted into the layer's w × h box as seen
 * from the front (its front faces the reader, its top towards the top of the page); its
 * depth comes out of the paper. `rot3` turns it before it is fitted.
 */
export interface ModelLayer extends LayerBase {
  kind: 'model';
  /** A saved model (the 3D library), or `gen` for one made from a picture on the page. */
  modelId?: string;
  gen?: ModelGen;
  rot3: { x: number; y: number; z: number };
  /** Height of the model's base above the paper, page units. */
  z: number;
  /** Flat while the book is closed; rises out of the page as it opens and as pages turn. */
  unfold: boolean;
  /** May reach past the page edges, casting its shadow on the desk; folds in when the book closes. */
  outOfEdges: boolean;
  anim?: Anim3D;
}

/** Models made from a picture on the page ("3D pop-up'a çevir"). */
export type ModelGen =
  /** the picture's outline pushed out into a thick piece of card */
  | { kind: 'extrude'; assetId: string; depth: number; edge: string; aw: number; ah: number }
  /** copies of the picture standing one behind another on V-folds */
  | { kind: 'vfold'; assetId: string; layers: number; spacing: number; lean: number; aw: number; ah: number }
  /** several pictures placed freely in depth */
  | { kind: 'scene'; items: SceneItem[] };

export interface SceneItem { assetId: string; x: number; y: number; z: number; w: number; h: number; ry: number }

export type Move3DKind = 'spin' | 'float' | 'sway' | 'spring' | 'pulse' | 'orbit';
export interface Move3D { id: string; kind: Move3DKind; speed: number; amount: number; delay: number }

export interface Anim3D {
  /** An animation that came inside the model file. */
  clip?: string;
  clipSpeed?: number;
  moves: Move3D[];
  /** Drawn with the pen: x, y (page units from the layer centre), height triples. */
  path?: { pts: number[]; duration: number; face: boolean };
  /** open: when the book is open past `openAt` degrees; loop: always; tap; tilt: follows the tablet. */
  trigger: 'open' | 'loop' | 'tap' | 'tilt';
  openAt: number;
  /** together: all at once; chain: clip, then the moves one after another, then the path. */
  order: 'together' | 'chain';
  repeat: boolean;
}

export type Layer = ImageLayer | TextLayer | ShapeLayer | GroupLayer | ModuleLayer | InkLayer | ModelLayer;
export type LayerKind = Layer['kind'];

export type PaperTexture =
  | 'plain' | 'kraft' | 'watercolor' | 'dotgrid' | 'grid' | 'lined' | 'vintage' | 'linen' | 'cardstock'
  | 'script' | 'gingham' | 'stripes' | 'crumpled' | 'cork';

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
  type: 'vase' | 'vfold' | 'parallel' | 'tunnel' | 'boxpleat' | 'shadowbox';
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

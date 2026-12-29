// Builds the pre-loaded "Showcase" journal: a playable tour of everything the
// app can do. Safe to run again (assets use fixed ids; a fresh journal is made).

import { groupLayer, imageLayer, inkLayer, modelLayer, newPage, shapeLayer, textLayer, uid } from '../model/factory';
import type { AssetMeta, BehaviorSpec, CutPath, ImageLayer, Journal, Layer, ModuleLayer, Page, Popup, PopupPiece, ShapeLayer, Stroke, TextLayer } from '../model/types';
import { tearSplit } from '../lib/cutpath';
import { FASTENERS } from './fasteners';
import { assetsRepo, journalsRepo } from '../storage/repo';
import { toSpreadCopy } from '../model/migrate';
import * as ART from './art';
import * as FL from './flowers';
import * as PA from './paperArt';
import { MAGIC_EXAMPLES } from '../magic/examples';
import { stampPng } from '../lib/stampCut';

const W = 1240, H = 1754;

const beh = (type: string, params: Record<string, unknown> = {}): BehaviorSpec => ({ id: uid(), type, params });

function withB<T extends Layer>(l: T, ...b: BehaviorSpec[]): T {
  l.behaviors = [...(l.behaviors ?? []), ...b];
  return l;
}

const SVG_ASSETS: Record<string, [string, string, number, number]> = {
  tree: [ART.TREE, 'Christmas tree', 760, 1000],
  star: [ART.STAR, 'Gold star', 240, 230],
  kitten: [ART.KITTEN, 'Santa kitten', 260, 300],
  candy: [ART.CANDY_TAB, 'Candy pull-tab', 140, 200],
  string: [ART.STRING, 'String', 20, 400],
  flake: [ART.SNOWFLAKE, 'Snowflake', 120, 120],
  leaves: [ART.LEAVES, 'Bouquet leaves', 700, 640],
  fpink: [ART.FLOWER_PINK, 'Pink flower', 260, 260],
  fpeach: [ART.FLOWER_PEACH, 'Peach flower', 230, 230],
  flilac: [ART.FLOWER_LILAC, 'Lilac flower', 210, 210],
  fwhite: [ART.FLOWER_WHITE, 'White flower', 180, 180],
  wrap: [ART.WRAP, 'Kraft bouquet wrap', 520, 560],
  shell: [ART.SHELL, 'Shell', 200, 180],
  starfish: [ART.STARFISH, 'Starfish', 200, 200],
  envback: [ART.ENVELOPE_BACK, 'Envelope (back)', 620, 420],
  envfront: [ART.ENVELOPE_FRONT, 'Envelope (front)', 620, 300],
  letter: [ART.LETTER, 'Letter', 540, 520],
  heart: [ART.HEART, 'Heart sticker', 200, 180],
  polaroid: [ART.POLAROID_SKY, 'Golden hour polaroid', 520, 600],
  rose: [FL.rose('#e0637f', '#ffc6d2', '#962a46'), 'Garden rose', 320, 320],
  roseCream: [FL.rose('#f1d3ad', '#fff7ea', '#c08a58'), 'Cream rose', 320, 320],
  peony: [FL.peony('#f29bb4', '#ffe3ec', '#c0507a'), 'Peony', 320, 320],
  tulip: [FL.tulip('#f0845a', '#ffd4b4', '#b0422a'), 'Tulip', 220, 260],
  daisy: [FL.daisy('#ffffff', '#d6cfbf', '#f7c843', '#c4850f'), 'Daisy', 260, 260],
  euca: [FL.eucalyptus(), 'Eucalyptus sprig', 200, 420],
  lavender: [FL.lavender(), 'Lavender', 120, 440],
  breath: [FL.babysBreath(), "Baby's breath", 260, 300],
  pressedPink: [FL.pressed('#e9a0b4', '#a24d6a'), 'Pressed flower', 220, 300],
  pressedBlue: [FL.pressed('#9fb5e0', '#4e6aa8'), 'Pressed flower (blue)', 220, 300],
  tag: [FL.TAG, 'Gift tag', 300, 170],
  koiWater: [PA.KOI_WATER, 'Gölet (arka)', 600, 720],
  koiReeds: [PA.KOI_REEDS, 'Sazlar', 600, 720],
  koiFish: [PA.KOI_FISH, 'Koi balıkları', 600, 720],
  koiPads: [PA.KOI_PADS, 'Nilüfer yaprakları', 600, 720],
  koiFrame: [PA.KOI_FRAME, 'Ay kapısı çerçeve', 600, 720],
  boxStripes: [PA.BOX_STRIPES, 'Kutu ön yüzü (çizgili)', 400, 320],
  boxDots: [PA.BOX_DOTS, 'Kutu ön yüzü (puantiye)', 400, 320],
  boxStar: [PA.BOX_STAR, 'Kutu ön yüzü (yıldız)', 400, 320],
  teaWall: [PA.TEA_WALL, 'Çay duvarı', 640, 600],
  teaTable: [PA.TEA_TABLE, 'Çay masası', 640, 600],
  teaPot: [PA.TEA_POT, 'Demlik', 640, 600],
  teaCups: [PA.TEA_CUPS, 'Fincanlar', 640, 600],
  teaFrame: [PA.TEA_FRAME, 'Kemer çerçeve', 640, 600],
};

const id = (k: string) => `sc-${k}`;

/** Installs the built-in artwork (flowers, stickers…) into the inventory if missing. */
export async function ensureShowcaseAssets() {
  return ensureAssets();
}

async function ensureAssets() {
  const have = new Set((await assetsRepo.list()).map((a) => a.id));
  const folderOf = (k: string) => (['tree', 'leaves', 'wrap', 'envback', 'envfront', 'letter', 'string'].includes(k) ? 'Frames' : 'Stickers');
  for (const [k, [svg, name, w, h]] of Object.entries(SVG_ASSETS)) {
    if (have.has(id(k))) continue;
    const meta: AssetMeta = {
      id: id(k), name, mime: 'image/svg+xml', kind: 'image', w, h, folder: folderOf(k), tags: ['showcase'],
      source: 'generated', createdAt: Date.now(),
    };
    await assetsRepo.put(meta, new Blob([svg], { type: 'image/svg+xml' }));
  }
  for (const [k, f] of Object.entries(FASTENERS)) {
    if (have.has(`fx-${k}`)) continue;
    await assetsRepo.put({
      id: `fx-${k}`, name: f.name, mime: 'image/svg+xml', kind: 'image', w: f.w, h: f.h, folder: 'Stickers', tags: ['fastener'],
      source: 'generated', createdAt: Date.now(),
    }, new Blob([f.svg], { type: 'image/svg+xml' }));
  }
  if (!have.has(id('stamp'))) {
    // a stamp punched from the golden-hour picture, to show what the punch makes
    try {
      const url = URL.createObjectURL(new Blob([ART.POLAROID_SKY], { type: 'image/svg+xml' }));
      const pic = new Image();
      pic.src = url;
      await pic.decode();
      const { blob, w, h } = await stampPng(pic, { cx: 0.5, cy: 0.4, zoom: 1.25 }, {
        shape: 'portrait', margin: true, frame: true, value: '25 kr', postmark: '29.12.2026', ink: '#2b3a67', paper: '#fffdf7', seed: 42,
      }, 700);
      URL.revokeObjectURL(url);
      await assetsRepo.put({ id: id('stamp'), name: 'Pul (gün batımı)', mime: 'image/png', kind: 'image', w, h, folder: 'Stickers', tags: ['pul', 'showcase'], source: 'generated', createdAt: Date.now() }, blob);
    } catch (e) { console.warn('showcase stamp', e); }
  }
  if (!have.has(id('teacup'))) {
    try {
      const blob = await (await fetch(new URL('showcase/teacup.jpg', window.location.href))).blob();
      await assetsRepo.put({
        id: id('teacup'), name: 'Teacup photo', mime: 'image/jpeg', kind: 'image', w: 1200, h: 900, folder: 'Photos',
        tags: ['showcase'], source: 'local', createdAt: Date.now(),
      }, blob);
    } catch { /* offline dev server without the file */ }
  }
}

const img = (k: string, x: number, y: number, scale = 1, rot = 0) => {
  const [, name, w, h] = SVG_ASSETS[k] ?? ['', 'Teacup photo', 1200, 900];
  const l = imageLayer(id(k), name, w, h, x, y);
  l.t.scale = scale;
  l.t.rotation = rot;
  return l;
};

const text = (s: string, x: number, y: number, size: number, font = 'Caveat', color = '#3b2f2f', w = 900) => {
  const l = textLayer(x, y, s, font);
  l.size = size;
  l.color = color;
  l.w = w;
  l.h = size * 1.3;
  return l;
};

const tape = (x: number, y: number, rot: number, fill = '#e9a6a6', w = 300) => {
  const l = shapeLayer('tape', x, y, fill);
  l.w = w;
  l.h = 80;
  l.t.rotation = rot;
  return l;
};

function moduleLayer(moduleId: string, x: number, y: number, w: number, h: number, config: Record<string, unknown> = {}): ModuleLayer {
  return {
    id: uid(), name: moduleId, kind: 'module', moduleId, config, w, h,
    t: { x, y, rotation: 0, scale: 1 }, opacity: 1, blend: 'normal',
  };
}

function page(texture: Page['paper']['texture'], color: string, edge: Page['paper']['edge'] = 'clean'): Page {
  return newPage({ texture, color, edge });
}

// ------------------------------------------------------------------- pages

function welcome(): Page {
  const p = page('watercolor', '#f7efe4', 'deckle');
  const title = text('my little showcase', W / 2, 230, 92, 'Homemade Apple', '#7c2d12', 1100);
  title.curve = 22;
  title.h = 260;
  const pol = withB(img('polaroid', 430, 820, 1, -6), beh('peel'));
  pol.shadow = { x: 8, y: 14, blur: 26, color: 'rgba(40,25,10,.3)' };
  const heart = withB(img('heart', 900, 620, 1.1, 10), beh('burst', { shape: 'heart' }), beh('ambient', { kind: 'pulse', speed: 1, amount: 10 }));
  p.layers.push(
    title,
    tape(330, 530, -12, '#bee1e6'),
    pol,
    tape(560, 520, 14, '#fad2e1', 220),
    heart,
    text('tap the heart ♡', 900, 790, 52, 'Caveat', '#b4321f', 420),
    text('peel the photo & stick it somewhere new', 450, 1180, 46, 'Caveat', '#6f6254', 800),
    text('How to play', W / 2, 1330, 64, 'Playfair Display', '#3b2f2f'),
    text('swipe the page to turn it like a real book\ntilt your tablet — some pages have depth\nopen Edit (pencil) to change anything', W / 2, 1500, 44, 'Patrick Hand', '#6f6254', 1000),
  );
  p.layers[p.layers.length - 1].h = 180;
  return p;
}

function studio(): Page {
  const p = page('dotgrid', '#fbfaf6');
  const photo = img('teacup', W / 2, 760, 0.72, 2);
  photo.name = 'Teacup photo';
  photo.shadow = { x: 6, y: 10, blur: 22, color: 'rgba(40,25,10,.28)' };
  const steps = text('1. tap Edit (top right)\n2. tap the photo, then the ⚙ sliders\n3. tap ✂ Remove background\n   …it runs right here on the tablet', W / 2, 1300, 48, 'Patrick Hand', '#3b2f2f', 1000);
  steps.align = 'left';
  steps.h = 260;
  p.layers.push(
    text('The Studio', W / 2, 170, 110, 'DM Serif Display', '#2f3b35'),
    text('background remover · sticker maker', W / 2, 290, 50, 'Caveat', '#c0573e'),
    tape(360, 460, -20, '#cddafd'),
    photo,
    tape(890, 1060, -18, '#fff1c1'),
    steps,
    text('then try “Cut out + sticker border” ✂︎', W / 2, 1600, 44, 'Caveat', '#c0573e', 1000),
  );
  return p;
}

function christmas(): Page {
  const p = page('cardstock', '#173b2c');
  const tree = img('tree', 600, 1000, 1);
  const startX = 330, startY = 1420;
  const path: [number, number][] = [[startX, startY], [470, 1280], [760, 1150], [470, 990], [700, 830], [540, 720], [600, 650]];
  const kitten = withB(img('kitten', startX, startY, 0.8), beh('path', { channel: 'tree', points: path, hop: 14 }));
  const held = withB(
    img('star', startX + 80, startY - 70, 0.32, 12),
    beh('path', { channel: 'tree', points: path.map(([x, y]) => [x + 80, y - 70]), hop: 14 }),
    beh('appear', { channel: 'tree', from: 0.9, to: 0.96, effect: 'fade', sparkle: false, reverse: true }),
  );
  const topStar = withB(img('star', 600, 470, 0.62), beh('appear', { channel: 'tree', from: 0.93, to: 1, effect: 'pop', sparkle: true }));
  const str = img('string', 1070, 1050, 1);
  const tab = img('candy', 1070, 1310, 0.9);
  const pullGroup = withB(groupLayer([str, tab], 'Pull string'), beh('pull', { channel: 'tree', direction: 'down', distance: 300, springBack: false, latch: false }));
  const flakes = [[150, 300, 0.6], [1080, 260, 0.8], [260, 640, 0.4], [1000, 700, 0.5], [130, 1100, 0.7], [1150, 1000, 0.35]].map(([x, y, s], i) =>
    withB(img('flake', x, y, s), beh('ambient', { kind: 'float', speed: 0.6 + i * 0.1, amount: 16 })));
  const title = text('pull the\nstring ↓', 1070, 860, 52, 'Caveat', '#f6e7b0', 300);
  title.h = 140;
  p.layers.push(
    ...flakes,
    text('Merry & Bright', W / 2, 180, 110, 'Homemade Apple', '#f6e7b0', 1100),
    tree, topStar, kitten, held, pullGroup, title,
    text('help the kitten put the star on top', W / 2, 1640, 48, 'Caveat', '#cfe3d4', 900),
  );
  return p;
}

function bouquet(): Page {
  const p = page('vintage', '#efe2c4', 'torn');
  const cx = W / 2;
  const pieces = [
    img('leaves', cx, 760, 1),
    img('fwhite', cx - 230, 600, 1, -12),
    img('flilac', cx + 220, 560, 1, 10),
    img('fpeach', cx - 110, 470, 1, -6),
    img('fpink', cx + 60, 430, 1.05, 4),
    img('fwhite', cx + 40, 700, 0.9, 20),
    img('wrap', cx, 1060, 1),
  ];
  const g = withB(groupLayer(pieces, 'Pop-up bouquet'), beh('popup', { trigger: 'open', depth: 90, stagger: 0.14, tilt: true }));
  p.layers.push(
    text('for you ✿', W / 2, 170, 120, 'Homemade Apple', '#7c2d12', 1000),
    g,
    text('it unfolds when the page opens · tilt the tablet · tap to fold and bloom again', W / 2, 1560, 42, 'Caveat', '#6f6254', 1000),
  );
  return p;
}

function aquarium(): Page {
  const p = page('watercolor', '#e3f0f2');
  const frame = shapeLayer('rect', W / 2, 820, '#c49a6c');
  frame.w = 1000;
  frame.h = 800;
  frame.radius = 60;
  frame.pattern = 'none';
  frame.shadow = { x: 0, y: 14, blur: 30, color: 'rgba(30,50,60,.3)' };
  const tank = moduleLayer('aquarium', W / 2, 820, 900, 700, { fish: 10 });
  tank.mask = 'rounded';
  p.layers.push(
    text('my tiny sea', W / 2, 220, 120, 'Homemade Apple', '#16425b', 1000),
    frame,
    tank,
    withB(img('shell', 230, 1300, 0.9, -15), beh('ambient', { kind: 'sway', speed: 0.8, amount: 8 })),
    withB(img('starfish', 1000, 1310, 0.8, 18), beh('burst', { shape: 'star' })),
    text('tap the glass — the fish dart away', W / 2, 1450, 50, 'Caveat', '#3a7ca5', 1000),
    text('a living page: they keep swimming while you read', W / 2, 1540, 40, 'Patrick Hand', '#6f6254', 1000),
  );
  return p;
}

function secrets(): Page {
  const p = page('kraft', '#c49a6c');
  // hinged flap over a hidden note
  const note = text('psst… you are\ndoing great ♡', 330, 560, 54, 'Caveat', '#b4321f', 440);
  note.h = 150;
  const hiddenCard = shapeLayer('rect', 330, 560, '#fffdf6');
  hiddenCard.w = 460; hiddenCard.h = 320; hiddenCard.radius = 12;
  const flap = withB(shapeLayer('rect', 330, 560, '#e2508c'), beh('flap', { hinge: 'top', angle: 165 }));
  flap.w = 470; flap.h = 330; flap.radius = 12; flap.pattern = 'dots'; flap.patternColor = 'rgba(255,255,255,.45)';
  flap.shadow = { x: 0, y: 6, blur: 12, color: 'rgba(0,0,0,.25)' };
  const flapLabel = text('lift me', 330, 560, 64, 'Caveat', '#fff', 400);
  const flapGroup = withB(groupLayer([{ ...flap, behaviors: [] }, flapLabel], 'Flap'), beh('flap', { hinge: 'top', angle: 165 }));

  // envelope with a pull-out letter
  const back = img('envback', 900, 650, 0.62);
  const letter = withB(img('letter', 900, 600, 0.55), beh('pull', { channel: 'letter', direction: 'up', distance: 260, springBack: false }));
  const front = img('envfront', 900, 740, 0.62);

  // scratch-off ticket
  const ticket = shapeLayer('ticket', 330, 1130, '#fff1c1');
  ticket.w = 480; ticket.h = 220;
  const prize = text('free hug coupon ✦', 330, 1130, 54, 'Special Elite', '#7c2d12', 440);
  const scratch = withB(groupLayer([ticket, prize], 'Scratch ticket'), beh('scratch', { foil: 'holo', brush: 50 }));

  const lamp = moduleLayer('lavalamp', 930, 1220, 300, 540);
  const heart = withB(img('heart', 640, 1480, 0.7, -12), beh('peel'));
  p.layers.push(
    text('little secrets', W / 2, 170, 110, 'Homemade Apple', '#3b2f2f', 1100),
    hiddenCard, note, flapGroup,
    back, letter, front,
    text('pull the letter up', 900, 920, 42, 'Caveat', '#3b2f2f', 500),
    scratch,
    text('scratch with your finger', 330, 1290, 40, 'Caveat', '#3b2f2f', 500),
    lamp,
    text('tap the lava lamp', 930, 1530, 40, 'Caveat', '#3b2f2f', 400),
    heart,
    text('peel me', 640, 1600, 36, 'Caveat', '#3b2f2f', 300),
  );
  return p;
}

function winter(): Page {
  const p = page('linen', '#e7edf3');
  p.layers.push(
    text('let it snow', W / 2, 200, 120, 'Homemade Apple', '#1f3a68', 1100),
    moduleLayer('snowglobe', W / 2, 850, 760, 880),
    text('swipe across the globe (or give the tablet a little shake)', W / 2, 1420, 44, 'Caveat', '#1f3a68', 1000),
    text('every interactive piece is a plug-in — ask Claude for a new one any time', W / 2, 1560, 38, 'Patrick Hand', '#6f6254', 1000),
  );
  return p;
}

function musicBox(): Page {
  const p = page('linen', '#f6e8ec', 'deckle');
  const mb = moduleLayer('musicbox', W / 2, 820, 900, 840);
  mb.shadow = { x: 0, y: 18, blur: 30, color: 'rgba(60,30,40,.25)' };
  p.layers.push(
    text('a little music box', W / 2, 210, 96, 'Homemade Apple', '#7a3e5a', 1100),
    tape(300, 380, -14, '#fad2e1'),
    mb,
    text('turn the golden crank in circles (or just tap) ♪', W / 2, 1380, 48, 'Caveat', '#7a3e5a', 1000),
    text('sound on!', W / 2, 1470, 40, 'Patrick Hand', '#6f6254', 600),
  );
  return p;
}

// ------------------------------------------------------------- the two-page book

const piece = (k: string, x: number, y: number, w: number, h: number, extra: Partial<PopupPiece> = {}): PopupPiece =>
  ({ assetId: id(k), x, y, w, h, sway: 0.5, ...extra });

/** The first spread: a folded book-page vase stands up in the gutter and fills with flowers. */
function bouquetSpread(): Page {
  const p = newPage({ texture: 'vintage', color: '#f3e8d2', edge: 'deckle' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'linen', color: '#f7e6e6' };
  const R = W; // x offset of the right-hand page
  const note = text('every time this book opens,\nthe paper vase unfolds\nand the flowers climb out', 470, 740, 50, 'Caveat', '#5b4636', 760);
  note.h = 200;
  const pressed1 = img('pressedPink', 250, 1190, 1.15, -16);
  const pressed2 = img('pressedBlue', 640, 1290, 0.95, 14);
  const tag = img('tag', 470, 1560, 1.1, -5);
  const tagText = text('with love', 500, 1560, 54, 'Homemade Apple', '#7c2d12', 300);
  tagText.t.rotation = -5;
  const pol = withB(img('polaroid', R + 760, 720, 0.95, 5), beh('peel'));
  pol.shadow = { x: 8, y: 14, blur: 26, color: 'rgba(40,25,10,.3)' };
  const heart = withB(img('heart', R + 1020, 1420, 0.8, 12), beh('burst', { shape: 'heart' }), beh('ambient', { kind: 'pulse', speed: 1, amount: 8 }));
  const help = text('tap a flower ✿\ntilt the tablet', R + 760, 1250, 56, 'Caveat', '#7a3e5a', 600);
  help.h = 160;
  p.layers.push(
    text('for you', 470, 300, 150, 'Homemade Apple', '#7c2d12', 800),
    text('open slowly…', 470, 470, 60, 'Caveat', '#a0522d', 700),
    note,
    pressed1, tape(250, 1010, -24, '#fdf0c4', 200),
    pressed2, tape(660, 1140, 18, '#cddafd', 180),
    tag, tagText,
    tape(R + 640, 380, -14, '#fad2e1', 240),
    pol,
    help,
    heart,
    img('daisy', R + 470, 1500, 0.45, -10),
    text('turn the page to explore →', R + 760, 1650, 40, 'Patrick Hand', '#6f6254', 800),
  );
  const vase: Popup = {
    id: uid(), type: 'vase', y: 1610,
    params: { silhouette: 'vase', height: 690, radius: 250, strips: 30, color: '#fffaf0' },
    pieces: [
      piece('euca', -250, 330, 250, 525, { rot: -26, sway: 0.7 }),
      piece('euca', 250, 300, 235, 495, { rot: 24, sway: 0.7 }),
      piece('lavender', -150, 470, 125, 460, { rot: -11, sway: 0.9 }),
      piece('lavender', 175, 430, 118, 430, { rot: 13, sway: 0.9 }),
      piece('breath', 10, 520, 300, 345, { sway: 0.8 }),
      piece('peony', -125, 230, 300, 300, { delay: 0.08 }),
      piece('rose', 125, 260, 280, 280, { delay: 0.14 }),
      piece('tulip', -10, 390, 190, 225, { delay: 0.18, rot: -4 }),
      piece('daisy', 255, 140, 215, 215, { delay: 0.24, rot: 10 }),
      piece('daisy', -265, 125, 195, 195, { delay: 0.3, rot: -14 }),
      piece('roseCream', 10, 150, 235, 235, { delay: 0.34 }),
    ],
  };
  p.popups = [vase];
  return p;
}

/** Lights: fairy lights, a candle, sparkles, a marquee frame and a neon sign. Read it with the lights off. */
function lightsSpread(): Page {
  const p = newPage({ texture: 'cardstock', color: '#232946', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'cardstock', color: '#2c2f4f' };
  const R = W;
  const neon = text('good night ☾', 560, 560, 120, 'Pacifico', '#ff5fa8', 1000);
  neon.look = 'neon';
  neon.h = 200;
  const lights = moduleLayer('fairylights', W, 200, W * 1.9, 300, { palette: 'warm', pattern: 'twinkle', count: 26, sag: 0.5 });
  const candle = moduleLayer('candle', 300, 1260, 240, 500, { lit: true });
  const candle2 = moduleLayer('candle', 520, 1330, 190, 380, { lit: true, wax: '#f6d6dd' });
  const sparkles = moduleLayer('sparkles', 620, 900, 1000, 420, { density: 16 });
  const pol = img('polaroid', R + 620, 860, 0.9, -3);
  const frame = moduleLayer('marquee', R + 620, 860, 760, 820, { palette: 'warm', pattern: 'chase' });
  const tip = text('tap the bulbs to change how they blink\ntap a candle to blow it out\n☾ (bottom right) turns the lights off', R + 620, 1470, 44, 'Caveat', '#f6e7b0', 1000);
  tip.h = 180;
  p.layers.push(sparkles, neon, candle, candle2, pol, frame, lights, tip,
    text('little lights', 560, 380, 64, 'Patrick Hand', '#f6e7b0', 800));
  return p;
}

/** Magic boxes: sandboxed mini interactions — the endless kind. */
function magicSpread(): Page {
  const p = newPage({ texture: 'dotgrid', color: '#fbf6ee', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'watercolor', color: '#eef3f6' };
  const R = W;
  const box = (id: string, x: number, y: number, scale = 1) => {
    const m = MAGIC_EXAMPLES.find((e) => e.id === id)!;
    const l = moduleLayer('magicbox', x, y, m.w * scale, m.h * scale, { title: m.title, code: m.code, state: {}, light: !!m.light });
    l.name = m.title;
    return l;
  };
  const hint = text('every box is a tiny program — ask Claude for a new one:\nEdit → tap a box → “Copy a prompt for Claude”', W, 1660, 40, 'Patrick Hand', '#6f6254', 1900);
  hint.h = 120;
  p.layers.push(
    text('magic boxes', 620, 150, 110, 'Pacifico', '#7c2d12', 1000),
    box('bubblewrap', 620, 560),
    text('pop them all ↑ (double-tap for a fresh sheet)', 620, 830, 42, 'Caveat', '#6f6254', 900),
    box('confetti', 620, 1260, 0.85),
    box('fireflies', R + 310, 560, 0.95),
    box('dandelion', R + 900, 560, 0.85),
    text('tap the jar · swipe the dandelion', R + 600, 920, 42, 'Caveat', '#6f6254', 900),
    box('rainwindow', R + 620, 1300, 0.85),
    text('wipe the fog with your finger', R + 620, 1590, 40, 'Caveat', '#3b5a73', 800),
    hint,
  );
  return p;
}

// ---- pens & lettering ----------------------------------------------------------------

type P = [number, number, number];
const flat = (pts: P[]) => pts.flatMap(([x, y, p]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(p * 100) / 100]);
const stroke = (pen: Stroke['pen'], pts: P[], color: string, size: number, extra: Partial<Stroke> = {}): Stroke =>
  ({ id: uid(), pen, color, size, opacity: penOpacity[pen] ?? 1, pts: flat(pts), seed: Math.floor(pts.length * 977 + size * 31), ...extra });
const penOpacity: Partial<Record<Stroke['pen'], number>> = { highlighter: 0.42, watercolor: 0.32, marker: 0.9, spray: 0.85 };
const press = (t: number) => 0.35 + 0.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));

function heartPts(cx: number, cy: number, k: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    out.push([cx + 16 * Math.sin(t) ** 3 * k, cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k, press(i / 120)]);
  }
  return out;
}
function starPts(cx: number, cy: number, r: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 4) / 5;
    const x0 = cx + Math.cos(a) * r, y0 = cy + Math.sin(a) * r;
    const a1 = -Math.PI / 2 + ((i + 1) * Math.PI * 4) / 5;
    for (let k = 0; k < 8 && i < 10; k++) out.push([x0 + (cx + Math.cos(a1) * r - x0) * (k / 8), y0 + (cy + Math.sin(a1) * r - y0) * (k / 8), 0.7]);
  }
  return out;
}
function spiralPts(cx: number, cy: number, r: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= 160; i++) {
    const t = i / 160, a = t * Math.PI * 7;
    out.push([cx + Math.cos(a) * r * t, cy + Math.sin(a) * r * t, press(t)]);
  }
  return out;
}
function loopsPts(x0: number, y: number, w: number, n: number, r: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n * 40; i++) {
    const t = i / (n * 40), a = t * n * Math.PI * 2;
    out.push([x0 + t * w - Math.sin(a) * r * 0.9, y - (1 - Math.cos(a)) * r, press(t) * (0.6 + 0.4 * Math.abs(Math.sin(a / 2)))]);
  }
  return out;
}
function wavePts(x0: number, y: number, w: number, amp: number, waves: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    out.push([x0 + t * w, y + Math.sin(t * Math.PI * 2 * waves) * amp, press(t)]);
  }
  return out;
}

/** Pens and lettering: a sampler of inks (rainbow ones too) and text looks. */
function pensSpread(): Page {
  const p = newPage({ texture: 'grid', color: '#fbfaf5', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'kraft', color: '#d9bf94' };
  const R = W;
  const strokes: Stroke[] = [
    stroke('highlighter', wavePts(170, 230, 760, 4, 0.5), '#ffe066', 46),
    stroke('brush', heartPts(330, 640, 11), '#e2508c', 16, { rainbow: 'length', hue: 330 }),
    stroke('glitter', spiralPts(820, 620, 150), '#c9a24a', 10),
    stroke('neon', starPts(330, 1060, 150), '#3fd5ff', 7),
    stroke('calligraphy', loopsPts(560, 1100, 520, 5, 70), '#1f3a68', 18),
    stroke('watercolor', wavePts(150, 1380, 900, 30, 1.5), '#5b8def', 40),
    stroke('gel', wavePts(150, 1480, 900, 20, 3), '#2b2b2b', 18, { rainbow: 'bands' }),
    stroke('crayon', wavePts(150, 1580, 420, 12, 2), '#f08a5d', 16),
    stroke('chalk', wavePts(620, 1580, 420, 12, 2), '#6aa84f', 18),
    stroke('stitch', [[R + 120, 1560, 0.6], [R + 1120, 1560, 0.6]], '#c0392b', 6),
    stroke('spray', wavePts(R + 160, 1660, 900, 10, 1), '#8a6ad6', 46),
    stroke('marker', loopsPts(R + 200, 1200, 820, 3, 50), '#2e7d6b', 14, { rainbow: 'live', hue: 120 }),
  ];
  const ink = inkLayer(2 * W, H, strokes);
  ink.name = 'Pen sampler';
  const look = (t: TextLayer, lk: Partial<TextLayer>) => Object.assign(t, lk);
  const title = text('pens & letters', 560, 180, 110, 'Dancing Script', '#7c2d12', 1000);
  title.name = 'showcase-pens';
  p.layers.push(
    title,
    ink,
    text('rainbow ink changes colour as you write', 560, 905, 40, 'Patrick Hand', '#6f6254', 900),
    look(text('ETİKET', R + 330, 230, 64, 'Courier Prime', '#ffffff', 420), { look: 'label', background: '#c0392b', weight: 700, letterSpacing: 4 }),
    look(text('bugün çok güzeldi', R + 820, 250, 52, 'Special Elite', '#2b2b2b', 560), { look: 'typewriter', background: '#fbf7ec' }),
    look(text('WOW', R + 300, 470, 96, 'Abril Fatface', '#1d1d1d', 380), { look: 'ransom' }),
    look(text('ONAYLANDI', R + 820, 480, 80, 'Bebas Neue', '#b4321f', 560), { look: 'stamp', letterSpacing: 3 }),
    look(text('İstanbul', R + 330, 720, 60, 'Patrick Hand', '#3b2f2f', 420), { look: 'washi', background: '#f7c6d4' }),
    look(text('yay!', R + 830, 720, 110, 'Shrikhand', '#f6e7b0', 500), { look: 'retro', background: '#e2508c' }),
    look(text('gökkuşağı', R + 330, 960, 76, 'Bungee', '#3b2f2f', 560), { look: 'rainbow' }),
    look(text('ışıltı', R + 830, 960, 90, 'Abril Fatface', '#c9a24a', 500), { look: 'glitter' }),
    look(text('önemli not', R + 600, 1400, 56, 'Kalam', '#2b2b2b', 700), { look: 'highlight', background: '#ffe066' }),
  );
  return p;
}

// ---- paper, scissors and how things are stuck down (Faz 5.1) -------------------------

const ellipse = (cx: number, cy: number, rx: number, ry: number, n = 48) =>
  Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * rx, cy + Math.sin((i / n) * Math.PI * 2) * ry]).flat()
    .map((v) => Math.round(v * 10000) / 10000);
const heartUnit = (n = 64) => Array.from({ length: n }, (_, i) => {
  const t = (i / n) * Math.PI * 2;
  const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [0.5 + x / 40, 0.46 - y / 40];
}).flat().map((v) => Math.round(v * 10000) / 10000);

function rect(x: number, y: number, w: number, h: number, fill: string, extra: Partial<ShapeLayer> = {}): ShapeLayer {
  const l = shapeLayer('rect', x, y, fill);
  l.w = w;
  l.h = h;
  return Object.assign(l, extra);
}

function fastener(key: string, x: number, y: number, rot: number, scale = 1): ImageLayer {
  const f = FASTENERS[key];
  const l = imageLayer(`fx-${key}`, f.name, f.w, f.h, x, y);
  l.t.rotation = rot;
  l.t.scale = scale;
  l.fastener = key;
  return l;
}

function paperSpread(): Page {
  const p = newPage({ texture: 'kraft', color: '#d8bd93', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'watercolor', color: '#f6f1e7' };
  const R = W;
  const title = text('kağıt & makas', 600, 150, 104, 'Dancing Script', '#5a3517', 1000);
  title.name = 'showcase-paper';

  // a photo held by photo corners, with a paper clip gripping its top edge
  const photo = img('polaroid', 430, 620, 0.95, -4);
  photo.material = { kind: 'photo' };
  photo.mount = 'photoCorners';
  const clip = fastener('clip', 560, 330, 8, 0.8);
  clip.attachTo = photo.id;

  // a lined card stuck down with corner tape, its corner peeling up
  const card = rect(880, 760, 520, 380, '#fdf8ec', {
    pattern: 'grid', patternColor: 'rgba(120,150,190,.22)', material: { kind: 'cardstock', curl: { corner: 'br', size: 92 }, back: '#efe6d2' },
    mount: 'cornerTape',
  });
  card.t.rotation = 5;
  const cardText = text('pop-dot, köşe bandı,\nkıvrık köşe…', 870, 740, 50, 'Caveat', '#2b3a55', 460);
  cardText.h = 140;
  cardText.t.rotation = 5;

  // a torn strip of pink paper: two halves, white core on the tear
  const strip = rect(470, 1230, 640, 210, '#f2b8c6', { pattern: 'dots', patternColor: 'rgba(255,255,255,.55)', material: { kind: 'paper' }, lift: 3 });
  strip.t.rotation = -3;
  const torn = tearSplit(strip, [strip.t.x + 40, strip.t.y - 160], [strip.t.x - 30, strip.t.y + 160], 2468);
  const strip2: ShapeLayer = { ...structuredClone(strip), id: uid(), name: 'Rect (yırtık)' };
  strip.cut = { keep: [{ pts: torn.one, blade: 'straight', seed: 1 }], tears: [{ pts: torn.line, seed: 2468, core: 1 }] };
  strip2.cut = { keep: [{ pts: torn.two, blade: 'straight', seed: 2 }], tears: [{ pts: torn.line, seed: 2469, core: 0.4 }] };
  // `one` is the half on the left of the tear: pull the halves apart
  strip.t = { ...strip.t, x: strip.t.x - 30, rotation: -5 };
  strip2.t = { ...strip2.t, x: strip2.t.x + 30, rotation: -1 };
  const torntext = text('yırt → beyaz lif kenarı', 470, 1420, 44, 'Patrick Hand', '#5a3517', 700);

  const wash1 = tape(300, 330, -32, '#e9a6a6', 280);
  wash1.seed = 11;
  const wash2 = tape(1060, 560, 24, '#9ec5c9', 240);
  wash2.seed = 7777;
  wash2.pattern = 'grid';

  // right page: a window cut in cardstock with a rose behind it
  const rose = img('rose', R + 330, 560, 1.05, 8);
  const frame = rect(R + 330, 600, 480, 600, '#c7a27a', {
    material: { kind: 'cardstock', thickness: 3 }, lift: 4,
    holes: [{ id: uid(), shape: 'arch', x: 0.2, y: 0.14, w: 0.6, h: 0.56 }],
  });
  frame.t.rotation = -2;
  const frameText = text('pencere', R + 330, 830, 52, 'Kalam', '#fdf8ec', 400);
  frameText.t.rotation = -2;

  // pinking-shears gingham label
  const label = rect(R + 900, 520, 460, 320, '#cfe0f2', { pattern: 'gingham', patternColor: 'rgba(80,120,170,.28)', material: { kind: 'paper' }, lift: 5 });
  label.cut = { keep: [{ pts: ellipse(0.5, 0.5, 0.46, 0.44), blade: 'pinking', seed: 5 } as CutPath] };
  label.t.rotation = 6;
  const labelText = text('zikzak makas', R + 900, 520, 54, 'Pacifico', '#2b3a55', 420);
  labelText.t.rotation = 6;

  // craft knife: a heart taken out of a kraft tag, lifted next to its window
  const heartPts = heartUnit();
  const tag = rect(R + 400, 1340, 440, 360, '#a77d55', {
    material: { kind: 'cardstock', thickness: 2.5 }, lift: 2,
    holes: [{ id: uid(), shape: 'free', x: 0.25, y: 0.2, w: 0.5, h: 0.55, pts: heartPts }],
  });
  const piece: ShapeLayer = { ...structuredClone(tag), id: uid(), name: 'Kalp (parça)', holes: undefined, lift: 10,
    cut: { keep: [{ pts: heartPts, blade: 'straight', seed: 3 }] } };
  piece.t = { ...piece.t, x: tag.t.x + 250, y: tag.t.y - 60, rotation: 14 };

  // puffy and epoxy stickers on pop-dots
  const puffy = img('heart', R + 940, 1080, 1.3, -8);
  puffy.material = { kind: 'puffy' };
  puffy.mount = 'popDot';
  const epoxy = img('starfish', R + 1010, 1380, 1.05, 12);
  epoxy.material = { kind: 'epoxy' };
  epoxy.mount = 'popDot';
  const binder = fastener('binder', R + 330, 270, -4, 0.7);
  binder.attachTo = frame.id;
  const hint = text('Düzenle’de bir parçayı seç: Malzeme ve montaj · Kesme · Pencere.\nOkurken tableti eğ: pop-dot’lar ve parlak stickerlar ışıkla oynar.', R + 620, 1630, 34, 'Patrick Hand', '#6f6254', 1100);
  hint.h = 100;
  p.layers.push(
    title, wash1, photo, clip, card, cardText, strip2, strip, torntext, wash2,
    rose, frame, frameText, binder, label, labelText, tag, piece, puffy, epoxy, hint,
  );
  return p;
}

// ---- paper engineering: shadow box, box pleats, tunnel, envelope, waterfall, petals ----------

/** A koi pond shadow box on the right page; three box pleats standing in the gutter. */
function boxesSpread(): Page {
  const p = newPage({ texture: 'linen', color: '#efe3cf', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'watercolor', color: '#e4eee9' };
  const R = W;
  const title = text('kutular', 600, 170, 120, 'Dancing Script', '#7a5a32', 900);
  title.name = 'showcase-boxes';
  const say = text('kitabı açınca kutular\nkağıttan doğrulur;\nkapatınca katlanıp\nsayfaya yatar.', 330, 520, 50, 'Caveat', '#5b4636', 560);
  say.h = 280;
  const say2 = text('gölge kutusunda\nkatmanlar arka arkaya\ndizilir — tableti eğ,\nbirbirinin önünden\nkayarlar.', 330, 1240, 46, 'Caveat', '#2f5a4c', 560);
  say2.h = 320;
  const hint = text('Düzenle → Pop-up → “3D’de düzenle”: parçaları 3D sahnede sürükle', R + 620, 1660, 34, 'Patrick Hand', '#6f6254', 1100);
  p.layers.push(
    title, say, tape(330, 360, -6, '#f6d28b', 260), say2,
    img('lavender', 120, 1500, 0.8, -12),
    text('koi göleti ↓', R + 620, 230, 56, 'Caveat', '#2f5a4c', 600),
    hint,
  );
  const koi: Popup = {
    id: uid(), type: 'shadowbox', y: 920,
    params: { x: 620, w: 690, h: 828, depth: 230, bellows: false, wall: '#e9dcc0' },
    pieces: [
      piece('koiWater', 0, 0, 690, 828, { sway: 0 }),
      piece('koiReeds', 0, 0, 690, 828, { sway: 0.2 }),
      piece('koiFish', 0, 0, 690, 828, { sway: 0.6 }),
      piece('koiPads', 0, 0, 690, 828, { sway: 0.3 }),
      piece('koiFrame', 0, 0, 690, 828, { sway: 0 }),
    ],
  };
  const box = (k: string, y: number, a: number, d: number, h: number, wall: string): Popup => ({
    id: uid(), type: 'boxpleat', y, params: { a, d, h, wall }, pieces: [piece(k, 0, 0, 2 * a, h)],
  });
  p.popups = [
    koi,
    box('boxStripes', 760, 130, 120, 210, '#f7e3c8'),
    box('boxDots', 1180, 110, 150, 180, '#e9f0f4'),
    box('boxStar', 1580, 150, 110, 230, '#eaf2ea'),
  ];
  return p;
}

/** A tea-time tunnel book with accordion sides, and an envelope with a card that slides out. */
function teaSpread(): Page {
  const p = newPage({ texture: 'cardstock', color: '#f4dfe3', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'linen', color: '#f6efe2' };
  const R = W;
  const title = text('çay saati', 600, 170, 120, 'Dancing Script', '#9a3d5a', 900);
  title.name = 'showcase-tea';
  const env = moduleLayer('envelope', 600, 900, 640, 460, {
    color: '#d9b98c', lining: '#c96f4a', cardColor: '#fffaf0',
    text: 'saat beşte\nbahçede çay —\nkurabiyeler benden ✿',
  });
  const envHint = text('zarfa dokun: kapak açılır, kart kayar', 600, 1240, 44, 'Caveat', '#7a3e5a', 900);
  const flapCard = withB(rect(600, 1500, 520, 220, '#f2c14e', { pattern: 'dots', patternColor: 'rgba(255,255,255,.45)', material: { kind: 'cardstock' } }),
    beh('flap', { hinge: 'top', angle: 170, backColor: '#fff4d6', thickness: 3 }));
  const flapText = text('menüye bak: kapağı kaldır ↓', 600, 1355, 44, 'Caveat', '#7c2d12', 700);
  p.layers.push(
    title, env, envHint, tape(330, 640, -18, '#cddafd', 220),
    text('çay · limonata · kurabiye', 600, 1500, 44, 'Kalam', '#7c2d12', 600), flapCard, flapText,
    text('akordeon tünel →', R + 620, 230, 52, 'Caveat', '#4f6d5a', 600),
    text('kenarları körük gibi katlanır', R + 620, 1560, 42, 'Caveat', '#4f6d5a', 900),
  );
  p.popups = [{
    id: uid(), type: 'shadowbox', y: 900,
    params: { x: 620, w: 736, h: 690, depth: 260, bellows: true, wall: '#f2a3bf' },
    pieces: [
      piece('teaWall', 0, 0, 736, 690, { sway: 0 }),
      piece('teaTable', 0, 0, 736, 690, { sway: 0.1 }),
      piece('teaPot', 0, 0, 736, 690, { sway: 0.5 }),
      piece('teaCups', 0, 0, 736, 690, { sway: 0.4 }),
      piece('teaFrame', 0, 0, 736, 690, { sway: 0 }),
    ],
  }];
  return p;
}

/** A pull-tab waterfall and a petal album. */
function waterfallSpread(): Page {
  const p = newPage({ texture: 'dotgrid', color: '#fbf6ee', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'vintage', color: '#f3e8d2' };
  const R = W;
  const title = text('çek · aç · çevir', 600, 170, 104, 'Dancing Script', '#2f6f8f', 1000);
  title.name = 'showcase-waterfall';
  const wf = moduleLayer('waterfall', 600, 860, 560, 760, {
    count: 4, cards: [id('polaroid'), '', id('rose'), ''], texts: ['', 'yaz\n2026', '', 'devamı\nyakında…'],
    colors: ['#f7c6d4', '#cddafd', '#fdf0c4', '#cfe8d0'], back: '#f3ead8', tab: '#2f6f8f',
  });
  const petal = moduleLayer('petal', R + 620, 860, 680, 680, {
    petals: 6, photo: id('polaroid'), outside: '#f2b8c6', inside: '#fffaf0', pattern: true, text: 'sürpriz!',
  });
  p.layers.push(
    title, wf,
    text('şeridi aşağı çek ↓', 600, 1340, 48, 'Caveat', '#2f6f8f', 700),
    text('yaprak albüm', R + 620, 300, 64, 'Pacifico', '#9a3d5a', 800),
    petal,
    text('dokun: yapraklar sırayla açılır', R + 620, 1320, 46, 'Caveat', '#9a3d5a', 900),
    img('daisy', R + 1060, 1530, 0.55, 12), img('pressedBlue', 170, 1500, 0.8, -12),
  );
  return p;
}

// ---- 3D: models from the app's own pack, pictures made 3D ----------------------------------

const PACK_MODELS: [string, string][] = [
  ['kelebek', 'Kelebek'], ['mantar', 'Mantar'], ['dal', 'Çiçekli dal'], ['balon', 'Sıcak hava balonu'], ['fincan', 'Fincan'],
];

/** Puts the app's own 3D models the showcase uses into the 3D library (from the bundled pack). */
async function ensureModels() {
  try {
    const { modelsRepo } = await import('../models/store');
    const { saveGlb } = await import('../models/loaders');
    const have = new Set((await modelsRepo.list()).map((m) => m.id));
    for (const [file, name] of PACK_MODELS) {
      if (have.has(`pk-${file}`)) continue;
      const r = await fetch(new URL(`packs/3d/${file}.glb`, window.location.href));
      if (!r.ok) continue;
      await saveGlb(await r.arrayBuffer(), { name, source: 'pack', author: 'Scrapbook', license: 'CC0 1.0' }, `pk-${file}`);
    }
  } catch (e) {
    console.warn('showcase models', e);
  }
}

function threeDSpread(): Page {
  const p = newPage({ texture: 'watercolor', color: '#eef3f6', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'linen', color: '#f7efe4' };
  const R = W;
  const title = text('üç boyut', 600, 170, 120, 'Dancing Script', '#3b5a73', 900);
  title.name = 'showcase-3d';

  const fly = modelLayer({ modelId: 'pk-kelebek' }, 'Kelebek', 420, 320, 600, 700);
  fly.z = 30;
  fly.anim = {
    clip: 'Kanat çırp', clipSpeed: 1.3, trigger: 'open', openAt: 60, order: 'together', repeat: true,
    moves: [{ id: uid(), kind: 'float', speed: 0.35, amount: 40, delay: 0 }],
    path: { pts: [0, 0, 60, 220, -160, 120, 380, 40, 90, 200, 260, 140, -160, 300, 100, -330, 80, 120, -200, -180, 80, 0, 0, 60], duration: 9, face: false },
  };
  const mush = modelLayer({ modelId: 'pk-mantar' }, 'Mantar', 300, 300, 330, 1400);
  mush.anim = { trigger: 'tap', openAt: 60, order: 'together', repeat: false, moves: [{ id: uid(), kind: 'spring', speed: 0.8, amount: 30, delay: 0 }] };
  const cup = modelLayer({ modelId: 'pk-fincan' }, 'Fincan', 320, 240, 880, 1430);
  cup.rot3 = { x: 30, y: 0, z: 0 };
  const say = text('kelebek kitap açılınca\nkalkar ve çizilmiş\nyolundan uçar.\nmantara dokun!', 860, 1080, 46, 'Caveat', '#3b5a73', 600);
  say.h = 260;

  const branch = modelLayer({ modelId: 'pk-dal' }, 'Çiçekli dal', 1150, 420, R + 640, 90);
  branch.outOfEdges = true;
  branch.anim = { trigger: 'loop', openAt: 60, order: 'together', repeat: true, moves: [{ id: uid(), kind: 'sway', speed: 0.3, amount: 3, delay: 0 }] };
  const balloon = modelLayer({ modelId: 'pk-balon' }, 'Sıcak hava balonu', 300, 440, R + 930, 760);
  balloon.anim = {
    trigger: 'loop', openAt: 60, order: 'together', repeat: true,
    moves: [{ id: uid(), kind: 'float', speed: 0.22, amount: 70, delay: 0 }, { id: uid(), kind: 'sway', speed: 0.4, amount: 4, delay: 0.5 }],
  };
  const photo = modelLayer({ gen: { kind: 'extrude', assetId: id('polaroid'), depth: 14, edge: '#f7f1e6', aw: 520, ah: 600 } }, 'Polaroid · 3D', 364, 420, R + 360, 860);
  photo.t.rotation = -6;
  photo.anim = { trigger: 'tilt', openAt: 60, order: 'together', repeat: true, moves: [{ id: uid(), kind: 'sway', speed: 0.5, amount: 6, delay: 0 }] };
  const rose = modelLayer({ gen: { kind: 'vfold', assetId: id('rose'), layers: 3, spacing: 50, lean: 0, aw: 320, ah: 320 } }, 'Gül · V-katlama', 300, 300, R + 420, 1380);
  const say2 = text('dal sayfanın üstünden taşar,\ngölgesi masaya düşer; kapanırken\nsayfanın içine katlanır.\nfotoğraf ve gül “3D pop-up’a çevir” ile yapıldı.', R + 860, 1400, 40, 'Caveat', '#7c2d12', 700);
  say2.h = 300;
  p.layers.push(title, say, fly, mush, cup, branch, balloon, photo, rose, say2,
    text('Ekle → 3D modeller · bir modeli seç → Animasyon stüdyosu', W, 1680, 34, 'Patrick Hand', '#6f6254', 1900));
  return p;
}

// ---- things that move when you poke them --------------------------------------------------

const look = <T extends TextLayer>(l: T, p: Partial<TextLayer>): T => Object.assign(l, p);

function pokeSpread(): Page {
  const p = newPage({ texture: 'plain', color: '#f7f4ef', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'grid', color: '#f3f1ec' };
  const R = W;
  const title = look(text('DOKUN', 600, 170, 84, 'Nunito', '#2f2a28', 900), { look: 'beads', weight: 800, lineHeight: 1.5, letterSpacing: 0 });
  title.name = 'showcase-poke';
  title.h = 140;
  const flower = moduleLayer('bloom', 600, 780, 820, 820, {
    petals: 6, rings: 3, color: '#f4b9c3', tip: '#e27f98', shape: 'round', center: 'hex', photo: id('teacup'), text: 'nisan', cardColor: '#fffaf3', auto: false,
  });
  const note = look(text('bir an durdum ve hiçbir yere yetişmediğimi fark ettim', 600, 1360, 44, 'Courier Prime', '#9a3d5a', 980),
    { look: 'chips', background: '#fffdf6', lineHeight: 1.7 });
  note.h = 200;
  const tear = moduleLayer('tearstrip', R + 360, 700, 500, 720, {
    front: id('teacup'), inside: id('polaroid'), frontColor: '#9fb7c9', insideColor: '#f3e3c8', frontText: 'sürpriz', insideText: 'seni seviyorum', label: 'ÇEK',
  });
  const plane = moduleLayer('planewindow', R + 920, 760, 380, 540, { photo: id('polaroid'), frame: '#efe9df', shade: '#f6f3ec' });
  p.layers.push(
    title, flower,
    text('goncaya dokun: yapraklar sırayla açılır', 600, 1220, 42, 'Caveat', '#9a3d5a', 900),
    note,
    text('yırt ve aç', R + 360, 230, 64, 'Pacifico', '#2f6f8f', 600),
    tear,
    text('şeridi parmağınla aşağı çek', R + 360, 1130, 40, 'Caveat', '#2f6f8f', 600),
    text('perdeyi kaldır ✈', R + 920, 380, 46, 'Caveat', '#5b4636', 500),
    plane,
    text('dokun ya da perdeyi yukarı it', R + 920, 1090, 36, 'Caveat', '#5b4636', 500),
    text('Ekle → Canlı modüller: açan çiçek, buruşuk kağıt,\nyırtma şeridi, uçak penceresi, döner telefon', R + 620, 1610, 32, 'Patrick Hand', '#6f6254', 1100),
  );
  return p;
}

function poke2Spread(): Page {
  const p = newPage({ texture: 'linen', color: '#efe6da', edge: 'clean' }, true);
  p.paperRight = { ...p.paperRight!, texture: 'kraft', color: '#d9bf9a' };
  const R = W;
  const title = text('içindekiler', 600, 190, 110, 'Dancing Script', '#5a1f22', 900);
  title.name = 'showcase-poke2';
  const dial = moduleLayer('dial', 600, 820, 760, 760, {
    title: 'çevir', color: '#c9cdd2', plate: '#f4efe6', ink: '#5a1f22', targets: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  });
  const legend = look(text('1 buket · 2 ışıklar · 3 sihir · 4 kalemler · 5 kağıt\n6 kutular · 7 çay · 8 çek-aç · 9 üç boyut · 0 dokun', 600, 1380, 34, 'Courier Prime', '#5a1f22', 1080),
    { look: 'typewriter', background: '#fbf7ec', lineHeight: 1.6 });
  legend.h = 140;
  const crumple = moduleLayer('crumple', R + 380, 560, 560, 420, { photo: id('teacup'), text: 'bir anı', paper: '#f6f2e9', seed: 5, auto: false });
  const card = withB(img('polaroid', R + 360, 1250, 0.62, -5),
    beh('flip', { axis: 'y', style: 'postcard', backText: 'Sevgili sen,\nburası çok güzel.\nkeşke burada olsan ✿', backColor: '#f6f1e7', backImage: '' }));
  const tag = withB(img('tag', R + 930, 300, 1.15, 0), beh('swing', { pivot: 'top-left', breeze: 2.5, bounce: true, tilt: true }));
  const stamp = img('polaroid', R + 920, 1000, 1, 6);
  stamp.assetId = id('stamp');
  stamp.name = 'Pul';
  stamp.w = 336;
  stamp.h = 420;
  stamp.t.scale = 0.75;
  stamp.shadow = { x: 2, y: 5, blur: 9, color: 'rgba(45,30,20,0.3)' };
  p.layers.push(
    title, dial,
    text('bir deliğe parmağını koy, durdurucuya kadar çevir, bırak', 600, 1250, 38, 'Caveat', '#5a1f22', 1000),
    legend,
    crumple,
    text('buruşuk kağıda dokun', R + 380, 860, 40, 'Caveat', '#5b3a1e', 600),
    card,
    text('kartpostalı çevir ⟲', R + 360, 1520, 40, 'Caveat', '#5b3a1e', 600),
    tag,
    text('etikete dokun, salla', R + 930, 560, 36, 'Caveat', '#5b3a1e', 500),
    stamp,
    text('pul zımbasıyla yapıldı:\nEkle → Pul zımbası', R + 930, 1330, 34, 'Caveat', '#5b3a1e', 500),
  );
  return p;
}

/** Spreads that came with later updates: [marker layer name, builder, where it goes]. */
const LATER_SPREADS: [string, () => Page, number][] = [
  ['showcase-pens', pensSpread, 3],
  ['showcase-paper', paperSpread, 4],
  ['showcase-boxes', boxesSpread, 5],
  ['showcase-tea', teaSpread, 6],
  ['showcase-waterfall', waterfallSpread, 7],
  ['showcase-3d', threeDSpread, 8],
  ['showcase-poke', pokeSpread, 9],
  ['showcase-poke2', poke2Spread, 10],
];

/** Adds spreads that came with later updates to an existing Showcase book, keeping her changes. */
export async function upgradeShowcaseBook(j: Journal): Promise<boolean> {
  if (!j.layout || j.layout !== 'spread') return false;
  let changed = false;
  for (const [marker, build, at] of LATER_SPREADS) {
    if (j.pages.some((pg) => pg.layers.some((l) => l.name === marker))) continue;
    if (!changed) {
      await ensureAssets();
      await ensureModels();
    }
    j.pages.splice(Math.min(at, j.pages.length), 0, build());
    changed = true;
  }
  if (!changed) return false;
  j.updatedAt = Date.now();
  await journalsRepo.save(j);
  return true;
}

/** The Showcase as a two-page book (the default since the book update). */
export async function createShowcaseBook(): Promise<Journal> {
  await ensureAssets();
  await ensureModels();
  const now = Date.now();
  const single: Journal = {
    id: uid(), title: 'Showcase', pageW: W, pageH: H,
    cover: { material: 'linen', color: '#7c3a4a', title: 'for you ✿', titleFont: 'Homemade Apple', titleColor: '#f7e7c6', strap: false },
    pages: [welcome(), christmas(), bouquet(), aquarium(), secrets(), studio(), winter(), musicBox()],
    createdAt: now, updatedAt: now,
  };
  const book = toSpreadCopy(single);
  book.title = 'Showcase book';
  book.pages.unshift(bouquetSpread(), lightsSpread(), magicSpread(), pensSpread(), paperSpread(), boxesSpread(), teaSpread(), waterfallSpread(), threeDSpread(), pokeSpread(), poke2Spread());
  await journalsRepo.save(book);
  return book;
}

export async function createShowcase(): Promise<Journal> {
  await ensureAssets();
  const now = Date.now();
  const j: Journal = {
    id: uid(), title: 'Showcase', pageW: W, pageH: H,
    cover: { material: 'velvet', color: '#2a3156', title: 'Showcase ✦', titleFont: 'Homemade Apple', titleColor: '#f6e7b0', strap: true },
    pages: [welcome(), christmas(), bouquet(), aquarium(), secrets(), studio(), winter(), musicBox()],
    createdAt: now, updatedAt: now,
  };
  await journalsRepo.save(j);
  return j;
}

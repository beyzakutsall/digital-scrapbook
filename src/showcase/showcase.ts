// Builds the pre-loaded "Showcase" journal: a playable tour of everything the
// app can do. Safe to run again (assets use fixed ids; a fresh journal is made).

import { groupLayer, imageLayer, newPage, shapeLayer, textLayer, uid } from '../model/factory';
import type { AssetMeta, BehaviorSpec, Journal, Layer, ModuleLayer, Page } from '../model/types';
import { assetsRepo, journalsRepo } from '../storage/repo';
import * as ART from './art';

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
};

const id = (k: string) => `sc-${k}`;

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

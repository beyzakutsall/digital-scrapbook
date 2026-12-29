// Original artwork for little metal things that hold a scrapbook together. Clips come in two
// parts: the back leg goes under the paper it grips, the front leg lies on top of it.

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const steel = (id: string, a = '#f4f6f8', b = '#9aa3ab', c = '#5d656c') =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const goldG = (id: string) => steel(id, '#fff3c4', '#d8b15a', '#8f6b1e');

/** A wire drawn as shadow + metal + highlight. */
const wire = (d: string, grad: string, width: number, hi = '#fff') =>
  `<path d="${d}" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" transform="translate(3 5)"/>` +
  `<path d="${d}" fill="none" stroke="url(#${grad})" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${hi}" stroke-opacity=".55" stroke-width="${width * 0.27}" stroke-linecap="round" transform="translate(-1.5 -1)"/>`;

const CLIP_BACK = 'M38 250 L38 60 A22 22 0 0 1 82 60 L82 262';
const CLIP_FRONT = 'M82 262 A34 34 0 0 1 14 262 L14 40 A40 40 0 0 1 94 40 L94 230';
const HEART_OUT = 'M80 190 C20 140 8 100 14 70 C22 30 70 26 80 62 C90 26 138 30 146 70 C152 100 140 140 80 190 Z';
const HEART_IN = 'M80 150 C48 120 40 96 44 80 C50 60 72 62 80 84 C88 62 110 60 116 80 C120 96 112 120 80 150Z';

export interface FastenerDef {
  name: string;
  w: number;
  h: number;
  sound: 'staple' | 'clip' | 'stamp' | 'click';
  defs: string;
  /** Under the paper it holds (empty for things that only sit on top). */
  back: string;
  front: string;
}

const DEFS: Record<string, FastenerDef> = {
  staple: {
    name: 'Zımba teli', w: 220, h: 44, sound: 'staple', defs: steel('s'), back: '',
    front: `<rect x="10" y="16" width="200" height="14" rx="6" fill="rgba(0,0,0,.22)" transform="translate(2 4)"/>
      <rect x="10" y="14" width="200" height="14" rx="6" fill="url(#s)" stroke="#555d63" stroke-width="1.2"/>
      <rect x="18" y="16" width="184" height="3" rx="1.5" fill="#fff" opacity=".7"/>`,
  },
  clip: {
    name: 'Ataş', w: 110, h: 300, sound: 'clip', defs: steel('c', '#ffffff', '#b8c0c7', '#6c757c'),
    back: wire(CLIP_BACK, 'c', 9), front: wire(CLIP_FRONT, 'c', 9),
  },
  clipGold: {
    name: 'Altın ataş', w: 110, h: 300, sound: 'clip', defs: goldG('g'),
    back: wire(CLIP_BACK, 'g', 9, '#fffbe6'), front: wire(CLIP_FRONT, 'g', 9, '#fffbe6'),
  },
  heartClip: {
    name: 'Kalp ataş', w: 160, h: 200, sound: 'clip',
    defs: '<linearGradient id="h" x1="0" x2="1"><stop offset="0" stop-color="#ffb3cf"/><stop offset=".5" stop-color="#e2508c"/><stop offset="1" stop-color="#a8305f"/></linearGradient>',
    back: wire(HEART_IN, 'h', 8, '#ffe0ec'), front: wire(HEART_OUT, 'h', 8, '#ffe0ec'),
  },
  brad: {
    name: 'Raptiye düğme', w: 90, h: 90, sound: 'click', back: '',
    defs: '<radialGradient id="b" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff6d0"/><stop offset=".35" stop-color="#e0b54e"/><stop offset="1" stop-color="#7d5a16"/></radialGradient>',
    front: `<circle cx="47" cy="50" r="32" fill="rgba(0,0,0,.28)"/><circle cx="44" cy="45" r="32" fill="url(#b)"/>
      <ellipse cx="34" cy="33" rx="11" ry="7" fill="#fff" opacity=".7" transform="rotate(-30 34 33)"/>`,
  },
  pin: {
    name: 'Toplu iğne', w: 100, h: 120, sound: 'click', back: '',
    defs: '<radialGradient id="p" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffd0d0"/><stop offset=".4" stop-color="#e03b3b"/><stop offset="1" stop-color="#7a1010"/></radialGradient>',
    front: `<ellipse cx="60" cy="98" rx="26" ry="9" fill="rgba(0,0,0,.25)"/>
      <path d="M48 70 L52 104" stroke="#9aa3ab" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="50" cy="66" rx="30" ry="12" fill="#a01818"/>
      <path d="M32 64 C30 40 36 26 50 22 C64 26 70 40 68 64 Z" fill="url(#p)"/>
      <ellipse cx="50" cy="22" rx="24" ry="14" fill="url(#p)"/>
      <ellipse cx="42" cy="18" rx="8" ry="4" fill="#fff" opacity=".7"/>`,
  },
  binder: {
    name: 'Kıskaç', w: 200, h: 190, sound: 'clip', back: '',
    defs: `${steel('w', '#ffffff', '#c2c9cf', '#6c757c')}<linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4a4a"/><stop offset="1" stop-color="#121212"/></linearGradient>`,
    front: `<path d="M50 96 L70 10 L130 10 L150 96" fill="none" stroke="url(#w)" stroke-width="7" stroke-linejoin="round"/>
      <path d="M24 100 L176 100 L160 182 L40 182 Z" fill="rgba(0,0,0,.25)" transform="translate(4 5)"/>
      <path d="M24 100 L176 100 L160 182 L40 182 Z" fill="url(#k)"/>
      <path d="M30 104 L170 104 L168 114 L32 114 Z" fill="#fff" opacity=".18"/>`,
  },
  safety: {
    name: 'Çengelli iğne', w: 300, h: 80, sound: 'clip', defs: steel('t', '#ffffff', '#b8c0c7', '#6c757c'),
    back: wire('M250 30 L60 30', 't', 5),
    front: `${wire('M40 46 L250 46 A16 16 0 1 0 250 30', 't', 5)}
      <rect x="14" y="22" width="52" height="32" rx="8" fill="url(#t)" stroke="#6c757c" stroke-width="1.5"/>`,
  },
};

/** Gradient ids are made unique per fastener so several kinds can share a page. */
function scoped(key: string, s: string) {
  return s.replace(/id="(\w+)"/g, `id="fx-${key}-$1"`).replace(/url\(#(\w+)\)/g, `url(#fx-${key}-$1)`);
}

export const FASTENERS: Record<string, FastenerDef & { svg: string }> = Object.fromEntries(
  Object.entries(DEFS).map(([k, d]) => {
    const def = { ...d, defs: scoped(k, d.defs), back: scoped(k, d.back), front: scoped(k, d.front) };
    return [k, { ...def, svg: svg(d.w, d.h, `<defs>${def.defs}</defs>${def.back}${def.front}`) }];
  }),
);

/** Inline SVG markup for one part of a fastener (for drawing it straight into the page). */
/** Fasteners photographed for the app (public/elements/fx): which have a back leg. */
const REAL: Record<string, { back: boolean }> = {
  staple: { back: false }, clip: { back: true }, clipGold: { back: true }, brad: { back: false },
  pin: { back: false }, binder: { back: false }, safety: { back: false },
};

const realImg = (key: string, part: 'back' | 'front') =>
  `<img src="elements/fx/${key}-${part}.webp" alt="" draggable="false" style="position:absolute;left:0;top:0;width:100%;height:100%;display:block;pointer-events:none">`;

export function fastenerMarkup(key: string, part: 'back' | 'front' | 'both'): string | null {
  const f = FASTENERS[key];
  if (!f) return null;
  const real = REAL[key];
  if (real) {
    const body = part === 'front' ? realImg(key, 'front')
      : part === 'back' ? (real.back ? realImg(key, 'back') : '')
        : (real.back ? realImg(key, 'back') : '') + realImg(key, 'front');
    return body ? `<div style="position:relative;width:100%;height:100%">${body}</div>` : '';
  }
  const body = part === 'back' ? f.back : part === 'front' ? f.front : f.back + f.front;
  if (!body) return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${f.w} ${f.h}" preserveAspectRatio="none" style="display:block;overflow:visible"><defs>${f.defs}</defs>${body}</svg>`;
}

// Original artwork for little metal things that hold a scrapbook together.

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const steel = (id: string, a = '#f4f6f8', b = '#9aa3ab', c = '#5d656c') =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const goldG = (id: string) => steel(id, '#fff3c4', '#d8b15a', '#8f6b1e');

export const FASTENERS: Record<string, { name: string; svg: string; w: number; h: number; sound: 'staple' | 'clip' | 'stamp' | 'click' }> = {
  staple: {
    name: 'Staple', w: 220, h: 44, sound: 'staple',
    svg: svg(220, 44, `<defs>${steel('s')}</defs>
      <rect x="10" y="16" width="200" height="14" rx="6" fill="rgba(0,0,0,.22)" transform="translate(2 4)"/>
      <rect x="10" y="14" width="200" height="14" rx="6" fill="url(#s)" stroke="#555d63" stroke-width="1.2"/>
      <rect x="18" y="16" width="184" height="3" rx="1.5" fill="#fff" opacity=".7"/>`),
  },
  clip: {
    name: 'Paper clip', w: 110, h: 300, sound: 'clip',
    svg: svg(110, 300, `<defs>${steel('c', '#ffffff', '#b8c0c7', '#6c757c')}</defs>
      <path d="M38 250 L38 60 A22 22 0 0 1 82 60 L82 262 A34 34 0 0 1 14 262 L14 40 A40 40 0 0 1 94 40 L94 230" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="9" stroke-linecap="round" transform="translate(3 5)"/>
      <path d="M38 250 L38 60 A22 22 0 0 1 82 60 L82 262 A34 34 0 0 1 14 262 L14 40 A40 40 0 0 1 94 40 L94 230" fill="none" stroke="url(#c)" stroke-width="9" stroke-linecap="round"/>
      <path d="M38 250 L38 60 A22 22 0 0 1 82 60 L82 262 A34 34 0 0 1 14 262 L14 40 A40 40 0 0 1 94 40 L94 230" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round" transform="translate(-1.5 -1)"/>`),
  },
  clipGold: {
    name: 'Gold paper clip', w: 110, h: 300, sound: 'clip',
    svg: svg(110, 300, `<defs>${goldG('g')}</defs>
      <path d="M38 250 L38 60 A22 22 0 0 1 82 60 L82 262 A34 34 0 0 1 14 262 L14 40 A40 40 0 0 1 94 40 L94 230" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="9" stroke-linecap="round" transform="translate(3 5)"/>
      <path d="M38 250 L38 60 A22 22 0 0 1 82 60 L82 262 A34 34 0 0 1 14 262 L14 40 A40 40 0 0 1 94 40 L94 230" fill="none" stroke="url(#g)" stroke-width="9" stroke-linecap="round"/>
      <path d="M38 250 L38 60 A22 22 0 0 1 82 60 L82 262 A34 34 0 0 1 14 262 L14 40 A40 40 0 0 1 94 40 L94 230" fill="none" stroke="#fffbe6" stroke-opacity=".6" stroke-width="2.4" stroke-linecap="round" transform="translate(-1.5 -1)"/>`),
  },
  heartClip: {
    name: 'Heart clip', w: 160, h: 200, sound: 'clip',
    svg: svg(160, 200, `<defs><linearGradient id="h" x1="0" x2="1"><stop offset="0" stop-color="#ffb3cf"/><stop offset=".5" stop-color="#e2508c"/><stop offset="1" stop-color="#a8305f"/></linearGradient></defs>
      <path d="M80 190 C20 140 8 100 14 70 C22 30 70 26 80 62 C90 26 138 30 146 70 C152 100 140 140 80 190 Z M80 150 C48 120 40 96 44 80 C50 60 72 62 80 84 C88 62 110 60 116 80 C120 96 112 120 80 150Z" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="8" transform="translate(3 5)"/>
      <path d="M80 190 C20 140 8 100 14 70 C22 30 70 26 80 62 C90 26 138 30 146 70 C152 100 140 140 80 190 Z M80 150 C48 120 40 96 44 80 C50 60 72 62 80 84 C88 62 110 60 116 80 C120 96 112 120 80 150Z" fill="none" stroke="url(#h)" stroke-width="8" stroke-linejoin="round"/>`),
  },
  brad: {
    name: 'Brad', w: 90, h: 90, sound: 'click',
    svg: svg(90, 90, `<defs><radialGradient id="b" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff6d0"/><stop offset=".35" stop-color="#e0b54e"/><stop offset="1" stop-color="#7d5a16"/></radialGradient></defs>
      <circle cx="47" cy="50" r="32" fill="rgba(0,0,0,.28)"/><circle cx="44" cy="45" r="32" fill="url(#b)"/>
      <ellipse cx="34" cy="33" rx="11" ry="7" fill="#fff" opacity=".7" transform="rotate(-30 34 33)"/>`),
  },
  pin: {
    name: 'Push pin', w: 100, h: 120, sound: 'click',
    svg: svg(100, 120, `<defs><radialGradient id="p" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffd0d0"/><stop offset=".4" stop-color="#e03b3b"/><stop offset="1" stop-color="#7a1010"/></radialGradient></defs>
      <ellipse cx="60" cy="98" rx="26" ry="9" fill="rgba(0,0,0,.25)"/>
      <path d="M48 70 L52 104" stroke="#9aa3ab" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="50" cy="66" rx="30" ry="12" fill="#a01818"/>
      <path d="M32 64 C30 40 36 26 50 22 C64 26 70 40 68 64 Z" fill="url(#p)"/>
      <ellipse cx="50" cy="22" rx="24" ry="14" fill="url(#p)"/>
      <ellipse cx="42" cy="18" rx="8" ry="4" fill="#fff" opacity=".7"/>`),
  },
  binder: {
    name: 'Binder clip', w: 200, h: 190, sound: 'clip',
    svg: svg(200, 190, `<defs>${steel('w', '#ffffff', '#c2c9cf', '#6c757c')}<linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4a4a"/><stop offset="1" stop-color="#121212"/></linearGradient></defs>
      <path d="M50 96 L70 10 L130 10 L150 96" fill="none" stroke="url(#w)" stroke-width="7" stroke-linejoin="round"/>
      <path d="M24 100 L176 100 L160 182 L40 182 Z" fill="rgba(0,0,0,.25)" transform="translate(4 5)"/>
      <path d="M24 100 L176 100 L160 182 L40 182 Z" fill="url(#k)"/>
      <path d="M30 104 L170 104 L168 114 L32 114 Z" fill="#fff" opacity=".18"/>`),
  },
  safety: {
    name: 'Safety pin', w: 300, h: 80, sound: 'clip',
    svg: svg(300, 80, `<defs>${steel('t', '#ffffff', '#b8c0c7', '#6c757c')}</defs>
      <path d="M40 46 L250 46 A16 16 0 1 0 250 30 L60 30" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="5" transform="translate(2 4)"/>
      <path d="M40 46 L250 46 A16 16 0 1 0 250 30 L60 30" fill="none" stroke="url(#t)" stroke-width="5" stroke-linecap="round"/>
      <rect x="14" y="22" width="52" height="32" rx="8" fill="url(#t)" stroke="#6c757c" stroke-width="1.5"/>`),
  },
};

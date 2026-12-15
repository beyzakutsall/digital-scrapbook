// Original vector artwork for the Showcase journal. Everything here is drawn for
// this app (no third-party characters), stored as SVG so it stays crisp at any zoom.

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

export const TREE = svg(760, 1000, `
  <defs>
    <linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#1d5a3a"/><stop offset=".55" stop-color="#2f7d4f"/><stop offset="1" stop-color="#1a4d33"/></linearGradient>
    <radialGradient id="b1"><stop offset="0" stop-color="#ff9a9a"/><stop offset="1" stop-color="#c1121f"/></radialGradient>
    <radialGradient id="b2"><stop offset="0" stop-color="#fff1b8"/><stop offset="1" stop-color="#d4a017"/></radialGradient>
    <radialGradient id="b3"><stop offset="0" stop-color="#c7e6ff"/><stop offset="1" stop-color="#3a7ca5"/></radialGradient>
  </defs>
  <rect x="330" y="880" width="100" height="110" rx="10" fill="#7a4a2a"/>
  <path d="M380 40 L560 330 L490 330 L640 600 L560 600 L740 900 L20 900 L200 600 L120 600 L270 330 L200 330 Z" fill="url(#g)"/>
  <path d="M380 40 L560 330 L490 330 L640 600 L560 600 L740 900 L380 900 Z" fill="#000" opacity=".12"/>
  <path d="M250 300 Q380 380 520 300" fill="none" stroke="#f6e7b0" stroke-width="7" stroke-dasharray="2 14" stroke-linecap="round"/>
  <path d="M180 560 Q380 680 600 560" fill="none" stroke="#f6e7b0" stroke-width="7" stroke-dasharray="2 14" stroke-linecap="round"/>
  <path d="M110 840 Q380 980 680 840" fill="none" stroke="#f6e7b0" stroke-width="7" stroke-dasharray="2 14" stroke-linecap="round"/>
  <g>
    <circle cx="300" cy="420" r="26" fill="url(#b1)"/><circle cx="470" cy="470" r="24" fill="url(#b2)"/>
    <circle cx="380" cy="250" r="20" fill="url(#b3)"/><circle cx="240" cy="700" r="28" fill="url(#b2)"/>
    <circle cx="420" cy="740" r="30" fill="url(#b1)"/><circle cx="560" cy="700" r="24" fill="url(#b3)"/>
    <circle cx="160" cy="860" r="24" fill="url(#b1)"/><circle cx="620" cy="860" r="26" fill="url(#b2)"/>
    <circle cx="330" cy="620" r="20" fill="url(#b3)"/>
  </g>
  <g fill="#fff" opacity=".9"><circle cx="292" cy="410" r="6"/><circle cx="462" cy="460" r="5"/><circle cx="232" cy="690" r="6"/><circle cx="412" cy="728" r="7"/></g>
`);

export const STAR = svg(240, 230, `
  <defs><radialGradient id="s" cx=".45" cy=".4"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffd84a"/><stop offset="1" stop-color="#e0a100"/></radialGradient></defs>
  <path d="M120 8 L150 84 L232 88 L168 140 L190 220 L120 174 L50 220 L72 140 L8 88 L90 84 Z" fill="url(#s)" stroke="#c98a00" stroke-width="5" stroke-linejoin="round"/>
  <path d="M120 40 L136 92 L120 150 L104 92 Z" fill="#fff" opacity=".55"/>
`);

/** Original character: a ginger kitten in a Santa hat. */
export const KITTEN = svg(260, 300, `
  <ellipse cx="130" cy="235" rx="78" ry="58" fill="#f2a65a"/>
  <ellipse cx="130" cy="245" rx="46" ry="38" fill="#fff3e3"/>
  <path d="M195 250 Q250 230 236 180" fill="none" stroke="#f2a65a" stroke-width="20" stroke-linecap="round"/>
  <ellipse cx="88" cy="286" rx="24" ry="13" fill="#f2a65a"/><ellipse cx="172" cy="286" rx="24" ry="13" fill="#f2a65a"/>
  <path d="M58 92 L70 32 L112 70 Z" fill="#f2a65a"/><path d="M202 92 L190 32 L148 70 Z" fill="#f2a65a"/>
  <path d="M70 82 L76 50 L98 70 Z" fill="#ffc6c6"/><path d="M190 82 L184 50 L162 70 Z" fill="#ffc6c6"/>
  <ellipse cx="130" cy="130" rx="82" ry="70" fill="#f2a65a"/>
  <path d="M88 76 Q96 96 92 110 M130 64 Q132 86 130 100 M172 76 Q164 96 168 110" stroke="#d9823a" stroke-width="7" fill="none" stroke-linecap="round"/>
  <ellipse cx="130" cy="152" rx="44" ry="30" fill="#fff3e3"/>
  <ellipse cx="100" cy="128" rx="11" ry="14" fill="#2a1d1d"/><ellipse cx="160" cy="128" rx="11" ry="14" fill="#2a1d1d"/>
  <circle cx="104" cy="122" r="4" fill="#fff"/><circle cx="164" cy="122" r="4" fill="#fff"/>
  <path d="M124 146 L136 146 L130 154 Z" fill="#e2708a"/>
  <path d="M130 154 Q122 164 114 158 M130 154 Q138 164 146 158" stroke="#2a1d1d" stroke-width="3" fill="none" stroke-linecap="round"/>
  <ellipse cx="82" cy="152" rx="12" ry="7" fill="#ff9fb0" opacity=".6"/><ellipse cx="178" cy="152" rx="12" ry="7" fill="#ff9fb0" opacity=".6"/>
  <path d="M56 78 Q120 -20 204 70 Q130 52 56 78 Z" fill="#c1121f"/>
  <path d="M150 20 Q220 0 236 60" fill="none" stroke="#c1121f" stroke-width="22" stroke-linecap="round"/>
  <circle cx="238" cy="66" r="18" fill="#fff"/>
  <path d="M50 82 Q130 50 210 76" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round"/>
  <ellipse cx="200" cy="212" rx="22" ry="18" fill="#f2a65a"/>
`);

export const CANDY_TAB = svg(140, 200, `
  <defs><pattern id="c" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="13" height="26" fill="#c1121f"/></pattern></defs>
  <rect x="64" y="0" width="12" height="80" fill="#d8c9a8"/>
  <rect x="10" y="70" width="120" height="120" rx="26" fill="#fff"/>
  <rect x="10" y="70" width="120" height="120" rx="26" fill="url(#c)"/>
  <rect x="10" y="70" width="120" height="120" rx="26" fill="none" stroke="#7a0a12" stroke-width="5"/>
  <circle cx="70" cy="96" r="9" fill="#fff" stroke="#7a0a12" stroke-width="4"/>
`);

export const STRING = svg(20, 400, `<path d="M10 0 Q14 100 9 200 T10 400" fill="none" stroke="#d8c9a8" stroke-width="7" stroke-linecap="round"/>`);

export const SNOWFLAKE = svg(120, 120, `
  <g stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" transform="translate(60 60)">
    ${[0, 60, 120].map((a) => `<g transform="rotate(${a})"><path d="M0 -50 V50"/><path d="M-14 -36 L0 -24 L14 -36 M-14 36 L0 24 L14 36"/></g>`).join('')}
  </g>`);

// ---- bouquet pieces (each is one depth layer of the pop-up) ----
export const LEAVES = svg(700, 640, `
  ${[[-30, '#4f7a3a'], [25, '#5f8f45'], [-60, '#6c9a4c'], [60, '#47703a'], [0, '#5a8a40']].map(([r, c], i) => `
    <g transform="translate(350 600) rotate(${r})"><path d="M0 0 Q-${60 + i * 6} -${260 + i * 20} 0 -${480 + i * 15} Q${60 + i * 6} -${260 + i * 20} 0 0 Z" fill="${c}"/>
    <path d="M0 -10 V-${450 + i * 15}" stroke="#2f4f25" stroke-width="4" opacity=".4"/></g>`).join('')}
`);

const flower = (petals: number, c1: string, c2: string, center: string, r: number) => svg(r * 2 + 20, r * 2 + 20, `
  <defs><radialGradient id="p"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></radialGradient></defs>
  <g transform="translate(${r + 10} ${r + 10})">
    ${Array.from({ length: petals }, (_, i) => `<ellipse rx="${r * 0.34}" ry="${r * 0.62}" cy="-${r * 0.42}" fill="url(#p)" transform="rotate(${(360 / petals) * i})" stroke="${c1}" stroke-opacity=".5"/>`).join('')}
    ${Array.from({ length: petals }, (_, i) => `<ellipse rx="${r * 0.22}" ry="${r * 0.42}" cy="-${r * 0.3}" fill="${c2}" opacity=".7" transform="rotate(${(360 / petals) * i + 180 / petals})"/>`).join('')}
    <circle r="${r * 0.24}" fill="${center}"/>
    <g fill="#fff" opacity=".6">${Array.from({ length: 8 }, (_, i) => `<circle r="3" cx="${Math.cos(i) * r * 0.12}" cy="${Math.sin(i * 1.7) * r * 0.12}"/>`).join('')}</g>
  </g>`);

export const FLOWER_PINK = flower(8, '#e2508c', '#ffd1e0', '#f6c445', 120);
export const FLOWER_PEACH = flower(6, '#e98a5a', '#ffe0c8', '#8a4a2a', 105);
export const FLOWER_LILAC = flower(12, '#8a6ad6', '#e6dcff', '#ffd84a', 95);
export const FLOWER_WHITE = flower(10, '#d9cbb3', '#ffffff', '#f2b33d', 80);

export const WRAP = svg(520, 560, `
  <defs><linearGradient id="k" x1="0" x2="1"><stop offset="0" stop-color="#b98957"/><stop offset=".5" stop-color="#d6ab7b"/><stop offset="1" stop-color="#a87a4b"/></linearGradient></defs>
  <path d="M10 40 L510 40 L300 550 L220 550 Z" fill="url(#k)"/>
  <path d="M10 40 L260 120 L510 40 L470 20 L260 80 L50 20 Z" fill="#c99a68"/>
  <path d="M120 300 Q260 340 400 300 L380 350 Q260 390 140 350 Z" fill="#e2508c"/>
  <path d="M260 330 Q200 400 170 470 M260 330 Q320 400 350 470" stroke="#e2508c" stroke-width="14" fill="none" stroke-linecap="round"/>
  <circle cx="260" cy="330" r="22" fill="#c8336f"/>
  <g stroke="#8a6440" stroke-width="2" opacity=".35">${Array.from({ length: 10 }, (_, i) => `<path d="M${60 + i * 45} 60 L${230 + i * 8} 540"/>`).join('')}</g>
`);

export const SHELL = svg(200, 180, `
  <path d="M100 170 L20 70 Q100 -20 180 70 Z" fill="#f7c9b0" stroke="#d98e73" stroke-width="5" stroke-linejoin="round"/>
  ${[30, 55, 80, 100, 120, 145, 170].map((x) => `<path d="M100 165 L${x} ${x === 100 ? 15 : 60 - Math.abs(100 - x) * -0.1}" stroke="#d98e73" stroke-width="4"/>`).join('')}
  <rect x="80" y="160" width="40" height="16" rx="6" fill="#e9a990"/>
`);

export const STARFISH = svg(200, 200, `
  <path d="M100 10 Q114 70 190 76 Q130 110 156 186 Q100 140 44 186 Q70 110 10 76 Q86 70 100 10 Z" fill="#f29e4c" stroke="#d2742b" stroke-width="5" stroke-linejoin="round"/>
  <g fill="#ffd9a8">${[[100, 60], [140, 90], [125, 140], [75, 140], [60, 90], [100, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6"/>`).join('')}</g>
`);

export const ENVELOPE_BACK = svg(620, 420, `<rect width="620" height="420" rx="14" fill="#e9d8bf"/><rect width="620" height="420" rx="14" fill="none" stroke="#c4a97f" stroke-width="4"/>`);
export const ENVELOPE_FRONT = svg(620, 300, `
  <path d="M0 0 L310 170 L620 0 L620 286 Q620 300 606 300 L14 300 Q0 300 0 286 Z" fill="#f3e5cf" stroke="#c4a97f" stroke-width="4"/>
  <path d="M0 300 L250 130 M620 300 L370 130" stroke="#c4a97f" stroke-width="3" opacity=".6"/>
  <circle cx="310" cy="170" r="34" fill="#b4321f"/><path d="M296 170 L310 156 L324 170 L310 184 Z" fill="#7a1c10"/>
`);
export const LETTER = svg(540, 520, `
  <rect width="540" height="520" rx="8" fill="#fffdf6"/>
  <g stroke="#c9d6e8" stroke-width="2">${Array.from({ length: 11 }, (_, i) => `<path d="M30 ${80 + i * 40} H510"/>`).join('')}</g>
  <path d="M60 0 V520" stroke="#f2b8b8" stroke-width="2"/>
  <text x="80" y="70" font-family="Caveat" font-size="44" fill="#3b2f2f">Dear me,</text>
  <text x="80" y="150" font-family="Caveat" font-size="36" fill="#3b2f2f">you made something</text>
  <text x="80" y="190" font-family="Caveat" font-size="36" fill="#3b2f2f">beautiful today ♡</text>
`);

export const LAMP_GLOW = svg(400, 400, `<defs><radialGradient id="r"><stop offset="0" stop-color="#cfd6ff" stop-opacity=".8"/><stop offset="1" stop-color="#cfd6ff" stop-opacity="0"/></radialGradient></defs><circle cx="200" cy="200" r="200" fill="url(#r)"/>`);

export const HEART = svg(200, 180, `
  <defs><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8fab"/><stop offset="1" stop-color="#e2508c"/></linearGradient></defs>
  <path d="M100 170 C40 120 6 90 6 52 C6 22 30 4 56 4 C76 4 92 16 100 32 C108 16 124 4 144 4 C170 4 194 22 194 52 C194 90 160 120 100 170 Z" fill="url(#h)" stroke="#fff" stroke-width="10"/>
  <path d="M46 40 Q56 26 72 26" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" opacity=".8"/>
`);

export const POLAROID_SKY = svg(520, 600, `
  <rect width="520" height="600" fill="#fff"/>
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7b267"/><stop offset=".6" stop-color="#f4845f"/><stop offset="1" stop-color="#7b5e7b"/></linearGradient></defs>
  <rect x="26" y="26" width="468" height="440" fill="url(#s)"/>
  <circle cx="260" cy="330" r="80" fill="#ffd56b" opacity=".9"/>
  <path d="M26 380 Q140 330 260 380 T494 370 V466 H26 Z" fill="#3d405b"/>
  <path d="M26 420 Q160 390 300 420 T494 410 V466 H26 Z" fill="#2b2d42"/>
  <text x="260" y="540" text-anchor="middle" font-family="Caveat" font-size="44" fill="#3b2f2f">golden hour</text>
`);

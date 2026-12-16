// Original artwork for the paper-engineering spreads: a koi pond shadow box, box-pleat
// fronts, and a tea-time accordion tunnel. Simple vector shapes, drawn for this app.

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// ---- koi pond (back to front) -----------------------------------------------------------

export const KOI_WATER = svg(600, 720, `
<defs>
  <linearGradient id="kw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f5f6b"/><stop offset="1" stop-color="#0f3a47"/></linearGradient>
  <radialGradient id="kl" cx=".3" cy=".25" r=".7"><stop offset="0" stop-color="#7fc3c4" stop-opacity=".55"/><stop offset="1" stop-color="#7fc3c4" stop-opacity="0"/></radialGradient>
</defs>
<rect width="600" height="720" fill="url(#kw)"/>
<rect width="600" height="720" fill="url(#kl)"/>
<g fill="none" stroke="#a9dcd8" stroke-opacity=".35" stroke-width="3">
  <ellipse cx="170" cy="210" rx="70" ry="18"/><ellipse cx="170" cy="210" rx="120" ry="32" stroke-opacity=".2"/>
  <ellipse cx="430" cy="470" rx="60" ry="15"/><ellipse cx="430" cy="470" rx="105" ry="27" stroke-opacity=".2"/>
  <ellipse cx="260" cy="600" rx="50" ry="12"/>
</g>
<g fill="#cfeee9" fill-opacity=".5"><circle cx="90" cy="120" r="4"/><circle cx="510" cy="160" r="3"/><circle cx="350" cy="330" r="5"/><circle cx="120" cy="560" r="3"/></g>`);

export const KOI_REEDS = svg(600, 720, `
<g fill="#2f6b45">
  <path d="M20 720 C30 560 40 470 34 380 C46 470 56 560 62 720Z"/>
  <path d="M60 720 C78 600 96 520 118 450 C108 540 100 620 100 720Z" fill="#3e8a57"/>
  <path d="M540 720 C548 590 560 500 580 420 C586 520 584 620 588 720Z"/>
  <path d="M500 720 C510 640 520 590 512 520 C530 600 540 660 540 720Z" fill="#3e8a57"/>
</g>
<g fill="#6b4a2a"><ellipse cx="37" cy="372" rx="7" ry="26"/><ellipse cx="582" cy="414" rx="6" ry="22"/></g>
<path d="M0 690 C120 660 220 700 300 680 C400 655 480 700 600 675 L600 720 L0 720Z" fill="#244f3a" fill-opacity=".85"/>`);

export const KOI_FISH = svg(600, 720, `
<defs>
  <linearGradient id="kf" x1="0" x2="1"><stop offset="0" stop-color="#fffaf2"/><stop offset="1" stop-color="#ffe9d6"/></linearGradient>
</defs>
<g transform="translate(330 250) rotate(25)">
  <path d="M-110 0 C-70 -40 30 -46 80 -14 C96 -6 96 6 80 14 C30 46 -70 40 -110 0Z" fill="url(#kf)"/>
  <path d="M-110 0 L-160 -38 C-150 -10 -150 10 -160 38Z" fill="#ff8a3d" fill-opacity=".9"/>
  <path d="M-40 -30 C-10 -40 20 -30 34 -12 C10 -14 -20 -10 -40 -30Z" fill="#ff6a2b"/>
  <path d="M10 10 C30 26 56 22 66 10 C48 6 28 4 10 10Z" fill="#ff6a2b"/>
  <path d="M-60 20 C-40 34 -10 36 4 28" fill="none" stroke="#ff8a3d" stroke-width="8" stroke-linecap="round"/>
  <path d="M-10 -38 C0 -66 30 -70 44 -58 C24 -50 10 -44 -10 -38Z" fill="#ffb27a"/>
  <circle cx="62" cy="-6" r="4" fill="#2b2b2b"/>
</g>
<g transform="translate(250 500) rotate(200) scale(.85)">
  <path d="M-110 0 C-70 -40 30 -46 80 -14 C96 -6 96 6 80 14 C30 46 -70 40 -110 0Z" fill="#ff7a2e"/>
  <path d="M-110 0 L-160 -38 C-150 -10 -150 10 -160 38Z" fill="#ffb27a"/>
  <path d="M-50 -24 C-20 -36 20 -30 40 -10 C10 -16 -20 -10 -50 -24Z" fill="#fffaf2"/>
  <path d="M-20 -38 C-10 -66 20 -70 34 -58 C14 -50 0 -44 -20 -38Z" fill="#ff9c55"/>
  <circle cx="62" cy="-6" r="4" fill="#2b2b2b"/>
</g>`);

export const KOI_PADS = svg(600, 720, `
<g>
  <path d="M120 140 m-70 0 a70 46 0 1 0 140 0 a70 46 0 1 0 -140 0" fill="#4f9a5f"/>
  <path d="M120 140 L190 128 L188 150Z" fill="#1f5f6b"/>
  <path d="M470 330 m-62 0 a62 40 0 1 0 124 0 a62 40 0 1 0 -124 0" fill="#5fae6c"/>
  <path d="M470 330 L410 316 L412 340Z" fill="#1f5f6b"/>
  <path d="M170 610 m-80 0 a80 50 0 1 0 160 0 a80 50 0 1 0 -160 0" fill="#4f9a5f"/>
  <path d="M170 610 L250 600 L246 624Z" fill="#244f3a"/>
  <g fill="none" stroke="#3a7d4a" stroke-width="2"><path d="M120 140 L70 120 M120 140 L80 165 M120 140 L150 178"/><path d="M470 330 L520 312 M470 330 L515 355"/></g>
</g>
<g transform="translate(470 318)">
  <path d="M0 0 C-30 -20 -34 -54 -10 -66 C-6 -44 -2 -22 0 0Z" fill="#f2a3bf"/>
  <path d="M0 0 C30 -20 34 -54 10 -66 C6 -44 2 -22 0 0Z" fill="#f2a3bf"/>
  <path d="M0 0 C-14 -30 -10 -64 0 -80 C10 -64 14 -30 0 0Z" fill="#f7c6d7"/>
  <path d="M0 0 C-44 -8 -58 -36 -46 -50 C-30 -32 -16 -16 0 0Z" fill="#e889ab"/>
  <path d="M0 0 C44 -8 58 -36 46 -50 C30 -32 16 -16 0 0Z" fill="#e889ab"/>
  <circle cy="-10" r="7" fill="#f7d36b"/>
</g>`);

export const KOI_FRAME = svg(600, 720, `
<defs>
  <pattern id="kc" width="60" height="40" patternUnits="userSpaceOnUse">
    <path d="M0 30 C10 18 26 18 30 30 C34 18 50 18 60 30" fill="none" stroke="#c9b48e" stroke-width="2.5"/>
  </pattern>
</defs>
<path fill-rule="evenodd" d="M0 0 H600 V720 H0Z M300 370 m-215 0 a215 215 0 1 0 430 0 a215 215 0 1 0 -430 0Z" fill="#f4ead6"/>
<path fill-rule="evenodd" d="M0 0 H600 V720 H0Z M300 370 m-215 0 a215 215 0 1 0 430 0 a215 215 0 1 0 -430 0Z" fill="url(#kc)"/>
<circle cx="300" cy="370" r="215" fill="none" stroke="#b89a6a" stroke-width="10"/>
<circle cx="300" cy="370" r="228" fill="none" stroke="#e3d3b4" stroke-width="6"/>
<g fill="#b89a6a"><circle cx="270" cy="660" r="6"/><circle cx="300" cy="660" r="6"/><circle cx="330" cy="660" r="6"/></g>`);

// ---- box-pleat fronts ------------------------------------------------------------------------

export const BOX_STRIPES = svg(400, 320, `
<rect width="400" height="320" fill="#d65a4a"/>
<g stroke="#f7e3c8" stroke-width="16">${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 40 - 160}" y1="320" x2="${i * 40 + 160}" y2="0"/>`).join('')}</g>
<circle cx="200" cy="160" r="72" fill="#f7e3c8"/><path d="M200 196 C150 160 150 120 176 116 C190 114 198 124 200 134 C202 124 210 114 224 116 C250 120 250 160 200 196Z" fill="#d65a4a"/>`);

export const BOX_DOTS = svg(400, 320, `
<rect width="400" height="320" fill="#2f6f8f"/>
<g fill="#f2c14e">${Array.from({ length: 48 }, (_, i) => `<circle cx="${(i % 8) * 50 + 25 + ((i >> 3) % 2) * 25}" cy="${(i >> 3) * 54 + 26}" r="9"/>`).join('')}</g>
<rect x="120" y="100" width="160" height="120" rx="14" fill="#fffaf0"/>
<g transform="translate(200 160)" fill="#d65a8a">${[0, 72, 144, 216, 288].map((a) => `<ellipse rx="16" ry="30" transform="rotate(${a}) translate(0 -26)"/>`).join('')}<circle r="14" fill="#f2c14e"/></g>`);

export const BOX_STAR = svg(400, 320, `
<rect width="400" height="320" fill="#3e7d5a"/>
<path d="M200 50 L226 128 L308 128 L242 176 L266 256 L200 208 L134 256 L158 176 L92 128 L174 128Z" fill="#f2c14e"/>
<g fill="#fffaf0" fill-opacity=".6"><circle cx="50" cy="50" r="5"/><circle cx="350" cy="70" r="4"/><circle cx="330" cy="270" r="6"/><circle cx="70" cy="260" r="4"/></g>`);

// ---- tea time (accordion tunnel, back to front) -------------------------------------------

export const TEA_WALL = svg(640, 600, `
<rect width="640" height="600" fill="#f6e7d8"/>
<g fill="#e7b9b0">${Array.from({ length: 30 }, (_, i) => {
  const x = (i % 6) * 110 + ((i / 6 | 0) % 2) * 55 + 20, y = (i / 6 | 0) * 120 + 40;
  return `<g transform="translate(${x} ${y})"><circle r="9"/><circle cx="12" r="7"/><circle cx="-12" r="7"/><circle cy="12" r="7"/><circle cy="-12" r="7"/><circle r="5" fill="#f2c14e"/></g>`;
}).join('')}</g>
<rect y="430" width="640" height="170" fill="#c58f6a"/>`);

export const TEA_TABLE = svg(640, 600, `
<path d="M40 420 H600 L640 600 H0Z" fill="#fffaf0"/>
<g fill="#f2a3bf">${Array.from({ length: 9 }, (_, i) => `<path d="M${40 + i * 70} 420 l35 0 l-10 180 l-45 0Z" fill-opacity=".35"/>`).join('')}</g>
<path d="M40 420 H600" stroke="#e889ab" stroke-width="6"/>`);

export const TEA_POT = svg(640, 600, `
<g transform="translate(320 330)">
  <ellipse cy="92" rx="150" ry="16" fill="#000" fill-opacity=".12"/>
  <path d="M120 -10 C190 -30 210 30 160 60 C150 40 150 20 120 20Z" fill="#7fa7c9"/>
  <path d="M-120 -20 C-200 -40 -220 40 -150 70 L-130 60 C-170 40 -170 0 -120 10Z" fill="#7fa7c9"/>
  <path d="M-130 0 C-130 -90 130 -90 130 0 C130 70 80 95 0 95 C-80 95 -130 70 -130 0Z" fill="#9cc0de"/>
  <path d="M-80 -70 C-60 -110 60 -110 80 -70Z" fill="#7fa7c9"/>
  <circle cy="-112" r="16" fill="#f2c14e"/>
  <g fill="#fffaf0"><circle cx="-60" cy="0" r="10"/><circle cx="-40" cy="-14" r="6"/><circle cx="-72" cy="-18" r="6"/><circle cx="50" cy="30" r="10"/><circle cx="70" cy="16" r="6"/><circle cx="36" cy="46" r="6"/></g>
  <path d="M-100 -30 C-90 -60 -60 -70 -40 -70" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="8" stroke-linecap="round"/>
</g>`);

export const TEA_CUPS = svg(640, 600, `
${[[120, 470, '#f2a3bf'], [520, 470, '#f2c14e']].map(([x, y, c]) => `
<g transform="translate(${x} ${y})">
  <ellipse cy="40" rx="80" ry="14" fill="#fffaf0" stroke="#e3d3b4" stroke-width="3"/>
  <path d="M-55 -20 H55 C55 30 30 40 0 40 C-30 40 -55 30 -55 -20Z" fill="${c}"/>
  <path d="M55 -8 C85 -8 85 24 52 24" fill="none" stroke="${c}" stroke-width="9"/>
  <ellipse cy="-20" rx="55" ry="10" fill="#8a5a3c"/>
  <path d="M-12 -40 C-20 -60 0 -66 -8 -86 M10 -40 C2 -60 22 -66 14 -86" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/>
</g>`).join('')}`);

export const TEA_FRAME = svg(640, 600, `
<path fill-rule="evenodd" d="M0 0 H640 V600 H0Z M90 560 V250 C90 120 550 120 550 250 V560Z" fill="#8bb39a"/>
<path d="M90 560 V250 C90 120 550 120 550 250 V560" fill="none" stroke="#fffaf0" stroke-width="10"/>
<path d="M0 0 C60 80 70 300 40 600 H0Z" fill="#e889ab"/><path d="M640 0 C580 80 570 300 600 600 H640Z" fill="#e889ab"/>
<path d="M250 70 H390" stroke="#fffaf0" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 16"/>`);

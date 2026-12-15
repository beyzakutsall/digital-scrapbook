// Detailed, original flower artwork for pop-up bouquets: layered petals with their own
// light and shadow, so they read as paper flowers when they rise out of the book.

const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const f = (n: number) => n.toFixed(1);

/** A petal pointing up from the origin, length r, width ratio wr. */
const petal = (r: number, wr = 0.75) =>
  `M0 0 C${f(-r * wr)} ${f(-r * 0.2)} ${f(-r * wr * 0.95)} ${f(-r * 0.95)} 0 ${f(-r)} C${f(r * wr * 0.95)} ${f(-r * 0.95)} ${f(r * wr)} ${f(-r * 0.2)} 0 0Z`;

/** Garden rose seen from above: two cupped rings and a tight swirl. */
export function rose(main: string, light: string, dark: string) {
  const ring = (n: number, r: number, rot: number, fill: string, wr: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = rot + (360 / n) * i;
      return `<g transform="rotate(${f(a)})"><path d="${petal(r, wr)}" fill="${fill}" stroke="${dark}" stroke-opacity=".35" stroke-width="1.5"/>
        <path d="M${f(-r * 0.42)} ${f(-r * 0.8)} Q0 ${f(-r * 1.06)} ${f(r * 0.42)} ${f(-r * 0.8)}" fill="none" stroke="${light}" stroke-width="4" stroke-linecap="round" opacity=".8"/></g>`;
    }).join('');
  return svg(320, 320, `
  <defs>
    <radialGradient id="o" cx=".5" cy=".5" r=".55"><stop offset=".25" stop-color="${dark}"/><stop offset=".7" stop-color="${main}"/><stop offset="1" stop-color="${light}"/></radialGradient>
    <radialGradient id="m" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${dark}"/><stop offset="1" stop-color="${main}"/></radialGradient>
    <radialGradient id="sh" cx=".5" cy=".5" r=".5"><stop offset=".6" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <circle cx="160" cy="166" r="150" fill="url(#sh)"/>
  <g transform="translate(160 160)">
    ${ring(7, 140, 8, 'url(#o)', 0.78)}
    ${ring(6, 104, 34, 'url(#o)', 0.72)}
    ${ring(5, 70, 12, 'url(#m)', 0.7)}
    <circle r="42" fill="${main}"/>
    <path d="M-30 6 C-34 -22 14 -36 28 -8 C38 16 6 34 -14 20 C-28 8 -12 -16 6 -12 C18 -8 18 6 6 8" fill="none" stroke="${dark}" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M-22 -4 C-16 -24 16 -26 22 -6" fill="none" stroke="${light}" stroke-width="3" opacity=".7" stroke-linecap="round"/>
  </g>`);
}

/** Peony / ranunculus: dense ruffled rings. */
export function peony(main: string, light: string, dark: string, centre = '#f3c64a') {
  const rings = [
    { n: 11, r: 140, w: 0.42 }, { n: 10, r: 118, w: 0.44 }, { n: 9, r: 96, w: 0.46 },
    { n: 8, r: 74, w: 0.5 }, { n: 7, r: 54, w: 0.55 }, { n: 6, r: 36, w: 0.6 },
  ];
  const body = rings.map((ring, ri) =>
    Array.from({ length: ring.n }, (_, i) => {
      const a = (360 / ring.n) * i + ri * 17;
      const fill = ri % 2 ? `url(#p1)` : `url(#p2)`;
      const r = ring.r * (0.92 + ((i * 7 + ri * 3) % 5) * 0.03);
      return `<g transform="rotate(${f(a)})"><path d="M0 0 C${f(-r * ring.w)} ${f(-r * 0.25)} ${f(-r * ring.w * 1.2)} ${f(-r * 0.9)} ${f(-r * 0.18)} ${f(-r)} Q0 ${f(-r * 0.9)} ${f(r * 0.18)} ${f(-r)} C${f(r * ring.w * 1.2)} ${f(-r * 0.9)} ${f(r * ring.w)} ${f(-r * 0.25)} 0 0Z" fill="${fill}" stroke="${dark}" stroke-opacity=".28" stroke-width="1.2"/></g>`;
    }).join('')).join('');
  return svg(320, 320, `
  <defs>
    <radialGradient id="p1" cx=".5" cy=".9" r="1"><stop offset="0" stop-color="${dark}"/><stop offset=".6" stop-color="${main}"/><stop offset="1" stop-color="${light}"/></radialGradient>
    <radialGradient id="p2" cx=".5" cy=".9" r="1"><stop offset="0" stop-color="${main}"/><stop offset="1" stop-color="${light}"/></radialGradient>
    <radialGradient id="sh" cx=".5" cy=".5" r=".5"><stop offset=".6" stop-color="#000" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <circle cx="160" cy="166" r="152" fill="url(#sh)"/>
  <g transform="translate(160 160)">${body}
    <g fill="${centre}">${Array.from({ length: 14 }, (_, i) => `<circle r="3.4" cx="${f(Math.cos(i * 2.4) * (6 + i))}" cy="${f(Math.sin(i * 2.4) * (6 + i))}"/>`).join('')}</g>
  </g>`);
}

/** Tulip, side view: a cup of three petals. */
export function tulip(main: string, light: string, dark: string) {
  return svg(220, 260, `
  <defs>
    <linearGradient id="t" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${dark}"/><stop offset=".55" stop-color="${main}"/><stop offset="1" stop-color="${light}"/></linearGradient>
    <linearGradient id="t2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${light}" stop-opacity=".9"/><stop offset=".5" stop-color="${main}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
  </defs>
  <path d="M110 246 C46 238 26 150 44 54 C66 86 88 92 110 58 C132 92 154 86 176 54 C194 150 174 238 110 246Z" fill="url(#t)" stroke="${dark}" stroke-opacity=".4" stroke-width="2"/>
  <path d="M110 248 C58 230 50 130 78 26 C100 64 112 120 112 248Z" fill="url(#t2)" stroke="${dark}" stroke-opacity=".35" stroke-width="2"/>
  <path d="M110 248 C162 230 170 130 142 26 C120 64 108 120 108 248Z" fill="url(#t)" stroke="${dark}" stroke-opacity=".35" stroke-width="2"/>
  <path d="M84 60 C80 110 86 170 100 220" fill="none" stroke="${light}" stroke-width="3" opacity=".6" stroke-linecap="round"/>
  <path d="M138 60 C144 110 140 170 124 220" fill="none" stroke="${dark}" stroke-width="2.5" opacity=".35" stroke-linecap="round"/>`);
}

/** Daisy / cosmos: a ring of long petals around a textured centre. */
export function daisy(petalColor: string, edge: string, centre: string, centreDark: string, n = 22) {
  const petals = Array.from({ length: n }, (_, i) => {
    const a = (360 / n) * i + (i % 2) * 3;
    const r = 112 - (i % 3) * 6;
    return `<g transform="rotate(${f(a)})"><path d="M0 -18 C-14 -40 -13 ${f(-r + 8)} 0 ${f(-r)} C13 ${f(-r + 8)} 14 -40 0 -18Z" fill="url(#pt)" stroke="${edge}" stroke-width="1.4" stroke-opacity=".6"/>
      <path d="M0 -26 L0 ${f(-r + 14)}" stroke="${edge}" stroke-opacity=".35" stroke-width="1.2"/></g>`;
  }).join('');
  const seeds = Array.from({ length: 60 }, (_, i) => {
    const rr = Math.sqrt(i) * 3.6, a = i * 2.39996;
    return `<circle r="${f(2.2 + (i % 3) * 0.4)}" cx="${f(Math.cos(a) * rr)}" cy="${f(Math.sin(a) * rr)}"/>`;
  }).join('');
  return svg(260, 260, `
  <defs>
    <linearGradient id="pt" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${edge}"/><stop offset=".35" stop-color="${petalColor}"/><stop offset="1" stop-color="${petalColor}"/></linearGradient>
    <radialGradient id="c" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="${centre}"/><stop offset="1" stop-color="${centreDark}"/></radialGradient>
  </defs>
  <g transform="translate(130 130)">${petals}
    <circle r="34" fill="url(#c)" stroke="${centreDark}" stroke-width="2"/>
    <g fill="${centreDark}" opacity=".55">${seeds}</g>
  </g>`);
}

/** Eucalyptus sprig: round sage leaves along a curved stem. */
export function eucalyptus(leaf = '#8fa99b', leafDark = '#5f7d70', stem = '#7a6a55') {
  const leaves = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const y = 400 - t * 370;
    const x = 100 + Math.sin(t * 2.6) * 34;
    const side = i % 2 ? 1 : -1;
    const r = 34 - t * 14;
    return `<g transform="translate(${f(x + side * r * 0.8)} ${f(y)}) rotate(${side * 20})">
      <ellipse rx="${f(r)}" ry="${f(r * 0.86)}" fill="url(#l)" stroke="${leafDark}" stroke-width="1.6"/>
      <path d="M${f(-side * r)} 0 Q0 ${f(-r * 0.1)} ${f(side * r * 0.7)} ${f(-r * 0.2)}" fill="none" stroke="${leafDark}" stroke-opacity=".5" stroke-width="1.4"/></g>`;
  }).join('');
  return svg(200, 420, `
  <defs><radialGradient id="l" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#d3e2d8"/><stop offset=".5" stop-color="${leaf}"/><stop offset="1" stop-color="${leafDark}"/></radialGradient></defs>
  <path d="M100 420 ${Array.from({ length: 11 }, (_, i) => { const t = i / 10; return `L${f(100 + Math.sin(t * 2.6) * 34)} ${f(400 - t * 370)}`; }).join(' ')}" fill="none" stroke="${stem}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  ${leaves}`);
}

/** Lavender: a slim stem with clusters of tiny buds. */
export function lavender(c1 = '#8a6fc4', c2 = '#b9a2ea', c3 = '#5e4a96') {
  const buds = Array.from({ length: 16 }, (_, i) => {
    const y = 30 + i * 15;
    const w = 12 + Math.min(i, 8) * 1.2;
    return `<ellipse cx="${f(54 - w * 0.6)}" cy="${y}" rx="${f(w * 0.55)}" ry="9" fill="${i % 2 ? c1 : c2}" stroke="${c3}" stroke-width="1"/>
      <ellipse cx="${f(66 + w * 0.6)}" cy="${y + 6}" rx="${f(w * 0.55)}" ry="9" fill="${i % 2 ? c2 : c1}" stroke="${c3}" stroke-width="1"/>
      <ellipse cx="60" cy="${y - 4}" rx="${f(w * 0.45)}" ry="8" fill="${c1}" stroke="${c3}" stroke-width="1"/>`;
  }).join('');
  return svg(120, 440, `<path d="M60 440 Q58 300 60 20" fill="none" stroke="#6d8a5a" stroke-width="4" stroke-linecap="round"/>${buds}`);
}

/** Baby's breath: fine branching stems with tiny white blossoms. */
export function babysBreath() {
  const pts: string[] = [];
  const stems: string[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {
    const ex = 30 + rnd() * 200, ey = 20 + rnd() * 170;
    stems.push(`M130 300 Q${f((130 + ex) / 2 + (rnd() - 0.5) * 40)} ${f((300 + ey) / 2)} ${f(ex)} ${f(ey)}`);
    for (let j = 0; j < 9; j++) {
      const x = ex + (rnd() - 0.5) * 56, y = ey + (rnd() - 0.5) * 44;
      stems.push(`M${f(ex)} ${f(ey)} L${f(x)} ${f(y)}`);
      pts.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(4 + rnd() * 3)}"/>`);
    }
  }
  return svg(260, 300, `
  <path d="${stems.join(' ')}" fill="none" stroke="#86a074" stroke-width="1.6" stroke-linecap="round"/>
  <g fill="#fffdf6" stroke="#d9d2c2" stroke-width="1">${pts.join('')}</g>
  <g fill="#efe7d4">${pts.slice(0, 30).map((p) => p.replace(/r="[\d.]+"/, 'r="1.6"')).join('')}</g>`);
}

/** Pressed flower for page decoration (flat, faded). */
export function pressed(main: string, dark: string) {
  return svg(220, 300, `
  <path d="M110 300 C112 240 100 190 112 110" fill="none" stroke="#8b8a5c" stroke-width="3" opacity=".8"/>
  <path d="M106 220 C70 200 58 176 64 158 C88 166 102 186 106 220Z" fill="#9aa36d" opacity=".75"/>
  <path d="M110 190 C146 172 160 150 156 132 C132 138 116 158 110 190Z" fill="#9aa36d" opacity=".7"/>
  <g transform="translate(112 92)" opacity=".85">${Array.from({ length: 6 }, (_, i) => `<path transform="rotate(${i * 60})" d="${petal(62, 0.6)}" fill="${main}" stroke="${dark}" stroke-opacity=".4"/>`).join('')}
  <circle r="12" fill="${dark}" opacity=".7"/></g>`);
}

/** A little manila gift tag with a string hole. */
export const TAG = svg(300, 170, `
  <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#e9d3a6"/><stop offset="1" stop-color="#d8bb86"/></linearGradient></defs>
  <path d="M60 8 L290 8 Q296 8 296 14 L296 156 Q296 162 290 162 L60 162 L6 112 L6 58Z" fill="url(#g)" stroke="#b8945a" stroke-width="3"/>
  <circle cx="44" cy="85" r="12" fill="#f8f1e4" stroke="#b8945a" stroke-width="3"/>
  <path d="M44 85 C20 60 0 70 -4 40" fill="none" stroke="#c4473a" stroke-width="4"/>`);

// Scrapbook lettering looks for text boxes. Each look is plain CSS on the text box,
// so it renders the same in the editor, the book and page snapshots.

import type { CSSProperties } from 'react';
import type { TextLayer, TextLook } from '../model/types';

export const LOOKS: { look: TextLook; label: string; preset: Partial<TextLayer> }[] = [
  { look: 'plain', label: 'Sade', preset: { look: 'plain', background: undefined } },
  { look: 'label', label: 'Etiket makinesi', preset: { look: 'label', background: '#c0392b', color: '#ffffff', font: 'Courier Prime', weight: 700, letterSpacing: 4 } },
  { look: 'typewriter', label: 'Daktilo şeridi', preset: { look: 'typewriter', background: '#fbf7ec', color: '#2b2b2b', font: 'Special Elite', weight: 400 } },
  { look: 'ransom', label: 'Kesik harfler', preset: { look: 'ransom', color: '#1d1d1d', weight: 400 } },
  { look: 'stamp', label: 'Kauçuk damga', preset: { look: 'stamp', color: '#b4321f', font: 'Bebas Neue', background: undefined, letterSpacing: 3 } },
  { look: 'neon', label: 'Neon tabela', preset: { look: 'neon', color: '#ff4fa3', font: 'Pacifico', background: undefined } },
  { look: 'chalk', label: 'Tebeşir', preset: { look: 'chalk', color: '#f4f1ea', font: 'Gloria Hallelujah', background: '#2f3b35' } },
  { look: 'sticker', label: 'Sticker', preset: { look: 'sticker', color: '#e2508c', font: 'DynaPuff', weight: 700, background: undefined } },
  { look: 'highlight', label: 'Fosforlu', preset: { look: 'highlight', color: '#2b2b2b', background: '#ffe066' } },
  { look: 'washi', label: 'Washi bant', preset: { look: 'washi', color: '#3b2f2f', background: '#f7c6d4', font: 'Patrick Hand' } },
  { look: 'glitter', label: 'Simli', preset: { look: 'glitter', color: '#c9a24a', font: 'Abril Fatface', background: undefined } },
  { look: 'retro', label: 'Retro gölge', preset: { look: 'retro', color: '#f6e7b0', font: 'Shrikhand', background: '#e2508c' } },
  { look: 'rainbow', label: 'Gökkuşağı', preset: { look: 'rainbow', font: 'Bungee', background: undefined } },
  { look: 'beads', label: 'Boncuk harfler', preset: { look: 'beads', color: '#2f2a28', font: 'Nunito', weight: 800, background: undefined, letterSpacing: 0, lineHeight: 1.5 } },
  { look: 'chips', label: 'Kağıt fişler', preset: { look: 'chips', color: '#a3312a', font: 'Courier Prime', weight: 700, background: '#fffdf6', lineHeight: 1.6 } },
];

const GRUNGE = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='2' seed='4'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3.4 0 0 0 -0.9'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;
const SPARKLE = 'radial-gradient(circle at 20% 30%, #fff 0 1.5px, transparent 2px), radial-gradient(circle at 70% 60%, #fff 0 1px, transparent 1.6px), radial-gradient(circle at 45% 80%, rgba(255,255,255,.8) 0 1.2px, transparent 1.8px)';

const zigzag = (n: number, depth: number) => {
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) pts.push(`${(i % 2) * depth}% ${(i / n) * 100}%`);
  for (let i = n; i >= 0; i--) pts.push(`${100 - (i % 2) * depth}% ${(i / n) * 100}%`);
  return `polygon(${pts.join(',')})`;
};
const TORN = zigzag(14, 2.2);

/** Extra styles for the text box (outer) and its inline text run (inner). */
export function lookStyle(l: TextLayer): { box: CSSProperties; run?: CSSProperties; className?: string } {
  const c = l.color, bg = l.background;
  switch (l.look) {
    case 'label':
      return {
        box: {}, run: { display: 'inline-block', maxWidth: '100%',
          background: `linear-gradient(180deg, rgba(255,255,255,.18), rgba(0,0,0,.12)), ${bg ?? '#222'}`,
          borderRadius: '0.12em', padding: '0.16em 0.55em', textTransform: 'uppercase',
          textShadow: '0 1px 0 rgba(255,255,255,.35), 0 -1px 0 rgba(0,0,0,.55)',
          boxShadow: 'inset 0 -2px 3px rgba(0,0,0,.35), 0 2px 4px rgba(0,0,0,.25)',
        },
      };
    case 'typewriter':
      return {
        box: {}, run: { display: 'inline-block', maxWidth: '100%',
          background: bg ?? '#fbf7ec', padding: '0.25em 0.7em', clipPath: TORN,
          textShadow: `0 0 1px ${c}88`, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.18))',
        },
      };
    case 'stamp':
      return {
        box: {}, run: { display: 'inline-block', maxWidth: '100%',
          border: '0.09em solid currentColor', borderRadius: '0.18em', padding: '0.06em 0.4em',
          textTransform: 'uppercase', WebkitMaskImage: GRUNGE, maskImage: GRUNGE, opacity: 0.9, background: bg,
        },
      };
    case 'neon':
      return {
        box: { color: '#fff', background: bg },
        run: { textShadow: `0 0 0.04em #fff, 0 0 0.12em ${c}, 0 0 0.28em ${c}, 0 0 0.55em ${c}, 0 0 0.9em ${c}` },
        className: 'neon-text',
      };
    case 'chalk':
      return { box: {}, run: { display: 'inline-block', maxWidth: '100%', background: bg, padding: bg ? '0.2em 0.5em' : 0, borderRadius: '0.1em', opacity: 0.95, textShadow: `0 0 1px ${c}, 0.5px 0.5px 1px rgba(255,255,255,.25)` }, className: 'chalk-text' };
    case 'sticker':
      return { box: { background: 'none' }, run: { WebkitTextStroke: '0.16em #fff', paintOrder: 'stroke fill', filter: 'drop-shadow(0 0.04em 0.05em rgba(0,0,0,.35))' } };
    case 'highlight':
      return {
        box: { background: 'none' },
        run: {
          background: `linear-gradient(176deg, transparent 50%, ${bg ?? '#ffe066'} 52%, ${bg ?? '#ffe066'} 86%, transparent 88%)`,
          WebkitBoxDecorationBreak: 'clone', boxDecorationBreak: 'clone', padding: '0 0.15em',
        },
      };
    case 'washi':
      return {
        box: {}, run: { display: 'inline-block', maxWidth: '100%',
          background: `repeating-linear-gradient(45deg, ${bg ?? '#f7c6d4'} 0 0.35em, rgba(255,255,255,.45) 0.35em 0.7em), ${bg ?? '#f7c6d4'}`,
          padding: '0.18em 0.9em', clipPath: zigzag(10, 1.6), opacity: 0.94,
        },
      };
    case 'glitter':
      return {
        box: { background: 'none' },
        run: {
          backgroundImage: `${SPARKLE}, linear-gradient(135deg, ${c}, #fff6c8 40%, ${c} 60%, #8c6d1f)`,
          backgroundSize: '9px 9px, 13px 13px, 7px 7px, 100% 100%',
          WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
          filter: 'drop-shadow(0 1px 0 rgba(0,0,0,.25))', WebkitTextStroke: '0.015em rgba(90,70,20,.55)',
        },
      };
    case 'retro':
      return { box: { background: 'none' }, run: { textShadow: `0.04em 0.04em 0 ${bg ?? '#e2508c'}, 0.08em 0.08em 0 #3b82c4, 0.12em 0.12em 0 #2b2b2b` } };
    case 'beads':
      // a thread through the middle of every line; the beads sit on it
      return {
        box: {
          background: 'none',
          backgroundImage: `linear-gradient(180deg, transparent calc(50% - 0.04em), ${bg ? bg : '#b9a99a'} calc(50% - 0.04em), ${bg ? bg : '#b9a99a'} calc(50% + 0.03em), transparent calc(50% + 0.03em))`,
          backgroundSize: `100% ${l.lineHeight}em`, backgroundRepeat: 'repeat-y',
        },
      };
    case 'chips':
      return { box: { background: 'none' } };
    case 'rainbow':
      return {
        box: { background: 'none' },
        run: {
          backgroundImage: 'linear-gradient(90deg, #ff4b4b, #ff9a3d, #ffd93d, #5fd068, #3fa9f5, #5b6cff, #b05bff)',
          WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
        },
      };
    default:
      return { box: {} };
  }
}

const RANSOM_FONTS = ['Abril Fatface', 'Bebas Neue', 'Courier Prime', 'Playfair Display', 'Lobster', 'Righteous', 'Special Elite', 'Bungee', 'Old Standard TT'];
const RANSOM_BG = ['#fffdf6', '#f3d6c7', '#1d1d1d', '#fff1a8', '#cfe3f5', '#f7c6d4', '#e9e2d0', '#c0392b', '#d9e6dc'];

/** Cut-out letters: each letter its own scrap of magazine. Deterministic per layer. */
export function ransomLetters(l: TextLayer) {
  let h = 0;
  for (const ch of l.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296);
  return [...l.text].map((ch) => {
    if (ch === ' ' || ch === '\n') return { ch, style: null };
    const bg = RANSOM_BG[Math.floor(r() * RANSOM_BG.length)];
    const dark = bg === '#1d1d1d' || bg === '#c0392b';
    return {
      ch,
      style: {
        display: 'inline-block', fontFamily: `'${RANSOM_FONTS[Math.floor(r() * RANSOM_FONTS.length)]}'`,
        background: bg, color: dark ? '#fffaf0' : l.color, padding: '0.02em 0.1em', margin: '0.03em',
        transform: `rotate(${(r() - 0.5) * 14}deg) translateY(${(r() - 0.5) * 0.12}em)`,
        fontSize: `${0.85 + r() * 0.35}em`, boxShadow: '0 1px 2px rgba(0,0,0,.25)', lineHeight: 1.1,
        textTransform: r() > 0.5 ? 'uppercase' : 'none',
      } as CSSProperties,
    };
  });
}

/** Letter beads: every letter on its own pearly bead, strung on a thread. */
export function beadLetters(l: TextLayer) {
  let h = 7;
  for (const ch of l.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296);
  return [...l.text].map((ch) => {
    if (ch === '\n') return { ch, style: null };
    if (ch === ' ') return { ch, style: { display: 'inline-block', width: '0.5em' } as CSSProperties };
    return {
      ch: ch.toLocaleUpperCase('tr'),
      style: {
        display: 'inline-grid', placeItems: 'center', width: '1.18em', height: '1.18em', margin: '0 0.03em', borderRadius: '50%',
        verticalAlign: 'middle', fontSize: '0.92em', lineHeight: 1,
        background: 'radial-gradient(circle at 36% 30%, #ffffff 0%, #f4f2ee 42%, #d9d5cd 100%)',
        boxShadow: '0 0.05em 0.1em rgba(40,30,20,.32), inset 0 -0.06em 0.1em rgba(60,50,40,.18), inset 0 0.04em 0.05em rgba(255,255,255,.9)',
        transform: `rotate(${(r() - 0.5) * 12}deg)`,
      } as CSSProperties,
    };
  });
}

/** Paper chips: every word on its own little slip, a touch askew. */
export function chipWords(l: TextLayer) {
  let h = 3;
  for (const ch of l.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296);
  return l.text.split(/(\s+)/).map((w) => {
    if (!w.trim()) return { w, style: null };
    return {
      w,
      style: {
        display: 'inline-block', background: l.background ?? '#fffdf6', padding: '0.06em 0.3em', margin: '0.08em 0.06em',
        boxShadow: '0 0.04em 0.08em rgba(40,25,15,.25)', transform: `rotate(${(r() - 0.5) * 4}deg)`, lineHeight: 1.15,
      } as CSSProperties,
    };
  });
}

import { useId, useLayoutEffect, useRef } from 'react';
import type { TextLayer } from '../model/types';
import { beadLetters, chipWords, lookStyle, ransomLetters } from './textLooks';

interface Props {
  l: TextLayer;
  /** Reports the natural height so the selection box hugs the text. */
  onMeasure?: (h: number) => void;
}

export function TextView({ l, onMeasure }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  useLayoutEffect(() => {
    if (!onMeasure || l.curve !== 0 || !ref.current) return;
    const h = ref.current.scrollHeight;
    if (Math.abs(h - l.h) > 2) onMeasure(h);
  });

  if (l.curve !== 0) {
    // Text along an arc. curve>0 bends like a smile, <0 like a rainbow.
    const k = l.curve / 100;
    const w = l.w;
    const sag = Math.abs(k) * w * 0.5;
    const midY = l.h / 2;
    const y0 = k > 0 ? midY - sag / 2 : midY + sag / 2;
    const yc = k > 0 ? midY + sag * 1.5 : midY - sag * 1.5;
    const d = `M0,${y0} Q${w / 2},${yc} ${w},${y0}`;
    const anchor = l.align === 'left' ? 'start' : l.align === 'right' ? 'end' : 'middle';
    const offset = l.align === 'left' ? '0%' : l.align === 'right' ? '100%' : '50%';
    return (
      <svg width="100%" height="100%" viewBox={`0 0 ${l.w} ${l.h}`} style={{ overflow: 'visible', display: 'block' }}>
        <defs><path id={`arc-${id}`} d={d} /></defs>
        {l.background && <rect width={l.w} height={l.h} rx={12} fill={l.background} />}
        <text
          fill={l.color} fontFamily={`'${l.font}'`} fontSize={l.size} fontWeight={l.weight}
          letterSpacing={l.letterSpacing} dominantBaseline="middle"
        >
          <textPath href={`#arc-${id}`} startOffset={offset} textAnchor={anchor}>
            {l.text.replace(/\n/g, ' ')}
          </textPath>
        </text>
      </svg>
    );
  }

  const look = lookStyle(l);
  const plainBg = !l.look || l.look === 'plain';
  return (
    <div
      ref={ref}
      className={look.className}
      style={{
        width: '100%', minHeight: '100%', whiteSpace: 'pre-wrap', overflowWrap: 'break-word',
        fontFamily: `'${l.font}', cursive`, fontSize: l.size, fontWeight: l.weight, color: l.color,
        textAlign: l.align, letterSpacing: l.letterSpacing, lineHeight: l.lineHeight,
        background: plainBg ? l.background : undefined, borderRadius: plainBg && l.background ? 12 : 0,
        padding: plainBg && l.background ? '0.15em 0.4em' : 0,
        boxSizing: 'border-box',
        ...look.box,
      }}
    >
      {l.look === 'chalk' && (
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
          <filter id={`chalk-${id}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="2" /><feDisplacementMap in="SourceGraphic" scale="3" /></filter>
        </svg>
      )}
      {l.look === 'ransom'
        ? ransomLetters(l).map((x, i) => (x.style ? <span key={i} style={x.style}>{x.ch}</span> : x.ch === '\n' ? <br key={i} /> : ' '))
        : l.look === 'beads'
          ? beadLetters(l).map((x, i) => (x.style ? <span key={i} style={x.style}>{x.ch === ' ' ? '' : x.ch}</span> : <br key={i} />))
        : l.look === 'chips'
          ? chipWords(l).map((x, i) => (x.style ? <span key={i} style={x.style}>{x.w}</span> : x.w.includes('\n') ? <br key={i} /> : ' '))
        : look.run || l.look === 'chalk'
          ? <span style={{ ...look.run, filter: l.look === 'chalk' ? `url(#chalk-${id})` : look.run?.filter }}>{l.text || ' '}</span>
          : (l.text || ' ')}
    </div>
  );
}

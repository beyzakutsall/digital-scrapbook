import { describe, expect, it } from 'vitest';
import { applyMove, restPose } from './procedural';
import { samplePath, thinPath } from './motionPath';
import { TriggerClock } from './triggers';
import type { Anim3D, Move3D } from '../model/types';

const move = (kind: Move3D['kind'], speed = 1, amount = 10): Move3D => ({ id: 'm', kind, speed, amount, delay: 0 });
const anim = (trigger: Anim3D['trigger'], openAt = 60): Anim3D => ({ moves: [], trigger, openAt, order: 'together', repeat: true });

describe('procedural moves', () => {
  it('rests before it starts', () => {
    const p = restPose();
    applyMove(p, move('float'), -1);
    expect(p).toEqual(restPose());
  });
  it('a full spin turns once per cycle', () => {
    const p = restPose();
    applyMove(p, move('spin', 0.5, 360), 1);
    expect(p.spin).toBeCloseTo(Math.PI, 5);
  });
  it('float rises and comes back', () => {
    const a = restPose(), b = restPose();
    applyMove(a, move('float', 1, 20), 0.5);
    applyMove(b, move('float', 1, 20), 1);
    expect(a.dz).toBeCloseTo(20, 5);
    expect(b.dz).toBeCloseTo(0, 5);
  });
  it('a one-off move settles after one pass', () => {
    const p = restPose();
    applyMove(p, move('pulse', 1, 50), 1.5, true);
    expect(p.scale).toBe(1);
  });
});

describe('motion path', () => {
  it('starts and ends at the drawn ends, evenly by length', () => {
    const s = samplePath([0, 0, 0, 100, 0, 0, 200, 0, 10])!;
    expect(s.at(0).x).toBeCloseTo(0);
    expect(s.at(1).x).toBeCloseTo(200);
    expect(s.at(0.5).x).toBeGreaterThan(80);
    expect(s.at(0.5).x).toBeLessThan(120);
  });
  it('needs two points', () => {
    expect(samplePath([1, 2, 3])).toBeNull();
  });
  it('thinning keeps the last point', () => {
    const pts = Array.from({ length: 50 }, (_, i) => [i, 0, 0]).flat();
    const t = thinPath(pts, 10);
    expect(t.length / 3).toBeLessThan(10);
    expect(t[t.length - 3]).toBe(49);
  });
});

describe('triggers', () => {
  const tick = (c: TriggerClock, open: number, dt = 0.1) => c.step({ dt, open, tilt: { x: 0, y: 0 } });
  it('open: waits for the angle, rewinds when closed', () => {
    const c = new TriggerClock(anim('open', 90));
    expect(tick(c, 0.3)).toBe(-1);            // 54°
    expect(tick(c, 0.6)).toBeGreaterThan(0);   // 108°
    expect(tick(c, 0.2)).toBe(-1);            // closed again
  });
  it('tap starts from zero each time', () => {
    const c = new TriggerClock(anim('tap'));
    expect(tick(c, 1)).toBe(-1);
    c.tap();
    expect(tick(c, 1)).toBe(0);
    expect(tick(c, 1)).toBeCloseTo(0.1);
    c.tap();
    expect(tick(c, 1)).toBe(0);
  });
  it('tilt runs only while the tablet leans', () => {
    const c = new TriggerClock(anim('tilt'));
    expect(c.step({ dt: 1, open: 1, tilt: { x: 0, y: 0 } })).toBe(0);
    expect(c.step({ dt: 1, open: 1, tilt: { x: 0.5, y: 0 } })).toBeGreaterThan(0.5);
  });
});

// The rowboat's path between two jetties: out from the first, around any
// island in the way, and in to the second. Pure 2D geometry so it can be tested.

import { maxExtent, mooringOf } from './terrain';
import type { Island } from './types';

export interface Point {
  x: number;
  z: number;
}

interface Circle extends Point {
  r: number;
}

/** How far the boat keeps from an island's widest point. */
const CLEARANCE = 1.3;
/** How far it rows straight out from a jetty before turning. */
const PUSH_OUT = 5;

function closestOnSegment(a: Point, b: Point, p: Point): Point {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-9) return { x: a.x, z: a.z };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
  return { x: a.x + dx * t, z: a.z + dz * t };
}

/**
 * Waypoints from one point to another that stay outside every circle.
 * The first and last legs (leaving and reaching a jetty) are taken as given.
 */
export function avoidCircles(points: Point[], circles: Circle[]): Point[] {
  const pts = points.map((p) => ({ ...p }));
  for (let iter = 0; iter < 40; iter++) {
    let inserted = false;
    for (let i = 1; i < pts.length - 2 && !inserted; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      let worst: { c: Circle; q: Point; d: number } | null = null;
      let worstPen = 0.05;
      for (const c of circles) {
        const q = closestOnSegment(a, b, c);
        const d = Math.hypot(q.x - c.x, q.z - c.z);
        const pen = c.r - d;
        if (pen > worstPen) {
          worst = { c, q, d };
          worstPen = pen;
        }
      }
      if (!worst) continue;
      const { c, q, d } = worst;
      let ux: number;
      let uz: number;
      if (d > 1e-3) {
        ux = (q.x - c.x) / d;
        uz = (q.z - c.z) / d;
      } else {
        // Straight through the middle: go round on the left of the direction of travel.
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        ux = -(b.z - a.z) / len;
        uz = (b.x - a.x) / len;
      }
      pts.splice(i + 1, 0, { x: c.x + ux * (c.r + 0.8), z: c.z + uz * (c.r + 0.8) });
      inserted = true;
    }
    if (!inserted) break;
  }
  return pts;
}

/** Waypoints for rowing from one island's jetty to another's. */
export function planRoute(islands: Island[], fromId: string, toId: string): Point[] {
  const from = islands.find((i) => i.id === fromId);
  const to = islands.find((i) => i.id === toId);
  if (!from || !to) return [];
  const a = mooringOf(from);
  const b = mooringOf(to);
  const aOut = { x: a.x + Math.cos(a.out) * PUSH_OUT, z: a.z + Math.sin(a.out) * PUSH_OUT };
  const bOut = { x: b.x + Math.cos(b.out) * PUSH_OUT, z: b.z + Math.sin(b.out) * PUSH_OUT };
  const circles = islands.map((i) => ({ x: i.x, z: i.z, r: maxExtent(i) + CLEARANCE }));
  return avoidCircles([a, aOut, bOut, b], circles);
}

export function pathLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  return len;
}

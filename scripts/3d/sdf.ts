/** Modelování ze vzdálenostních funkcí (SDF) — „hlína" pro plné sošky.
 *
 *  Funkce vrací přibližnou vzdálenost k povrchu v mm (záporná = uvnitř).
 *  Tvary se spojují plynule (`blend`), síť z nich vyrobí `Manifold.levelSet`,
 *  takže výsledek je vždy uzavřené těleso. */

import type { Box, Manifold } from "manifold-3d";
import { W } from "./wasm";

export type V3 = readonly [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Plynulé sjednocení s poloměrem přechodu `k` (mm). */
export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Plynulé odečtení: z `a` vybere `b`. */
export const carve = (a: number, b: number, k: number): number => -smin(-a, b, k);

export function ellipsoid(c: V3, r: V3): Sdf {
  const [cx, cy, cz] = c;
  const [rx, ry, rz] = r;
  return (x, y, z) => {
    const px = (x - cx) / rx;
    const py = (y - cy) / ry;
    const pz = (z - cz) / rz;
    const k0 = Math.hypot(px, py, pz);
    const k1 = Math.hypot(px / rx, py / ry, pz / rz);
    return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  };
}

/** Kapsle, která se zužuje z poloměru `ra` na `rb`. */
export function limb(a: V3, b: V3, ra: number, rb: number): Sdf {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const t = clamp01((px * dx + py * dy + pz * dz) / l2);
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
  };
}

/** Plynulé sjednocení tvarů. */
export function blend(k: number, ...f: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = f[0](x, y, z);
    for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k);
    return d;
  };
}

/** Tvar zapsaný v místní soustavě: počátek `o`, otočení `yaw` kolem svislé
 *  osy a sklon `pitch` dolů (místní +x pak míří dopředu a dolů). */
export type Frame = { toLocal: (x: number, y: number, z: number) => V3; toWorld: (p: V3) => V3 };

export function frame(o: V3, yaw: number, pitch: number): Frame {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return {
    toLocal(x, y, z) {
      const dx = x - o[0];
      const dy = y - o[1];
      const dz = z - o[2];
      const f = dx * cy + dy * sy;
      return [f * cp - dz * sp, -dx * sy + dy * cy, f * sp + dz * cp];
    },
    toWorld([lx, ly, lz]) {
      const f = lx * cp + lz * sp;
      return [o[0] + f * cy - ly * sy, o[1] + f * sy + ly * cy, o[2] - lx * sp + lz * cp];
    },
  };
}

/** Vyrobí ze SDF těleso. `edge` = hrana sítě v mm. */
export function solidFromSdf(f: Sdf, bounds: Box, edge: number): Manifold {
  return W().Manifold.levelSet((p) => -f(p[0], p[1], p[2]), bounds, edge);
}

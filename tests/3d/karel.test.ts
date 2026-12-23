/** Karel jako plná soška: jedno uzavřené těleso, které stojí, nemá místo
 *  tenčí než tisk zvládne, a barevné díly do sebe zapadají. */

import { beforeAll, describe, expect, it } from "vitest";
import type { CrossSection, Manifold } from "manifold-3d";
import { karelBody, karelStatue, karelStatueSolid, karelStatueWithTab } from "../../scripts/3d/karel";
import { animalBase, animalFigure, BASE, FIGURE_DEPTH_MM, TAB } from "../../scripts/3d/parts";
import { getWasm } from "../../scripts/3d/wasm";

let body: Manifold;
let solid: Manifold;

const extent = (m: Manifold, i: number) => m.boundingBox().max[i] - m.boundingBox().min[i];
const inscribed = (c: CrossSection, r: number) => !c.offset(-r, "Round", 2, 24).isEmpty();
/** Plocha, která zbude, když se z řezu vypustí vše užší než `width`. */
const opened = (c: CrossSection, width: number) => c.offset(-width / 2, "Round", 2, 48).offset(width / 2, "Round", 2, 48).area();

beforeAll(async () => {
  await getWasm();
  body = karelBody();
  solid = karelStatueSolid(body);
}, 60_000);

describe("Karel — soška", () => {
  it("je jedno uzavřené těleso a leží na podložce", () => {
    expect(solid.status()).toBe("NoError");
    expect(solid.decompose()).toHaveLength(1);
    expect(solid.boundingBox().min[2]).toBeCloseTo(0, 5);
  });

  it("je vysoká jako plochá figurka v podstavci (± 3 mm)", () => {
    const flat = extent(animalFigure("karel"), 1) + BASE.h;
    expect(Math.abs(extent(solid, 2) - flat)).toBeLessThan(3);
    expect(extent(solid, 0)).toBeLessThan(38);
    expect(extent(solid, 1)).toBeCloseTo(BASE.d, 1);
  });

  it("nohy mají všude průměr aspoň 2,4 mm", () => {
    for (let z = 0.5; z <= 8; z += 0.5) {
      const cut = body.slice(z).decompose();
      expect(cut, `řez ${z} mm`).toHaveLength(4);
      for (const leg of cut) expect(inscribed(leg, 1.2), `řez ${z} mm`).toBe(true);
    }
  });

  it("uši nemají místo tenčí než 1,1 mm", () => {
    for (const z of [33, 34.5, 36, 37.5]) {
      const cut = body.slice(z).decompose();
      expect(cut, `řez ${z} mm`).toHaveLength(2);
      for (const ear of cut) expect(ear.area() - opened(ear, 1.1), `řez ${z} mm`).toBeLessThan(0.15);
    }
  });

  it("těžiště je bezpečně nad podstavcem", () => {
    const { vertProperties: v, triVerts: t, numProp: n } = solid.getMesh();
    let volume = 0;
    const c = [0, 0];
    for (let i = 0; i < t.length; i += 3) {
      const [p, q, r] = [0, 1, 2].map((k) => [0, 1, 2].map((j) => v[t[i + k] * n + j]));
      const d = (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
      volume += d;
      for (const j of [0, 1]) c[j] += (d * (p[j] + q[j] + r[j])) / 4;
    }
    expect(Math.hypot(c[0], c[1]) / volume).toBeLessThan(BASE.d / 8);
  });

  it("barevné díly se nepřekrývají a dají dohromady celou sošku", () => {
    const { dark, light, base, marker } = karelStatue(body);
    const all = [dark, light, base, marker];
    for (const m of all) expect(m.status()).toBe("NoError");
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(all[i].intersect(all[j]).volume()).toBeLessThan(0.05);
    const sum = all.reduce((s, m) => s + m.volume(), 0);
    expect(Math.abs(sum - solid.volume()) / solid.volume()).toBeLessThan(0.005);
    expect(light.volume()).toBeGreaterThan(100);
    // světlé uši jsou silnější než linka trysky 0,4 mm
    for (const z of [34, 36, 38]) {
      const inlay = light.slice(BASE.h + z);
      expect(inlay.area(), `ucho ${z} mm`).toBeGreaterThan(0.5);
      expect(opened(inlay, 0.42) / inlay.area(), `ucho ${z} mm`).toBeGreaterThan(0.8);
    }
  });

  it("varianta s čepem pasuje do stávajícího podstavce", () => {
    const m = karelStatueWithTab(body);
    expect(m.decompose()).toHaveLength(1);
    const tab = m.slice(TAB.h / 2).bounds();
    expect(tab.max[0] - tab.min[0]).toBeCloseTo(TAB.w, 1);
    expect(tab.max[1] - tab.min[1]).toBeCloseTo(FIGURE_DEPTH_MM, 1);
    expect(m.boundingBox().min[2]).toBeCloseTo(0, 5);
    // zasunutá do podstavce nenaráží na kroužek ani na značku
    const seated = m.translate([0, 0, BASE.h - TAB.h]);
    expect(seated.intersect(animalBase("karel")).volume()).toBeLessThan(0.01);
  });
});

/** Karel jako plná 3D soška (mm) — osel podle fotek z nechmerust.org.
 *
 *  Osy: x dopředu, y doleva, z nahoru; z = 0 je zem pod kopyty.
 *  Poznávací znaky z fotek: těžká hlava nesená nízko, dlouhé uši dopředu,
 *  střapatá stojatá hříva, světlý čumák, kruhy kolem očí a břicho.
 *  Nohy jsou proti skutečnosti silnější, aby je vytiskla tryska 0,4 mm. */

import type { Manifold } from "manifold-3d";
import { ANIMAL_DEFS } from "../../data/animals";
import { BASE, baseDisc, FIGURE_DEPTH_MM, markerMotif, MOTIF, TAB } from "./parts";
import { blend, carve, ellipsoid, frame, limb, smin, solidFromSdf, type Sdf, type V3 } from "./sdf";
import { W } from "./wasm";

const DEG = Math.PI / 180;
/** Hrana sítě: polovina šířky extruze, jemnější už tisk neukáže. */
export const STATUE_EDGE_MM = 0.27;
const HEAD_YAW = 24 * DEG;
const HEAD_PITCH = 47 * DEG;
const POLL: V3 = [13.4, 1.1, 27.4];
const BOUNDS = { min: [-17, -9, -1.2], max: [25, 13, 42] } as const;

/** Hlava: počátek v týlu, +x k čumáku, +z k čelu. */
const head = frame(POLL, HEAD_YAW, HEAD_PITCH);
/** Uši drží stejné natočení jako hlava, ale rostou nahoru, ne kolmo k čelu. */
const crown = frame(POLL, HEAD_YAW, 0);

const inHead = (f: Sdf): Sdf => (x, y, z) => {
  const [a, b, c] = head.toLocal(x, y, z);
  return f(a, b, c);
};
/** Totéž zrcadlově pro obě strany hlavy. */
const bothSides = (f: Sdf): Sdf => (x, y, z) => f(x, Math.abs(y), z);

// ------------------------------------------------------------- trup a nohy

const torso = blend(
  3,
  ellipsoid([-0.8, 0, 15.4], [10, 5.6, 6.1]),
  ellipsoid([-8, 0, 17.2], [5.2, 4.7, 5.4]),
  ellipsoid([6.8, 0, 16.6], [4.6, 4.5, 6]),
  limb([4.5, 0, 20], [7.5, 0, 20.5], 1.9, 1.8),
);

const neckShape = limb([6.6, 0, 18.6], [POLL[0] - 0.4, POLL[1] * 0.8, POLL[2] - 0.9], 4.9, 2.5);
/** Krk je z boku široký a shora úzký. */
const neck: Sdf = (x, y, z) => neckShape(x, y * 1.22, z) * 0.88;

function foreleg(s: 1 | -1, dx: number): Sdf {
  const y = 2.75 * s;
  return blend(
    0.9,
    limb([6.6, 2.5 * s, 14.5], [6.9 + dx * 0.5, y, 8], 2.7, 1.6),
    ellipsoid([7.05 + dx * 0.6, y, 7.4], [1.65, 1.55, 2.3]),
    limb([6.9 + dx * 0.6, y, 7], [7 + dx, y, 2.4], 1.4, 1.3),
    ellipsoid([6.95 + dx, y, 2.5], [1.45, 1.4, 1.3]),
  );
}

function hindleg(s: 1 | -1, dx: number): Sdf {
  const y = 2.8 * s;
  return blend(
    0.9,
    limb([-8, 2.2 * s, 16.5], [-7.4, 2.7 * s, 11.5], 3.6, 2.7),
    limb([-7.4, 2.7 * s, 11.5], [-10.3 + dx * 0.6, y, 7.4], 2.6, 1.55),
    ellipsoid([-10.4 + dx * 0.6, y, 7.3], [1.7, 1.4, 1.6]),
    limb([-10.3 + dx * 0.6, y, 7.2], [-9.7 + dx, y, 2.4], 1.45, 1.3),
    ellipsoid([-9.75 + dx, y, 2.5], [1.45, 1.4, 1.3]),
  );
}

/** Kopyto: komolý kužel, dole širší, s rovnou spodní plochou. */
function hoof(x0: number, y0: number): Sdf {
  return (x, y, z) => {
    const r = Math.hypot(x - x0 - (1.8 - z) * 0.22, y - y0);
    return Math.max((r - (1.95 - z * 0.24)) * 0.96, z - 1.9);
  };
}

const FEET: readonly (readonly [1 | -1, "f" | "h", number])[] = [
  [1, "f", 0.9],
  [-1, "f", -0.6],
  [1, "h", -0.5],
  [-1, "h", 1.1],
];
const legs = blend(0.5, ...FEET.map(([s, k, dx]) => (k === "f" ? foreleg(s, dx) : hindleg(s, dx))));
const hooves = FEET.map(([s, k, dx]) => (k === "f" ? hoof(7.2 + dx, 2.75 * s) : hoof(-9.5 + dx, 2.8 * s)));

/** Ocas leží na stehně — nikde nevisí volně, takže nepotřebuje podpěru. */
const tail = blend(
  0.6,
  limb([-11.4, 0, 20], [-13.1, -0.9, 15.5], 1.3, 1),
  limb([-13.2, -0.9, 15.5], [-11.7, -2.2, 11.2], 1, 1.35),
  limb([-11.7, -2.2, 11.2], [-11, -2.7, 8], 1.35, 0.9),
);

// ------------------------------------------------------------- hlava

const skull = inHead(
  blend(
    1.7,
    ellipsoid([1.4, 0, 0.1], [3.4, 2.8, 2.8]),
    bothSides(ellipsoid([2.9, 0.8, -2.5], [3.3, 1.8, 3.2])),
    limb([3.2, 0, 0], [9.2, 0, -0.5], 2.4, 2),
    limb([4, 0, -2.6], [9.6, 0, -1.7], 2.1, 1.5),
    ellipsoid([10.4, 0, -0.7], [2.45, 2.15, 2.1]),
    ellipsoid([10.2, 0, -2], [1.7, 1.45, 1.1]),
    bothSides(ellipsoid([4, 1.8, 1.05], [1.8, 0.95, 0.95])),
  ),
);

/** Oko: protáhlé, šikmé, zpola přikryté těžkým víčkem — Karlův ospalý pohled. */
const EYE: V3 = [4.5, 2.5, 0.55];
const EYE_TILT = 44 * DEG;
/** Místní soustava oka: x podél víčka, y ven z hlavy, z k čelu. */
const inEye = (f: Sdf): Sdf =>
  inHead((x, y, z) => {
    const dx = x - EYE[0];
    const dz = z - EYE[2];
    const c = Math.cos(EYE_TILT);
    const s = Math.sin(EYE_TILT);
    return f(dx * c + dz * s, Math.abs(y) - EYE[1], dz * c - dx * s);
  });
const socket = inEye(ellipsoid([0, 0.1, 0], [1.35, 0.85, 0.85]));
const eyeball = inEye(ellipsoid([0, -0.15, -0.1], [1.15, 0.85, 0.75]));
const lid = inEye(blend(0.3, limb([-1.3, -0.2, 0.35], [0, 0.12, 0.68], 0.42, 0.5), limb([0, 0.12, 0.68], [1.35, -0.25, 0.4], 0.5, 0.36)));
const nostrils = inHead(bothSides(limb([12.2, 1.05, 0.45], [11.5, 1.75, 0.75], 0.55, 0.42)));
/** Tlama: rýha mezi horním a dolním pyskem. */
const mouth: Sdf = inHead((x, y, z) => {
  const line = Math.abs(z + 1.75 + (x - 10) * 0.12) - 0.2;
  return Math.max(line, 8.4 - x, 1.35 - Math.hypot(Math.max(x - 10.2, 0) * 0.8, y));
});

// ------------------------------------------------------------- uši

const EAR_LEN = 10.4;
type EarPoint = { t: number; b: number; c: number };

/** Bod v soustavě ucha: t = poloha po délce (0–1), b = do šířky, c = k otvoru. */
function earLocal(x: number, y: number, z: number): EarPoint {
  const [fx, fy0, fz] = crown.toLocal(x, y, z);
  const fy = Math.abs(fy0);
  const ox = fx - 0.2;
  const oy = fy - 1.55;
  const oz = fz - 1.3;
  // osa ucha: nahoru, lehce dopředu a do stran
  const ax = 0.24;
  const ay = 0.23;
  const az = Math.sqrt(1 - ax * ax - ay * ay);
  const t = (ox * ax + oy * ay + oz * az) / EAR_LEN;
  const rx = ox - ax * t * EAR_LEN;
  const ry = oy - ay * t * EAR_LEN;
  // otvor míří dopředu a trochu ven
  const o = 28 * DEG;
  return { t, b: -rx * Math.sin(o) + ry * Math.cos(o), c: rx * Math.cos(o) + ry * Math.sin(o) };
}

/** Poloviční šířka ucha: úzký kořen, nejširší ve třetině, tupá špička. */
const earWidth = (t: number) => 1.15 + 1.05 * Math.sin(Math.PI * Math.min(1, Math.max(0, t) ** 0.8)) - 0.5 * t;

const ears: Sdf = (x, y, z) => {
  const { t, b, c } = earLocal(x, y, z);
  const tc = Math.min(1, Math.max(-0.05, t));
  const w = earWidth(tc);
  const over = (t - tc) * EAR_LEN;
  return (Math.hypot(b / w, c / (w * 0.72), over / w) - 1) * w * 0.72;
};
const earHollow: Sdf = (x, y, z) => {
  const { t, b, c } = earLocal(x, y, z);
  const tc = Math.min(0.84, Math.max(0.16, t));
  const w = earWidth(tc) * 0.62;
  const over = (t - tc) * EAR_LEN;
  return (Math.hypot(b / w, (c - earWidth(tc) * 0.78) / (w * 0.85), over / w) - 1) * w * 0.8;
};

// ------------------------------------------------------------- hříva

/** Stojaté střapce po hřebeni krku, ve dvou řadách proti sobě. Délky a
 *  náklony jsou zapsané ručně, ať je hříva rozcuchaná, ale pokaždé stejná. */
const TUFTS: readonly (readonly [len: number, lean: number, side: number])[] = [
  [1.3, -1, 0.1],
  [2, -0.95, -0.3],
  [2.4, -0.7, 0.35],
  [2.9, -0.8, -0.2],
  [2.8, -0.5, 0.3],
  [3.3, -0.65, -0.35],
  [3, -0.4, 0.2],
  [3.5, -0.5, -0.2],
  [3.1, -0.25, 0.35],
  [3.4, -0.4, -0.3],
  [2.9, -0.1, 0.15],
  [2.6, -0.2, -0.25],
];
const CREST_A: V3 = [3.6, 0, 21];
const CREST_B: V3 = [POLL[0] - 1.6, POLL[1] * 0.75, POLL[2] + 1.6];
const mane = blend(
  0.5,
  limb(CREST_A, CREST_B, 0.9, 1.5),
  limb([CREST_A[0] + 0.6, 0, CREST_A[2] + 1.5], [CREST_B[0] - 1.2, CREST_B[1], CREST_B[2] + 1.4], 0.8, 1.1),
  ...TUFTS.map(([len, lean, side], i) => {
    const t = i / (TUFTS.length - 1);
    const p: V3 = [0, 1, 2].map((k) => CREST_A[k] + (CREST_B[k] - CREST_A[k]) * t) as unknown as V3;
    const l = Math.hypot(lean, side, 1);
    return limb(p, [p[0] + (lean * len) / l, p[1] + (side * len) / l, p[2] + len / l], 1.35, 0.5);
  }),
);
/** Ofina mezi ušima padá do čela. */
const forelock = inHead(
  blend(
    0.4,
    limb([-0.9, 0, 2.2], [2.5, 0.3, 3], 1.15, 0.6),
    limb([-0.6, 0.5, 2.2], [1.9, 1.25, 2.8], 0.95, 0.55),
    limb([-0.6, -0.5, 2.2], [1.5, -1.15, 2.9], 0.95, 0.55),
  ),
);

// ------------------------------------------------------------- celek

/** Části hlavy leží v kouli kolem jejího středu; dál od ní se nepočítají. */
const HEAD_BALL = { c: head.toWorld([4.5, 0, 0]), r: 9.5 };
const CROWN_BALL = { c: crown.toWorld([1.5, 0, 6.5]), r: 9 };
const MANE_BALL = { c: [7.5, 0.4, 26.5] as V3, r: 9.5 };
/** Připojí část `f`, jen když může povrch `d` ovlivnit. */
function join(d: number, f: Sdf, k: number, ball: { c: V3; r: number }, x: number, y: number, z: number): number {
  const far = Math.hypot(x - ball.c[0], y - ball.c[1], z - ball.c[2]) - ball.r;
  if (far > 0) return Math.min(d, far + 1.5);
  return smin(d, f(x, y, z), k);
}

const headSdf: Sdf = (x, y, z) => {
  let h = skull(x, y, z);
  h = carve(h, socket(x, y, z), 0.2);
  h = Math.min(h, eyeball(x, y, z));
  h = smin(h, lid(x, y, z), 0.25);
  h = carve(h, nostrils(x, y, z), 0.3);
  return carve(h, mouth(x, y, z), 0.25);
};
const earSdf: Sdf = (x, y, z) => carve(ears(x, y, z), earHollow(x, y, z), 0.25);

/** Celý Karel; spodek kopyt se uřízne rovinou z = 0 až v `karelBody`. */
export const karelSdf: Sdf = (x, y, z) => {
  let d = smin(torso(x, y, z), neck(x, y, z), 2.6);
  if (z < 24) {
    d = smin(d, legs(x, y, z), 1.3);
    d = smin(d, tail(x, y, z), 0.6);
  }
  if (z < 4) for (const h of hooves) d = smin(d, h(x, y, z), 0.25);
  d = join(d, headSdf, 0.8, HEAD_BALL, x, y, z);
  d = join(d, mane, 0.5, MANE_BALL, x, y, z);
  d = join(d, earSdf, 0.5, CROWN_BALL, x, y, z);
  return join(d, forelock, 0.3, HEAD_BALL, x, y, z);
};

/** Kde má Karel světlou srst (záporné = uvnitř): čumák, kruhy kolem očí,
 *  břicho a vnitřek uší. Barva jde do hloubky aspoň dvou linek trysky, jinak
 *  by ji slicer u uší a nozder zahodil. */
export const karelLightSdf: Sdf = (() => {
  const snout = ellipsoid([10.6, 0, -0.8], [4, 4, 4.4]);
  const muzzle = inHead((x, y, z) => Math.max(7.9 - z * 0.3 - x, snout(x, y, z)));
  const rings = inEye(blend(0.6, ellipsoid([0.2, 0, -0.35], [1.9, 1.3, 1.15]), ellipsoid([0.9, 0, -1], [1.5, 1.3, 0.95])));
  const pupils = inEye(ellipsoid([0, 0.2, -0.1], [1.15, 1.4, 0.72]));
  const belly = ellipsoid([-0.2, 0, 8.9], [6.6, 4.4, 2.9]);
  // tmavá zátka jde z nozdry dovnitř čumáku, ne do stran — jinak se nozdry slijí
  const plug = inHead(bothSides(limb([11.5, 1, 0.25], [10.9, 1.6, 0.5], 0.75, 0.65)));
  const nose: Sdf = (x, y, z) => Math.min(nostrils(x, y, z) - 0.12, plug(x, y, z));
  const earLining: Sdf = (x, y, z) => Math.max(earHollow(x, y, z) - 0.8, ears(x, y, z) - 0.05, (0.1 - earLocal(x, y, z).t) * EAR_LEN);
  return (x, y, z) => {
    const face = Math.max(Math.min(muzzle(x, y, z), rings(x, y, z)), -pupils(x, y, z), -nose(x, y, z));
    return Math.min(face, belly(x, y, z), earLining(x, y, z));
  };
})();

/** Zahodí odštěpky po řezu a zaplní uzavřené bublinky (mají záporný objem). */
const dropCrumbs = (m: Manifold): Manifold => W().Manifold.compose(m.decompose().filter((p) => p.volume() > 0.1));

export function karelBody(edge = STATUE_EDGE_MM): Manifold {
  const m = solidFromSdf(karelSdf, { min: [...BOUNDS.min], max: [...BOUNDS.max] }, edge);
  return dropCrumbs(m.trimByPlane([0, 0, 1], 0).simplify(0.02));
}

// ------------------------------------------------------------- podstavec

/** Posun dopředu, po kterém jsou kopyta od středu podstavce stejně daleko. */
const CENTER_X = 0.8;
/** Hrouda pod kopyty (varianta s čepem): uvnitř kroužku podstavce, uprostřed
 *  zúžená (`waist`), aby nesedla na vystouplou značku hráče. */
const GROUND = { r: BASE.d / 2 - BASE.ringW - 0.15, d: 9.8, h: 2, waist: 2 * (MOTIF.y - MOTIF.digit / 2) - 0.2, waistW: 13.6 } as const;

const SINK = 0.05;

/** Značka hráče na horní ploše podstavce; `sink` ji zapustí pod povrch. */
function playerMark(sink = 0): Manifold {
  const { shape, numeral } = ANIMAL_DEFS.karel.marker;
  return markerMotif(shape, numeral, true).extrude(BASE.emboss + sink).translate([0, 0, BASE.h - sink]);
}

/** Díly mají společný počátek a přesně na sebe sedí: dohromady dají celou
 *  sošku, zvlášť slouží pro vícebarevný tisk. */
export type StatueParts = { dark: Manifold; light: Manifold; base: Manifold; marker: Manifold };

/** Soška v jednom kuse s podstavcem Ø 26 mm a značkou hráče. */
export function karelStatue(body: Manifold, edge = STATUE_EDGE_MM): StatueParts {
  const base = baseDisc();
  const onBase = body.translate([CENTER_X, 0, BASE.h]);
  const region = solidFromSdf(karelLightSdf, { min: [...BOUNDS.min], max: [...BOUNDS.max] }, edge);
  const [light, dark] = onBase.split(region.translate([CENTER_X, 0, BASE.h]));
  const marker = playerMark().subtract(onBase);
  return { dark: dropCrumbs(dark), light: dropCrumbs(light), base, marker };
}

/** Celá soška jako jedno těleso. Kopyta i značka jsou o chlup zapuštěné do
 *  podstavce, aby se díly spojily objemem, ne jen dotykem ploch. */
export function karelStatueSolid(body: Manifold): Manifold {
  return W().Manifold.union([body.translate([CENTER_X, 0, BASE.h - SINK]), baseDisc(), playerMark(SINK)]);
}

/** Soška na zemní liště s čepem do stávajících podstavců `<id>-base.stl`. */
export function karelStatueWithTab(body: Manifold): Manifold {
  const { CrossSection, Manifold } = W();
  const disc = CrossSection.circle(GROUND.r, 96).intersect(CrossSection.square([BASE.d, GROUND.d], true));
  const bites = CrossSection.square([GROUND.waistW, BASE.d], true).subtract(CrossSection.square([BASE.d, GROUND.waist], true));
  const bar = disc.subtract(bites).extrude(GROUND.h);
  const tip = Manifold.cube([TAB.w - 2 * TAB.chamfer, FIGURE_DEPTH_MM - 2 * TAB.chamfer, TAB.h], true).translate([0, 0, -TAB.h / 2]);
  const tab = Manifold.cube([TAB.w, FIGURE_DEPTH_MM, TAB.h - TAB.chamfer + 0.2], true).translate([0, 0, -(TAB.h - TAB.chamfer - 0.2) / 2]);
  return Manifold.union([bar, tab.add(tip).hull(), body.translate([CENTER_X, 0, GROUND.h - SINK])]).translate([0, 0, TAB.h]);
}

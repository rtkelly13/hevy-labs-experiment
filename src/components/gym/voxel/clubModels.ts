import type { ExteriorPropKind } from './exteriorModels';
import type { LifterAppearance } from '@/lib/gym/motives';
import type { GymStation } from '@/lib/gym/schema';
import { hairMaterialFor, outfitMaterialFor, skinMaterialFor, VARIANT_SWAPS } from './gymModels';
import { ARCHITECTURAL_RAMPS as ramps, CLUB_INK, type GymMaterialId as Paint } from './materials';

type Point = [number, number, number];
export type ClubActor = {
  look: LifterAppearance;
  motion: 'train' | 'walk' | 'curl';
  phase: number;
};

// Orthographic, camera-relative paths. The same local coordinates work in the
// live canvas and in the still previews, including at intermediate orbit angles.
//
// The `club` direction renders a mature architectural cutaway: flat-shaded
// facets, thin dark ink contours and slender 1:100 entourage figures instead of
// airbrushed radial-gradient spheres and round-capped noodle limbs.
export class ClubModel {
  private readonly sin: number;
  private readonly cos: number;
  private readonly lift: number;
  private readonly ink: string;
  constructor(
    private c: CanvasRenderingContext2D,
    yaw: number,
    private squash: number,
  ) {
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);
    this.lift = Math.sqrt(1 - squash * squash);
    c.lineCap = 'butt';
    c.lineJoin = 'miter';
    this.ink = CLUB_INK;
  }

  private screen([x, y, z]: Point): [number, number] {
    return [x * this.cos - y * this.sin, (x * this.sin + y * this.cos) * this.squash - z * this.lift];
  }

  private discPoly(x: number, y: number, r: number, h: number, n: number) {
    const c = this.c;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * h;
      if (i) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.closePath();
  }

  // Flat-shaded faceted disc: a single mid-tone fill, one flat highlight facet
  // and a fine ink contour. No radial gradients.
  private oval(at: Point, r: number, h: number, mat: Paint) {
    const [x, y] = this.screen(at),
      c = this.c,
      p = ramps[mat];
    const steps = Math.max(8, Math.round(Math.max(r, h) * 1.6));
    this.discPoly(x, y, r, h, steps);
    c.fillStyle = p[1];
    c.fill();
    if (Math.min(r, h) >= 0.7) {
      c.beginPath();
      c.ellipse(x - r * 0.22, y - h * 0.3, r * 0.45, h * 0.4, 0, 0, Math.PI * 2);
      c.fillStyle = p[2];
      c.fill();
      this.discPoly(x, y, r, h, steps);
      c.lineWidth = 0.7;
      c.strokeStyle = this.ink;
      c.stroke();
    }
  }

  // Flat beam between two points: a crisp parallelogram fill, a hairline lit
  // edge, and fine dark ink contours. Thin members read as crisp steel lines.
  private tube(a: Point, b: Point, width: number, mat: Paint) {
    const c = this.c,
      [x, y] = this.screen(a),
      [u, v] = this.screen(b),
      p = ramps[mat];
    const length = Math.hypot(u - x, v - y);
    if (length < 0.1) {
      this.oval(a, width / 2, width / 2, mat);
      return;
    }
    const nx = -(v - y) / length,
      ny = (u - x) / length,
      w2 = width / 2;
    const q: [number, number][] = [
      [x + nx * w2, y + ny * w2],
      [u + nx * w2, v + ny * w2],
      [u - nx * w2, v - ny * w2],
      [x - nx * w2, y - ny * w2],
    ];
    c.beginPath();
    c.moveTo(q[0][0], q[0][1]);
    c.lineTo(q[1][0], q[1][1]);
    c.lineTo(q[2][0], q[2][1]);
    c.lineTo(q[3][0], q[3][1]);
    c.closePath();
    c.fillStyle = p[1];
    c.fill();
    if (width >= 1.4) {
      const top = q[0][1] + q[1][1] < q[2][1] + q[3][1] ? [q[0], q[1]] : [q[2], q[3]];
      c.beginPath();
      c.moveTo(top[0][0], top[0][1]);
      c.lineTo(top[1][0], top[1][1]);
      c.lineWidth = 0.6;
      c.strokeStyle = p[3];
      c.stroke();
    }
    if (width >= 0.7) {
      c.strokeStyle = this.ink;
      if (width >= 4) {
        c.lineWidth = 0.8;
        c.beginPath();
        c.moveTo(q[0][0], q[0][1]);
        c.lineTo(q[1][0], q[1][1]);
        c.lineTo(q[2][0], q[2][1]);
        c.lineTo(q[3][0], q[3][1]);
        c.closePath();
        c.stroke();
      } else {
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(q[0][0], q[0][1]);
        c.lineTo(q[1][0], q[1][1]);
        c.moveTo(q[3][0], q[3][1]);
        c.lineTo(q[2][0], q[2][1]);
        c.stroke();
      }
    }
  }

  private panel(at: Point, w: number, d: number, h: number, mat: Paint, r = 0.65) {
    const [x, y, z] = at,
      c = this.c,
      p = ramps[mat];
    const right = Math.sign(this.sin) || 1,
      front = Math.sign(this.cos) || 1;
    const point = (i: number, j: number, k: number) =>
      this.screen([x + (i * right * w) / 2, y + (j * front * d) / 2, z + k * h]);
    const lw = Math.min(1, Math.max(0.6, r * 0.45));
    const face = (points: [number, number][], shade: string) => {
      c.beginPath();
      c.moveTo(...points[0]);
      for (const pt of points.slice(1)) c.lineTo(...pt);
      c.closePath();
      c.fillStyle = shade;
      c.fill();
      c.lineWidth = lw;
      c.strokeStyle = this.ink;
      c.stroke();
    };
    face([point(-1, 1, 0), point(1, 1, 0), point(1, 1, 1), point(-1, 1, 1)], p[2]);
    face([point(1, 1, 0), point(1, -1, 0), point(1, -1, 1), point(1, 1, 1)], p[1]);
    face([point(-1, 1, 1), point(1, 1, 1), point(1, -1, 1), point(-1, -1, 1)], p[3]);
  }

  private wheel(at: Point, r: number, paint: Paint, axis: 'x' | 'y' = 'x') {
    const [x, y] = this.screen(at),
      c = this.c;
    const cos = axis === 'x' ? this.cos : -this.sin,
      sin = axis === 'x' ? this.sin : this.cos;
    const p = ramps[paint];
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(sin * this.squash, cos));
    c.scale(Math.max(0.37, Math.abs(sin * this.lift)), 1);
    c.fillStyle = p[1];
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = ramps[10][2];
    c.beginPath();
    c.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = this.ink;
    c.beginPath();
    c.arc(0, 0, r * 0.14, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 0.7;
    c.strokeStyle = this.ink;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  private bar(y: number, z: number, r: number, paint: Paint) {
    const near = this.sin >= 0 ? 1 : -1;
    this.wheel([-near * 7.3, y, z], r, paint);
    this.tube([-8.2, y, z], [8.2, y, z], 1.15, 10);
    for (const x of [-4, 3]) this.tube([x, y, z], [x + 1, y, z], 1.23, 9);
    this.wheel([near * 7.3, y, z], r, paint);
  }

  actor({ look, motion, phase }: ClubActor) {
    const skin = skinMaterialFor(look.skin),
      hair = hairMaterialFor(look.hair),
      shirt = outfitMaterialFor(look.outfit);
    const walk = motion === 'walk',
      curl = motion === 'curl',
      press = motion === 'train';
    const stride = walk ? Math.sin(phase) * 2.1 : 0;
    const bob = walk ? Math.abs(Math.cos(phase)) * 0.4 : Math.cos(phase) * 0.16;
    const nearer = this.sin >= 0 ? 1 : -1;

    // Slender architectural-scale entourage figure: natural ~1:7 head-to-body
    // ratio, faceless crisp silhouette on thin limbs.
    const hipZ = 8 + bob;
    const shoulderZ = 12.4 + bob;
    const headZ = 15.1 + bob;
    const headR = 1.12;

    const leg = (side: number) => {
      const x = 0.66 * side;
      const y = walk ? stride * side : 0;
      this.tube([x, 0, hipZ], [x, y, 1.5], 1.05, 28);
      this.tube([x, y, 1.5], [x, y + (y >= 0 ? 0.9 : 0.5), 0.4], 1.05, 29);
    };
    const arm = (side: number) => {
      const x = 1.42 * side;
      let elbow: Point;
      let hand: Point;
      if (press) {
        elbow = [x * 1.22, 0, 10.9 + bob];
        hand = [x * 1.05, 0, 13.6 + bob];
      } else if (curl) {
        elbow = [x * 1.12, 0, 11.8 + bob];
        hand = [x * 0.85, 0, 13.4 + bob];
      } else {
        const swing = walk ? stride * side * 0.4 : 0;
        elbow = [x * 1.12, swing, 10.9 + bob];
        hand = [x * 1.25, swing, 9.3 + bob];
      }
      this.tube([x * 1.04, 0, shoulderZ], elbow, 0.8, skin);
      this.tube(elbow, hand, 0.68, skin);
      this.oval(hand, 0.52, 0.6, skin);
      if (curl) {
        const [hx, hy, hz] = hand;
        this.tube([hx - 1.05, hy, hz], [hx + 1.05, hy, hz], 0.5, 10);
        this.oval([hx - 1.2, hy, hz], 0.78, 0.78, 13);
        this.oval([hx + 1.2, hy, hz], 0.78, 0.78, 13);
      }
    };

    arm(-nearer);
    leg(-nearer);

    // Torso (flat-shaded block) + pelvis + neck + head silhouette.
    this.panel([0, 0, hipZ + 1.2], 2.15, 1.25, shoulderZ - hipZ - 1.6, shirt);
    this.oval([0, 0, hipZ + 0.5], 1.85, 1.05, 28);
    this.tube([0, 0, shoulderZ + 0.3], [0, 0, shoulderZ + 1.3], 0.7, skin);
    this.oval([0, 0, headZ], headR * 1.32, headR * 1.48, skin);

    // Hair as a flat cap over the crown (kept crisp, no floating accessory).
    if (look.hair === 'buzz') {
      this.oval([0, -0.12, headZ + headR * 0.95], headR * 1.38, headR * 0.5, hair);
    } else {
      this.oval([0, -0.16, headZ + headR * 1.02], headR * 1.42, headR * 0.92, hair);
    }

    leg(nearer);
    arm(nearer);
  }

  private tree(small: boolean, seed: number) {
    if (small) {
      this.panel([0, 0, 0], 12, 7, 2.6, 41);
      this.oval([-2.6, 0, 4.2], 3.6, 3.1, 43);
      this.oval([2.7, 0, 4.6], 3.8, 3.3, 22);
      this.oval([0, 0, 6.3], 3.3, 2.9, 42);
      return;
    }
    this.panel([0, 0, 0], 11, 11, 0.9, 9);
    this.panel([0, 0, 0.9], 6, 6, 0.5, 8);
    this.tube([0, 0, 1.4], [0, 0, 17], 1.15, 8);
    this.tube([0, 0, 9], [4, 1, 13], 0.7, 8);
    this.tube([0, 0, 10], [-3.5, -1, 14], 0.7, 8);
    if (seed % 3 === 1) {
      // Layered conical canopy ascending to a point.
      this.oval([0, 0, 16], 6.5, 4.2, 43);
      this.oval([0, 0, 20], 5.4, 3.9, 22);
      this.oval([0, 0, 23.6], 4.0, 3.2, 42);
    } else {
      // Broad tiered flat canopy.
      this.oval([0, 0, 15], 8.2, 4.4, 43);
      this.oval([-2.2, 0, 18.5], 6.4, 4.0, 22);
      this.oval([2.4, 0, 19], 6.0, 3.8, 42);
      this.oval([0, 0, 22], 5.0, 3.4, seed % 3 === 0 ? 22 : 42);
    }
  }

  private car(mat: Paint, suv: boolean) {
    this.panel([0, 0, 3], 30, 13, 2.4, 9, 2);
    this.panel([0, 0, 5], 30, 13, 3, mat, 3.8);
    this.panel([-1, 0, 8.5], suv ? 21 : 17, 11, 4, 44, 3.6);
    this.panel([-2, 0, 13], suv ? 18 : 14, 10, 1.2, mat, 2.6);
    const side = this.cos >= 0 ? 1 : -1;
    this.tube([-1, side * 7, 9], [-1, side * 6.6, 13], 1.25, 9);
    for (const x of [-8, 2]) this.tube([x, side * 8, 7], [x + 2.2, side * 8, 7], 0.84, 10);
    for (const x of [-10, 10]) this.wheel([x, side * 7.8, 3.8], 3.95, 9, 'y');
    const end = this.sin >= 0 ? 1 : -1;
    for (const y of [-4.6, 4.6]) this.oval([end * 16.7, y, 6.6], 1.9, 1.18, end === 1 ? 46 : 13);
    this.tube([end * 16.7, -3, 4], [end * 16.7, 3, 4], 1.4, 10);
  }

  exterior(kind: ExteriorPropKind, seed: number) {
    const front = this.cos >= 0 ? 1 : -1;
    switch (kind) {
      case 'topiary':
      case 'street_tree':
      case 'hedge_bush':
        this.tree(kind === 'hedge_bush', seed);
        break;
      case 'car_red':
        this.car(45, false);
        break;
      case 'car_blue':
        this.car(14, false);
        break;
      case 'car_cream':
        this.car(41, false);
        break;
      case 'suv_slate':
        this.car(5, true);
        break;
      case 'street_lamp':
        this.tube([0, 0, 1], [0, 0, 5], 4, 9);
        this.tube([0, 0, 3], [0, 0, 25], 1.85, 9);
        this.tube([0, 0, 25], [4, 0, 26], 1.95, 9);
        this.oval([5, 0, 25], 3, 1.9, 46);
        this.oval([5, 0, 26.5], 3.7, 1.45, 9);
        break;
      case 'entrance':
        this.panel([0, -3, 0], 29, 2, 24, 44, 1.4);
        for (const x of [-14, 0, 14]) this.tube([x, -1.65, 0], [x, -1.65, 23], 1.6, 41);
        for (const s of [-1, 1]) {
          this.tube([s * 2, -1, 8], [s * 2, -1, 14], 1, 30);
          this.tube([s * 12, -1, 9], [s * 6, -1, 18], 1.4, 23);
        }
        this.panel([0, 0.5, 22], 31, 10, 1.2, 41, 1.8);
        for (let i = 0; i < 9; i++) {
          const x = i * 3.7 - 14.8;
          this.tube([x, -4, 25], [x, 5, 22], 4, i % 2 ? 41 : 45);
        }
        break;
      case 'bench':
        for (const x of [-9, 9]) {
          this.tube([x, -2, 1], [x, -2, 11], 1.7, 9);
          this.tube([x, 2, 1], [x, 2, 5], 1.7, 9);
        }
        this.panel([0, 0, 5], 25, 7, 1, 4);
        for (const z of [8, 11]) this.panel([0, -2, z], 25, 1.2, 1.8, 4);
        break;
      case 'bin':
        this.tube([0, 0, 3.4], [0, 0, 8.3], 7.8, 43);
        this.oval([0, 0, 10], 4.25, 2.6, 10);
        this.oval([0, 0, 10.65], 3.1, 1.88, 9);
        break;
      case 'bollard':
        this.tube([0, 0, 1], [0, 0, 8], 3.3, 9);
        this.oval([0, 0, 8], 1.75, 1.95, 46);
        break;
      case 'gym_sign':
        this.panel([0, 0, 0], 11, 6, 2.2, 41);
        this.tube([0, 0, 2], [0, 0, 16], 3.5, 43);
        this.panel([0, 0, 9], 13, 2, 11, 43, 2.8);
        this.tube([-5, front * 2, 15], [5, front * 2, 15], 1.3, 46);
        for (const x of [-4, 4]) this.tube([x, front * 2, 12], [x, front * 2, 18], 2.4, 46);
        break;
      case 'bike_rack':
        for (const x of [-5, 0, 5]) {
          for (const y of [-3, 3]) this.tube([x, y, 0], [x, y, 5], 0.95, 10);
          this.tube([x, -3, 5], [x, 3, 5], 0.95, 10);
        }
        for (const y of [-5, 5]) {
          this.wheel([2, y, 3], 3, 9);
          this.tube([2, y, 3], [2, 0, 7], 0.9, 45);
        }
        break;
      case 'strongman_tire':
        this.oval([0, 0, 3], 7, 5.4, 9);
        this.oval([0, 0, 5], 3.5, 2, 1);
        break;
      case 'fence':
        for (const z of [3, 9]) this.tube([-16, 0, z], [16, 0, z], 2.3, 8);
        for (let x = -14; x < 16; x += 4) this.tube([x, 0, 1], [x, 0, 11], 3.6, 4);
        break;
      case 'container':
        this.panel([0, 0, 1], 33, 15, 16, 45, 1.3);
        for (let x = -15; x < 16; x += 3) this.tube([x, front * 7.8, 2], [x, front * 7.8, 16], 1.25, 45);
        break;
      case 'vending_machine':
        this.panel([0, 0, 0], 11, 8, 19, 45, 1.25);
        if (front > 0) {
          this.panel([0, 4.5, 6], 9, 0.6, 11, 44);
          for (const z of [8, 12, 15])
            for (const x of [-3, 0, 3]) this.tube([x, 5, z], [x, 5, z + 1], 1.7, x === 0 ? 18 : 46);
        }
    }
  }

  station({ kind, variant = 'standard' }: GymStation) {
    const { iron, leather, accent } = VARIANT_SWAPS[variant];
    const sides = this.sin >= 0 ? [-1, 1] : [1, -1];
    const pad = (y: number, z: number, length: number) =>
      this.panel([0, y, z], 6, length, 1.8, leather, 1.6);
    const rail = (x: number, y: number, height: number) =>
      this.tube([x, y, 1], [x, y, height], 1.8, iron);
    const feet = (x: number) => this.tube([x, -6, 0.95], [x, 6, 0.95], 1.95, 9);
    switch (kind) {
      case 'power_rack':
      case 'smith_machine':
      case 'pullup_rig':
        for (const s of sides) {
          const x = s * 5.4;
          feet(x);
          rail(x, -3.9, 21);
          if (kind !== 'pullup_rig') {
            rail(x, 4.5, 21);
            this.tube([x, -4, 21], [x, 4.5, 21], 1.95, iron);
            this.tube([x, -4, 7], [x, 4.5, 7], 1.15, 10);
            this.wheel([x * 1.28, -4, 5], 3, 14);
            for (let j = 9; j <= 18; j += 3) this.oval([x, 5.25, j], 0.45, 0.45, 9);
          }
        }
        this.tube([-5.4, -4, 21], [5.4, -4, 21], 2.2, iron);
        if (kind === 'pullup_rig') {
          for (const s of sides) {
            this.tube([s * 2.8, -4, 21], [s * 2.8, -4, 14], 0.7, 9);
            const c = this.c;
            c.lineWidth = 0.85;
            c.strokeStyle = ramps[4][2];
            c.beginPath();
            c.ellipse(...this.screen([s * 2.8, -4, 12.5]), 1.55, 1.96, 0, 0, Math.PI * 2);
            c.stroke();
          }
        } else {
          this.tube([-5.4, 4.5, 21], [5.4, 4.5, 21], 1.9, accent);
          this.bar(4.5, 13, 3.25, kind === 'smith_machine' ? 16 : 13);
        }
        break;
      case 'bench_press':
      case 'incline_bench':
      case 'preacher_curl':
        for (const y of [-5, 5]) {
          this.tube([-3, y, 0.8], [3, y, 0.8], 1.6, 9);
          rail(0, y, 4.5);
        }
        if (kind === 'bench_press') {
          for (const s of sides) rail(s * 5, -4, 12);
          pad(0, 4.6, 13);
          this.bar(-4, 11.5, 3, 14);
        } else {
          pad(4, 4.5, 5);
          for (const s of sides) this.tube([s * 1.6, 1, 5], [s * 1.6, -5, 11], 3.55, leather);
          if (kind === 'preacher_curl') this.bar(-6, 7, 2, 13);
        }
        break;
      case 'cable_tower':
      case 'cable_crossover':
      case 'lat_pulldown':
        for (const x of kind === 'cable_tower' || kind === 'cable_crossover' ? sides.map((s) => s * 5.5) : [0]) {
          feet(x);
          for (const dx of [-1.8, 1.8]) rail(x + dx, -3, 21);
          for (let z = 2; z < 13; z += 1.6) this.panel([x, -3, z], 4.8, 4.6, 0.85, 9);
          this.panel([x, -3, 20], 5.5, 5, 1.5, accent, 1.35);
          this.tube([x, -3, 20], [x, 4, 20], 1.45, iron);
          this.wheel([x, 4, 19.5], 1.9, 9);
          this.tube([x, 4, 19], [x, 4, 12], 0.63, 9);
          this.tube([x - 1, 4, 12], [x + 1, 4, 12], 1.3, 10);
        }
        if (kind === 'lat_pulldown') {
          this.tube([-6, 4, 14], [6, 4, 14], 1.15, 9);
          rail(0, 5, 5);
          pad(5, 4.8, 4);
        } else {
          this.tube([-5.5, -3, 21], [5.5, -3, 21], 1.8, iron);
          if (kind === 'cable_crossover') {
            this.tube([-5.5, 2, 21], [5.5, 2, 21], 1.4, 10);
          }
        }
        break;
      case 'treadmill':
        this.panel([0, 0, 1], 11, 15, 1.5, 9, 1.4);
        this.panel([0, 0, 2.5], 9, 14, 0.4, 12);
        for (const s of sides) {
          this.tube([s * 5, 6, 2], [s * 5, -6, 2], 1.15, 10);
          this.tube([s * 5, -3, 2], [s * 5, -6, 14], 1.55, iron);
          this.tube([s * 5, -5, 10], [s * 5, 2, 10], 1.35, 9);
        }
        this.panel([0, -5, 13], 11, 3, 2, 9, 1.65);
        this.panel([0, -5, 15], 6, 2, 0.4, 18);
        break;
      case 'rowing_machine':
        feet(0);
        this.tube([0, -5, 3], [0, 7, 3], 1.65, 10);
        pad(3, 3, 3);
        this.wheel([0, -5, 5], 3.5, 9);
        rail(0, -5, 11);
        this.panel([0, -4, 10], 4, 1, 2.5, 18);
        break;
      case 'leg_press':
        for (const s of sides) {
          feet(s * 5);
          this.tube([s * 5, 5, 2], [s * 5, -5, 13], 1.8, 10);
        }
        pad(4, 3, 5);
        this.panel([0, 6, 4], 6, 2, 5, leather, 1.4);
        this.panel([0, -4, 9], 9, 2.6, 5, 9);
        this.bar(-4, 11, 3.7, 16);
        break;
      case 'deadlift_platform':
        this.panel([0, 0, 0.2], 15, 14, 1, 9);
        this.panel([0, 0, 1.2], 9, 13, 0.5, 4);
        this.bar(0, 5, 3.6, 13);
        break;
      case 'kettlebell_zone':
        for (const [x, y, m] of [
          [-4, -3, 17],
          [4, -3, 15],
          [0, 4, 16],
        ] as const) {
          const c = this.c;
          c.lineWidth = 1.1;
          c.strokeStyle = ramps[9][1];
          c.beginPath();
          c.ellipse(...this.screen([x, y, 5.6]), 1.96, 2.52, 0, 0, Math.PI * 2);
          c.stroke();
          this.oval([x, y, 2.7], 2.8, 2.55, m);
        }
        break;
      case 'dumbbell_rack':
        for (const s of sides) rail(s * 6, -2, 9);
        for (const z of [3, 8]) {
          const y = z === 3 ? 2 : -2;
          this.panel([0, y, z], 14, 5, 1, iron);
          for (let x = -5; x <= 5; x += 3.3) {
            this.tube([x, y - 2, z + 2], [x, y + 2, z + 2], 1, 10);
            for (const s of sides) this.oval([x, y + s * 2, z + 2], 1.42, 1.51, 9);
          }
        }
        break;
      case 'ab_mat':
        this.panel([0, 0, 0.4], 11, 15, 0.65, 6, 1);
        this.tube([-4, -5, 2.6], [4, -5, 2.6], 3.3, 19);
        this.oval([0, 1, 2], 2.4, 2.1, 13);
        break;
      case 'water_cooler':
        this.panel([0, 0, 1], 6, 6, 10, 19, 1.6);
        this.oval([0, 0, 14], 3.1, 4.6, 20);
        this.panel([0, 3.6, 6], 4, 0.6, 2, 9);
        break;
      case 'potted_plant':
        this.panel([0, 0, 1], 6, 6, 5, 41, 2);
        for (const i of [-1, 1, 0]) this.oval([i * 3, 0, i ? 9 : 13], 2.65, 5.6, i ? 43 : 22);
        break;
      case 'locker_bank':
        this.panel([0, 0, 0], 14, 7, 20, iron, 1.35);
        if (this.cos > 0) {
          for (const x of [-4.65, 0, 4.65]) {
            this.panel([x, 4, 1], 4, 0.55, 18, leather);
            for (const z of [15, 17]) this.tube([x - 1.3, 4.5, z], [x + 1.3, 4.5, z], 0.6, 9);
            this.oval([x + 1, 4.55, 10], 0.6, 0.88, 30);
          }
        }
        break;
      case 'mirror_wall': {
        const face = this.cos > 0 ? 1 : -1;
        this.panel([0, 0, 0], 14, 1.6, 21, iron);
        this.panel([0, face * 1, 1], 12, 0.4, 19, 23);
        for (const x of [-4, -1])
          this.tube([x, face * 1.4, 5], [x + 6, face * 1.4, 17], x === -4 ? 1.6 : 0.65, 19);
        break;
      }
      case 'arcade_speaker':
        this.panel([0, 0, 0], 9, 7, 17, 9, 1.5);
        if (this.cos > 0) {
          this.wheel([0, 4, 5], 3.6, 12, 'y');
          this.wheel([0, 4, 12], 2.55, 12, 'y');
          this.tube([-3, 4, 15], [3, 4, 15], 0.8, 18);
        }
        break;
      case 'front_desk':
      case 'smoothie_bar':
      case 'espresso_bar':
        this.panel([0, 0, 1], 13, 9, 8, kind === 'espresso_bar' ? 8 : 41, 1.5);
        this.panel([0, 0, 9], 15, 11, 1, kind === 'espresso_bar' ? 41 : 4, 1.35);
        if (kind === 'front_desk') {
          this.panel([0, 0, 10], 2, 2, 3, 9);
          this.panel([0, 0, 12], 7, 1, 4.2, 44);
        } else if (kind === 'espresso_bar') {
          this.panel([-2, -1, 10], 7, 5, 5, 10, 1.4);
          this.tube([-4, 2, 12], [0, 2, 12], 1.2, 30);
          this.oval([4, -1, 13], 1.8, 2.6, 9);
          this.oval([4, 2, 11], 1, 1.1, 19);
        } else {
          this.panel([0, -4, 11], 13, 0.8, 6.7, 43);
          this.tube([-4, -3, 15], [4, -3, 15], 1.2, 46);
          for (const x of [-3, 3]) {
            this.panel([x, 1, 11], 3, 3, 1.5, 10);
            this.tube([x, 1, 13], [x, 1, 15], 2.8, x > 0 ? 16 : 40);
          }
        }
        break;
      case 'bike_erg':
        feet(0);
        this.wheel([0, -4, 6], 4, 9);
        this.tube([0, -4, 4], [0, 5, 5], 1.8, iron);
        this.tube([0, 5, 5], [0, 5, 10], 1.4, 10);
        pad(5, 10, 3.5);
        this.tube([0, -4, 7], [0, -4, 13], 1.4, 10);
        this.tube([-4, -4, 13], [4, -4, 13], 1.3, 9);
        this.panel([0, -3.5, 13.5], 3.5, 1, 2, 18);
        break;
      case 'ski_erg':
        this.panel([0, 2, 0.5], 11, 12, 1, 4, 1.2);
        this.panel([0, -4, 1], 7, 4, 20, iron, 1.3);
        this.wheel([0, -3, 17], 3.2, 9);
        for (const s of sides) {
          this.tube([s * 2.5, -1, 20], [s * 2.5, -1, 10], 0.65, 9);
          this.oval([s * 2.5, -1, 9.5], 0.9, 1.2, 10);
        }
        this.panel([0, -1.5, 13], 4, 0.8, 2.2, 18);
        break;
      case 'lap_pool':
        this.panel([0, 0, 0.4], 15, 15, 0.8, 47, 0.8);
        this.tube([-6, 0, 1.6], [6, 0, 1.6], 1.2, 19);
        this.panel([0, 6, 1.2], 4, 3, 3, 41, 1.1);
        for (const x of [4, 6]) this.tube([x, 5, 1], [x, 5, 8], 0.9, 10);
        this.tube([4, 5, 8], [6, 5, 8], 0.9, 10);
        break;
      case 'sauna_bench':
        this.panel([0, 2, 1], 14, 6, 3.5, 49, 1.2);
        this.panel([0, -3, 1], 14, 6, 7.2, 49, 1.2);
        this.panel([5, 4, 1], 3.5, 3.5, 5, 9, 1.1);
        this.oval([5, 4, 6.5], 1.5, 1.2, 13);
        break;
      case 'shower_stall':
        this.panel([0, 0, 0.4], 14, 14, 0.8, 50, 0.9);
        this.panel([0, -6, 1], 14, 1.5, 19, 50, 1);
        this.panel([-6, 0, 1], 1.5, 14, 19, 50, 1);
        this.panel([6, 0, 1], 1.2, 12, 18, 23, 0.8);
        this.tube([0, -4.5, 10], [0, -4.5, 18], 1, 10);
        this.oval([0, -2, 18], 2.2, 1.1, 10);
        break;
      case 'changing_bench':
        for (const s of sides) {
          this.tube([s * 5, -2, 0.5], [s * 5, -2, 5.5], 1.4, iron);
          this.tube([s * 5, 2, 0.5], [s * 5, 2, 5.5], 1.4, iron);
        }
        this.panel([0, 0, 5.5], 14, 6.5, 1.2, 4, 1.1);
        this.panel([4, 0, 7], 3.5, 4, 1.4, 41, 1.1);
        break;
      case 'turnstile_gate':
        for (const s of sides) {
          this.panel([s * 5.5, 0, 0.5], 3, 7, 9.5, 10, 1.2);
          this.oval([s * 5.5, 0, 10.6], 1.1, 0.8, 18);
        }
        this.panel([0, 0, 4], 7, 0.9, 5, 23, 0.8);
        break;
    }
  }
}

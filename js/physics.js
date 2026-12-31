// Circle solver: substepped sequential impulses with warm starting, plus a
// separate position pass. Overlap is corrected without adding velocity, so
// piles stay calm and a freshly merged atom can never launch its neighbours.
import { W, H } from './data.js';

const SUB = 4, ITER = 6, MARGIN = 0.5, SLOP = 0.15;
const WALL = { im: 0, ii: 0, vx: 0, vy: 0, w: 0, r: 0, x: 0, y: 0, id: 0, wall: true };
let nextId = 10;

export function makeBody(tier, x, y, r) {
  const b = { id: nextId++, tier, wild: false, dead: false, x, y, r, tr: r, vx: 0, vy: 0, a: 0, w: 0, im: 1, ii: 1, age: 0, over: 0, sq: 0, sqv: 0, sqa: 0 };
  setMass(b);
  return b;
}
function setMass(b) {
  const m = Math.pow(b.r / 20, 1.3);
  b.im = 1 / m; b.ii = 2 / (m * b.r * b.r);
}

export class World {
  constructor() { this.clear(); this.g = 1500; this.e = 0.14; this.mu = 0.22; }
  clear() { this.bodies = []; this.contacts = new Map(); this.stamp = 0; }

  // force(h): applies extra accelerations. onHit(a,b,speed,x,y): new impacts.
  // onTouch(a,b): called in every substep for each touching pair of atoms, so a
  // pair that hits and bounces apart within one step is still reported.
  step(dt, force, onHit, onTouch) {
    const h = dt / SUB, bs = this.bodies;
    for (const b of bs) {
      b.age += dt;
      if (b.r !== b.tr) {                       // grow / shrink smoothly
        const d = b.tr - b.r, m = 260 * dt;
        b.r = Math.abs(d) <= m ? b.tr : b.r + Math.sign(d) * m;
        setMass(b);
      }
    }
    for (let s = 0; s < SUB; s++) this.sub(h, force, onHit, onTouch);
  }

  touch(key, a, b, nx, ny, gap, onHit) {
    let c = this.contacts.get(key);
    if (!c) {
      const ap = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      c = { a, b, nx, ny, pn: 0, pt: 0, rest: ap > 90 ? ap * this.e : 0, stamp: 0 };
      this.contacts.set(key, c);
      if (ap > 90) onHit(a, b, ap, a.x + nx * a.r, a.y + ny * a.r);
    } else c.rest = 0;
    c.nx = nx; c.ny = ny; c.gap = gap; c.stamp = this.stamp;
  }

  sub(h, force, onHit, onTouch) {
    const bs = this.bodies, n = bs.length;
    this.stamp++;
    const ld = Math.exp(-0.15 * h), ad = Math.exp(-2.2 * h);
    for (const b of bs) { b.vy += this.g * h; b.vx *= ld; b.vy *= ld; b.w *= ad; }
    force(h);

    for (let i = 0; i < n; i++) {
      const a = bs[i];
      if (a.y + a.r > H - MARGIN) this.touch(a.id * 1e6 + 1, a, WALL, 0, 1, H - a.y - a.r, onHit);
      if (a.x - a.r < MARGIN) this.touch(a.id * 1e6 + 2, a, WALL, -1, 0, a.x - a.r, onHit);
      if (a.x + a.r > W - MARGIN) this.touch(a.id * 1e6 + 3, a, WALL, 1, 0, W - a.x - a.r, onHit);
      for (let j = i + 1; j < n; j++) {
        const b = bs[j], dx = b.x - a.x, dy = b.y - a.y, R = a.r + b.r + MARGIN;
        const d2 = dx * dx + dy * dy;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2);
        onTouch(a, b);
        if (d > 1e-4) this.touch(a.id * 1e6 + b.id, a, b, dx / d, dy / d, d - a.r - b.r, onHit);
        else this.touch(a.id * 1e6 + b.id, a, b, 0, 1, -a.r - b.r, onHit);
      }
    }
    const cs = [];
    for (const [k, c] of this.contacts) {
      if (c.stamp !== this.stamp) { this.contacts.delete(k); continue; }
      c.mn = 1 / (c.a.im + c.b.im); c.mt = c.mn / 3;
      apply(c, c.pn, c.pt);
      cs.push(c);
    }
    for (let it = 0; it < ITER; it++) {
      for (const c of cs) {
        const { a, b, nx, ny } = c, tx = -ny, ty = nx;
        const dvx = b.vx - a.vx, dvy = b.vy - a.vy;
        const vt = dvx * tx + dvy * ty - b.w * b.r - a.w * a.r;
        const lim = this.mu * c.pn;
        const pt = Math.max(-lim, Math.min(lim, c.pt - vt * c.mt));
        const dpt = pt - c.pt; c.pt = pt;
        const vn = dvx * nx + dvy * ny;
        const target = c.rest > 0 ? c.rest : c.gap > 0 ? -c.gap / h : 0;
        const pn = Math.max(0, c.pn - (vn - target) * c.mn);
        const dpn = pn - c.pn; c.pn = pn;
        apply(c, dpn, dpt);
      }
    }
    for (const b of bs) {
      const v2 = b.vx * b.vx + b.vy * b.vy;
      if (v2 > 2.6e6) { const k = Math.sqrt(2.6e6 / v2); b.vx *= k; b.vy *= k; }
      b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
    }
    for (const c of cs) {
      const { a, b } = c;
      let nx = c.nx, ny = c.ny, pen;
      if (b.wall) pen = ny > 0 ? a.y + a.r - H : nx < 0 ? a.r - a.x : a.x + a.r - W;
      else {
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1e-4) { nx = dx / d; ny = dy / d; }
        pen = a.r + b.r - d;
      }
      if (pen <= SLOP) continue;
      const k = Math.min((pen - SLOP) * 0.3, 1.2) * c.mn;
      a.x -= nx * k * a.im; a.y -= ny * k * a.im;
      if (!b.wall) { b.x += nx * k * b.im; b.y += ny * k * b.im; }
    }
    for (const b of bs) {                       // hard containment
      if (b.x < b.r - 3) b.x = b.r - 3; else if (b.x > W - b.r + 3) b.x = W - b.r + 3;
      if (b.y > H - b.r + 3) b.y = H - b.r + 3;
    }
  }
}

function apply(c, pn, pt) {
  const { a, b, nx, ny } = c;
  const px = nx * pn - ny * pt, py = ny * pn + nx * pt;
  a.vx -= px * a.im; a.vy -= py * a.im; a.w -= a.r * pt * a.ii;
  if (!b.wall) { b.vx += px * b.im; b.vy += py * b.im; b.w -= b.r * pt * b.ii; }
}

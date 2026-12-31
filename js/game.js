// Game rules. No DOM here: the renderer, UI and audio react to `events`.
import { W, H, LINE, EMIT_Y, TIERS, MAX_TIER, SPAWN_WEIGHTS, WILD_R, SLOTS, PERKS } from './data.js';
import { World, makeBody } from './physics.js';

const COOLDOWN = 0.48, GRACE = 2, COUNTDOWN = 3;

export class Game {
  constructor(rng = Math.random) { this.rng = rng; this.world = new World(); this.events = []; this.reset(); }

  reset() {
    this.world.clear();
    this.perks = {}; this.slots = [];
    this.score = 0; this.combo = 0; this.comboT = 0; this.bestCombo = 0; this.merges = 0; this.topTier = 1;
    this.charge = 0; this.level = 0; this.draftT = 0; this.draftReady = false;
    this.cool = 0; this.hitstop = 0; this.shakeT = 0; this.pulseT = 0; this.time = 0; this.drops = 0;
    this.danger = 0; this.over = false; this.targeting = null;
    this.x = W / 2; this.seen = new Set([1]);
    this.applyPerks();
    this.queue = [];
    while (this.queue.length < 4) this.queue.push({ tier: this.queue.length < 2 ? 1 + this.queue.length % 2 : this.roll() });
    this.cur = { tier: 1 };
  }

  lv(id) { return this.perks[id] || 0; }
  get bodies() { return this.world.bodies; }
  get need() { return 40 + 18 * this.level; }
  get grace() { return GRACE + 1.5 * this.lv('stable'); }
  get countdown() { return this.danger >= this.grace ? Math.max(0, COUNTDOWN - (this.danger - this.grace)) : null; }
  get comboWindow() { return 1.5 + 0.6 * this.lv('window'); }
  radius(t) { return TIERS[t].r * Math.pow(0.92, this.lv('shrink')); }
  heldRadius(a = this.cur) { return a.wild ? WILD_R : this.radius(a.tier); }
  emit(type, d = {}) { d.type = type; this.events.push(d); }

  applyPerks() {
    this.world.e = 0.14 + 0.2 * this.lv('bounce');
    this.world.g = 1500 * (1 + 0.25 * this.lv('heavy'));
    for (const b of this.bodies) if (!b.wild) b.tr = this.radius(b.tier);
  }

  roll() {
    const w = SPAWN_WEIGHTS.slice();
    w[1] *= Math.pow(0.4, this.lv('enrich'));
    let t = this.rng() * w.reduce((a, b) => a + b);
    for (let i = 1; i < w.length; i++) if ((t -= w[i]) < 0) return i;
    return 1;
  }

  aim(x) { const r = this.heldRadius() + 1; this.x = Math.max(r, Math.min(W - r, x)); }
  get canDrop() { return !this.over && this.cool <= 0 && !this.targeting && this.draftT <= 0; }

  drop() {
    if (!this.canDrop) return false;
    this.aim(this.x);
    const c = this.cur, b = makeBody(c.tier, this.x, EMIT_Y, this.heldRadius());
    b.wild = !!c.wild; b.vy = 160 + 200 * this.lv('heavy');
    b.w = (this.rng() - 0.5) * 2;
    this.bodies.push(b);
    this.cur = this.queue.shift(); this.queue.push({ tier: this.roll() });
    if (!c.wild) { this.seen.add(c.tier); this.topTier = Math.max(this.topTier, c.tier); }
    this.cool = COOLDOWN; this.drops++;
    this.emit('drop', { tier: c.tier });
    this.aim(this.x);
    return true;
  }

  step(dt) {
    if (this.over) return;
    if (this.hitstop > 0) { this.hitstop -= dt; return; }
    if (this.targeting) return;
    this.time += dt;
    this.cool -= dt; this.shakeT -= dt; this.pulseT -= dt;
    if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0;

    const pairs = [];
    this.world.step(dt, h => this.forces(h),
      (a, b, v, x, y) => {
        for (const o of [a, b]) if (!o.wall && v > 160) {
          o.sqv -= Math.min(6, v / 170); o.sqa = Math.atan2(y - o.y, x - o.x);
        }
        this.emit('hit', { v, x, y, tier: b.wall ? a.tier : Math.min(a.tier, b.tier), wall: !!b.wall });
      },
      (a, b) => { if (a.wild !== b.wild || (!a.wild && a.tier === b.tier)) pairs.push([a, b]); });
    for (const [a, b] of pairs) if (!a.dead && !b.dead) this.merge(a, b);
    this.sweep();

    if (this.draftT > 0) {
      if ((this.draftT -= dt) <= 0) { this.draftReady = true; this.emit('draft'); }
    } else this.checkDanger(dt);
  }

  forces(h) {
    const bs = this.bodies;
    if (this.shakeT > 0) {
      const t = this.shakeT, ax = Math.sin(t * 38) * 5200, ay = -Math.max(0, Math.sin(t * 24)) * 4200;
      for (const b of bs) { b.vx += ax * h; b.vy += ay * h; }
    }
    const pull = 230 * this.lv('magnet') + (this.pulseT > 0 ? 2600 : 0);
    if (!pull) return;
    const range = this.pulseT > 0 ? 420 : 130;
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      if (a.tier !== b.tier || a.wild || b.wild) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), gap = d - a.r - b.r;
      if (gap > range || d < 1) continue;
      const k = pull * (1 - gap / range * 0.7) * h / d;
      a.vx += dx * k; a.vy += dy * k; b.vx -= dx * k; b.vy -= dy * k;
    }
  }

  sweep() { if (this.bodies.some(b => b.dead)) this.world.bodies = this.bodies.filter(b => !b.dead); }

  merge(a, b) {
    a.dead = b.dead = true;
    if (b.wild) [a, b] = [b, a];                 // a is the wildcard, if any
    const wild = a.wild, tier = b.tier;
    const x = wild ? b.x : (a.x + b.x) / 2, y = wild ? b.y : (a.y + b.y) / 2;
    this.combo++; this.comboT = this.comboWindow; this.merges++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const mult = 1 + (this.combo - 1) * 0.25 * (1 + this.lv('combo'));
    let nt = tier + 1, crit = false;
    if (tier === MAX_TIER) return this.nova(a, b, x, y, mult);
    if (nt < MAX_TIER && this.rng() < 0.08 * this.lv('crit')) { nt++; crit = true; }

    let pts = nt * (nt + 1) / 2 * 10 * mult;
    if (nt >= 6) pts *= 1 + 0.5 * this.lv('heavypay');
    pts = Math.round(pts); this.score += pts;

    const m = this.spawnMerged(nt, x, y, Math.max(a.r, b.r));
    m.vx = (a.vx + b.vx) * 0.25; m.vy = Math.min((a.vy + b.vy) * 0.25, 0) - 30;
    m.w = (a.w + b.w) / 2; m.a = b.a; m.sqa = Math.atan2(b.y - a.y, b.x - a.x);
    this.push(x, y, m.tr + 34, 55 + nt * 9, m);
    if (nt >= 5 && this.lv('shock')) {
      for (const o of this.bodies) if (!o.dead && !o.wild && o.tier === 1 && Math.hypot(o.x - x, o.y - y) < m.tr + 70) this.vaporize(o);
    }
    this.hitstop = Math.max(this.hitstop, 0.03 + nt * 0.007);
    this.emit('merge', { x, y, tier: nt, r: m.tr, combo: this.combo, mult, pts, crit, wild, from: [[a.x, a.y, a.r], [b.x, b.y, b.r]] });
    this.addCharge(nt);
    if (this.lv('gift') && this.combo % 5 === 0 && this.slots.length < SLOTS) {
      const pool = Object.keys(PERKS).filter(k => PERKS[k].active);
      const id = pool[Math.floor(this.rng() * pool.length)];
      this.slots.push(id); this.emit('gift', { id });
    }
  }

  spawnMerged(tier, x, y, r0) {
    const r = this.radius(tier), m = makeBody(tier, Math.max(r, Math.min(W - r, x)), Math.min(H - r0, y), r0);
    m.tr = r; m.sq = 0.3;
    this.bodies.push(m);
    this.topTier = Math.max(this.topTier, tier); this.seen.add(tier);
    return m;
  }

  nova(a, b, x, y, mult) {                       // two Supernovas annihilate
    const pts = Math.round(5000 * mult); this.score += pts;
    this.push(x, y, 400, 420);
    for (const o of this.bodies) if (!o.dead && !o.wild && o.tier <= 3) this.vaporize(o);
    this.hitstop = 0.16;
    this.emit('nova', { x, y, pts, combo: this.combo });
    this.addCharge(12);
  }

  push(x, y, range, dv, skip) {
    for (const o of this.bodies) {
      if (o === skip || o.dead) continue;
      const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) || 1, gap = d - o.r;
      if (gap > range) continue;
      o.vx += dx / d * dv; o.vy += dy / d * dv;
    }
  }

  vaporize(o) {
    o.dead = true; const pts = o.tier * 5; this.score += pts;
    this.emit('vapor', { x: o.x, y: o.y, r: o.r, tier: o.tier });
  }

  addCharge(n) {
    this.charge += n * (1 + 0.2 * this.lv('catalyst'));
    if (this.charge >= this.need && this.draftT <= 0) this.draftT = 0.4; // let the merge land first
  }

  checkDanger(dt) {
    let worst = 0;
    for (const b of this.bodies) {
      const above = b.y - b.r < LINE;
      if (!above || this.shakeT > 0) b.over = Math.max(0, b.over - dt * 1.5);
      else if (b.age > 0.6 && Math.hypot(b.vx, b.vy) < 70) b.over += dt;
      worst = Math.max(worst, b.over);
    }
    this.danger = worst;
    if (worst >= this.grace + COUNTDOWN) { this.over = true; this.combo = 0; this.emit('over'); }
  }

  // ---- perks ----
  makeDraft() {
    const free = this.slots.length < SLOTS;
    const pas = Object.keys(PERKS).filter(k => !PERKS[k].active && !PERKS[k].filler && this.lv(k) < PERKS[k].max);
    const act = free ? Object.keys(PERKS).filter(k => PERKS[k].active) : [];
    const take = a => a.splice(Math.floor(this.rng() * a.length), 1)[0];
    const out = [];
    if (pas.length) out.push(take(pas));
    if (act.length) out.push(take(act));
    while (out.length < 3) {
      const src = act.length && (!pas.length || this.rng() < 0.3) ? act : pas;
      out.push(src.length ? take(src) : 'bonus');
    }
    for (let i = 2; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }

  pick(id) {
    if (!this.draftReady) return;
    this.draftReady = false;
    this.charge -= this.need; this.level++;
    if (PERKS[id].active) this.slots.push(id);
    else if (id === 'bonus') this.score += 2500;
    else { this.perks[id] = this.lv(id) + 1; this.applyPerks(); this.aim(this.x); }
    if (this.charge >= this.need) this.draftT = 0.5;
    this.cool = 0.25;
  }

  useSlot(i) {
    const id = this.slots[i];
    if (!id || this.over || this.draftReady) return false;
    if (this.targeting) { const same = this.targeting.i === i; this.targeting = null; if (same) return true; }
    if (id === 'wild' && this.cur.wild) return false;
    if (PERKS[id].target) { this.targeting = { i, id }; return true; }
    this.slots.splice(i, 1);
    if (id === 'zap') for (const b of this.bodies) { if (b.tier <= 2 && !b.wild) this.vaporize(b); }
    if (id === 'shake') this.shakeT = 1.3;
    if (id === 'pulse') this.pulseT = 3;
    if (id === 'wild') { this.cur = { tier: this.cur.tier, wild: true }; this.aim(this.x); }
    this.sweep();
    this.emit('ability', { id });
    return true;
  }

  bodyAt(x, y) {
    let best = null, bd = 10;
    for (const b of this.bodies) { const d = Math.hypot(b.x - x, b.y - y) - b.r; if (d < bd) { bd = d; best = b; } }
    return best;
  }
  canTarget(b) { return b && !b.wild && !(this.targeting.id === 'upgrade' && b.tier === MAX_TIER); }

  target(x, y) {
    const b = this.bodyAt(x, y);
    if (!this.targeting || !this.canTarget(b)) return false;
    const { i, id } = this.targeting;
    this.targeting = null; this.slots.splice(i, 1);
    if (id === 'extract') this.vaporize(b);
    else {
      b.dead = true;
      const m = this.spawnMerged(b.tier + 1, b.x, b.y, b.r);
      m.a = b.a;
      this.emit('raise', { x: m.x, y: m.y, tier: m.tier, r: m.tr });
    }
    this.sweep();
    this.emit('ability', { id });
    return true;
  }
}

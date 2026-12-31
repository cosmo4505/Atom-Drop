// Canvas renderer: glass lab chamber, atoms, particles, emitter.
import { W, H, LINE, EMIT_Y, TIERS, WILD_R, PERKS } from './data.js';

const TAU = Math.PI * 2;
const INK = '#14253d', ALERT = '#e5342b';
const FONT = '"Avenir Next","Segoe UI Variable Display","Segoe UI",Roboto,system-ui,sans-serif';
export const VIEW = { x: -26, y: -46, w: W + 52, h: H + 46 + 28 }; // world area that must fit on the stage

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function mix(a, b, t, alpha = 1) {
  const A = rgb(a), B = rgb(b);
  return `rgba(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join()},${alpha})`;
}
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ---- atom sprites (glass sphere, upright so the light never rotates) ----
const PAD = 1.12;
let sprites = {}, shadow;
function glass(tier, R) {
  const S = R * PAD, c = mk(S * 2, S * 2), g = c.getContext('2d'), col = TIERS[tier]?.color;
  g.translate(c.width / 2, c.height / 2); g.scale(R, R);
  const disc = (f, r = 1) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); };
  let gr;
  if (tier === 0) {                                  // wildcard: full spectrum
    gr = g.createConicGradient(0.6, 0, 0);
    ['#ff6aa9', '#efb70c', '#6cc71c', '#27b9ee', '#9450f2', '#ff6aa9'].forEach((k, i) => gr.addColorStop(i / 5, k));
    disc(gr);
    gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(0.75, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(20,37,61,.3)');
    disc(gr);
  } else {
    gr = g.createRadialGradient(-0.25, -0.32, 0.05, 0, 0, 1);
    gr.addColorStop(0, mix(col, '#ffffff', 0.42, 0.9));
    gr.addColorStop(0.5, mix(col, '#ffffff', 0.06, 0.92));
    gr.addColorStop(0.88, mix(col, '#0b1830', 0.2, 0.96));
    gr.addColorStop(1, mix(col, '#0b1830', 0.42, 1));
    disc(gr);
    gr = g.createRadialGradient(0.12, 0.55, 0, 0.12, 0.5, 0.72); // light pooled at the bottom of the glass
    gr.addColorStop(0, mix(col, '#ffffff', 0.72, 0.8)); gr.addColorStop(1, mix(col, '#ffffff', 0.4, 0));
    disc(gr, 0.95);
  }
  g.lineWidth = 0.045; g.strokeStyle = 'rgba(255,255,255,.5)';
  g.beginPath(); g.arc(0, 0, 0.925, 0.25, 2.2); g.stroke();
  g.save(); g.translate(-0.36, -0.52); g.rotate(-0.62); g.scale(1, 0.56);  // window highlight
  gr = g.createRadialGradient(0, -0.1, 0, 0, 0, 0.4);
  gr.addColorStop(0, 'rgba(255,255,255,.98)'); gr.addColorStop(0.55, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 0.4, 0, TAU); g.fill(); g.restore();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(-0.72, -0.12, 0.05, 0, TAU); g.fill();
  return c;
}
function sprite(tier, pxR) {
  const R = Math.max(8, Math.ceil(pxR / 8) * 8), k = tier * 10000 + R;
  return sprites[k] || (sprites[k] = glass(tier, R));
}
function makeShadow() {
  const c = mk(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 30, 64, 64, 64);
  gr.addColorStop(0, 'rgba(24,48,84,.42)'); gr.addColorStop(0.5, 'rgba(24,48,84,.2)'); gr.addColorStop(1, 'rgba(24,48,84,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c;
}

export function drawAtom(g, tier, x, y, r, px, { a = 0, sq = 0, sqa = 0, t = 0, alpha = 1, wild = false } = {}) {
  g.save(); g.translate(x, y); g.globalAlpha *= alpha;
  if (sq) { g.rotate(sqa); g.scale(1 + sq, 1 - sq); g.rotate(-sqa); }
  const s = r * PAD;
  g.drawImage(sprite(wild ? 0 : tier, r * px), -s, -s, s * 2, s * 2);
  if (tier >= 6 && !wild) {                          // orbital rings, inside the collision radius
    const n = tier === 10 ? 0 : tier - 5;
    g.lineWidth = Math.max(1, r * 0.022);
    for (let i = 0; i < n; i++) {
      const rot = a + i * Math.PI / n + 0.4, ph = t * (1.5 + i * 0.35) + i * 2, rx = r * 0.86, ry = r * 0.3;
      g.save(); g.rotate(rot);
      g.strokeStyle = 'rgba(255,255,255,.55)';
      g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(Math.cos(ph) * rx, Math.sin(ph) * ry, r * 0.055, 0, TAU); g.fill();
      g.restore();
    }
  }
  g.rotate(a);
  if (wild) star(g, 0, 0, r * 0.58, r * 0.26, 5, '#fff', INK);
  else if (tier === 10) {
    for (let k = 0; k < 2; k++) {
      g.save(); g.rotate((k ? -1 : 1) * t * 0.5);
      star(g, 0, 0, r * (k ? 0.62 : 0.82) * (1 + 0.04 * Math.sin(t * 4 + k)), r * 0.36, 12, k ? 'rgba(255,240,170,.9)' : 'rgba(255,214,92,.6)');
      g.restore();
    }
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.42);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.6, '#fffbe0'); gr.addColorStop(1, 'rgba(255,240,170,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.42, 0, TAU); g.fill();
  } else {
    const sym = TIERS[tier].sym;
    g.font = `800 ${r * (sym.length > 1 ? 0.8 : 0.95)}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = mix(TIERS[tier].color, '#0b1830', 0.6, 0.55); g.fillText(sym, r * 0.03, r * 0.1);
    g.fillStyle = '#fff'; g.fillText(sym, 0, r * 0.05);
  }
  g.restore();
}
function star(g, x, y, R, r, n, fill, stroke) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const q = i % 2 ? r : R, a = i * Math.PI / n - Math.PI / 2; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fillStyle = fill; g.fill();
  if (stroke) { g.lineWidth = 1.5; g.lineJoin = 'round'; g.strokeStyle = stroke; g.stroke(); }
}

// ---- effects ----
export class Fx {
  constructor() { this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.clear(); }
  clear() { this.parts = []; this.rings = []; this.texts = []; this.ghosts = []; this.shake = 0; this.flash = 0; }
  burst(x, y, r, color, n, speed = 1) {
    if (this.parts.length > 420) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (90 + Math.random() * 260) * speed;
      this.parts.push({ x: x + Math.cos(a) * r * 0.7, y: y + Math.sin(a) * r * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        s: 1.8 + Math.random() * (2.5 + r * 0.05), l: 0, d: 0.35 + Math.random() * 0.45, c: Math.random() < 0.3 ? '#ffffff' : color, shard: Math.random() < 0.4, a });
    }
  }
  ring(x, y, r, color, k = 1.7, d = 0.4) { this.rings.push({ x, y, r, color, k, d, l: 0 }); }
  text(x, y, s, size, color = INK) { this.texts.push({ x: Math.max(50, Math.min(W - 50, x)), y, s, size, color, l: 0, d: 0.95 }); }
  update(dt) {
    const age = a => { for (let i = a.length; i--;) if ((a[i].l += dt) > a[i].d) a.splice(i, 1); };
    age(this.parts); age(this.rings); age(this.texts); age(this.ghosts);
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt; p.vx *= 1 - 1.8 * dt; p.a += dt * 7; }
    this.shake = Math.max(0, this.shake - dt * 22); this.flash = Math.max(0, this.flash - dt * 2.5);
  }
}

export class Renderer {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.fx = new Fx(); this.t = 0; shadow = makeShadow(); }

  layout(stage) {                                    // stage: DOMRect the chamber has to fit into
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    this.dpr = dpr; this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    const s = Math.max(0.05, Math.min(stage.width / VIEW.w, stage.height / VIEW.h));
    this.s = s;
    this.ox = stage.left + (stage.width - VIEW.w * s) / 2 - VIEW.x * s;
    this.oy = stage.top + (stage.height - VIEW.h * s) / 2 - VIEW.y * s;
    sprites = {};
    this.paintBack();
  }
  toWorld(px, py) { return [(px - this.ox) / this.s, (py - this.oy) / this.s]; }

  paintBack() {
    const { dpr, s, ox, oy } = this, c = this.back = mk(this.cv.width, this.cv.height), g = c.getContext('2d');
    g.scale(dpr, dpr);
    const w = innerWidth, h = innerHeight;
    g.fillStyle = '#e8f0f7'; g.fillRect(0, 0, w, h);
    const step = 20 * Math.max(0.8, s);              // blueprint grid, registered to the chamber
    for (const [m, col] of [[1, 'rgba(64,120,186,.11)'], [5, 'rgba(64,120,186,.24)']]) {
      const q = step * m; g.strokeStyle = col; g.lineWidth = 1; g.beginPath();
      for (let x = ox % q; x < w; x += q) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, h); }
      for (let y = oy % q; y < h; y += q) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(w, Math.round(y) + 0.5); }
      g.stroke();
    }
    g.translate(ox, oy); g.scale(s, s);
    const T = 20;                                    // wall thickness
    g.save(); g.shadowColor = 'rgba(24,48,84,.3)'; g.shadowBlur = 30 * s * dpr; g.shadowOffsetY = 12 * s * dpr;
    g.fillStyle = '#fff'; rr(g, -T, 0, W + T * 2, H + T, 14); g.fill(); g.restore();
    let gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#fbfdff'); gr.addColorStop(1, '#e3edf6');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(20,60,110,.3)'; g.fillStyle = 'rgba(20,50,90,.6)'; g.lineWidth = 1.2;
    g.font = `600 11px ${FONT}`; g.textBaseline = 'middle'; g.beginPath();
    for (let i = 1; i <= 26; i++) {                  // beaker graduations
      const y = H - i * 20, big = i % 5 === 0;
      g.moveTo(0, y); g.lineTo(big ? 16 : 8, y);
      if (big) g.fillText(i * 20, 21, y);
    }
    g.stroke();
    const metal = (x, y, ww, hh, vert) => {          // brushed metal
      const m = vert ? g.createLinearGradient(x, 0, x + ww, 0) : g.createLinearGradient(0, y, 0, y + hh);
      [[0, '#8494a6'], [0.18, '#e9eff4'], [0.42, '#b7c3cf'], [0.7, '#dbe3ea'], [1, '#75869a']].forEach(q => m.addColorStop(...q));
      g.save(); g.beginPath(); g.rect(x, y, ww, hh); g.clip(); g.fillStyle = m; g.fillRect(x, y, ww, hh); g.lineWidth = 0.6;
      for (let i = 0; i < (vert ? ww : hh) * 5; i++) {
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.28)' : 'rgba(40,58,82,.13)';
        const p = Math.random(), q = Math.random(), l = 0.15 + Math.random() * 0.5; g.beginPath();
        if (vert) { g.moveTo(x + p * ww, y + q * hh); g.lineTo(x + p * ww, y + (q + l) * hh); }
        else { g.moveTo(x + q * ww, y + p * hh); g.lineTo(x + (q + l) * ww, y + p * hh); }
        g.stroke();
      }
      g.restore();
    };
    const u = new Path2D();                          // U-shaped wall outline
    u.moveTo(-T, 8); u.arcTo(-T, 0, -T + 8, 0, 8); u.lineTo(0, 0); u.lineTo(0, H); u.lineTo(W, H); u.lineTo(W, 0);
    u.arcTo(W + T, 0, W + T, 8, 8); u.lineTo(W + T, H + T - 12); u.arcTo(W + T, H + T, W + T - 12, H + T, 12);
    u.lineTo(-T + 12, H + T); u.arcTo(-T, H + T, -T, H + T - 12, 12); u.closePath();
    g.save(); g.clip(u);
    metal(-T, 0, T, H + T, true); metal(W, 0, T, H + T, true); metal(-T, H, W + T * 2, T, false);
    g.restore(); g.strokeStyle = 'rgba(40,58,82,.55)'; g.lineWidth = 1.2; g.stroke(u);
    for (const x of [-T / 2, W + T / 2]) for (const y of [26, LINE + 90, H / 2 + 60, H - 60, H + T / 2]) {
      g.fillStyle = '#6d7e92'; g.beginPath(); g.arc(x, y, 4.6, 0, TAU); g.fill();
      g.fillStyle = '#e4eaf0'; g.beginPath(); g.arc(x - 0.5, y - 0.7, 3.5, 0, TAU); g.fill();
      g.strokeStyle = '#6d7e92'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x - 2.4, y + 1.4); g.lineTo(x + 1.6, y - 2.6); g.stroke();
    }
    metal(-T, -40, W + T * 2, 9, false);             // emitter rail
    g.strokeStyle = 'rgba(40,58,82,.45)'; g.lineWidth = 1; g.strokeRect(-T, -40, W + T * 2, 9);
    for (const x of [-T, W + T - 7]) metal(x, -31, 7, 33, true);
  }

  draw(game, dt, mode, hover) {
    const { g, s, dpr, fx } = this; this.t += dt; fx.update(dt);
    const t = this.t, px = s * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.back, 0, 0);
    let sx = 0, sy = 0;
    if (!fx.calm && dt) {                            // dt is 0 while paused or drafting: hold still
      const k = fx.shake + (game.shakeT > 0 && !game.over ? 5 : 0);
      sx = (Math.random() - 0.5) * k; sy = (Math.random() - 0.5) * k;
    }
    g.setTransform(px, 0, 0, px, (this.ox + sx * s) * dpr, (this.oy + sy * s) * dpr);

    // danger line
    const cd = mode === 'play' ? game.countdown : null, hot = Math.min(1, game.danger / game.grace);
    if (cd !== null) {
      const gr = g.createLinearGradient(0, 0, 0, LINE + 70);
      gr.addColorStop(0, `rgba(229,52,43,${0.28 + 0.14 * Math.sin(t * 12)})`); gr.addColorStop(1, 'rgba(229,52,43,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, LINE + 70);
    }
    g.save(); g.setLineDash([11, 8]); g.lineDashOffset = hot ? -t * 40 : 0; g.lineWidth = 2 + hot * 1.5;
    g.strokeStyle = ALERT; g.globalAlpha = 0.6 + 0.4 * hot;
    g.beginPath(); g.moveTo(0, LINE); g.lineTo(W, LINE); g.stroke(); g.restore();

    const bs = game.bodies;
    if (mode === 'play' && !game.targeting && !game.over) this.emitter(game, bs, t, px);

    for (const b of bs) g.drawImage(shadow, b.x - b.r * 1.22, b.y - b.r * 1.06, b.r * 2.6, b.r * 2.6);
    for (const b of bs) {
      b.sqv += (-b.sq * 420 - b.sqv * 17) * dt; b.sq += b.sqv * dt; // squash spring
      b.sq = Math.max(-0.32, Math.min(0.32, b.sq));
      const no = game.targeting && !game.canTarget(b);
      drawAtom(g, b.tier, b.x, b.y, b.r, px, { a: b.a, sq: b.sq, sqa: b.sqa, t, wild: b.wild, alpha: no ? 0.3 : 1 });
      if (b.over > 0.25 && mode !== 'title') {
        g.strokeStyle = ALERT; g.lineWidth = 3; g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 14);
        g.beginPath(); g.arc(b.x, b.y, b.r - 1, 0, TAU); g.stroke(); g.globalAlpha = 1;
      }
    }
    if (game.targeting) {
      const b = hover && game.bodyAt(hover[0], hover[1]);
      if (b && game.canTarget(b)) {
        g.save(); g.translate(b.x, b.y); g.rotate(t); g.strokeStyle = INK; g.lineWidth = 3; g.setLineDash([b.r * 0.6, b.r * 0.447]);
        g.beginPath(); g.arc(0, 0, b.r + 5, 0, TAU); g.stroke(); g.restore();
      }
    }

    // effects
    for (const q of fx.ghosts) {
      const k = q.l / q.d; drawAtom(g, q.tier, q.x + (q.tx - q.x) * k, q.y + (q.ty - q.y) * k, q.r * (1 - k * 0.5), px, { t, alpha: 0.6 * (1 - k) });
    }
    for (const r of fx.rings) {
      const k = r.l / r.d, e = 1 - (1 - k) ** 3; g.globalAlpha = 1 - k; g.strokeStyle = r.color; g.lineWidth = 7 * (1 - k) + 0.5;
      g.beginPath(); g.arc(r.x, r.y, r.r * (0.8 + (r.k - 0.8) * e), 0, TAU); g.stroke();
    }
    for (const p of fx.parts) {
      const k = 1 - p.l / p.d; g.globalAlpha = Math.min(1, k * 1.6); g.fillStyle = p.c;
      g.beginPath();
      if (p.shard) for (let i = 0; i < 3; i++) g.lineTo(p.x + Math.cos(p.a + i * 2.1) * p.s * (1 + k), p.y + Math.sin(p.a + i * 2.1) * p.s * (1 + k));
      else g.arc(p.x, p.y, p.s * k + 0.3, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,.2)';            // front glass reflection
    g.beginPath(); g.moveTo(W - 62, 0); g.lineTo(W - 30, 0); g.lineTo(W - 30, H); g.lineTo(W - 62, H); g.fill();
    g.fillRect(W - 22, 0, 6, H);
    if (fx.flash > 0) { g.fillStyle = `rgba(255,255,255,${fx.flash * 0.8})`; g.fillRect(0, 0, W, H); }

    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const q of fx.texts) {
      const k = q.l / q.d, pop = k < 0.12 ? 0.5 + k / 0.12 * 0.65 : Math.max(1, 1.15 - (k - 0.12));
      g.globalAlpha = Math.min(1, (1 - k) * 3); this.label(q.s, q.x, q.y - k * 46, q.size * pop, q.color);
    }
    g.globalAlpha = 1;
    if (cd !== null) {
      const f = cd % 1;
      this.label(String(Math.ceil(cd) || 1), W / 2, 230, 110 + f * 40, ALERT, 12);
      this.label('Chamber overloading!', W / 2, 312, 26, ALERT);
    }
    if (mode === 'play' && game.drops < 1 && game.time > 0.5) {
      this.label('Move to aim', W / 2, 270, 27); this.label('Click or tap to drop', W / 2, 304, 27);
    } else if (mode === 'play' && game.merges < 1 && game.drops > 0) this.label('Match two atoms to fuse them', W / 2, 270, 25);
    if (game.targeting) this.label(PERKS[game.targeting.id].target, W / 2, 50, 24);
  }

  label(s, x, y, size, color = INK, lw = 6) {
    const g = this.g; g.font = `800 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = lw; g.strokeStyle = 'rgba(255,255,255,.94)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
  }

  emitter(game, bs, t, px) {
    const g = this.g, x = game.x, r = game.heldRadius(), c = game.cur, ready = game.cool <= 0;
    let y = H - r;                                   // where the atom would first touch
    for (const b of bs) {
      const dx = Math.abs(b.x - x), R = b.r + r;
      if (dx < R && b.y > EMIT_Y) y = Math.min(y, b.y - Math.sqrt(R * R - dx * dx));
    }
    if (ready && y > EMIT_Y + r) {
      g.save(); g.strokeStyle = 'rgba(28,86,156,.45)'; g.lineWidth = 2; g.setLineDash([3, 9]); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, EMIT_Y + r + 6); g.lineTo(x, y); g.stroke();
      g.setLineDash([]); g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.restore();
    }
    const ny = EMIT_Y - r, gr = g.createLinearGradient(x - 22, 0, x + 22, 0);
    [[0, '#33465f'], [0.35, '#8fa3b9'], [0.6, '#51657f'], [1, '#22334b']].forEach(q => gr.addColorStop(...q));
    g.fillStyle = gr; g.strokeStyle = INK; g.lineWidth = 1.2;
    rr(g, x - 23, -46, 46, 21, 5); g.fill(); g.stroke();
    if (ny - 4 > -25) { g.fillRect(x - 7, -25, 14, ny + 21); }
    g.beginPath(); g.moveTo(x - 9, ny - 12); g.lineTo(x + 9, ny - 12); g.lineTo(x + 15, ny + 2); g.lineTo(x - 15, ny + 2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = ready ? '#3fd07a' : '#f2a33a'; g.beginPath(); g.arc(x, -35.5, 3.6, 0, TAU); g.fill();
    const k = ready ? 1 : Math.max(0, Math.min(1, 1 - game.cool / 0.3));
    if (k > 0) drawAtom(g, c.tier, x, EMIT_Y, r * (0.4 + 0.6 * k), px, { t, wild: c.wild, alpha: k });
  }
}

// ---- small HUD canvases ----
function fit(cv) {
  const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h, d];
}
export function drawNext(cv, atoms) {
  const [g, w, h, d] = fit(cv); if (!w) return;
  const n = atoms.length, cw = w / n;
  atoms.forEach((a, i) => {
    const max = Math.min(cw, h) / 2 - 3, r = max * (0.5 + 0.1 * a.tier) * (i ? 0.78 : 1);
    drawAtom(g, a.tier, cw * (i + 0.5), h / 2, r, d, { alpha: i ? 0.8 : 1 });
  });
}
export function drawTiers(cv, seen) {
  const [g, w, h, d] = fit(cv); if (!w) return;
  const strip = w > h * 2.4, cols = strip ? 10 : 2, rows = 10 / cols, cw = w / cols, ch = h / rows;
  for (let i = 0; i < 10; i++) {
    const cx = cw * (i % cols + 0.5), cy = ch * (Math.floor(i / cols) + 0.5), known = seen.has(i + 1);
    const names = !strip && ch > 44, r = Math.min(cw / 2 - 2, (names ? ch - 17 : ch) / 2 - 2) * (0.62 + 0.038 * i);
    drawAtom(g, i + 1, cx, cy - (names ? 8 : 0), r, d, { t: 1, alpha: known ? 1 : 0.28 });
    if (names) {
      g.fillStyle = known ? INK : '#52647c'; g.font = `600 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillText(TIERS[i + 1].name, cx, cy + ch / 2 - 3);
    }
  }
}

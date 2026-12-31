// App shell: loop, input, HUD, screens, persistence.
import { W, H, TIERS, PERKS, SLOTS } from './data.js';
import { Game } from './game.js';
import { Renderer, drawNext, drawTiers } from './render.js';
import * as audio from './audio.js';

const $ = s => document.querySelector(s);
const store = {                                      // storage can be blocked inside portal iframes
  get(k, d) { try { return JSON.parse(localStorage.getItem('atomdrop.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('atomdrop.' + k, JSON.stringify(v)); } catch { /* play on without saving */ } },
};
const game = new Game(), view = new Renderer($('#cv')), fx = view.fx;
let mode = 'title', muted = store.get('muted', false), scores = store.get('scores', []);
let hover = null, keys = {}, acc = 0, last = 0, overT = 0, tickN = 0, cards = [], lockT = 0, shown = 0;
if (!Array.isArray(scores)) scores = [];
const fmt = n => Math.round(n).toLocaleString('en-US');
const best = () => scores[0]?.score || 0;

function setMode(m) {
  mode = m; document.body.dataset.mode = m; keys = {};
  const f = { title: '#title .big', paused: '#paused .big', over: '#over .big' }[m];
  if (f) $(f).focus({ preventScroll: true }); else document.activeElement?.blur();
}
function start() {
  game.reset(); game.events.length = 0; fx.clear(); acc = overT = tickN = shown = 0;
  setMode('play'); hud(true);
}
function toTitle() { game.reset(); fx.clear(); $('#titlebest').textContent = best() ? `Your best: ${fmt(best())}` : 'Works with mouse, touch or keyboard'; setMode('title'); hud(true); }
function pause() { if (mode === 'play' && !game.over) { ownedList(); setMode('paused'); } }
function resume() { if (mode === 'paused') { setMode('play'); last = 0; } }

// ---- HUD ----
let sig = '';
function hud(force) {
  if (shown !== game.score) { shown += Math.ceil((game.score - shown) * 0.25) || game.score - shown; $('#score').textContent = fmt(shown); $('#best').textContent = fmt(Math.max(best(), shown)); }
  else if (force) { $('#score').textContent = fmt(shown); $('#best').textContent = fmt(best()); }
  $('#score').classList.toggle('long', shown >= 1e6);
  const p = Math.min(1, game.charge / game.need), ahead = 1 + game.lv('preview');
  const next = game.queue.slice(0, ahead), s = [p.toFixed(3), game.level, next.map(a => a.tier), game.slots, game.targeting?.i, game.seen.size, JSON.stringify(game.perks)].join('|');
  if (s === sig && !force) return;
  sig = s;
  $('.track i').style.transform = `scaleX(${p})`; $('.track').classList.toggle('full', p >= 1);
  $('.track').setAttribute('aria-valuenow', Math.round(p * 100));
  $('#level').textContent = `Draft ${game.level + 1}`;
  document.body.dataset.ahead = ahead;
  drawNext($('#next'), next); drawTiers($('#tiers'), game.seen);
  const bar = $('#hotbar'); 
  const slotSig = game.slots.join() + game.targeting?.i;
  if (bar.dataset.sig !== slotSig) {
    const prev = +bar.dataset.n || 0; bar.dataset.sig = slotSig; bar.dataset.n = game.slots.length;
    bar.innerHTML = Array.from({ length: SLOTS }, (_, i) => {
      const k = PERKS[game.slots[i]];
      if (!k) return '<button class="slot" disabled>Empty slot</button>';
      const on = game.targeting?.i === i;
      return `<button class="slot${on ? ' on' : ''}${i >= prev ? ' fresh' : ''}" data-slot="${i}" title="${k.desc}"><span class="sym">${k.sym}</span>${on ? 'Cancel' : k.name}<kbd>${i + 1}</kbd></button>`;
    }).join('');
  }
  const own = Object.entries(game.perks);
  $('#owned').classList.toggle('has', own.length > 0);
  $('.chips').innerHTML = own.map(([id, n]) => `<span class="chip" title="${PERKS[id].name}: ${PERKS[id].desc}">${PERKS[id].sym}${n > 1 ? `<sub>${n}</sub>` : ''}</span>`).join('');
}
function ownedList() {
  $('.ownedlist').innerHTML = Object.entries(game.perks).map(([id, n]) =>
    `<div><span class="chip">${PERKS[id].sym}${n > 1 ? `<sub>${n}</sub>` : ''}</span><span><b>${PERKS[id].name}</b><br>${PERKS[id].desc}</span></div>`).join('');
}

// ---- draft ----
function openDraft() {
  cards = game.makeDraft();
  $('#draftnote').textContent = game.slots.length >= SLOTS ? 'Your ability slots are full, so only upgrades are on offer.' : 'Upgrades last all run. Abilities go in a slot and work once.';
  $('#cards').innerHTML = cards.map((id, i) => {
    const k = PERKS[id], n = game.lv(id);
    const kind = k.active ? 'Ability, one use' : k.filler ? 'Points' : k.max > 1 ? `Upgrade, level ${n + 1} of ${k.max}` : 'Upgrade';
    return `<button class="perk${k.active ? ' act' : ''}" data-card="${i}"><span class="sym">${k.sym}</span><em>${kind}</em><strong>${k.name}</strong><p>${k.desc}</p></button>`;
  }).join('');
  $('#draft').classList.add('locked'); lockT = 0.4;  // a drop tap must never pick a card by accident
  fx.shake = 0; setMode('draft'); audio.play('draft');
}
function choose(i) {
  if (mode !== 'draft' || lockT > 0 || !cards[i]) return;
  game.pick(cards[i]); audio.play('pick');
  setMode('play'); hud(true); last = 0;
}

// ---- game events to feedback ----
function react(quiet) {
  for (const e of game.events) {
    const c = e.tier && TIERS[e.tier].color, snd = quiet ? () => {} : audio.play;
    switch (e.type) {
      case 'drop': snd('drop'); break;
      case 'hit': snd('clink', e.v, e.tier); break;
      case 'merge':
        for (const [x, y, r] of e.from) fx.ghosts.push({ tier: Math.max(1, e.tier - 1), x, y, r, tx: e.x, ty: e.y, l: 0, d: 0.13 });
        fx.burst(e.x, e.y, e.r, c, 8 + e.tier * 4, 0.8 + e.tier * 0.09); fx.ring(e.x, e.y, e.r, c);
        if (e.tier >= 6) { fx.shake = Math.min(12, (e.tier - 4) * 2); fx.ring(e.x, e.y, e.r, '#ffffff', 2.4, 0.6); }
        if (e.tier === 10) fx.flash = 0.8;
        if (!quiet) {
          fx.text(e.x, e.y - e.r * 0.4, '+' + fmt(e.pts), 19 + e.tier * 2);
          if (e.combo > 1) fx.text(e.x, e.y - e.r * 0.4 - 28, `Combo ${e.combo}`, 17 + Math.min(12, e.combo * 1.5), '#1857b8');
          if (e.crit) fx.text(e.x, e.y + 26, 'Double jump!', 21, '#b34700');
        }
        snd('merge', e.tier, e.combo); break;
      case 'nova':
        fx.flash = 1; fx.shake = 18; for (let i = 0; i < 4; i++) fx.ring(e.x, e.y, 90, i % 2 ? '#fff' : '#ff8a1c', 3 + i * 1.5, 0.6 + i * 0.15);
        fx.burst(e.x, e.y, 90, '#ff8a1c', 90, 2.2);
        if (!quiet) fx.text(e.x, e.y, '+' + fmt(e.pts), 54, '#b34700');
        snd('nova'); break;
      case 'vapor': fx.burst(e.x, e.y, e.r, c, 12); fx.ring(e.x, e.y, e.r, c, 1.5, 0.3); break;
      case 'raise': fx.burst(e.x, e.y, e.r, c, 24); fx.ring(e.x, e.y, e.r, c, 2); break;
      case 'ability': snd({ zap: 'zap', extract: 'zap', shake: 'shake', pulse: 'pulse', wild: 'wild', upgrade: 'raise' }[e.id]); break;
      case 'gift': if (!quiet) fx.text(W / 2, 200, `Capacitor: ${PERKS[e.id].name}`, 24, '#b34700'); snd('wild'); break;
      case 'draft': if (!quiet) openDraft(); break;
      case 'over': overT = 1.3; fx.shake = 12; snd('over'); break;
    }
  }
  game.events.length = 0;
}

function finish() {
  const prev = best(), row = { score: game.score, tier: game.topTier };
  const rank = game.score > 0 ? scores.filter(s => s.score >= game.score).length : 99;
  if (rank < 5) { scores.splice(rank, 0, row); scores = scores.slice(0, 5); store.set('scores', scores); }
  $('#overhead').textContent = game.score > prev ? 'New high score!' : 'Chamber overflow';
  $('#final').textContent = fmt(game.score);
  $('#stats').innerHTML = [[TIERS[game.topTier].name, 'Top atom'], [game.merges, 'Merges'], [game.bestCombo, 'Best combo']].map(([v, k]) => `<dd>${v}</dd><dt>${k}</dt>`).join('');
  $('#scores').innerHTML = scores.map((s, i) => `<li class="${i === rank ? 'me' : ''}"><span>${i + 1}. ${TIERS[s.tier]?.name || ''}</span><span>${fmt(s.score)}</span></li>`).join('');
  setMode('over');
}

// ---- loop ----
let demoX = W / 2, demoT = 0;
function demo(dt) {                                  // the title screen plays itself
  if (game.over || game.danger > 1) { game.reset(); return; }
  if (game.draftReady) game.pick('bonus');
  if ((demoT -= dt) < 0) {
    const m = game.bodies.filter(b => b.tier === game.cur.tier).sort((a, b) => a.y - b.y)[0];
    demoX = m ? m.x : 40 + Math.random() * (W - 80); demoT = 0.75; game.aim(demoX); game.drop();
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
  const running = mode === 'play' || mode === 'title';
  if (mode === 'title') demo(dt);
  if (mode === 'draft' && lockT > 0 && (lockT -= dt) <= 0) $('#draft').classList.remove('locked');
  if (running) {
    const k = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (k && mode === 'play') game.aim(game.x + k * 430 * dt);
    acc += dt;
    while (acc >= 1 / 120) { acc -= 1 / 120; game.step(1 / 120); if (game.draftReady) { acc = 0; break; } }
    react(mode === 'title');
  }
  if (mode === 'play') {
    const cd = game.over ? null : game.countdown, n = cd === null ? 0 : Math.ceil(cd);
    if (n !== tickN) { tickN = n; if (n) audio.play('tick', n); }
    if (game.over && (overT -= dt) <= 0) finish();
  }
  view.draw(game, mode === 'paused' || mode === 'draft' ? 0 : dt, mode, hover);
  if (mode !== 'title') hud();
}

// ---- input ----
const cv = $('#cv');
const point = e => { hover = view.toWorld(e.clientX, e.clientY); if (mode === 'play' && !game.targeting) game.aim(hover[0]); };
let held = null;                                     // touch: drag to aim, lift to drop
addEventListener('pointermove', e => { if (e.isPrimary) point(e); });
cv.addEventListener('pointerdown', e => {
  audio.unlock(); if (!e.isPrimary || e.button || mode !== 'play') return;
  point(e);
  if (game.targeting) { if (!game.target(...hover)) audio.play('deny'); }
  else if (e.pointerType === 'mouse') game.drop();
  else { held = e.pointerId; try { cv.setPointerCapture(held); } catch { /* pointer already gone */ } }
});
cv.addEventListener('pointerup', e => { if (e.pointerId === held) { held = null; if (mode === 'play' && !game.targeting) { point(e); game.drop(); } } });
cv.addEventListener('pointercancel', () => { held = null; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('touchmove', e => { if (!e.target.closest?.('.ownedlist')) e.preventDefault(); }, { passive: false });
addEventListener('wheel', e => { if (!e.target.closest?.('.ownedlist')) e.preventDefault(); }, { passive: false });

function useSlot(i) { if (mode === 'play' && !game.useSlot(i)) audio.play('deny'); hud(); }
function toggleMute() { muted = !muted; store.set('muted', muted); audio.setMuted(muted); muteIcon(); }
function muteIcon() {
  $('#mute').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="${muted ? 'M16 9l5 6M21 9l-5 6' : 'M16 9q2 3 0 6M18.5 6.5q4 5.5 0 11'}" style="fill:none;stroke-width:2;stroke-linecap:round"/></svg>`;
  $('#mute').setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  audio.unlock();
  if (b.dataset.card) return choose(+b.dataset.card);
  if (b.dataset.slot) { audio.play('click'); useSlot(+b.dataset.slot); b.blur(); return; }
  if (b.id === 'mute') toggleMute(); else if (b.id === 'pause') pause();
  audio.play('click');
  ({ play: start, restart: start, resume, title: toTitle })[b.dataset.act]?.();
});
document.addEventListener('pointerover', e => {
  const b = e.pointerType === 'mouse' && e.target.closest?.('button:not(:disabled)');
  if (b && !b.contains(e.relatedTarget)) audio.play('hover');
});
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), onBtn = document.activeElement?.tagName === 'BUTTON';
  if (k.startsWith('arrow') || (k === ' ' && !onBtn)) e.preventDefault();
  if (k === 'arrowleft' || k === 'a') keys.left = true;
  if (k === 'arrowright' || k === 'd') keys.right = true;
  if (e.repeat) return;
  audio.unlock();
  if (k === 'm') toggleMute();
  if (k === 'escape' || k === 'p') { if (game.targeting && mode === 'play') game.targeting = null; else if (mode === 'paused') resume(); else pause(); }
  if ((k === ' ' || k === 'arrowdown') && mode === 'play' && !onBtn) game.drop();
  if (k >= '1' && k <= '3') { if (mode === 'draft') choose(k - 1); else useSlot(k - 1); }
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (k === 'arrowleft' || k === 'a') keys.left = false; if (k === 'arrowright' || k === 'd') keys.right = false; });
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); audio.suspend(document.hidden); last = 0; });

function relayout() { view.layout($('#stage').getBoundingClientRect()); hud(true); }
addEventListener('resize', relayout);
new ResizeObserver(relayout).observe($('#stage'));

audio.setMuted(muted); muteIcon(); toTitle(); relayout(); requestAnimationFrame(frame);
if (location.hash === '#debug') window.atom = { game, view, setMode, finish };

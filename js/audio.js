// All sound is synthesized. Nothing is created until the first user gesture.
let ac, out, wet, noiseBuf, muted = false, lastClink = 0, clinks = 0;
const SCALE = [0, 2, 4, 7, 9]; // major pentatonic: any run of merges sounds musical

export function unlock() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5;
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.8;
    out.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const n = noiseBuf.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 1.1, ac.sampleRate); // small glassy room
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    }
    const conv = ac.createConvolver(); conv.buffer = ir;
    wet = ac.createGain(); wet.gain.value = 0.22;
    wet.connect(conv); conv.connect(out);
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
export function setMuted(m) { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.02); }
export function suspend(s) { if (ac) (s ? ac.suspend() : ac.resume()).catch(() => {}); }

const live = () => ac && ac.state === 'running' && !muted;

function tone(f, { t = 0, d = 0.2, g = 0.2, type = 'sine', to, a = 0.003, rev = true } = {}) {
  const s = ac.currentTime + t, o = ac.createOscillator(), v = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, s);
  if (to) o.frequency.exponentialRampToValueAtTime(to, s + d);
  v.gain.setValueAtTime(0.0001, s);
  v.gain.linearRampToValueAtTime(g, s + a);
  v.gain.exponentialRampToValueAtTime(0.0001, s + a + d);
  o.connect(v); v.connect(out); if (rev) v.connect(wet);
  o.start(s); o.stop(s + a + d + 0.03);
}
function noise({ t = 0, d = 0.1, g = 0.2, f = 2000, to, q = 1, type = 'bandpass' } = {}) {
  const s = ac.currentTime + t, n = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain();
  n.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, s);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, s + d);
  v.gain.setValueAtTime(g, s); v.gain.exponentialRampToValueAtTime(0.0001, s + d);
  n.connect(fl); fl.connect(v); v.connect(out);
  n.start(s, Math.random() * 0.5); n.stop(s + d + 0.02);
}
const deg = n => 440 * Math.pow(2, (SCALE[n % 5] + 12 * Math.floor(n / 5) - 9) / 12); // from C4

const S = {
  drop() { noise({ d: 0.025, g: 0.16, f: 3200, q: 2 }); tone(330, { to: 190, d: 0.07, g: 0.13, rev: false }); },
  clink(v, tier) {
    const now = ac.currentTime;
    if (now - lastClink > 0.12) clinks = 0;
    if (now - lastClink < 0.018 || clinks > 5) return;
    lastClink = now; clinks++;
    const g = Math.min(0.075, v / 11000), f = 3100 / (1 + tier * 0.17) * (0.96 + Math.random() * 0.08);
    tone(f, { d: 0.11, g }); tone(f * 2.76, { d: 0.05, g: g * 0.45 }); tone(f * 5.4, { d: 0.025, g: g * 0.2 });
  },
  merge(tier, combo) {
    const n = Math.min(combo - 1, 14), f = deg(n);
    tone(f, { d: 0.45, g: 0.17, type: 'triangle' });
    tone(f * 2, { d: 0.3, g: 0.08 }); tone(f * 3.01, { d: 0.16, g: 0.035 });
    tone(deg(n + 2), { t: 0.055, d: 0.4, g: 0.09 });
    tone(210 - tier * 14, { to: 50, d: 0.1 + tier * 0.03, g: 0.12 + tier * 0.018, rev: false });
    if (tier >= 6) { noise({ d: 0.3, g: 0.07, f: 900, to: 5000 }); tone(f / 2, { d: 0.8, g: 0.1, type: 'triangle' }); }
  },
  nova() { for (let i = 0; i < 10; i++) tone(deg(i), { t: i * 0.045, d: 0.9, g: 0.1, type: 'triangle' }); tone(110, { to: 28, d: 1.2, g: 0.4 }); noise({ d: 1, g: 0.2, f: 6000, to: 200 }); },
  hover() { tone(1500, { d: 0.02, g: 0.025, rev: false }); },
  click() { tone(880, { d: 0.045, g: 0.09 }); noise({ d: 0.015, g: 0.09, f: 4500 }); },
  draft() { [4, 6, 7, 9].forEach((n, i) => tone(deg(n), { t: i * 0.07, d: 0.4, g: 0.1, type: 'triangle' })); noise({ d: 0.35, g: 0.04, f: 1500, to: 8000 }); },
  pick() { [5, 9, 12].forEach((n, i) => tone(deg(n), { t: i * 0.05, d: 0.35, g: 0.12 })); },
  deny() { tone(190, { d: 0.09, g: 0.1, type: 'triangle', rev: false }); },
  tick(n) { tone(n <= 1 ? 1180 : 940, { d: 0.09, g: 0.16, type: 'triangle' }); },
  over() { [9, 7, 5, 2, 0].forEach((n, i) => tone(deg(n) / 2, { t: i * 0.13, d: 0.6, g: 0.14, type: 'triangle' })); tone(90, { t: 0.5, to: 38, d: 0.9, g: 0.25 }); },
  zap() { noise({ d: 0.35, g: 0.24, f: 7000, to: 700, q: 3 }); tone(1900, { to: 110, d: 0.28, g: 0.07, type: 'sawtooth' }); },
  shake() { for (let i = 0; i < 9; i++) noise({ t: i * 0.13, d: 0.11, g: 0.2, f: 170 + Math.random() * 140, q: 2 }); },
  raise() { tone(300, { to: 1200, d: 0.25, g: 0.11, type: 'triangle' }); tone(deg(9), { t: 0.2, d: 0.4, g: 0.12 }); },
  wild() { [3, 6, 8, 11].forEach((n, i) => tone(deg(n), { t: i * 0.035, d: 0.25, g: 0.08 })); },
  pulse() { tone(70, { to: 260, d: 0.7, g: 0.18, type: 'triangle' }); tone(105, { to: 390, d: 0.7, g: 0.07 }); },
};
export function play(name, ...a) { if (live()) S[name](...a); }

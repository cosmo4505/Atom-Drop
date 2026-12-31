// Static game data: atom tiers and the perk pool.

export const W = 460;          // chamber interior width (world units)
export const H = 640;          // chamber floor
export const LINE = 104;       // danger line
export const EMIT_Y = 44;      // centre of the held atom

export const TIERS = [
  null,
  { name: 'Hydrogen',  sym: 'H',  r: 15,  color: '#27b9ee' },
  { name: 'Helium',    sym: 'He', r: 21,  color: '#ff6aa9' },
  { name: 'Carbon',    sym: 'C',  r: 29,  color: '#4d5b75' },
  { name: 'Oxygen',    sym: 'O',  r: 37,  color: '#ee3b3b' },
  { name: 'Neon',      sym: 'Ne', r: 47,  color: '#9450f2' },
  { name: 'Silicon',   sym: 'Si', r: 58,  color: '#0fae8b' },
  { name: 'Iron',      sym: 'Fe', r: 71,  color: '#a5553a' },
  { name: 'Gold',      sym: 'Au', r: 85,  color: '#efb70c' },
  { name: 'Uranium',   sym: 'U',  r: 101, color: '#6cc71c' },
  { name: 'Supernova', sym: '',   r: 120, color: '#ff8a1c' },
];
export const MAX_TIER = 10;
export const SPAWN_WEIGHTS = [0, 30, 26, 22, 14, 8]; // only tiers 1-5 come out of the emitter
export const WILD_R = 25;
export const SLOTS = 3;

export const PERKS = {
  // Permanent upgrades
  shrink:   { sym: 'Cn', name: 'Compact Nuclei',  max: 3, desc: 'All atoms shrink by 8%.' },
  magnet:   { sym: 'Sf', name: 'Strong Force',    max: 3, desc: 'Matching atoms gently pull toward each other.' },
  combo:    { sym: 'Cr', name: 'Chain Reaction',  max: 4, desc: 'Every combo step is worth +25% more score.' },
  window:   { sym: 'Hl', name: 'Long Half-Life',  max: 3, desc: 'Combos last 0.6 seconds longer.' },
  preview:  { sym: 'Fs', name: 'Foresight',       max: 2, desc: 'See one more drop ahead.' },
  bounce:   { sym: 'El', name: 'Elastic Shells',  max: 2, desc: 'Atoms bounce more and find new partners.' },
  heavy:    { sym: 'Dm', name: 'Dense Matter',    max: 2, desc: 'Atoms fall harder and pack down tighter.' },
  catalyst: { sym: 'Ct', name: 'Catalyst',        max: 3, desc: 'Merges give 20% more Fusion Charge.' },
  enrich:   { sym: 'En', name: 'Enriched Feed',   max: 2, desc: 'The emitter drops far less Hydrogen.' },
  crit:     { sym: 'Cm', name: 'Critical Mass',   max: 3, desc: '+8% chance for a merge to jump two tiers.' },
  shock:    { sym: 'Sw', name: 'Shockwave',       max: 1, desc: 'Merges into Neon or higher vaporize nearby Hydrogen.' },
  stable:   { sym: 'St', name: 'Stable Field',    max: 2, desc: 'Atoms can sit above the line 1.5 seconds longer.' },
  heavypay: { sym: 'Ry', name: 'Rich Yield',      max: 2, desc: 'Merges into Silicon or higher score +50%.' },
  gift:     { sym: 'Cp', name: 'Capacitor',       max: 1, desc: 'Every 5th combo step puts a random ability in a free slot.' },
  // One-time abilities
  zap:      { sym: 'Zp', name: 'Zap',       active: true, desc: 'Vaporize all Hydrogen and Helium.' },
  shake:    { sym: 'Sk', name: 'Shake',     active: true, desc: 'Rattle the chamber to settle the gaps.' },
  upgrade:  { sym: 'Up', name: 'Transmute', active: true, desc: 'Pick an atom and raise it one tier.', target: 'Pick an atom to raise one tier' },
  wild:     { sym: 'Wc', name: 'Wildcard',  active: true, desc: 'Your held atom merges with anything it touches.' },
  extract:  { sym: 'Ex', name: 'Extract',   active: true, desc: 'Pick an atom and remove it.', target: 'Pick an atom to remove' },
  pulse:    { sym: 'Mg', name: 'Magnetize', active: true, desc: 'Pull matching atoms together for 3 seconds.' },
  // Only offered when nothing else is left
  bonus:    { sym: 'Re', name: 'Residual Energy', max: Infinity, filler: true, desc: 'Bank 2,500 points.' },
};

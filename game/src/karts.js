// karts.js — the eight racers, their swappable parts, and kart physics.
// THE MECHANIC: every item hit swaps one part (engine, tires or wing)
// between attacker and victim. Parts carry their donor's colour and stats,
// so mid-race you literally start driving like the rivals you stole from.

export const PART_KINDS = ['engine', 'tires', 'wing'];
export const PART_LABEL = { engine: 'ENGINE', tires: 'TIRES', wing: 'WING' };

// Each racer's stock parts are tuned differently: steal a part, steal a feel.
export const RACERS = [
  { name: 'YOU',    body: '#e33f4e', helmet: '#ffd23f', engine: 1.00, tires: 1.00, wing: 1.00, skill: 1.00 },
  { name: 'PIPPA',  body: '#2f9e6e', helmet: '#ffffff', engine: 0.97, tires: 1.10, wing: 0.95, skill: 0.985 },
  { name: 'BORO',   body: '#3a6fd8', helmet: '#ffd23f', engine: 1.09, tires: 0.92, wing: 0.97, skill: 0.975 },
  { name: 'ZELDA-9',body: '#8b4fd8', helmet: '#7ef0d4', engine: 1.02, tires: 1.02, wing: 1.10, skill: 0.99 },
  { name: 'MOSS',   body: '#e8871e', helmet: '#2e6b34', engine: 0.94, tires: 1.06, wing: 1.06, skill: 0.965 },
  { name: 'KIKO',   body: '#17b6c9', helmet: '#ff8fb3', engine: 1.05, tires: 0.97, wing: 1.02, skill: 0.98 },
  { name: 'DUCHESS',body: '#f2f2f2', helmet: '#e33f4e', engine: 1.07, tires: 1.04, wing: 0.93, skill: 0.995 },
  { name: 'TINY',   body: '#ffd23f', helmet: '#3a6fd8', engine: 0.92, tires: 1.13, wing: 1.04, skill: 0.955 },
];

let nextId = 0;

/** A fresh kart on the grid with its own stock parts fitted. */
export function createKart(rosterIndex, isPlayer) {
  const r = RACERS[rosterIndex];
  const part = kind => ({ kind, donor: rosterIndex, colour: r.body, power: r[kind] });
  return {
    id: nextId++, roster: rosterIndex, name: r.name, body: r.body, helmet: r.helmet,
    skill: r.skill, isPlayer: !!isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0,
    parts: { engine: part('engine'), tires: part('tires'), wing: part('wing') },
    frac: 0, total: 0, lap: 1, place: rosterIndex + 1, finished: false, finishTime: 0,
    item: null, itemCount: 0, boost: 0, spin: 0, shield: 0, star: 0, shrink: 0,
    driftCharge: 0, drifting: false, driftDir: 0, offRoad: false, onDirt: false,
    aiTimer: 0, aiLat: 0, itemTimer: 2 + rosterIndex, swapFlash: 0, lastSwap: null,
    wheelSpin: 0, squash: 0,
  };
}

/** Handling numbers derived from whichever parts are currently fitted. */
export function kartStats(kart) {
  const e = kart.parts.engine.power, t = kart.parts.tires.power, w = kart.parts.wing.power;
  return {
    topSpeed: 452 * e * (kart.shrink > 0 ? 0.72 : 1),
    accel: 395 * e,
    grip: 8.2 * t,                       // how fast sideways slide dies
    turn: 2.35 * (0.85 + 0.15 * t),
    driftTurn: 1.62 * t,                  // base rotation while drifting
    boostPower: 1.38 * w,                // top-speed multiplier while boosting
    offRoadSpeed: 205 * w,               // wing keeps you quick on grass/dirt
  };
}

/**
 * Swap one part kind between two karts. Returns a description for the HUD
 * banner, or null if they already hold each other's part of that kind.
 */
export function swapPart(a, b, kind) {
  if (a === b) return null;
  const held = a.parts[kind];
  a.parts[kind] = b.parts[kind];
  b.parts[kind] = held;
  a.swapFlash = 1.2; b.swapFlash = 1.2;
  a.lastSwap = { kind, from: b.name, colour: a.parts[kind].colour };
  b.lastSwap = { kind, from: a.name, colour: b.parts[kind].colour };
  return { kind, aName: a.name, bName: b.name, colour: a.parts[kind].colour };
}

/** Spin a kart exactly once: one full turn, speed scrubbed, brief no-control. */
export function spinKart(kart) {
  if (kart.shield > 0 || kart.star > 0 || kart.spin > 0) return false;
  kart.spin = 0.85;
  kart.vx *= 0.25; kart.vy *= 0.25;
  kart.driftCharge = 0;
  return true;
}

/**
 * One physics step. input = {throttle:-1..1, steer:-1..1, drift:bool}.
 * Velocity is split into forward/sideways parts; tires kill the sideways
 * part (grip), drifting lets it live and charges a mini-turbo on release.
 */
export function stepKart(kart, input, dt, events) {
  const st = kartStats(kart);
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let side = -kart.vx * fy + kart.vy * fx;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * (Math.PI * 2 / 0.85);       // exactly one revolution
    fwd *= Math.exp(-2.2 * dt); side *= Math.exp(-3 * dt);
  } else {
    const speedFrac = Math.min(1, Math.abs(fwd) / 220);
    const wantDrift = input.drift && Math.abs(input.steer) > 0.1 && fwd > 190;
    if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(input.steer); }
    if (kart.drifting && (!input.drift || fwd < 120)) {
      kart.drifting = false;
      if (kart.driftCharge > 0.55) {               // release = mini-turbo
        kart.boost = Math.max(kart.boost, 0.55 + kart.driftCharge * 0.5);
        events.push({ type: 'miniturbo', kart });
      }
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      kart.driftCharge = Math.min(1.4, kart.driftCharge + dt * 0.9);
      // Drift rotation plus steering trim: counter-steer to hold a line,
      // steer in to tighten it. Never a free spin.
      kart.angle += (kart.driftDir * st.driftTurn + input.steer * 0.95) * dt * (0.5 + 0.5 * speedFrac);
    } else {
      kart.angle += input.steer * st.turn * dt * speedFrac * (fwd < 0 ? -1 : 1);
    }
    // AI rubber-banding (set in ai.js) nudges the cap, never the player.
    const rubber = kart.isPlayer ? 1 : (kart.rubber || 1);
    const cap = (kart.boost > 0 || kart.star > 0 ? st.topSpeed * st.boostPower
      : kart.offRoad && !kart.onDirt ? st.offRoadSpeed : st.topSpeed) * rubber;
    if (input.throttle > 0) fwd += st.accel * input.throttle * dt * (fwd < cap ? 1 : 0.15);
    if (input.throttle < 0) fwd += (fwd > 10 ? -520 : -190) * dt;   // brake, then reverse
    if (kart.boost > 0 || kart.star > 0) fwd += 620 * dt;
    fwd -= fwd * (kart.offRoad && !kart.onDirt ? 0.9 : 0.22) * dt; // drag
    if (fwd > cap) fwd = Math.max(cap, fwd - 260 * dt);
    if (fwd < -150) fwd = -150;
  }

  const gripRate = kart.drifting ? st.grip * 0.16 : st.grip;
  side *= Math.exp(-gripRate * dt);
  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwd - nfy * side;
  kart.vy = nfy * fwd + nfx * side;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = fwd;
  kart.wheelSpin += fwd * dt * 0.09;
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.star = Math.max(0, kart.star - dt);
  kart.shrink = Math.max(0, kart.shrink - dt);
  kart.swapFlash = Math.max(0, kart.swapFlash - dt);
  kart.squash = Math.max(0, kart.squash - dt * 4);
}

/** Soft circle collision: karts shove each other, never overlap or stick. */
export function collideKarts(a, b, events) {
  const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, min = 44;
  if (d2 === 0 || d2 >= min * min) return;
  const d = Math.sqrt(d2), push = (min - d) / 2, ux = dx / d, uy = dy / d;
  a.x -= ux * push; a.y -= uy * push;
  b.x += ux * push; b.y += uy * push;
  const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
  if (rel < 0) {
    a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
    b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
    a.squash = b.squash = 1;
    events.push({ type: 'bump', kart: a, other: b });
    // A star kart barging through spins and swaps, like any other hit.
    if (a.star > 0 && spinKart(b)) events.push({ type: 'hit', attacker: a, victim: b, via: 'Comet Crown' });
    if (b.star > 0 && spinKart(a)) events.push({ type: 'hit', attacker: b, victim: a, via: 'Comet Crown' });
  }
}

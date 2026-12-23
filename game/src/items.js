// items.js — item boxes, the eight pickups, projectiles and slicks.
// Every damaging item routes through registerHit(), which spins the victim
// once AND swaps a part with the attacker: that swap is the whole game.

import { PART_KINDS, spinKart, swapPart } from './karts.js';

export const ITEMS = {
  tonic:  { name: 'Turbo Tonic',  icon: 'flame',  colour: '#ff7a2f', blurb: 'Instant boost' },
  seeker: { name: 'Seeker Spark', icon: 'bolt',   colour: '#ffd23f', blurb: 'Homes in, spins + swaps' },
  triple: { name: 'Triple Sparks',icon: 'triple', colour: '#ffe97a', blurb: 'Three seekers' },
  slick:  { name: 'Slick Blob',   icon: 'blob',   colour: '#3a3f4a', blurb: 'Drop it behind you' },
  shield: { name: 'Bubble Shield',icon: 'bubble', colour: '#7ad7ff', blurb: 'Blocks one hit' },
  crown:  { name: 'Comet Crown',  icon: 'crown',  colour: '#ff8fb3', blurb: 'Fast, untouchable, barges' },
  storm:  { name: 'Static Storm', icon: 'storm',  colour: '#b18cff', blurb: 'Shrinks everyone ahead' },
  magnet: { name: 'Part Magnet',  icon: 'magnet', colour: '#2fd6a3', blurb: 'Steal-swap with the leader' },
};
export const ITEM_KEYS = Object.keys(ITEMS);

/** Comeback-weighted roll: leaders get defence, trailers get the fireworks. */
export function rollItem(place, rng = Math.random) {
  const table = place <= 2
    ? ['tonic', 'slick', 'shield', 'seeker', 'tonic', 'slick']
    : place <= 5
      ? ['seeker', 'tonic', 'slick', 'shield', 'magnet', 'triple']
      : ['crown', 'storm', 'triple', 'magnet', 'tonic', 'seeker', 'crown'];
  return table[Math.floor(rng() * table.length)];
}

/**
 * The one true hit path. Shield pops instead; otherwise the victim spins
 * exactly once and a part changes hands. Part kind rotates so a long duel
 * gradually rebuilds both karts out of each other.
 */
export function registerHit(state, attacker, victim, via) {
  if (!attacker || !victim || attacker === victim || victim.finished) return;
  if (victim.shield > 0) {
    victim.shield = 0;
    state.events.push({ type: 'blocked', kart: victim, other: attacker, via });
    return;
  }
  if (!spinKart(victim)) return;
  const kind = PART_KINDS[(state.hitCount = (state.hitCount || 0) + 1) % PART_KINDS.length];
  const swap = swapPart(attacker, victim, kind);
  state.events.push({ type: 'swap', attacker, victim, via, swap });
  burst(state, victim.x, victim.y, swap ? swap.colour : '#ffffff', 22);
}

/** Coloured particle burst (also used for pickups, boosts and confetti). */
export function burst(state, x, y, colour, count = 14, speed = 190) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.45 + Math.random() * 0.55, maxLife: 1, colour,
      size: 2.5 + Math.random() * 4.5, grav: 260,
    });
  }
}

/** Fire the kart's held item. Returns true if something was used. */
export function useItem(state, kart) {
  if (!kart.item || kart.spin > 0 || kart.finished) return false;
  const key = kart.item;
  if (key === 'triple' && kart.itemCount > 1) kart.itemCount -= 1; else kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  state.events.push({ type: 'use', kart, item: key });
  if (key === 'tonic') { kart.boost = Math.max(kart.boost, 1.5); burst(state, kart.x, kart.y, '#ff7a2f', 16, 150); }
  if (key === 'shield') kart.shield = 9;
  if (key === 'crown') { kart.star = 6.5; kart.boost = Math.max(kart.boost, 6.5); }
  if (key === 'slick') {
    state.slicks.push({ x: kart.x - fx * 46, y: kart.y - fy * 46, owner: kart, age: 0, wobble: Math.random() * 9 });
  }
  if (key === 'seeker' || key === 'triple') {
    state.projectiles.push({
      x: kart.x + fx * 34, y: kart.y + fy * 34, angle: kart.angle,
      speed: 620, owner: kart, life: 6, target: null,
    });
  }
  if (key === 'storm') {
    for (const other of state.karts) {
      if (other !== kart && other.total > kart.total && other.shield <= 0) {
        other.shrink = 5; burst(state, other.x, other.y, '#b18cff', 12, 130);
      }
    }
    state.events.push({ type: 'storm', kart });
  }
  if (key === 'magnet') {
    const leader = [...state.karts].sort((a, b) => b.total - a.total)[0];
    if (leader && leader !== kart) {
      const kind = PART_KINDS[Math.floor(Math.random() * PART_KINDS.length)];
      const swap = swapPart(kart, leader, kind);
      state.events.push({ type: 'swap', attacker: kart, victim: leader, via: 'Part Magnet', swap, magnet: true });
      burst(state, kart.x, kart.y, '#2fd6a3', 20);
      burst(state, leader.x, leader.y, '#2fd6a3', 20);
    } else kart.boost = Math.max(kart.boost, 1.2);
  }
  return true;
}

/** Pick up item boxes, age slicks/projectiles, resolve their hits. */
export function stepItems(state, dt) {
  for (const box of state.track.boxes) {
    if (!box.active) { box.timer -= dt; if (box.timer <= 0) box.active = true; continue; }
    for (const kart of state.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.active = false; box.timer = 4.5;
        kart.item = rollItem(kart.place, state.rng);
        kart.itemCount = kart.item === 'triple' ? 3 : 1;
        state.events.push({ type: 'pickup', kart, item: kart.item });
        burst(state, box.x, box.y, ITEMS[kart.item].colour, 14, 160);
        break;
      }
    }
  }
  for (const slick of state.slicks) slick.age += dt;
  state.slicks = state.slicks.filter(slick => {
    if (slick.age > 22) return false;
    for (const kart of state.karts) {
      if (kart === slick.owner && slick.age < 1.2) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 34) {
        registerHit(state, slick.owner, kart, 'Slick Blob');
        return false;
      }
    }
    return true;
  });
  state.projectiles = state.projectiles.filter(p => {
    p.life -= dt;
    if (p.life <= 0) return false;
    // Home on the nearest racer ahead of the owner; turn rate is capped so
    // a hard drift around a corner can genuinely shake a Seeker Spark off.
    let best = null, bestScore = Infinity;
    for (const kart of state.karts) {
      if (kart === p.owner || kart.finished) continue;
      const d = Math.hypot(kart.x - p.x, kart.y - p.y);
      const score = d + Math.max(0, p.owner.total - kart.total) * 900;
      if (score < bestScore) { bestScore = score; best = kart; }
    }
    p.target = best;
    if (best) {
      const want = Math.atan2(best.y - p.y, best.x - p.x);
      let diff = want - p.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
    }
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;
    if (Math.random() < 0.75) {
      state.particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.3, maxLife: 0.3,
        colour: '#ffd23f', size: 3.5, grav: 0 });
    }
    for (const kart of state.karts) {
      if (kart === p.owner) continue;
      if (Math.hypot(kart.x - p.x, kart.y - p.y) < 36) {
        registerHit(state, p.owner, kart, 'Seeker Spark');
        return false;
      }
    }
    return true;
  });
  for (const pt of state.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += pt.grav * dt;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);
}

// ai.js — rival drivers: racing lines, drift decisions, item timing,
// and gentle rubber-banding so the pack stays a pack worth fighting in.

import { sampleAt } from './track.js';
import { useItem } from './items.js';

/**
 * Produce one frame of driving input for an AI kart. Rivals aim at a point
 * ahead on the spline, shifted toward the inside of the coming bend (a real
 * racing line), drift when the bend is sharp, and fire items with intent:
 * seekers only with a target in range, slicks only with someone behind.
 */
export function aiInput(state, kart, dt) {
  kart.aiTimer -= dt;
  if (kart.aiTimer <= 0) {
    kart.aiTimer = 1.4 + Math.random() * 1.6;
    kart.aiLat = (Math.random() * 2 - 1) * 30;    // personal line preference
  }
  // Pure-pursuit: aim a speed-scaled distance up the road, not at the nose.
  const lookAhead = (95 + Math.abs(kart.speed) * 0.34) / state.track.length;
  const ahead = sampleAt(state.track, kart.frac + lookAhead, kart.offRoad ? 0 : kart.aiLat);
  const far = sampleAt(state.track, kart.frac + lookAhead * 2.4, 0);
  // Bend sharpness from heading change; rivals brake/drift for real corners.
  let bend = far.angle - ahead.angle;
  while (bend > Math.PI) bend -= Math.PI * 2;
  while (bend < -Math.PI) bend += Math.PI * 2;

  const want = Math.atan2(ahead.y - kart.y, ahead.x - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const steer = Math.max(-1, Math.min(1, diff * 2.6));
  const sharp = Math.abs(bend) > 0.72 && kart.speed > 340;
  let throttle = Math.abs(diff) > 1.3 ? 0.3 : sharp && !kart.drifting ? 0.8 : 1;
  // Stuck recovery: if barely moving while trying, reverse out and re-aim.
  kart.stuckTimer = Math.abs(kart.speed) < 42 && kart.spin <= 0 ? (kart.stuckTimer || 0) + dt : 0;
  if (kart.stuckTimer > 1.1) {
    throttle = -1;
    if (kart.stuckTimer > 1.9) kart.stuckTimer = 0;
  }

  // Rubber-banding: trailing rivals find a little pace, runaway leaders
  // ease off a touch. Small enough that skill and items still decide it.
  const player = state.karts[0];
  const gap = player.total - kart.total;          // laps behind the player
  kart.rubber = Math.max(0.94, Math.min(1.07, 1 + gap * 0.55)) * kart.skill;

  kart.itemTimer -= dt;
  if (kart.item && kart.itemTimer <= 0 && state.phase === 'race') {
    const someoneAhead = state.karts.some(o => o !== kart && o.total > kart.total && o.total - kart.total < 0.05);
    const someoneBehind = state.karts.some(o => o !== kart && o.total < kart.total && kart.total - o.total < 0.03);
    const sensible =
      kart.item === 'tonic' || kart.item === 'shield' || kart.item === 'crown' ||
      ((kart.item === 'seeker' || kart.item === 'triple' || kart.item === 'magnet' || kart.item === 'storm') && someoneAhead) ||
      (kart.item === 'slick' && someoneBehind);
    if (sensible && useItem(state, kart)) kart.itemTimer = 4.5 + Math.random() * 5;
    else kart.itemTimer = 0.6;
  }
  // Drift only into a bend that is actually turning the way we steer, and
  // release (collecting the mini-turbo) once the nose points at the exit.
  const drift = (sharp && Math.sign(bend) === Math.sign(steer) && Math.abs(diff) > 0.18) ||
    (kart.drifting && Math.abs(diff) > 0.22 && kart.driftCharge < 1.15);
  return { throttle, steer, drift };
}

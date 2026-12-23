// main.js — PARTSWAP GP game orchestration: states (menu, countdown,
// race, pause, results), the fixed-step simulation, camera, event banners
// and sounds, plus deterministic screenshot scenes via ?shot=grid|race|
// item|finish so the entry screenshots are real renders of this code.

import { TRACKS, buildTrack, sampleAt, nearestOnTrack, fracDelta, seededRandom } from './track.js';
import { RACERS, createKart, stepKart, collideKarts, swapPart, PART_KINDS, PART_LABEL } from './karts.js';
import { ITEMS, useItem, stepItems, burst } from './items.js';
import { aiInput } from './ai.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { prerenderTrack, drawWorld } from './render.js';
import { drawHud, drawMenu, drawCountdown, drawPause, drawResults, ordinal } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const LAPS = 3;

const state = {
  phase: 'menu', time: 0, raceTime: 0, countdown: 0, laps: LAPS,
  trackIndex: 0, track: null, trackCanvas: null, menuTracks: TRACKS.map(buildTrack),
  karts: [], projectiles: [], slicks: [], particles: [], skids: [], events: [],
  banner: null, hitCount: 0, rng: Math.random, frozen: false, buttons: [],
  cam: { x: 1300, y: 900, scale: 0.42 },
};

function setBanner(text, sub = null, colour = null, seconds = 2.6) {
  state.banner = { text, sub, colour, timer: seconds };
}

/** Put all eight karts on the starting grid, player at the back. */
function placeOnGrid() {
  const order = [6, 3, 2, 5, 1, 4, 7, 0];       // roster indices, front to back
  order.forEach((roster, slot) => {
    const kart = state.karts[roster];
    const row = Math.floor(slot / 2), col = slot % 2;
    const frac = -0.0035 - row * 0.0075;
    const spot = sampleAt(state.track, frac, col === 0 ? -44 : 44);
    Object.assign(kart, {
      x: spot.x, y: spot.y, angle: spot.angle, vx: 0, vy: 0, speed: 0,
      frac: ((frac % 1) + 1) % 1, total: frac, lap: 1, place: slot + 1,
      finished: false, finishTime: 0, item: null, itemCount: 0,
      boost: 0, spin: 0, shield: 0, star: 0, shrink: 0, driftCharge: 0, drifting: false,
    });
  });
}

/** Start a fresh race on a track: new karts, stock parts, countdown. */
function startRace(trackIndex) {
  state.trackIndex = trackIndex;
  state.track = buildTrack(TRACKS[trackIndex]);
  state.trackCanvas = prerenderTrack(state.track);
  state.karts = RACERS.map((_, i) => createKart(i, i === 0));
  state.projectiles = []; state.slicks = []; state.particles = [];
  state.skids = []; state.events = []; state.hitCount = 0;
  state.raceTime = 0; state.countdown = 3.2; state.phase = 'countdown';
  state.banner = null;
  placeOnGrid();
  const player = state.karts[0];
  state.cam = { x: player.x, y: player.y - 60, scale: 0.94 };
  setBanner(state.track.def.name.toUpperCase(), 'Hit a rival — steal their parts!', '#ffd23f', 3.4);
}

function toMenu() {
  state.phase = 'menu';
  state.track = state.menuTracks[0];
  state.trackCanvas = prerenderTrack(state.track);
  state.karts = RACERS.map((_, i) => createKart(i, i === 0));
  placeOnGrid();
  state.projectiles = []; state.slicks = []; state.particles = []; state.skids = [];
  state.cam = { x: 1300, y: 900, scale: 0.42 };
}

/** Rank karts: finished first by time, then by lap progress. */
function updatePlaces() {
  const ranked = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  ranked.forEach((kart, i) => { kart.place = i + 1; });
}

/** Turn simulation events into banners, sounds and confetti. */
function processEvents() {
  for (const ev of state.events) {
    const player = state.karts[0];
    if (ev.type === 'hit') {                     // star barge from collideKarts
      const kind = PART_KINDS[(state.hitCount = (state.hitCount || 0) + 1) % PART_KINDS.length];
      const swap = swapPart(ev.attacker, ev.victim, kind);
      state.events.push({ type: 'swap', attacker: ev.attacker, victim: ev.victim, via: ev.via, swap });
    } else if (ev.type === 'swap' && ev.swap) {
      if (ev.attacker === player) {
        setBanner(`PART SWAP! ${PART_LABEL[ev.swap.kind]} ⇄ ${ev.victim.name}`,
          `Your ${ev.swap.kind} now drives like ${ev.victim.name}'s`, ev.swap.colour);
        audio.swap();
      } else if (ev.victim === player) {
        setBanner(`${ev.attacker.name} STOLE YOUR ${PART_LABEL[ev.swap.kind]}!`,
          'Hit them back to take a part in return', ev.swap.colour);
        audio.hit();
      } else if (Math.hypot(ev.victim.x - player.x, ev.victim.y - player.y) < 700) {
        audio.swap();
      }
    } else if (ev.type === 'pickup' && ev.kart === player) {
      setBanner(ITEMS[ev.item].name.toUpperCase(), ITEMS[ev.item].blurb + ' — Space to use', ITEMS[ev.item].colour, 1.8);
      audio.pickup();
    } else if (ev.type === 'use') {
      if (ev.kart === player) {
        if (ev.item === 'tonic' || ev.item === 'crown') audio.boost();
        else if (ev.item === 'seeker' || ev.item === 'triple') audio.fire();
        else audio.click();
      }
    } else if (ev.type === 'blocked' && ev.kart === player) {
      setBanner('SHIELD BLOCKED IT!', 'No spin, no part stolen', '#7ad7ff', 1.8);
      audio.blocked();
    } else if (ev.type === 'miniturbo' && ev.kart === player) {
      audio.boost();
    } else if (ev.type === 'storm' && ev.kart !== player) {
      setBanner('STATIC STORM!', 'Everyone ahead shrinks — catch them!', '#b18cff', 2);
    }
  }
  state.events = [];
}

/** One simulation tick: inputs, physics, progress, laps, items, collisions. */
function stepRace(dt) {
  state.raceTime += dt;
  const drive = input.drive();
  if (drive.item && state.phase === 'race') useItem(state, state.karts[0]);

  for (const kart of state.karts) {
    let kartInput;
    if (kart.finished) {
      kartInput = aiInput(state, kart, dt);       // victory lap cruise
      kartInput.throttle = 0.55;
    } else if (kart.isPlayer && !state.autoDrive) {
      kartInput = drive;
    } else {
      kartInput = aiInput(state, kart, dt);
    }
    const prevX = kart.x, prevY = kart.y, prevFrac = kart.frac;
    stepKart(kart, kartInput, dt, state.events);
    const near = nearestOnTrack(state.track, kart.x, kart.y, prevFrac);
    kart.frac = near.frac;
    kart.offRoad = !near.onRoad;
    kart.onDirt = near.onDirt;
    if (state.phase === 'race') {
      const beforeLap = Math.floor(kart.total);
      kart.total += fracDelta(prevFrac, near.frac);
      kart.lap = Math.max(1, Math.min(LAPS, Math.floor(kart.total) + 1));
      if (kart.isPlayer && Math.floor(kart.total) > beforeLap && kart.total > 0 && !kart.finished) {
        if (kart.total >= LAPS) { /* handled below */ }
        else if (kart.lap === LAPS) { setBanner('FINAL LAP!', 'Bring it home — in their parts', '#ffd23f'); audio.lap(); }
        else { setBanner(`LAP ${kart.lap}/${LAPS}`, null, '#2fd6a3', 1.8); audio.lap(); }
      }
      if (!kart.finished && kart.total >= LAPS) {
        kart.finished = true;
        kart.finishTime = state.raceTime;
        burst(state, kart.x, kart.y, '#ffd23f', 42, 320);
        burst(state, kart.x, kart.y, kart.body, 30, 260);
        if (kart.isPlayer) {
          updatePlaces();
          state.phase = 'finished';
          audio.finish(kart.place === 1);
          setBanner(kart.place === 1 ? 'YOU WIN!' : `${ordinal(kart.place)} PLACE`, null, '#ffd23f', 4);
        }
      }
    }
    // Skid marks + dust while drifting or off-road.
    if ((kart.drifting && kart.speed > 200) || (kart.offRoad && kart.speed > 260)) {
      state.skids.push({ x1: prevX, y1: prevY, x2: kart.x, y2: kart.y, life: 7 });
      if (state.skids.length > 700) state.skids.splice(0, state.skids.length - 700);
      if (Math.random() < 0.5) {
        state.particles.push({
          x: kart.x - Math.cos(kart.angle) * 26, y: kart.y - Math.sin(kart.angle) * 26,
          vx: -kart.vx * 0.25, vy: -kart.vy * 0.25 - 30, life: 0.5, maxLife: 0.5,
          colour: kart.offRoad ? '#c9b083' : '#e8ecfa', size: 4.5, grav: -60,
        });
      }
    }
  }
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      collideKarts(state.karts[i], state.karts[j], state.events);
    }
  }
  stepItems(state, dt);
  for (const mark of state.skids) mark.life -= dt;
  state.skids = state.skids.filter(m => m.life > 0);
  updatePlaces();
  processEvents();
}

/** Camera follows the player with look-ahead, clamped to the world. */
function updateCamera(dt) {
  const player = state.karts[0];
  const targetScale = state.phase === 'menu' ? 0.42 : state.phase === 'countdown' ? 0.94 : 1.0;
  state.cam.scale += (targetScale - state.cam.scale) * Math.min(1, dt * 2.2);
  let tx = 1300, ty = 900;
  if (state.phase !== 'menu') {
    tx = player.x + player.vx * 0.32;
    ty = player.y + player.vy * 0.32;
  }
  const k = Math.min(1, dt * 4.5);
  state.cam.x += (tx - state.cam.x) * k;
  state.cam.y += (ty - state.cam.y) * k;
  const halfW = 640 / state.cam.scale, halfH = 360 / state.cam.scale;
  state.cam.x = Math.max(halfW - 160, Math.min(2600 - halfW + 160, state.cam.x));
  state.cam.y = Math.max(halfH - 120, Math.min(1800 - halfH + 120, state.cam.y));
}

function handleMetaKeys() {
  if (input.wasPressed('KeyM')) {
    const muted = audio.toggleMute();
    setBanner(muted ? 'SOUND OFF' : 'SOUND ON', null, '#7ad7ff', 1.2);
  }
  if (state.phase === 'menu') {
    for (let i = 0; i < 3; i++) {
      if (input.wasPressed(`Digit${i + 1}`)) { audio.unlock(); audio.click(); startRace(i); }
    }
    const click = input.takeClick();
    if (click) {
      audio.unlock();
      const hit = state.buttons.find(b => click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h);
      if (hit) { audio.click(); startRace(hit.index); }
    }
  } else if (state.phase === 'race' || state.phase === 'countdown') {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) state.phase = 'paused';
    if (input.wasPressed('KeyR')) startRace(state.trackIndex);
  } else if (state.phase === 'paused') {
    if (input.wasPressed('KeyP')) state.phase = 'race';
    if (input.wasPressed('KeyR')) startRace(state.trackIndex);
    if (input.wasPressed('Escape')) toMenu();
  } else if (state.phase === 'finished') {
    if (input.wasPressed('Enter')) startRace(state.trackIndex);
    if (input.wasPressed('Escape')) toMenu();
    const click = input.takeClick();
    if (click) startRace(state.trackIndex);
  }
}

let last = performance.now();
let countBeeped = 4;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.frozen) { render(); return; }
  state.time += dt;
  handleMetaKeys();
  if (state.banner) state.banner.timer -= dt;

  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown);
    if (after !== before && after >= 1 && after <= 3) audio.count(false);
    if (state.countdown <= 0) {
      state.phase = 'race';
      audio.count(true);
      setBanner('GO!', 'First hit steals a part', '#2fd66e', 1.6);
    }
    updateCamera(dt);
  } else if (state.phase === 'race' || state.phase === 'finished') {
    const steps = 2;
    for (let i = 0; i < steps; i++) stepRace(dt / steps);
    updateCamera(dt);
  } else if (state.phase === 'menu') {
    state.cam.x = 1300 + Math.sin(state.time * 0.07) * 130;
    state.cam.y = 900 + Math.cos(state.time * 0.05) * 70;
  }
  audio.engine(state.karts[0] ? state.karts[0].speed : 0,
    state.phase === 'race' || state.phase === 'countdown');
  render();
}

function render() {
  ctx.clearRect(0, 0, 1280, 720);
  drawWorld(ctx, state, state.cam);
  if (state.phase === 'menu') {
    state.buttons = drawMenu(ctx, state, TRACKS);
  } else {
    drawHud(ctx, state);
    if (state.phase === 'countdown') drawCountdown(ctx, state);
    if (state.phase === 'paused') drawPause(ctx);
    if (state.phase === 'finished') drawResults(ctx, state);
  }
}

/* ---------- deterministic screenshot scenes (real renders, frozen) ---------- */

function fitPart(kart, kind, donorRoster) {
  const donor = RACERS[donorRoster];
  kart.parts[kind] = { kind, donor: donorRoster, colour: donor.body, power: donor[kind] };
}

function stageKart(roster, frac, lat, lapBase, extra = {}) {
  const kart = state.karts[roster];
  const spot = sampleAt(state.track, frac, lat);
  Object.assign(kart, {
    x: spot.x, y: spot.y, angle: spot.angle + (extra.angleOff || 0),
    vx: Math.cos(spot.angle) * (extra.speed || 380),
    vy: Math.sin(spot.angle) * (extra.speed || 380),
    speed: extra.speed || 380, frac, total: lapBase + frac,
    lap: Math.min(LAPS, lapBase + 1), finished: false,
  }, extra.fields || {});
  return kart;
}

function seedSkidsAndDust(rng) {
  for (const kart of state.karts) {
    for (let i = 1; i <= 7; i++) {
      const back = i * 17;
      state.skids.push({
        x1: kart.x - Math.cos(kart.angle) * back, y1: kart.y - Math.sin(kart.angle) * back + 12,
        x2: kart.x - Math.cos(kart.angle) * (back - 17), y2: kart.y - Math.sin(kart.angle) * (back - 17) + 12,
        life: 7 - i * 0.7,
      });
    }
  }
  for (let i = 0; i < 46; i++) {
    const kart = state.karts[Math.floor(rng() * 8)];
    state.particles.push({
      x: kart.x + (rng() - 0.5) * 130, y: kart.y + (rng() - 0.5) * 110,
      vx: (rng() - 0.5) * 60, vy: -30 - rng() * 50, life: 0.4 + rng() * 0.5, maxLife: 0.9,
      colour: ['#ffd23f', '#ffffff', kart.body][i % 3], size: 2.5 + rng() * 4, grav: 140,
    });
  }
}

function setupShot(kind) {
  const rng = seededRandom(20261223);
  state.rng = rng;
  state.frozen = true;
  state.time = 8.25;
  if (kind === 'grid') {
    startRace(0);
    state.phase = 'countdown'; state.countdown = 2.35; state.raceTime = 0;
    state.banner = null;
    const player = state.karts[0];
    state.cam = { x: player.x + 30, y: player.y - 120, scale: 0.96 };
  } else if (kind === 'race') {
    startRace(0);
    state.phase = 'race'; state.raceTime = 74.42; state.banner = null;
    stageKart(6, 0.152, -38, 1, { fields: { boost: 1.2 } });
    stageKart(3, 0.143, 42, 1, { fields: { shield: 6 } });
    const player = stageKart(0, 0.133, -16, 1, { fields: { item: 'seeker', itemCount: 1, boost: 1.1, drifting: true, driftCharge: 0.8 } });
    stageKart(2, 0.126, 48, 1, {});
    stageKart(1, 0.118, -52, 1, { fields: { boost: 0.9 } });
    stageKart(5, 0.110, 30, 1, {});
    stageKart(4, 0.101, -30, 1, {});
    stageKart(7, 0.093, 44, 1, {});
    fitPart(player, 'engine', 2);            // BORO's engine, visibly blue
    fitPart(player, 'tires', 1);             // PIPPA's tires, visibly green
    const slickSpot = sampleAt(state.track, 0.141, -58);
    state.slicks.push({ x: slickSpot.x, y: slickSpot.y, owner: state.karts[3], age: 3, wobble: 2 });
    const boltSpot = sampleAt(state.track, 0.123, -34);
    state.projectiles.push({ x: boltSpot.x, y: boltSpot.y, angle: boltSpot.angle, speed: 620, owner: state.karts[1], life: 4, target: player });
    seedSkidsAndDust(rng);
    updatePlaces();
    state.cam = { x: player.x + 40, y: player.y - 10, scale: 1.0 };
  } else if (kind === 'item') {
    startRace(1);
    state.phase = 'race'; state.raceTime = 96.18;
    stageKart(6, 0.318, -30, 1, { fields: { shield: 7 } });
    const victim = stageKart(2, 0.306, 34, 1, { angleOff: 0.9, speed: 120, fields: { spin: 0.5, swapFlash: 1.1, lastSwap: { kind: 'engine', from: 'YOU', colour: '#e33f4e' } } });
    const player = stageKart(0, 0.293, -14, 1, { fields: { item: 'triple', itemCount: 2, boost: 0.8, swapFlash: 1.1, lastSwap: { kind: 'engine', from: 'BORO', colour: '#3a6fd8' } } });
    stageKart(3, 0.284, 52, 1, { fields: { boost: 1.0 } });
    stageKart(1, 0.275, -48, 1, {});
    stageKart(5, 0.266, 26, 1, { fields: { star: 4, boost: 2 } });
    stageKart(4, 0.256, -24, 1, {});
    stageKart(7, 0.247, 46, 1, {});
    fitPart(player, 'engine', 2);
    fitPart(player, 'wing', 3);
    fitPart(victim, 'engine', 0);
    state.slicks.push({ x: player.x - 120, y: player.y + 130, owner: player, age: 2, wobble: 5 });
    state.projectiles.push({ x: player.x + 120, y: player.y - 60, angle: player.angle, speed: 620, owner: player, life: 4, target: victim });
    burst(state, victim.x, victim.y, '#3a6fd8', 26, 240);
    seedSkidsAndDust(rng);
    updatePlaces();
    setBanner('PART SWAP! ENGINE ⇄ BORO', "Your engine now drives like BORO's", '#3a6fd8', 9);
    state.cam = { x: player.x + 30, y: player.y + 10, scale: 1.0 };
  } else if (kind === 'finish') {
    startRace(2);
    state.phase = 'finished'; state.raceTime = 158.63; state.banner = null;
    const player = stageKart(0, 0.0015, -10, 3, { fields: { finished: true, finishTime: 158.63, boost: 1.4, item: null } });
    stageKart(6, 0.986, 40, 2, { fields: { boost: 1.0 } });
    stageKart(3, 0.978, -44, 2, { fields: { shield: 5 } });
    stageKart(2, 0.968, 24, 2, {});
    stageKart(1, 0.958, -28, 2, { fields: { boost: 0.8 } });
    stageKart(5, 0.947, 48, 2, {});
    stageKart(4, 0.936, -50, 2, {});
    stageKart(7, 0.924, 30, 2, {});
    fitPart(player, 'engine', 6);
    fitPart(player, 'tires', 7);
    fitPart(player, 'wing', 3);
    for (const colour of ['#ffd23f', '#ff5d7a', '#2fd6a3', '#7ad7ff']) {
      burst(state, player.x + (rng() - 0.5) * 260, player.y - 120 + (rng() - 0.5) * 160, colour, 30, 300);
    }
    seedSkidsAndDust(rng);
    updatePlaces();
    state.cam = { x: player.x + 130, y: player.y - 40, scale: 1.0 };
  }
  render();
}

state.autoDrive = params.has('auto');
const shot = params.get('shot');
if (shot && ['grid', 'race', 'item', 'finish'].includes(shot)) {
  document.body.classList.add('shot');
  setupShot(shot);
}
else if (params.has('track')) startRace(Math.max(0, Math.min(2, Number(params.get('track')) || 0)));
else toMenu();
window.__partswap = state;                 // handy for console debugging
requestAnimationFrame(frame);

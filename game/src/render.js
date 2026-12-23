// render.js — all drawing: a pre-rendered painted circuit (grass, ponds,
// kerbs, grandstand, trees), then live karts, items, particles and weather
// of dust and skid marks on top. Karts wear their parts: engine block,
// tire stripes and rear wing are coloured by whichever racer donated them.

import { ROAD_HALF, WORLD, seededRandom } from './track.js';
import { ITEMS } from './items.js';

export function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function traceLoop(ctx, track) {
  ctx.beginPath();
  track.samples.forEach((s, i) => i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y));
  ctx.closePath();
}

/** Paint the whole circuit once onto an offscreen canvas at world size. */
export function prerenderTrack(track) {
  const t = track.def.theme;
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const ctx = c.getContext('2d');
  const rng = seededRandom(track.def.id.length * 7919 + 13);

  const ground = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  ground.addColorStop(0, t.ground); ground.addColorStop(1, t.ground2);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  // Mown stripes + speckle so the infield never reads as flat colour.
  ctx.save();
  ctx.globalAlpha = 0.10; ctx.fillStyle = '#ffffff';
  for (let x = -WORLD.h; x < WORLD.w; x += 260) {
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + 130, 0); ctx.lineTo(x + 130 + WORLD.h * 0.4, WORLD.h);
    ctx.lineTo(x + WORLD.h * 0.4, WORLD.h); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.07)';
    ctx.fillRect(rng() * WORLD.w, rng() * WORLD.h, 3 + rng() * 7, 2 + rng() * 4);
  }
  // Ponds with sandy rims.
  for (const [px, py, rx, ry] of track.def.ponds) {
    ctx.fillStyle = t.sand;
    ctx.beginPath(); ctx.ellipse(px, py, rx + 26, ry + 20, 0.3, 0, Math.PI * 2); ctx.fill();
    const water = ctx.createRadialGradient(px - rx * 0.3, py - ry * 0.4, 20, px, py, rx);
    water.addColorStop(0, '#9fe2ff'); water.addColorStop(0.45, t.water); water.addColorStop(1, '#1d5f8f');
    ctx.fillStyle = water;
    ctx.beginPath(); ctx.ellipse(px, py, rx, ry, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(px + (rng() - 0.5) * rx, py + (rng() - 0.5) * ry, 26 + rng() * 44, 7 + rng() * 8, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Dirt shortcut first (under the asphalt joins), with tyre tracks.
  for (const cut of track.shortcuts) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = t.dirt; ctx.lineWidth = cut.half * 2;
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 7; ctx.setLineDash([26, 20]);
    const dx = cut.bx - cut.ax, dy = cut.by - cut.ay, m = Math.hypot(dx, dy) || 1;
    for (const off of [-24, 24]) {
      ctx.beginPath();
      ctx.moveTo(cut.ax - dy / m * off, cut.ay + dx / m * off);
      ctx.lineTo(cut.bx - dy / m * off, cut.by + dx / m * off);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Signpost at the cut entrance: the shortcut you find by trying.
    ctx.fillStyle = '#6b4a2c';
    ctx.fillRect(cut.ax - 4, cut.ay - 58, 8, 58);
    ctx.fillStyle = t.accent;
    roundedRect(ctx, cut.ax - 52, cut.ay - 96, 104, 38, 8); ctx.fill();
    ctx.fillStyle = '#22263a'; ctx.font = 'bold 21px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('SHORTCUT!', cut.ax, cut.ay - 70);
  }
  // Kerbs: two dashed strokes offset by half a dash = red/white blocks.
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  traceLoop(ctx, track);
  ctx.strokeStyle = t.kerbB; ctx.lineWidth = ROAD_HALF * 2 + 30; ctx.stroke();
  ctx.strokeStyle = t.kerbA; ctx.lineWidth = ROAD_HALF * 2 + 30;
  ctx.setLineDash([54, 54]); ctx.stroke(); ctx.setLineDash([]);
  // Asphalt with a lighter racing-line sheen down the middle.
  traceLoop(ctx, track);
  ctx.strokeStyle = t.road; ctx.lineWidth = ROAD_HALF * 2; ctx.stroke();
  traceLoop(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = ROAD_HALF * 1.15; ctx.stroke();
  for (let i = 0; i < 2600; i++) {
    const s = track.samples[Math.floor(rng() * track.samples.length)];
    const lat = (rng() * 2 - 1) * (ROAD_HALF - 8);
    ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.10)';
    ctx.fillRect(s.x + s.nx * lat, s.y + s.ny * lat, 4, 3);
  }
  // Edge lines + dashed centre line.
  for (const off of [-ROAD_HALF + 7, ROAD_HALF - 7]) {
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const x = s.x + s.nx * off, y = s.y + s.ny * off;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = t.roadEdge; ctx.lineWidth = 6; ctx.stroke();
  }
  traceLoop(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 5;
  ctx.setLineDash([34, 40]); ctx.stroke(); ctx.setLineDash([]);
  drawStartLine(ctx, track);
  drawGrandstand(ctx, track, rng);
  drawTrees(ctx, track, rng);
  return c;
}

function drawStartLine(ctx, track) {
  const s = track.samples[0];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  const cols = 8, rows = 3, cw = (ROAD_HALF * 2) / cols, ch = 15;
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    ctx.fillStyle = (r + col) % 2 ? '#14161f' : '#f7f7f7';
    ctx.fillRect(-ch * rows / 2 + r * ch, -ROAD_HALF + col * cw, ch, cw);
  }
  ctx.restore();
  // Gantry banner over the line.
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  ctx.fillStyle = '#22263a';
  ctx.fillRect(-14, -ROAD_HALF - 64, 12, 64);
  ctx.fillRect(-14, ROAD_HALF, 12, 64);
  const grad = ctx.createLinearGradient(0, -ROAD_HALF - 64, 0, ROAD_HALF + 64);
  grad.addColorStop(0, '#e33f4e'); grad.addColorStop(0.5, '#ffd23f'); grad.addColorStop(1, '#2f9e6e');
  ctx.fillStyle = grad;
  roundedRect(ctx, -30, -ROAD_HALF - 58, 46, ROAD_HALF * 2 + 116, 10); ctx.fill();
  ctx.fillStyle = '#14161f';
  ctx.font = 'bold 30px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillText('PARTSWAP GP', 0, 11);
  ctx.restore();
  ctx.restore();
}

function drawGrandstand(ctx, track, rng) {
  const s = track.samples[10];
  const gx = s.x + s.nx * -(ROAD_HALF + 150), gy = s.y + s.ny * -(ROAD_HALF + 150);
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  roundedRect(ctx, -170, -52, 360, 128, 12); ctx.fill();
  ctx.fillStyle = '#39406b';
  roundedRect(ctx, -180, -64, 360, 128, 12); ctx.fill();
  const crowd = ['#ffd23f', '#ff8fb3', '#7ad7ff', '#ffffff', '#ff7a2f', '#2fd6a3'];
  for (let row = 0; row < 5; row++) {
    ctx.fillStyle = row % 2 ? '#454e80' : '#4e5890';
    ctx.fillRect(-168, -54 + row * 23, 336, 20);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-160 + i * 7.8 + rng() * 3, -44 + row * 23 + rng() * 4, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#e33f4e';
  ctx.beginPath();
  ctx.moveTo(-196, -64); ctx.lineTo(196, -64); ctx.lineTo(160, -104); ctx.lineTo(-160, -104);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(track.def.name.toUpperCase(), 0, -76);
  // Bunting flags toward the track.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = crowd[i % crowd.length];
    const fx = -165 + i * 30;
    ctx.beginPath();
    ctx.moveTo(fx, 70); ctx.lineTo(fx + 22, 70); ctx.lineTo(fx + 11, 94);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawTrees(ctx, track, rng) {
  const t = track.def.theme;
  let placed = 0, guard = 0;
  while (placed < 150 && guard++ < 2600) {
    const x = 60 + rng() * (WORLD.w - 120), y = 60 + rng() * (WORLD.h - 120);
    let clear = true;
    for (let i = 0; i < track.samples.length; i += 6) {
      const s = track.samples[i];
      if (Math.hypot(x - s.x, y - s.y) < ROAD_HALF + 58) { clear = false; break; }
    }
    if (!clear) continue;
    for (const cut of track.shortcuts) {
      const mx = (cut.ax + cut.bx) / 2, my = (cut.ay + cut.by) / 2;
      if (Math.hypot(x - mx, y - my) < 190) { clear = false; break; }
    }
    if (!clear) continue;
    const gs = track.samples[10];           // keep trees off the grandstand
    if (Math.hypot(x - (gs.x - gs.nx * (ROAD_HALF + 150)), y - (gs.y - gs.ny * (ROAD_HALF + 150))) < 260) continue;
    const r = 22 + rng() * 26;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(x + r * 0.35, y + r * 0.5, r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.tree;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.treeTop;
    ctx.beginPath(); ctx.arc(x - r * 0.28, y - r * 0.3, r * 0.66, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.arc(x - r * 0.42, y - r * 0.46, r * 0.3, 0, Math.PI * 2); ctx.fill();
    if (rng() < 0.3) {
      ctx.fillStyle = track.def.theme.accent;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + (rng() - 0.5) * r * 1.4, y + (rng() - 0.5) * r * 1.4, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    placed++;
  }
  // Flowers sprinkled on the infield.
  const petals = ['#ffffff', '#ffd23f', '#ff8fb3'];
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = petals[Math.floor(rng() * 3)];
    ctx.beginPath();
    ctx.arc(rng() * WORLD.w, rng() * WORLD.h, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Item-box cube: rainbow faces, a bold star, gentle bob and glow. */
export function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3 + box.spin) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 24 - bob, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  glow.addColorStop(0, 'rgba(255,240,170,0.85)');
  glow.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(time * 2 + box.spin) * 0.16);
  const faces = ['#ff5d7a', '#ffd23f', '#2fd6a3', '#3a9fd8'];
  faces.forEach((colour, i) => {
    ctx.fillStyle = colour;
    const a = i * Math.PI / 2 + time * 0.7;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 27, Math.sin(a) * 27);
    ctx.lineTo(Math.cos(a + Math.PI / 2) * 27, Math.sin(a + Math.PI / 2) * 27);
    ctx.closePath(); ctx.fill();
  });
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  roundedRect(ctx, -27, -27, 54, 54, 10); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('?', 0, 13);
  ctx.restore();
}

/** One kart, top-down: shadow, wheels, body, donor-coloured parts, driver. */
export function drawKart(ctx, kart, time) {
  const shrinkScale = kart.shrink > 0 ? 0.68 : 1;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(5, 9, 34 * shrinkScale, 22 * shrinkScale, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);
  ctx.scale(shrinkScale * (1 + kart.squash * 0.06), shrinkScale * (1 - kart.squash * 0.08));

  // Boost flames read instantly: layered teardrops behind the exhausts.
  if (kart.boost > 0 || kart.star > 0) {
    const flick = 1 + Math.sin(time * 42 + kart.id * 7) * 0.3;
    for (const off of [-10, 10]) {
      const grad = ctx.createLinearGradient(-30, off, -30 - 58 * flick, off);
      grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.45, '#ff9a2f'); grad.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-28, off - 7);
      ctx.quadraticCurveTo(-30 - 58 * flick, off, -28, off + 7);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels with donor-coloured tire stripes.
  for (const [wx, wy] of [[19, -21], [19, 21], [-19, -22], [-19, 22]]) {
    ctx.fillStyle = '#191c26';
    roundedRect(ctx, wx - 10, wy - 6, 20, 12, 5); ctx.fill();
    ctx.fillStyle = kart.parts.tires.colour;
    ctx.fillRect(wx - 10, wy - 2, 20, 4);
    ctx.fillStyle = '#cfd6e4';
    ctx.beginPath(); ctx.arc(wx, wy, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // Rear wing in the donor's colour, on two struts.
  ctx.fillStyle = '#22263a';
  ctx.fillRect(-34, -16, 7, 5); ctx.fillRect(-34, 11, 7, 5);
  ctx.fillStyle = kart.parts.wing.colour;
  roundedRect(ctx, -40, -27, 11, 54, 5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-40, -27, 11, 7);
  // Body shell with nose cone and side pods.
  const body = ctx.createLinearGradient(-30, -20, 34, 20);
  body.addColorStop(0, kart.body); body.addColorStop(1, shade(kart.body, -38));
  ctx.fillStyle = body;
  roundedRect(ctx, -30, -19, 62, 38, 15); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(26, -13); ctx.lineTo(46, 0); ctx.lineTo(26, 13); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(kart.body, 34);
  roundedRect(ctx, -6, -24, 30, 9, 4); ctx.fill();
  roundedRect(ctx, -6, 15, 30, 9, 4); ctx.fill();
  // Engine block behind the seat, coloured by its donor, with exhausts.
  ctx.fillStyle = kart.parts.engine.colour;
  roundedRect(ctx, -31, -12, 17, 24, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  roundedRect(ctx, -31, -12, 17, 24, 5); ctx.stroke();
  ctx.fillStyle = '#9aa3b8';
  ctx.fillRect(-36, -13, 7, 6); ctx.fillRect(-36, 7, 7, 6);
  // Seat, driver suit, helmet with visor stripe.
  ctx.fillStyle = '#22263a';
  roundedRect(ctx, -14, -13, 24, 26, 8); ctx.fill();
  ctx.fillStyle = shade(kart.body, 18);
  ctx.beginPath(); ctx.arc(-1, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(1, 0, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22263a';
  roundedRect(ctx, 4, -8, 7, 16, 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath(); ctx.arc(-2, -4, 3.4, 0, Math.PI * 2); ctx.fill();
  // Racing number on the nose.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(kart.roster + 1), 31, 5);
  ctx.restore();

  // Name plate + swap flash ring + shield bubble, unrotated.
  if (kart.swapFlash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, kart.swapFlash);
    ctx.strokeStyle = kart.lastSwap ? kart.lastSwap.colour : '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(kart.x, kart.y, 52 - kart.swapFlash * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (kart.shield > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(122,215,255,0.20)';
    ctx.strokeStyle = 'rgba(180,235,255,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 47, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(kart.x - 17, kart.y - 20, 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (kart.star > 0) {
    ctx.save();
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 26px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 5 + i * (Math.PI * 2 / 3);
      ctx.fillText('★', kart.x + Math.cos(a) * 46, kart.y + Math.sin(a) * 30 - 14);
    }
    ctx.restore();
  }
  ctx.save();
  ctx.font = kart.isPlayer ? 'bold 17px Trebuchet MS, sans-serif' : 'bold 14px Trebuchet MS, sans-serif';
  const label = kart.isPlayer ? '▼ YOU' : kart.name;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? 'rgba(227,63,78,0.92)' : 'rgba(20,22,31,0.72)';
  roundedRect(ctx, kart.x - w / 2, kart.y - 66, w, 23, 11); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.fillText(label, kart.x, kart.y - 49);
  ctx.restore();
}

/** Lighten (positive) or darken a #rrggbb colour by an amount. */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = v => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt), g = clamp(((n >> 8) & 255) + amt), b = clamp((n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

/** Slick blob: glossy dark puddle with a warning sheen. */
export function drawSlick(ctx, slick, time) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  const wob = 1 + Math.sin(time * 4 + slick.wobble) * 0.06;
  ctx.scale(wob, 1 / wob);
  ctx.fillStyle = 'rgba(18,18,28,0.88)';
  ctx.beginPath(); ctx.ellipse(0, 0, 30, 21, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,90,200,0.45)';
  ctx.beginPath(); ctx.ellipse(-7, -5, 17, 9, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-11, -8, 7, 3.4, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Seeker Spark projectile: a crackling bolt orb that reads before it hits. */
export function drawProjectile(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 38);
  glow.addColorStop(0, 'rgba(255,240,170,0.95)');
  glow.addColorStop(1, 'rgba(255,180,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(p.angle);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(17, 0); ctx.lineTo(2, -11); ctx.lineTo(6, -2); ctx.lineTo(-13, 9);
  ctx.lineTo(-4, 1); ctx.lineTo(-9, 12); ctx.lineTo(8, 4);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

/** Draw the world through the camera: circuit, marks, items, karts, dust. */
export function drawWorld(ctx, state, cam) {
  ctx.save();
  ctx.translate(640, 360);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(state.trackCanvas, 0, 0);
  // Skid marks left by drifting.
  ctx.strokeStyle = 'rgba(15,15,22,0.42)';
  ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (const mark of state.skids) {
    ctx.globalAlpha = Math.min(0.85, mark.life / 6);
    ctx.beginPath(); ctx.moveTo(mark.x1, mark.y1); ctx.lineTo(mark.x2, mark.y2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const slick of state.slicks) drawSlick(ctx, slick, state.time);
  for (const box of state.track.boxes) if (box.active) drawItemBox(ctx, box, state.time);
  for (const p of state.projectiles) drawProjectile(ctx, p, state.time);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, state.time);
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Drifting cloud shadows sweep the circuit for depth.
  ctx.save();
  ctx.fillStyle = 'rgba(20,30,60,0.10)';
  for (let i = 0; i < 4; i++) {
    const cx = ((state.time * 26 + i * 430) % 1700) - 220;
    const cy = 120 + i * 165 + Math.sin(state.time * 0.3 + i) * 30;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 230, 62, 0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 130, cy + 26, 160, 48, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

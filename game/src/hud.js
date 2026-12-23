// hud.js — race HUD (position, lap counter, minimap, item slot, fitted
// parts), plus menu, countdown, pause and results overlays. The parts
// chips are the mechanic made visible: each chip wears its donor's colour.

import { roundedRect } from './render.js';
import { ITEMS } from './items.js';
import { PART_KINDS, PART_LABEL } from './karts.js';
import { WORLD } from './track.js';

export const ordinal = n => n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
export const formatTime = s => {
  const m = Math.floor(s / 60), sec = Math.floor(s % 60), cs = Math.floor((s % 1) * 100);
  return `${m}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
};

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(16,19,32,${alpha})`;
  roundedRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
  roundedRect(ctx, x, y, w, h, 14); ctx.stroke();
}

/** Small drawn icon for each item, used in the HUD slot and results. */
export function drawItemIcon(ctx, key, x, y, size) {
  const item = ITEMS[key];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 40, size / 40);
  ctx.fillStyle = item.colour;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  if (item.icon === 'flame') {
    ctx.beginPath();
    ctx.moveTo(0, -19); ctx.quadraticCurveTo(15, -2, 10, 11);
    ctx.quadraticCurveTo(6, 20, 0, 20); ctx.quadraticCurveTo(-13, 17, -11, 3);
    ctx.quadraticCurveTo(-9, -8, 0, -19); ctx.fill(); ctx.stroke();
  } else if (item.icon === 'bolt' || item.icon === 'triple' || item.icon === 'storm') {
    const bolts = item.icon === 'triple' ? [-13, 0, 13] : [0];
    for (const off of bolts) {
      ctx.beginPath();
      ctx.moveTo(off + 6, -19); ctx.lineTo(off - 8, 3); ctx.lineTo(off - 1, 3);
      ctx.lineTo(off - 6, 19); ctx.lineTo(off + 10, -3); ctx.lineTo(off + 2, -3);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else if (item.icon === 'blob') {
    ctx.beginPath(); ctx.ellipse(0, 3, 18, 13, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.ellipse(-6, -2, 6, 3, 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (item.icon === 'bubble') {
    ctx.fillStyle = 'rgba(122,215,255,0.4)';
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-6, -7, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (item.icon === 'crown') {
    ctx.beginPath();
    ctx.moveTo(-17, 13); ctx.lineTo(-17, -8); ctx.lineTo(-6, 2); ctx.lineTo(0, -16);
    ctx.lineTo(7, 2); ctx.lineTo(17, -8); ctx.lineTo(17, 13); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (item.icon === 'magnet') {
    ctx.lineWidth = 10; ctx.strokeStyle = item.colour;
    ctx.beginPath(); ctx.arc(0, -3, 12, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-17, -4, 10, 12); ctx.fillRect(7, -4, 10, 12);
  }
  ctx.restore();
}

/** Minimap: track outline, shortcut, and a coloured dot per racer. */
export function drawMinimap(ctx, state, x, y, w, h) {
  panel(ctx, x, y, w, h, 0.72);
  const sx = v => x + 14 + (v / WORLD.w) * (w - 28);
  const sy = v => y + 14 + (v / WORLD.h) * (h - 28);
  ctx.beginPath();
  state.track.samples.forEach((s, i) => i === 0 ? ctx.moveTo(sx(s.x), sy(s.y)) : ctx.lineTo(sx(s.x), sy(s.y)));
  ctx.closePath();
  ctx.strokeStyle = '#f4f1e6'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#59617c'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.setLineDash([5, 4]);
  for (const cut of state.track.shortcuts) {
    ctx.beginPath(); ctx.moveTo(sx(cut.ax), sy(cut.ay)); ctx.lineTo(sx(cut.bx), sy(cut.by)); ctx.stroke();
  }
  ctx.setLineDash([]);
  const start = state.track.samples[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(sx(start.x) - 5, sy(start.y) - 2, 10, 4);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}


/** Item slot, bottom-right: held item icon, name and count. */
function drawItemSlot(ctx, state, player) {
  panel(ctx, 1052, 548, 210, 156);
  ctx.fillStyle = '#aeb8d8'; ctx.textAlign = 'center';
  ctx.font = 'bold 17px Trebuchet MS, sans-serif';
  ctx.fillText('ITEM  [SPACE]', 1157, 576);
  if (player.item) {
    const pulse = 1 + Math.sin(state.time * 6) * 0.05;
    ctx.save();
    ctx.translate(1157, 622); ctx.scale(pulse, pulse); ctx.translate(-1157, -622);
    drawItemIcon(ctx, player.item, 1157, 622, 74);
    ctx.restore();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 21px Trebuchet MS, sans-serif';
    ctx.fillText(ITEMS[player.item].name + (player.itemCount > 1 ? ` ×${player.itemCount}` : ''), 1157, 688);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
    roundedRect(ctx, 1117, 588, 80, 74, 12); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#aeb8d8'; ctx.font = 'bold 30px Trebuchet MS, sans-serif';
    ctx.fillText('?', 1157, 638);
    ctx.font = 'bold 17px Trebuchet MS, sans-serif';
    ctx.fillText('grab a ? box', 1157, 688);
  }
}

/** The full in-race HUD. */
export function drawHud(ctx, state) {
  const player = state.karts[0];
  // Position + lap counter, top-left, readable at thumbnail size.
  panel(ctx, 18, 16, 252, 104);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 58px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(ordinal(player.place), 36, 76);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px Trebuchet MS, sans-serif';
  ctx.fillText(`/ ${state.karts.length}`, 150, 76);
  ctx.font = 'bold 27px Trebuchet MS, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, state.laps)}/${state.laps}`, 36, 108);
  ctx.fillStyle = '#aeb8d8';
  ctx.font = 'bold 19px Trebuchet MS, sans-serif';
  ctx.fillText(formatTime(state.raceTime), 168, 108);
  // Track name ribbon, top-centre.
  ctx.font = 'bold 20px Trebuchet MS, sans-serif';
  const nameW = ctx.measureText(state.track.def.name.toUpperCase()).width + 44;
  panel(ctx, 640 - nameW / 2, 16, nameW, 40, 0.62);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.fillText(state.track.def.name.toUpperCase(), 640, 44);
  if (state.phase !== 'finished') drawMinimap(ctx, state, 1012, 16, 250, 178);

  // Fitted-parts chips, bottom-left: donor colour + donor name.
  panel(ctx, 18, 566, 372, 138);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
  ctx.font = 'bold 18px Trebuchet MS, sans-serif';
  ctx.fillText('YOUR KART — PARTS FITTED', 36, 594);
  PART_KINDS.forEach((kind, i) => {
    const part = player.parts[kind], cy = 612 + i * 31;
    ctx.fillStyle = part.colour;
    roundedRect(ctx, 36, cy - 17, 30, 22, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
    roundedRect(ctx, 36, cy - 17, 30, 22, 6); ctx.stroke();
    ctx.fillStyle = '#aeb8d8'; ctx.font = 'bold 17px Trebuchet MS, sans-serif';
    ctx.fillText(PART_LABEL[kind], 76, cy);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 17px Trebuchet MS, sans-serif';
    const donor = part.donor === 0 ? 'stock (yours)' : `from ${state.karts[part.donor].name}`;
    ctx.fillText(donor, 160, cy);
    // Power pips: steal stronger parts, watch the pips grow.
    for (let pip = 0; pip < 5; pip++) {
      ctx.fillStyle = pip < Math.round((part.power - 0.88) * 18) ? '#ffd23f' : 'rgba(255,255,255,0.18)';
      ctx.fillRect(300 + pip * 15, cy - 13, 11, 13);
    }
  });

  // Item slot, bottom-right (hidden under the results table at the finish).
  if (state.phase !== 'finished') drawItemSlot(ctx, state, player);
  // Speed + drift charge, bottom-centre.
  const kmh = Math.round(Math.abs(player.speed) * 0.32);
  panel(ctx, 540, 626, 200, 78, 0.62);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.font = 'bold 34px Trebuchet MS, sans-serif';
  ctx.fillText(`${kmh}`, 612, 668);
  ctx.font = 'bold 16px Trebuchet MS, sans-serif'; ctx.fillStyle = '#aeb8d8';
  ctx.fillText('km/h', 668, 668);
  if (player.driftCharge > 0.05 || player.drifting) {
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundedRect(ctx, 556, 680, 168, 12, 6); ctx.fill();
    ctx.fillStyle = player.driftCharge > 0.55 ? '#ff9a2f' : '#7ad7ff';
    roundedRect(ctx, 556, 680, 168 * Math.min(1, player.driftCharge / 1.1), 12, 6); ctx.fill();
  }
  // Live standings strip, left edge under the lap panel.
  panel(ctx, 18, 132, 196, 8 * 27 + 16, 0.6);
  [...state.karts].sort((a, b) => a.place - b.place).forEach((kart, i) => {
    const y = 160 + i * 27;
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(42, y - 6, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd23f' : '#e8ecfa';
    ctx.font = kart.isPlayer ? 'bold 18px Trebuchet MS, sans-serif' : '17px Trebuchet MS, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${kart.place}. ${kart.name}`, 58, y);
  });
  // Controls hint.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 16px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Arrows/WASD drive · Shift drift (release = mini-turbo) · Space item · P pause', 640, 712);
  if (state.banner && state.banner.timer > 0 && state.phase !== 'countdown') drawBanner(ctx, state.banner);
}

function drawBanner(ctx, banner) {
  const alpha = Math.min(1, banner.timer / 0.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = 'bold 34px Trebuchet MS, sans-serif';
  const w = Math.max(430, ctx.measureText(banner.text).width + 70);
  panel(ctx, 640 - w / 2, 108, w, banner.sub ? 92 : 64, 0.85);
  if (banner.colour) {
    ctx.fillStyle = banner.colour;
    roundedRect(ctx, 640 - w / 2, 108, 16, banner.sub ? 92 : 64, 8); ctx.fill();
  }
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.fillText(banner.text, 640, 152);
  if (banner.sub) {
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 21px Trebuchet MS, sans-serif';
    ctx.fillText(banner.sub, 640, 184);
  }
  ctx.restore();
}

/** Countdown lights + big number over the grid. */
export function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  ctx.save();
  panel(ctx, 520, 84, 240, 150, 0.8);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = state.countdown <= 0 ? '#2fd66e' : (3 - n) >= i ? '#e33f4e' : 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.arc(580 + i * 60, 128, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.font = 'bold 64px Trebuchet MS, sans-serif';
  ctx.fillText(state.countdown <= 0 ? 'GO!' : String(n), 640, 216);
  ctx.restore();
}

/** Title / track-select menu. Returns clickable button rectangles. */
export function drawMenu(ctx, state, tracks) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,24,0.45)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.font = 'bold 92px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#14161f';
  ctx.fillText('PARTSWAP GP', 644, 138);
  const grad = ctx.createLinearGradient(340, 0, 940, 0);
  grad.addColorStop(0, '#ff5d7a'); grad.addColorStop(0.5, '#ffd23f'); grad.addColorStop(1, '#2fd6a3');
  ctx.fillStyle = grad;
  ctx.fillText('PARTSWAP GP', 640, 132);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px Trebuchet MS, sans-serif';
  ctx.fillText('Every item hit swaps a part of your kart with the kart you hit —', 640, 182);
  ctx.fillText('so you gradually drive like the racers you stole from.', 640, 216);
  const buttons = [];
  tracks.forEach((track, i) => {
    const x = 130 + i * 360, y = 268, w = 330, h = 252;
    panel(ctx, x, y, w, h, 0.88);
    ctx.fillStyle = track.theme.accent;
    roundedRect(ctx, x, y, w, 16, 8); ctx.fill();
    // Mini outline of the circuit inside its card.
    ctx.save();
    ctx.translate(x + w / 2, y + 118);
    ctx.scale(0.095, 0.095);
    ctx.translate(-WORLD.w / 2, -WORLD.h / 2);
    ctx.beginPath();
    state.menuTracks[i].samples.forEach((s, k) => k === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y));
    ctx.closePath();
    ctx.strokeStyle = '#f4f1e6'; ctx.lineWidth = 46; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = track.theme.road; ctx.lineWidth = 30; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 25px Trebuchet MS, sans-serif';
    ctx.fillText(track.name, x + w / 2, y + 196);
    ctx.fillStyle = '#aeb8d8'; ctx.font = '17px Trebuchet MS, sans-serif';
    wrapText(ctx, track.tagline, x + w / 2, y + 224, w - 36, 21);
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 18px Trebuchet MS, sans-serif';
    ctx.fillText(`Press ${i + 1} or click`, x + w / 2, y + h - 14);
    buttons.push({ x, y, w, h, action: 'track', index: i });
  });
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 21px Trebuchet MS, sans-serif';
  ctx.fillText('8 racers · 3 laps · 8 items · drift mini-turbos · shortcuts on every track', 640, 584);
  ctx.fillStyle = '#cfd6f2'; ctx.font = '19px Trebuchet MS, sans-serif';
  ctx.fillText('Arrows / WASD drive · Shift drift · Space item · hold mouse to steer · P pause · M mute', 640, 620);
  ctx.fillText('Hit a rival, steal their engine, tires or wing. Finish first in a kart built from the whole grid.', 640, 652);
  ctx.restore();
  return buttons;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth && line) {
      ctx.fillText(line.trim(), x, cy); line = ''; cy += lineHeight;
    }
    line += word + ' ';
  }
  ctx.fillText(line.trim(), x, cy);
}

/** Pause overlay. */
export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,24,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 250, 400, 220, 0.92);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.font = 'bold 52px Trebuchet MS, sans-serif';
  ctx.fillText('PAUSED', 640, 330);
  ctx.font = 'bold 21px Trebuchet MS, sans-serif'; ctx.fillStyle = '#cfd6f2';
  ctx.fillText('P resume · R restart race · Esc menu', 640, 382);
  ctx.fillText('Shift drift, release for mini-turbo', 640, 418);
  ctx.restore();
}

/** Results table over the finish-line scene, with the player's final build. */
export function drawResults(ctx, state) {
  const player = state.karts[0];
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,24,0.38)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 742, 92, 470, 536, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = player.place === 1 ? '#ffd23f' : '#ffffff';
  ctx.font = 'bold 54px Trebuchet MS, sans-serif';
  ctx.fillText(player.place === 1 ? 'YOU WIN!' : `${ordinal(player.place)} PLACE`, 977, 162);
  ctx.fillStyle = '#cfd6f2'; ctx.font = 'bold 20px Trebuchet MS, sans-serif';
  ctx.fillText(`${state.track.def.name} · ${formatTime(player.finishTime || state.raceTime)}`, 977, 196);
  [...state.karts].sort((a, b) => a.place - b.place).forEach((kart, i) => {
    const y = 242 + i * 42;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.18)';
      roundedRect(ctx, 772, y - 29, 410, 38, 9); ctx.fill();
    }
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(806, y - 10, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
    ctx.font = kart.isPlayer ? 'bold 23px Trebuchet MS, sans-serif' : '21px Trebuchet MS, sans-serif';
    ctx.fillText(`${kart.place}.  ${kart.name}`, 830, y);
    ctx.textAlign = 'right'; ctx.fillStyle = '#aeb8d8'; ctx.font = '19px Trebuchet MS, sans-serif';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : `lap ${Math.min(kart.lap, state.laps)}`, 1156, y);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 19px Trebuchet MS, sans-serif';
  ctx.fillText('Your final build:', 977, 592);
  PART_KINDS.forEach((kind, i) => {
    const part = player.parts[kind], x = 852 + i * 128;
    ctx.fillStyle = part.colour;
    roundedRect(ctx, x - 52, 604, 104, 30, 8); ctx.fill();
    ctx.fillStyle = '#14161f'; ctx.font = 'bold 15px Trebuchet MS, sans-serif';
    ctx.fillText(`${PART_LABEL[kind]}`, x, 624);
  });
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 20px Trebuchet MS, sans-serif';
  ctx.fillText('Enter race again · Esc menu', 977, 664);
  ctx.restore();
}

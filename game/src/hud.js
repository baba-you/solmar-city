// The HUD, drawn on the main canvas: mission objective, wanted stars, cash, health,
// speed, the minimap, toasts, and the mission log overlay.
import { FONT, PALETTE, VIEW, WORLD } from './config.js';
import { currentTarget, objectiveText, STORY } from './missions.js';

const MINIMAP = { x: VIEW.width - 224, y: 16, w: 208, h: 150 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
}

/** The minimap: the whole city shrunk into the corner, with the player, police, cars and the job marker. */
function drawMinimap(ctx, state) {
  const sx = MINIMAP.w / WORLD.width;
  const sy = MINIMAP.h / WORLD.height;
  panel(ctx, MINIMAP.x - 6, MINIMAP.y - 6, MINIMAP.w + 12, MINIMAP.h + 12);
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h, 4);
  ctx.clip();
  ctx.fillStyle = '#2c4a26';
  ctx.fillRect(MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h);
  // Water at the bottom.
  ctx.fillStyle = '#2568a8';
  ctx.fillRect(MINIMAP.x, MINIMAP.y + (2350 * sy), MINIMAP.w, MINIMAP.h - 2350 * sy);
  // Roads.
  ctx.strokeStyle = '#5a5f66';
  ctx.lineWidth = 2;
  for (const rx of [250, 750, 1250, 1750, 2250, 2750, 3250]) {
    ctx.beginPath();
    ctx.moveTo(MINIMAP.x + rx * sx, MINIMAP.y);
    ctx.lineTo(MINIMAP.x + rx * sx, MINIMAP.y + MINIMAP.h);
    ctx.stroke();
  }
  for (const ry of [250, 650, 1050, 1450, 1850, 2200]) {
    ctx.beginPath();
    ctx.moveTo(MINIMAP.x, MINIMAP.y + ry * sy);
    ctx.lineTo(MINIMAP.x + MINIMAP.w, MINIMAP.y + ry * sy);
    ctx.stroke();
  }
  // The job marker, pulsing.
  const target = currentTarget(state);
  if (target) {
    const pulse = 3 + Math.sin(state.time * 5) * 1.5;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(MINIMAP.x + target.x * sx, MINIMAP.y + target.y * sy, pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  // Traffic cars as grey dots, police as red.
  for (const car of state.cars) {
    if (car.kind === 'player') continue;
    ctx.fillStyle = car.kind === 'police' ? '#ff5a4e' : '#c8c8c8';
    ctx.fillRect(MINIMAP.x + car.x * sx - 1, MINIMAP.y + car.y * sy - 1, 2, 2);
  }
  // The player, white with a dark ring.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(MINIMAP.x + state.player.x * sx, MINIMAP.y + state.player.y * sy, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('SOLMAR CITY', MINIMAP.x - 2, MINIMAP.y + MINIMAP.h + 50);
}

/** Wanted stars, top right under the minimap. */
function drawStars(ctx, state) {
  const y = MINIMAP.y + MINIMAP.h + 32;
  ctx.font = `26px ${FONT}`;
  ctx.textAlign = 'right';
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i < state.wanted ? PALETTE.star : 'rgba(255,255,255,0.25)';
    ctx.fillText('★', VIEW.width - 18 - (4 - i) * 28, y);
  }
  ctx.textAlign = 'left';
}

/** The mission log overlay: the story jobs and the side work, with their state. */
function drawMissionLog(ctx, state) {
  ctx.fillStyle = 'rgba(8, 10, 16, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 340;
  const y = 120;
  const w = 600;
  panel(ctx, x, y, w, 430);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText('MISSION LOG', x + 28, y + 44);
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Solmar City — jobs from Marco and Rosa. Press a number to start or replay a job.', x + 28, y + 70);
  let lineY = y + 112;
  state.mission.done.forEach((done, index) => {
    const job = STORY[index];
    const active = state.mission.active && state.mission.index === index;
    ctx.fillStyle = done ? PALETTE.cash : active ? PALETTE.star : PALETTE.text;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText(`${index + 1}. ${job.name} — $${job.reward}  ${done ? '✓ DONE' : active ? '● ACTIVE' : ''}`, x + 28, lineY);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText(job.brief, x + 28, lineY + 22);
    lineY += 62;
  });
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText('Side work', x + 28, lineY + 8);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `14px ${FONT}`;
  ctx.fillText('Taxi fares: a passenger icon appears on the sidewalk — press E to pick them up.', x + 28, lineY + 34);
  ctx.fillText('Time trials: press T anywhere — 3 checkpoints in 90 seconds for $200.', x + 28, lineY + 58);
  ctx.fillText('Press M or Esc to close.', x + 28, lineY + 92);
}

/** The whole HUD over a playing game. */
export function drawHUD(ctx, state) {
  const player = state.player;
  // Objective, top left.
  const objective = objectiveText(state);
  ctx.font = `bold 16px ${FONT}`;
  const ow = ctx.measureText(objective).width + 28;
  panel(ctx, 14, 14, Math.min(ow, 620), 34);
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'left';
  ctx.fillText(objective, 28, 36);

  drawMinimap(ctx, state);
  drawStars(ctx, state);

  // Cash and health, bottom left.
  panel(ctx, 14, VIEW.height - 64, 210, 50);
  ctx.fillStyle = PALETTE.cash;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(`$${state.cash}`, 28, VIEW.height - 38);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `11px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText('HEALTH', 210, VIEW.height - 40);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#3a3f46';
  roundRect(ctx, 28, VIEW.height - 26, 182, 9, 4);
  ctx.fill();
  ctx.fillStyle = player.health > 30 ? '#7ee081' : '#ff5a4e';
  roundRect(ctx, 28, VIEW.height - 26, Math.max(0, 182 * (player.health / 100)), 9, 4);
  ctx.fill();

  // Speed, bottom right, when driving.
  if (!player.onFoot && player.car) {
    const kmh = Math.round(Math.abs(player.car.speed) * 0.36);
    panel(ctx, VIEW.width - 154, VIEW.height - 64, 140, 50);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 28px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${kmh}`, VIEW.width - 52, VIEW.height - 28);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('km/h', VIEW.width - 26, VIEW.height - 28);
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    panel(ctx, VIEW.width - 294, VIEW.height - 40, 280, 26);
    ctx.fillText('WASD move · E car · Click shoot · Space punch', VIEW.width - 284, VIEW.height - 22);
  }

  // Toasts, bottom centre.
  ctx.textAlign = 'center';
  ctx.font = `15px ${FONT}`;
  state.toasts.forEach((toast, index) => {
    const alpha = toast.t > 3.5 ? Math.max(0, 1 - (toast.t - 3.5)) : 1;
    ctx.globalAlpha = alpha;
    const tw = ctx.measureText(toast.text).width + 28;
    panel(ctx, (VIEW.width - tw) / 2, VIEW.height - 128 - index * 34, tw, 28);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(toast.text, VIEW.width / 2, VIEW.height - 108 - index * 34);
    ctx.globalAlpha = 1;
  });
  ctx.textAlign = 'left';

  if (state.mission.logOpen) drawMissionLog(ctx, state);
}

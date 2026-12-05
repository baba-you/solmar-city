// Drawing only: the world state and the current screen in, pixels out. The camera
// shows a 1280x720 window onto the city; the ground, roads, buildings, beach and sea,
// the cars, the people, the job marker and the particles are all drawn here, and so
// are the title, pause and wasted screens.
import { BEACH_Y, FONT, PALETTE, ROAD_W, ROADS_X, ROADS_Y, VIEW, WATER_Y, WORLD } from './config.js';
import { currentTarget } from './missions.js';
import { drawHUD } from './hud.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  /** The camera transform: world point -> screen point. */
  function cameraTransform(state) {
    const cam = state.camera;
    const scale = cam.zoom;
    const ox = VIEW.width / 2 - cam.x * scale;
    const oy = VIEW.height / 2 - cam.y * scale;
    return { scale, ox, oy };
  }

  /** Convert a screen point to a world point (for mouse aim). */
  function screenToWorld(state, sx, sy) {
    const t = cameraTransform(state);
    return { x: (sx - t.ox) / t.scale, y: (sy - t.oy) / t.scale };
  }

  function drawGround(state) {
    const t = cameraTransform(state);
    const x0 = Math.max(0, (-t.ox / t.scale) - 40);
    const y0 = Math.max(0, (-t.oy / t.scale) - 40);
    const x1 = Math.min(WORLD.width, (VIEW.width - t.ox) / t.scale + 40);
    const y1 = Math.min(WORLD.height, (VIEW.height - t.oy) / t.scale + 40);
    // Grass.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    // The park.
    const park = state.city.park;
    ctx.fillStyle = PALETTE.park;
    ctx.fillRect(park.x0, park.y0, park.x1 - park.x0, park.y1 - park.y0);
    // The beach and the sea.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(x0, Math.max(y0, BEACH_Y), x1 - x0, Math.max(0, Math.min(y1, WATER_Y) - Math.max(y0, BEACH_Y)));
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(x0, Math.max(y0, WATER_Y), x1 - x0, Math.max(0, y1 - Math.max(y0, WATER_Y)));
    // Waves lapping the sand.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const wy = WATER_Y + 12 + i * 26 + Math.sin(state.time * 1.4 + i * 2) * 4;
      if (wy < y0 || wy > y1) continue;
      ctx.beginPath();
      ctx.moveTo(x0, wy);
      for (let x = x0; x <= x1; x += 60) ctx.lineTo(x, wy + Math.sin(x * 0.02 + state.time * 1.8 + i) * 4);
      ctx.stroke();
    }
    // Sidewalks, then asphalt, then lane dashes.
    ctx.fillStyle = PALETTE.sidewalk;
    for (const rx of ROADS_X) ctx.fillRect(rx - ROAD_W / 2 - 14, y0, ROAD_W + 28, y1 - y0);
    for (const ry of ROADS_Y) ctx.fillRect(x0, ry - ROAD_W / 2 - 14, x1 - x0, ROAD_W + 28);
    ctx.fillStyle = PALETTE.road;
    for (const rx of ROADS_X) ctx.fillRect(rx - ROAD_W / 2, y0, ROAD_W, y1 - y0);
    for (const ry of ROADS_Y) ctx.fillRect(x0, ry - ROAD_W / 2, x1 - x0, ROAD_W);
    ctx.strokeStyle = PALETTE.roadLine;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    for (const rx of ROADS_X) {
      ctx.beginPath();
      ctx.moveTo(rx, y0);
      ctx.lineTo(rx, y1);
      ctx.stroke();
    }
    for (const ry of ROADS_Y) {
      ctx.beginPath();
      ctx.moveTo(x0, ry);
      ctx.lineTo(x1, ry);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function drawBuildings(state) {
    for (const b of state.city.buildings) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(b.x + 5, b.y + 6, b.w, b.h);
      ctx.fillStyle = b.roof;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3);
      // Roof details: a lighter inner slab and a few skylights.
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(b.x + 10, b.y + 10, b.w - 20, b.h - 20);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      const cols = Math.max(1, Math.floor(b.w / 46));
      const rows = Math.max(1, Math.floor(b.h / 46));
      for (let i = 0; i < cols; i += 1) {
        for (let j = 0; j < rows; j += 1) {
          ctx.fillRect(b.x + 16 + (i * (b.w - 32)) / Math.max(1, cols), b.y + 16 + (j * (b.h - 32)) / Math.max(1, rows), 12, 12);
        }
      }
    }
    for (const tree of state.city.trees) {
      ctx.fillStyle = tree.palm ? '#3f7d3a' : '#4c8a3f';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.arc(tree.x - 3, tree.y - 3, tree.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(car, time) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-24, -11, 48, 24);
    // Wheels.
    ctx.fillStyle = '#1c1c20';
    ctx.fillRect(-16, -14, 10, 5);
    ctx.fillRect(8, -14, 10, 5);
    ctx.fillRect(-16, 9, 10, 5);
    ctx.fillRect(8, 9, 10, 5);
    // Body.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-23, -11, 46, 22, 6);
    ctx.fill();
    if (car.kind === 'police') {
      ctx.fillStyle = '#22242a';
      ctx.fillRect(-23, -11, 10, 22);
      ctx.fillRect(13, -11, 10, 22);
      // Light bar, flashing red and blue.
      const phase = Math.floor(time * 4) % 2 === 0;
      ctx.fillStyle = phase ? '#ff3b30' : '#2f6bff';
      ctx.fillRect(-4, -13, 8, 5);
      ctx.fillStyle = phase ? '#2f6bff' : '#ff3b30';
      ctx.fillRect(-4, 8, 8, 5);
    } else {
      // Windshield and roof.
      ctx.fillStyle = 'rgba(20, 30, 44, 0.85)';
      ctx.fillRect(8, -8, 7, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-8, -9, 14, 18);
    }
    // Headlights.
    ctx.fillStyle = '#fff6c8';
    ctx.fillRect(21, -8, 3, 4);
    ctx.fillRect(21, 4, 3, 4);
    ctx.restore();
    if (car.disabled) {
      ctx.fillStyle = 'rgba(90,90,90,0.7)';
      ctx.beginPath();
      ctx.arc(car.x - 8, car.y - 8, 7 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPed(ped) {
    if (ped.down) {
      ctx.fillStyle = ped.color;
      ctx.beginPath();
      ctx.ellipse(ped.x, ped.y, 12, 7, ped.angle, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(ped.x + 2, ped.y + 3, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ped.color;
    ctx.beginPath();
    ctx.arc(ped.x, ped.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath();
    ctx.arc(ped.x + Math.cos(ped.angle) * 3, ped.y + Math.sin(ped.angle) * 3, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(state) {
    const player = state.player;
    if (!player.onFoot) return;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(player.x + 2, player.y + 4, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: teal jacket, facing the aim.
    ctx.fillStyle = '#1f8a8a';
    ctx.beginPath();
    ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f5a5a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath();
    ctx.arc(player.x, player.y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Hair and the pistol.
    ctx.fillStyle = '#2c2118';
    ctx.beginPath();
    ctx.arc(player.x - Math.cos(player.aimAngle) * 1, player.y - Math.sin(player.aimAngle) * 1, 6.5, player.aimAngle + 1.9, player.aimAngle + 4.4);
    ctx.fill();
    ctx.strokeStyle = '#22242a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(player.x + Math.cos(player.aimAngle) * 10, player.y + Math.sin(player.aimAngle) * 10);
    ctx.lineTo(player.x + Math.cos(player.aimAngle) * 20, player.y + Math.sin(player.aimAngle) * 20);
    ctx.stroke();
  }

  function drawMarker(state) {
    const target = currentTarget(state);
    if (!target) return;
    const pulse = 1 + Math.sin(state.time * 4) * 0.12;
    // Ground ring.
    ctx.strokeStyle = PALETTE.marker;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(target.x, target.y, 34 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 217, 77, 0.18)';
    ctx.beginPath();
    ctx.arc(target.x, target.y, 34 * pulse, 0, Math.PI * 2);
    ctx.fill();
    // Beacon pillar.
    const grad = ctx.createLinearGradient(target.x, target.y - 190, target.x, target.y);
    grad.addColorStop(0, 'rgba(255, 217, 77, 0)');
    grad.addColorStop(1, 'rgba(255, 217, 77, 0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(target.x - 7, target.y - 190, 14, 190);
    ctx.fillStyle = PALETTE.marker;
    ctx.beginPath();
    ctx.arc(target.x, target.y, 7, 0, Math.PI * 2);
    ctx.fill();
    // Off-screen arrow at the window edge.
    const t = cameraTransform(state);
    const sx = target.x * t.scale + t.ox;
    const sy = target.y * t.scale + t.oy;
    if (sx < 20 || sx > VIEW.width - 20 || sy < 20 || sy > VIEW.height - 20) {
      const cx = Math.max(30, Math.min(VIEW.width - 30, sx));
      const cy = Math.max(30, Math.min(VIEW.height - 30, sy));
      const angle = Math.atan2(sy - cy, sx - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = PALETTE.marker;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-8, -10);
      ctx.lineTo(-8, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawWorld(state) {
    const t = cameraTransform(state);
    ctx.save();
    ctx.setTransform(t.scale, 0, 0, t.scale, t.ox, t.oy);
    drawGround(state);
    drawBuildings(state);
    // Cash bags for the collection job.
    if (state.mission.active && state.mission.index === 2) {
      for (const bag of state.mission.bags) {
        if (bag.taken) continue;
        ctx.fillStyle = '#7ee081';
        ctx.beginPath();
        ctx.arc(bag.x, bag.y, 10 + Math.sin(state.time * 5) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1f5c26';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('$', bag.x, bag.y + 4);
        ctx.textAlign = 'left';
      }
    }
    // The taxi passenger, waving.
    const taxi = state.mission.taxi;
    if (taxi.active && taxi.stage === 'pickup' && taxi.passenger) {
      const wave = Math.sin(state.time * 6) * 4;
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(taxi.passenger.x, taxi.passenger.y - 14 + wave, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0e6ee';
      ctx.beginPath();
      ctx.arc(taxi.passenger.x, taxi.passenger.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const ped of state.peds) drawPed(ped);
    for (const car of state.cars) drawCar(car, state.time);
    drawPlayer(state);
    // Bullets.
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    for (const b of state.bullets) {
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Particles.
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawMarker(state);
    ctx.restore();
  }

  function drawTitle(state, best) {
    drawWorld(state);
    ctx.fillStyle = 'rgba(10, 14, 22, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.star;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('SOLMAR CITY', VIEW.width / 2, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `28px ${FONT}`;
    ctx.fillText('An open-world crime story', VIEW.width / 2, 258);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('Steal cars. Outrun the police. Run jobs for Marco and Rosa.', VIEW.width / 2, 300);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('WASD / arrows — move & drive      E — enter / exit a car      Mouse — aim, click — shoot', VIEW.width / 2, 380);
    ctx.fillText('Space — punch      P — pause      M — mission log      N — next job      T — time trial', VIEW.width / 2, 408);
    ctx.fillStyle = PALETTE.star;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Press ENTER to start', VIEW.width / 2, 480);
    if (best > 0) {
      ctx.fillStyle = PALETTE.cash;
      ctx.font = `16px ${FONT}`;
      ctx.fillText(`Best haul so far: $${best}`, VIEW.width / 2, 520);
    }
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 10, 16, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Enter to keep playing', VIEW.width / 2, VIEW.height / 2 + 30);
    ctx.textAlign = 'left';
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(20, 6, 8, 0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a4e';
    ctx.font = `bold 76px ${FONT}`;
    ctx.fillText('WASTED', VIEW.width / 2, 280);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Solmar got the better of you this time.', VIEW.width / 2, 330);
    ctx.fillStyle = PALETTE.cash;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(`Cash kept: $${state.cash}      Best haul: $${best}`, VIEW.width / 2, 380);
    ctx.fillStyle = PALETTE.star;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press ENTER to try again', VIEW.width / 2, 450);
    ctx.textAlign = 'left';
  }

  return {
    screenToWorld,
    draw(state, screen, best) {
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_OVER) {
        drawWorld(state);
        drawOver(state, best);
      } else {
        drawWorld(state);
        drawHUD(ctx, state);
        if (screen === SCREEN_PAUSED) drawPaused();
      }
    },
  };
}

// All canvas drawing: the track and scenery, the cars (each a distinct top-down
// silhouette), particles, the camera, the HUD at the screen edges, and every screen
// (title, car select, track select, countdown, pause, results). The HUD is drawn on
// the canvas so it appears in screenshots exactly as the player sees it.
import { CARS, FONT, FONT_DISPLAY, LAPS, POINTS, TRACKS, VIEW } from './config.js';
import { formatTime, positions } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_CAR = 'car';
export const SCREEN_TRACK = 'track';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_RESULTS = 'results';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const skids = [];
  const smoke = [];
  const sparks = [];
  let camX = 0;
  let camY = 0;

  function addSkid(x, y, angle) {
    skids.push({ x, y, angle, life: 1 });
    if (skids.length > 700) skids.splice(0, skids.length - 700);
  }
  function addSmoke(x, y) {
    if (smoke.length > 120) return;
    smoke.push({ x, y, r: 6, life: 1 });
  }
  function addSparks(x, y) {
    for (let i = 0; i < 6; i += 1) {
      if (sparks.length > 120) return;
      const a = (i / 6) * Math.PI * 2;
      sparks.push({ x, y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.5 });
    }
  }
  function updateParticles(dt) {
    for (let i = smoke.length - 1; i >= 0; i -= 1) {
      const p = smoke[i];
      p.life -= dt * 0.7; p.r += dt * 22;
      if (p.life <= 0) smoke.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const p = sparks[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0) sparks.splice(i, 1);
    }
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      skids[i].life -= dt * 0.02;
      if (skids[i].life <= 0) skids.splice(i, 1);
    }
  }

  function drawCarShape(car, def, isPlayer) {
    const l = def.length;
    const w = def.width;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    rr(ctx, -l / 2 + 3, -w / 2 + 4, l, w, 7);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#14161a';
    const wy = w / 2 - 2;
    ctx.fillRect(-l * 0.32, -wy - 4, 12, 5);
    ctx.fillRect(-l * 0.32, wy - 1, 12, 5);
    ctx.fillRect(l * 0.28, -wy - 4, 12, 5);
    ctx.fillRect(l * 0.28, wy - 1, 12, 5);
    // Body: nose, cabin and spoiler differ per car, so silhouettes read apart.
    ctx.fillStyle = def.color;
    rr(ctx, -l / 2, -w / 2, l, w, 8);
    ctx.fill();
    ctx.fillStyle = def.dark;
    const cabX = -l * 0.18 + (def.cabin - 0.4) * l * 0.3;
    rr(ctx, cabX, -w * 0.32, l * 0.34, w * 0.64, 5);
    ctx.fill();
    // Windshield + rear window.
    ctx.fillStyle = 'rgba(20,28,40,0.85)';
    ctx.fillRect(cabX + l * 0.26, -w * 0.28, 3, w * 0.56);
    ctx.fillRect(cabX - 2, -w * 0.28, 3, w * 0.56);
    if (def.spoiler) {
      ctx.fillStyle = def.dark;
      ctx.fillRect(-l / 2 - 2, -w / 2 - 2, 5, w + 4);
    }
    // Nose stripe.
    ctx.fillStyle = def.accent;
    ctx.fillRect(l / 2 - 6, -3, 6, 6);
    // Player marker.
    if (isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, l * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -l * 0.62 - 14);
      ctx.lineTo(-7, -l * 0.62 - 2);
      ctx.lineTo(7, -l * 0.62 - 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTrack(race) {
    const track = race.track;
    const pal = track.def.palette;
    const s = track.samples;
    const n = s.length;
    const road = track.def.roadWidth;
    // Ground and (for Ember Coast) the sea on the east side.
    ctx.fillStyle = pal.ground;
    ctx.fillRect(track.bounds.minX, track.bounds.minY, track.bounds.maxX - track.bounds.minX, track.bounds.maxY - track.bounds.minY);
    if (track.def.id === 'ember') {
      // The sea runs along the east side of the circuit (coordinates are world
      // units, already scaled in buildTrack).
      const seaX = track.bounds.maxX - 240;
      ctx.fillStyle = pal.sea;
      ctx.fillRect(seaX, track.bounds.minY, track.bounds.maxX - seaX, track.bounds.maxY - track.bounds.minY);
      ctx.fillStyle = pal.sand;
      ctx.fillRect(seaX - 26, track.bounds.minY, 26, track.bounds.maxY - track.bounds.minY);
    }
    // Ground patches first, then the rest of the scenery.
    for (const sc of track.scenery) {
      if (sc.kind !== 'patch') continue;
      ctx.fillStyle = pal.groundFar;
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.arc(sc.x, sc.y, 130 * sc.s, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Scenery: trees, rocks, containers, cranes — drawn before the road.
    for (const sc of track.scenery) {
      if (sc.kind === 'tree') {
        ctx.fillStyle = pal.treeDark;
        ctx.beginPath(); ctx.arc(sc.x + 3, sc.y + 4, 16 * sc.s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pal.tree;
        ctx.beginPath(); ctx.arc(sc.x, sc.y, 15 * sc.s, 0, Math.PI * 2); ctx.fill();
      } else if (sc.kind === 'rock') {
        ctx.fillStyle = pal.rock;
        ctx.beginPath(); ctx.arc(sc.x, sc.y, 11 * sc.s, 0, Math.PI * 2); ctx.fill();
      } else if (sc.kind === 'container') {
        ctx.save();
        ctx.translate(sc.x, sc.y); ctx.rotate(sc.r);
        ctx.fillStyle = ['#c22e5e', '#2e7fc2', '#d8a02e', '#2ea87a'][Math.floor(sc.s * 4) % 4];
        ctx.fillRect(-26, -11, 52, 22);
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
        ctx.strokeRect(-26, -11, 52, 22);
        ctx.restore();
      } else if (sc.kind === 'crane') {
        // A dock crane: mast, jib, counter-jib and a hook line — small and muted,
        // so it reads as harbour furniture, not confetti.
        ctx.strokeStyle = '#b98a2e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sc.x, sc.y); ctx.lineTo(sc.x, sc.y - 52); ctx.lineTo(sc.x + 42, sc.y - 52); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sc.x, sc.y - 52); ctx.lineTo(sc.x - 16, sc.y - 52); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sc.x, sc.y - 52); ctx.lineTo(sc.x + 22, sc.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sc.x + 34, sc.y - 52); ctx.lineTo(sc.x + 34, sc.y - 34); ctx.stroke();
        ctx.fillStyle = '#b98a2e';
        ctx.fillRect(sc.x + 29, sc.y - 34, 10, 8);
      } else {
        ctx.fillStyle = 'rgba(255,214,120,0.9)';
        ctx.beginPath(); ctx.arc(sc.x, sc.y, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Road: dark edge, asphalt, centre dashes.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.asphaltEdge;
    ctx.lineWidth = road + 14;
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(s[i % n].x, s[i % n].y);
    ctx.stroke();
    ctx.strokeStyle = pal.asphalt;
    ctx.lineWidth = road;
    ctx.stroke();
    // Kerbs: alternating red/white blocks on both edges.
    for (let i = 0; i < n; i += 6) {
      const a = s[i];
      const b = s[(i + 3) % n];
      const nx = -Math.sin(a.angle);
      const ny = Math.cos(a.angle);
      const col = (Math.floor(i / 6) % 2 === 0) ? pal.kerbA : pal.kerbB;
      ctx.strokeStyle = col;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(a.x + nx * (road / 2 + 3), a.y + ny * (road / 2 + 3));
      ctx.lineTo(b.x + nx * (road / 2 + 3), b.y + ny * (road / 2 + 3));
      ctx.moveTo(a.x - nx * (road / 2 + 3), a.y - ny * (road / 2 + 3));
      ctx.lineTo(b.x - nx * (road / 2 + 3), b.y - ny * (road / 2 + 3));
      ctx.stroke();
    }
    // Centre dashed line.
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(s[i % n].x, s[i % n].y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Braking-zone chevrons: yellow arrows on the asphalt where the corner ahead bites.
    ctx.fillStyle = 'rgba(255,200,40,0.7)';
    for (let i = 0; i < n; i += 16) {
      if (!track.brake[i]) continue;
      const a = s[i];
      const nx = -Math.sin(a.angle);
      const ny = Math.cos(a.angle);
      for (const off of [-road / 4, road / 4]) {
        const cx = a.x + nx * off;
        const cy = a.y + ny * off;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a.angle);
        ctx.beginPath();
        ctx.moveTo(-8, -8); ctx.lineTo(8, 0); ctx.lineTo(-8, 8); ctx.lineTo(-3, 0);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    // Boost pads: cyan chevron strips on the straights.
    for (const pad of track.pads) {
      for (let k = 0; k < 8; k += 1) {
        const a = s[(pad + k) % n];
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.angle);
        ctx.fillStyle = k % 2 === 0 ? 'rgba(40,220,255,0.9)' : 'rgba(40,220,255,0.45)';
        ctx.beginPath();
        ctx.moveTo(-4, -road / 2 + 4); ctx.lineTo(4, 0); ctx.lineTo(-4, road / 2 - 4); ctx.lineTo(1, 0);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    // Start/finish: chequered line across the road at sample 0.
    const f = s[0];
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.fillRect(-7 + r * 7, -road / 2 + c * (road / 8), 7, road / 8);
      }
    }
    ctx.restore();
    // Skid marks: simulation state, so staged screenshots show them too.
    for (const m of race.skids) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.fillStyle = 'rgba(12,10,12,0.5)';
      ctx.fillRect(-9, -3, 18, 6);
      ctx.restore();
    }
    // Smoke puffs.
    for (const p of smoke) {
      ctx.fillStyle = `rgba(220,220,220,${0.35 * p.life})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    // Headlight cones at night, before the cars.
    if (track.def.night) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const racer of race.racers) {
        const car = racer.car;
        const grad = ctx.createRadialGradient(car.x, car.y, 10, car.x + Math.cos(car.heading) * 140, car.y + Math.sin(car.heading) * 140, 200);
        grad.addColorStop(0, 'rgba(255,240,180,0.32)');
        grad.addColorStop(1, 'rgba(255,240,180,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(car.x, car.y);
        ctx.arc(car.x, car.y, 200, car.heading - 0.35, car.heading + 0.35);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // Sparks.
    for (const p of sparks) {
      ctx.fillStyle = `rgba(255,170,40,${p.life * 2})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    }
    // The cars.
    for (const racer of race.racers) {
      drawCarShape(racer.car, racer.car.def, racer.isPlayer);
    }
    // Drift smoke and wall sparks, drawn from the cars' current state so they read
    // in staged screenshots as well as in live play.
    for (const racer of race.racers) {
      const car = racer.car;
      if (car.drift) {
        const bx = car.x - Math.cos(car.heading) * car.def.length * 0.4;
        const by = car.y - Math.sin(car.heading) * car.def.length * 0.4;
        ctx.fillStyle = 'rgba(220,220,220,0.4)';
        ctx.beginPath(); ctx.arc(bx - Math.sin(car.heading) * 8, by + Math.cos(car.heading) * 8, 9, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx + Math.sin(car.heading) * 8, by - Math.cos(car.heading) * 8, 9, 0, Math.PI * 2); ctx.fill();
      }
      if (car.scrape > 0 && car.speed > 8) {
        ctx.fillStyle = 'rgba(255,170,40,0.9)';
        for (let k = 0; k < 3; k += 1) {
          ctx.beginPath();
          ctx.arc(car.x + Math.cos(car.heading + k * 2.1) * 24, car.y + Math.sin(car.heading + k * 2.1) * 24, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawMinimap(race, x, y, w, h) {
    const track = race.track;
    const b = track.bounds;
    const sx = w / (b.maxX - b.minX);
    const sy = h / (b.maxY - b.minY);
    const sc = Math.min(sx, sy) * 0.92;
    const ox = x + (w - (b.maxX - b.minX) * sc) / 2 - b.minX * sc;
    const oy = y + (h - (b.maxY - b.minY) * sc) / 2 - b.minY * sc;
    ctx.fillStyle = 'rgba(10,12,18,0.72)';
    rr(ctx, x - 6, y - 6, w + 12, h + 12, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const px = ox + s.x * sc;
      const py = oy + s.y * sc;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath(); ctx.stroke();
    for (const racer of race.racers) {
      ctx.fillStyle = racer.isPlayer ? '#ffffff' : racer.driver.color;
      ctx.beginPath();
      ctx.arc(ox + racer.car.x * sc, oy + racer.car.y * sc, racer.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (racer.isPlayer) {
        ctx.strokeStyle = '#ff5a2a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ox + racer.car.x * sc, oy + racer.car.y * sc, 7.5, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function panel(x, y, w, h, alpha) {
    ctx.fillStyle = `rgba(10,12,18,${alpha === undefined ? 0.72 : alpha})`;
    rr(ctx, x, y, w, h, 10);
    ctx.fill();
  }

  function drawHUD(race, message) {
    const player = race.racers.find((r) => r.isPlayer);
    const order = positions(race);
    const pos = order.indexOf(player) + 1;
    const kmh = Math.round(player.car.speed * 3.6);
    const lap = Math.min(LAPS, player.lap);
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap and position.
    panel(18, 16, 250, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 34px ${FONT_DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${lap}/${LAPS}`, 34, 56);
    ctx.font = `800 26px ${FONT}`;
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(`${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} / ${race.racers.length}`, 34, 92);
    // Top-right: big speed readout + rev bar.
    panel(VIEW.width - 268, 16, 250, 92);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 44px ${FONT_DISPLAY}`;
    ctx.fillText(String(kmh), VIEW.width - 76, 62);
    ctx.font = `700 16px ${FONT}`;
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText('km/h', VIEW.width - 34, 62);
    const rev = Math.min(1, player.car.speed / player.car.def.topSpeed);
    ctx.fillStyle = '#2a2e38';
    ctx.fillRect(VIEW.width - 234, 76, 200, 8);
    ctx.fillStyle = rev > 0.85 ? '#ff5a2a' : '#17c8b8';
    ctx.fillRect(VIEW.width - 234, 76, 200 * rev, 8);
    // Bottom-left: race time and best lap.
    panel(18, VIEW.height - 92, 250, 74);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(formatTime(race.raceTime), 34, VIEW.height - 54);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 34, VIEW.height - 30);
    // Bottom-right: minimap.
    drawMinimap(race, VIEW.width - 268, VIEW.height - 196, 250, 178);
    // Centre messages (GO!, penalty, lap flash) — below the start gantry.
    if (message) {
      ctx.textAlign = 'center';
      ctx.font = `900 54px ${FONT_DISPLAY}`;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(message, VIEW.width / 2 + 3, 238);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(message, VIEW.width / 2, 235);
    }
    // Speed lines at the screen edges when flat out — faint, so they read as speed
    // without cluttering the frame.
    if (player.car.speed > 48) {
      const a = Math.min(0.28, (player.car.speed - 48) / 60);
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const yy = 80 + i * 150 + ((race.time * 700 + i * 137) % 150);
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(30, yy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(VIEW.width, yy); ctx.lineTo(VIEW.width - 30, yy); ctx.stroke();
      }
    }
  }

  function drawGantry(race) {
    // The 5-light start gantry, drawn in screen space above the grid.
    const cx = VIEW.width / 2;
    const y = 96;
    panel(cx - 170, y, 340, 64, 0.85);
    for (let i = 0; i < 5; i += 1) {
      const lx = cx - 120 + i * 60;
      const on = race.phase === 'countdown' && race.lights > i;
      const green = race.phase === 'race' && race.raceTime < 0.9;
      ctx.fillStyle = green ? '#2ee66b' : on ? '#ff2e2e' : '#3a2020';
      ctx.beginPath(); ctx.arc(lx, y + 32, 20, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  function titleText(text, y, size, color, font) {
    ctx.textAlign = 'center';
    ctx.font = font || `900 ${size}px ${FONT_DISPLAY}`;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(text, VIEW.width / 2 + 3, y + 3);
    ctx.fillStyle = color || '#ffffff';
    ctx.fillText(text, VIEW.width / 2, y);
  }

  function drawTitle(race, ui) {
    ctx.fillStyle = 'rgba(8,10,16,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    titleText('EMBERLINE GP', 190, 84, '#ffd23e');
    titleText('A THREE-RACE CHAMPIONSHIP UNDER A BURNING SKY', 232, 20, '#ffffff', `700 20px ${FONT}`);
    titleText('8 CARS · 3 LAPS · 3 CIRCUITS', 268, 20, '#9aa3b2', `700 20px ${FONT}`);
    if (ui.bestChamp) {
      titleText(`BEST CHAMPIONSHIP: ${ui.bestChamp}`, 318, 22, '#17c8b8', `700 22px ${FONT}`);
    }
    titleText('PRESS ENTER TO RACE', 430, 34, '#ffffff');
    titleText('Arrows / WASD — drive · SPACE — handbrake · R — restart · P — pause · M — mute', 500, 18, '#c8cdd8', `600 18px ${FONT}`);
    titleText('Brake early into the hairpins. The chevrons show you where.', 534, 18, '#ffd23e', `600 18px ${FONT}`);
  }

  function statBar(x, y, w, label, value, color) {
    ctx.textAlign = 'left';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#2a2e38';
    ctx.fillRect(x + 110, y - 12, w, 10);
    ctx.fillStyle = color;
    ctx.fillRect(x + 110, y - 12, w * Math.max(0.05, Math.min(1, value)), 10);
  }

  function drawCarSelect(ui) {
    ctx.fillStyle = 'rgba(8,10,16,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    titleText('CHOOSE YOUR CAR', 120, 52, '#ffffff');
    CARS.forEach((car, i) => {
      const x = 110 + i * 380;
      const y = 170;
      const sel = ui.carIndex === i;
      panel(x, y, 340, 400, sel ? 0.92 : 0.6);
      if (sel) {
        ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4;
        rr(ctx, x, y, 340, 400, 10); ctx.stroke();
      }
      // Silhouette at rest, drawn large.
      ctx.save();
      ctx.translate(x + 170, y + 120);
      ctx.rotate(-0.12);
      ctx.fillStyle = car.color;
      rr(ctx, -95, -24, 190, 48, 14); ctx.fill();
      ctx.fillStyle = car.dark;
      rr(ctx, -30, -16, 70, 32, 8); ctx.fill();
      ctx.fillStyle = 'rgba(20,28,40,0.85)';
      ctx.fillRect(28, -14, 4, 28);
      if (car.spoiler) { ctx.fillStyle = car.dark; ctx.fillRect(-100, -28, 8, 56); }
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 30px ${FONT_DISPLAY}`;
      ctx.fillText(car.name, x + 170, y + 210);
      ctx.font = `600 16px ${FONT}`;
      ctx.fillStyle = '#9aa3b2';
      ctx.fillText(car.maker, x + 170, y + 238);
      ctx.fillStyle = '#c8cdd8';
      ctx.font = `600 15px ${FONT}`;
      const words = car.desc.split(' ');
      let line = '';
      let ly = y + 264;
      for (const w of words) {
        if ((line + ' ' + w).trim().length > 30) { ctx.fillText(line.trim(), x + 170, ly); ly += 19; line = w; }
        else line += ' ' + w;
      }
      ctx.fillText(line.trim(), x + 170, ly);
      statBar(x + 30, y + 310, 180, 'TOP SPEED', car.topSpeed / 65, '#ff5a2a');
      statBar(x + 30, y + 340, 180, 'ACCEL', car.accel / 31, '#17c8b8');
      statBar(x + 30, y + 370, 180, 'GRIP', car.grip / 1.1, '#ffd23e');
    });
    titleText('← → to choose · ENTER to continue', 640, 22, '#ffffff', `700 22px ${FONT}`);
  }

  function drawTrackSelect(ui) {
    ctx.fillStyle = 'rgba(8,10,16,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    titleText('CHOOSE YOUR CIRCUIT', 120, 52, '#ffffff');
    TRACKS.forEach((t, i) => {
      const x = 110 + i * 380;
      const y = 170;
      const sel = ui.trackIndex === i;
      panel(x, y, 340, 400, sel ? 0.92 : 0.6);
      if (sel) {
        ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4;
        rr(ctx, x, y, 340, 400, 10); ctx.stroke();
      }
      // Mini circuit shape.
      const pts = t.points;
      let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
      for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
      const sc = Math.min(280 / (maxX - minX), 150 / (maxY - minY));
      const ox = x + 170 - ((minX + maxX) / 2) * sc;
      const oy = y + 110 - ((minY + maxY) / 2) * sc;
      ctx.strokeStyle = t.palette.kerbB;
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, k) => {
        const px = ox + p[0] * sc;
        const py = oy + p[1] * sc;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = t.palette.asphalt;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 28px ${FONT_DISPLAY}`;
      ctx.fillText(t.name, x + 170, y + 250);
      ctx.font = `600 16px ${FONT}`;
      ctx.fillStyle = '#9aa3b2';
      ctx.fillText(t.place, x + 170, y + 280);
      ctx.fillStyle = '#c8cdd8';
      ctx.font = `600 15px ${FONT}`;
      const words = t.desc.split(' ');
      let line = '';
      let ly = y + 312;
      for (const w of words) {
        if ((line + ' ' + w).trim().length > 34) { ctx.fillText(line.trim(), x + 170, ly); ly += 20; line = w; }
        else line += ' ' + w;
      }
      ctx.fillText(line.trim(), x + 170, ly);
      if (ui.bestLaps && ui.bestLaps[t.id]) {
        ctx.fillStyle = '#17c8b8';
        ctx.font = `700 16px ${FONT}`;
        ctx.fillText(`BEST LAP ${formatTime(ui.bestLaps[t.id])}`, x + 170, y + 372);
      }
    });
    titleText('← → to choose · ENTER to race · C for championship', 640, 22, '#ffffff', `700 22px ${FONT}`);
  }

  function drawResults(race, ui) {
    const order = positions(race);
    const player = race.racers.find((r) => r.isPlayer);
    const pos = order.indexOf(player) + 1;
    ctx.fillStyle = 'rgba(8,10,16,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const champ = ui.championship;
    titleText(champ ? `CHAMPIONSHIP — RACE ${champ.raceIndex + 1} OF 3` : 'RACE RESULTS', 96, 40, '#ffd23e');
    titleText(`${race.trackDef.name.toUpperCase()} · ${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} OF 8`, 140, 24, '#ffffff', `700 24px ${FONT}`);
    const x = 240;
    const y = 180;
    const w = 800;
    panel(x, y, w, 330, 0.9);
    ctx.textAlign = 'left';
    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText('POS', x + 24, y + 34);
    ctx.fillText('DRIVER', x + 90, y + 34);
    ctx.fillText('CAR', x + 330, y + 34);
    ctx.fillText('BEST LAP', x + 500, y + 34);
    ctx.fillText('TIME', x + 640, y + 34);
    ctx.fillText('PTS', x + 750, y + 34);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.moveTo(x + 16, y + 48); ctx.lineTo(x + w - 16, y + 48); ctx.stroke();
    order.forEach((racer, i) => {
      const ry = y + 78 + i * 30;
      ctx.font = `800 18px ${FONT}`;
      ctx.fillStyle = racer.isPlayer ? '#ffd23e' : '#ffffff';
      ctx.fillText(String(i + 1), x + 24, ry);
      ctx.fillText(racer.isPlayer ? 'YOU' : racer.driver.name.toUpperCase(), x + 90, ry);
      ctx.fillStyle = racer.isPlayer ? '#ffd23e' : '#c8cdd8';
      ctx.font = `600 17px ${FONT}`;
      ctx.fillText(racer.car.def.name, x + 330, ry);
      ctx.fillText(formatTime(racer.bestLap), x + 500, ry);
      ctx.fillText(racer.finished ? formatTime(racer.finishTime) : '+1 LAP', x + 640, ry);
      ctx.fillText(String(POINTS[i]), x + 750, ry);
    });
    if (champ) {
      const cy = y + 350;
      titleText('CHAMPIONSHIP STANDINGS', cy + 34, 26, '#ffffff');
      const totals = champ.totals;
      const sorted = [...totals].sort((a, b) => b.points - a.points);
      sorted.slice(0, 4).forEach((t, i) => {
        ctx.textAlign = 'center';
        ctx.font = `700 20px ${FONT}`;
        ctx.fillStyle = t.isPlayer ? '#ffd23e' : '#c8cdd8';
        ctx.fillText(`${i + 1}. ${t.name} — ${t.points} PTS`, VIEW.width / 2, cy + 68 + i * 26);
      });
      titleText(champ.raceIndex < 2 ? 'PRESS ENTER FOR THE NEXT RACE' : 'PRESS ENTER FOR THE PODIUM', 736, 22, '#ffffff', `700 22px ${FONT}`);
    } else {
      titleText('PRESS ENTER TO RACE AGAIN · T FOR TRACK SELECT', 560, 22, '#ffffff', `700 22px ${FONT}`);
    }
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(8,10,16,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    titleText('PAUSED', 330, 64, '#ffffff');
    titleText('P / ESC — resume · R — restart · M — mute', 400, 22, '#c8cdd8', `700 22px ${FONT}`);
  }

  /** Main draw entry. `view` carries the screen, the race and the UI state. */
  function draw(view, dt) {
    updateParticles(dt || 0);
    const race = view.race;
    const player = race ? race.racers.find((r) => r.isPlayer) : null;
    // Camera: follow the player, pull back with speed, shake a touch when flat out.
    // A staged screenshot snaps straight to the player (only two paints happen).
    if (player) {
      // The ground colour fills the whole canvas first, so the view outside the
      // track bounds is terrain, not a dark void, when the camera sits near an edge.
      ctx.fillStyle = race.track.def.palette.ground;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      const zoom = 1.04 - Math.min(0.18, player.car.speed * 0.0032);
      const tx = player.car.x;
      const ty = player.car.y;
      if (view.snap) { camX = tx; camY = ty; }
      else {
        camX += (tx - camX) * 0.12;
        camY += (ty - camY) * 0.12;
      }
      const shake = player.car.speed > 50 ? Math.sin(race.time * 43) * 2.2 : 0;
      ctx.save();
      ctx.translate(VIEW.width / 2, VIEW.height / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-camX + shake, -camY + shake * 0.6);
      drawTrack(race);
      ctx.restore();
    }
    if (!race) return;
    if (view.screen === SCREEN_RACE || view.screen === SCREEN_COUNTDOWN) {
      drawHUD(race, view.message);
      if (view.screen === SCREEN_COUNTDOWN || race.raceTime < 0.9) drawGantry(race);
    } else if (view.screen === SCREEN_TITLE) {
      drawHUD(race, null);
      drawTitle(race, view.ui || {});
    } else if (view.screen === SCREEN_CAR) {
      drawCarSelect(view.ui || {});
    } else if (view.screen === SCREEN_TRACK) {
      drawTrackSelect(view.ui || {});
    } else if (view.screen === SCREEN_RESULTS) {
      drawResults(race, view.ui || {});
    } else if (view.screen === SCREEN_PAUSE) {
      drawHUD(race, null);
      drawPause();
    }
    if (view.muted) {
      ctx.textAlign = 'right';
      ctx.font = `700 15px ${FONT}`;
      ctx.fillStyle = '#9aa3b2';
      ctx.fillText('MUTED (M)', VIEW.width - 18, VIEW.height - 14);
    }
  }

  return { draw, addSkid, addSmoke, addSparks, drawCarShape };
}

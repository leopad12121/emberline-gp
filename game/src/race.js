// Race state: the grid, the standing start, laps, positions, timing, collisions,
// slipstream and the championship points table. Pure simulation — no DOM, so the same
// code plays the game, stages the screenshots and runs headless in Node.
import { CARS, DRIVERS, LAPS, POINTS } from './config.js';
import { createRandom, hashSeed } from './random.js';
import { buildTrack } from './track.js';
import { createCar, stepCar } from './car.js';
import { createDriver, driveAI } from './ai.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_DONE = 'done';

export function carDefById(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

/**
 * Build a fresh race. `playerCarId` is the player's car; the 7 AI drivers take the
 * other cars. `seed` fixes the AI field, the mistakes and the scenery.
 */
export function createRace(trackDef, playerCarId, seed, championship) {
  const rng = createRandom(seed);
  const track = buildTrack(trackDef, seed);
  const racers = [];
  const grid = [];
  // Staggered grid: two columns behind the start line, player starts 6th so the
  // race is a fight forward without a full lap spent in traffic; AI order is seeded.
  const order = DRIVERS.map((d, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const t = order[i]; order[i] = order[j]; order[j] = t;
  }
  let aiSlot = 0;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const slot = row * 2 + col;
      const isPlayer = slot === 5;
      const d = isPlayer ? null : DRIVERS[order[aiSlot]];
      if (!isPlayer) aiSlot += 1;
      const def = isPlayer ? carDefById(playerCarId) : carDefById(d.car);
      const back = 34 + row * 46;
      const side = col === 0 ? -20 : 20;
      const s = track.samples[0];
      const x = s.x - Math.cos(s.angle) * back + -Math.sin(s.angle) * side;
      const y = s.y - Math.sin(s.angle) * back + Math.cos(s.angle) * side;
      const car = createCar(def, x, y, s.angle);
      car.sample = 0;
      const driver = isPlayer
        ? { name: 'You', carDef: def, skill: 1, color: '#ffffff', lineOffset: 0, mistakeAt: 1e9, mistakeFor: 0, wobble: 0 }
        : createDriver(d.name, def, d.skill, createRandom(hashSeed(d.name) ^ seed), d.color);
      grid.push({ car, driver, isPlayer });
      racers.push({ car, driver, isPlayer, lap: 1, progress: -back, totalProgress: -back, lapStart: 0, lapTimes: [], bestLap: null, finished: false, finishTime: null, penalty: 0 });
    }
  }
  return {
    track, racers, grid,
    phase: PHASE_COUNTDOWN, countdown: 0, lights: 0, greenAt: 3.2,
    time: 0, raceTime: 0, jumpStart: false,
    seed, trackDef, championship: championship || null,
    events: [],
    // Skid marks are simulation state, not a render effect: a drifting or sliding
    // car leaves one here every step, so staged screenshots show them too.
    skids: [],
  };
}

/** Sort racers by race progress: finished first by finish time, then by total progress. */
export function positions(race) {
  const sorted = [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  return sorted;
}

export function playerRacer(race) {
  return race.racers.find((r) => r.isPlayer);
}

/** Advance the race one fixed step. `playerInput` is null when the autopilot drives. */
export function stepRace(race, dt, playerInput) {
  const events = [];
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown += dt;
    const lights = Math.min(5, Math.floor(race.countdown / 0.55) + 1);
    if (lights !== race.lights) { race.lights = lights; events.push({ type: 'light', lights }); }
    if (playerInput && playerInput.throttle > 0 && race.countdown < race.greenAt - 0.15) {
      race.jumpStart = true;
    }
    if (race.countdown >= race.greenAt) {
      race.phase = PHASE_RACE;
      race.raceTime = 0;
      events.push({ type: 'green' });
      if (race.jumpStart) events.push({ type: 'penalty', seconds: 5 });
    }
    race.time += dt;
    race.events = events;
    return events;
  }
  if (race.phase !== PHASE_RACE) { race.time += dt; race.events = events; return events; }

  race.time += dt;
  race.raceTime += dt;
  const player = playerRacer(race);
  const order = positions(race);
  const playerPos = order.indexOf(player) + 1;
  const allCars = race.racers.map((r) => r.car);
  for (const racer of race.racers) {
    const car = racer.car;
    const others = allCars.filter((c) => c !== car);
    let input;
    let speedCap = car.def.topSpeed;
    if (racer.isPlayer) {
      if (playerInput) {
        input = playerInput;
      } else {
        const gap = 0;
        input = driveAI(racer.driver, car, race.track, dt, race.raceTime, gap, others);
        speedCap = input.speedCap;
      }
    } else {
      const gap = racer.totalProgress - player.totalProgress;
      input = driveAI(racer.driver, car, race.track, dt, race.raceTime, gap, others);
      speedCap = input.speedCap;
    }
    // Slipstream: a car tucked behind another on a straight gains top speed.
    let slip = false;
    for (const other of race.racers) {
      if (other === racer) continue;
      const dx = other.car.x - car.x;
      const dy = other.car.y - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 70 && dist > 4) {
        const ahead = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
        if (ahead > 0 && Math.abs(dx * -Math.sin(car.heading) + dy * Math.cos(car.heading)) < 26) {
          slip = true;
        }
      }
    }
    if (slip) speedCap *= 1.07;
    car.draft = slip;
    const wasDrift = stepCar(car, input, race.track, dt, speedCap);
    racer.wasDrift = wasDrift;
    // A drifting or sliding car leaves a skid mark at its rear axle.
    if (wasDrift || car.slip) {
      race.skids.push({
        x: car.x - Math.cos(car.heading) * car.def.length * 0.4,
        y: car.y - Math.sin(car.heading) * car.def.length * 0.4,
        angle: car.heading,
      });
      if (race.skids.length > 800) race.skids.splice(0, race.skids.length - 800);
    }
    // Lap counting: total progress unwraps the sample index across the start line.
    const prev = racer.totalProgress;
    const lapLen = race.track.length;
    const prog = car.sample * race.track.stepLen;
    const lapBase = (racer.lap - 1) * lapLen;
    let total = lapBase + prog;
    // Crossing the line forward adds a lap; a big backwards jump is a spin, ignore it.
    if (total - prev > lapLen * 0.6) total -= lapLen;
    if (total - prev < -lapLen * 0.6) total += lapLen;
    if (total >= racer.lap * lapLen && racer.lap <= LAPS) {
      const lapTime = race.raceTime - racer.lapStart;
      racer.lapTimes.push(lapTime);
      if (racer.bestLap === null || lapTime < racer.bestLap) racer.bestLap = lapTime;
      racer.lap += 1;
      racer.lapStart = race.raceTime;
      events.push({ type: 'lap', racer, lap: racer.lap - 1, lapTime });
      if (racer.lap > LAPS && !racer.finished) {
        racer.finished = true;
        racer.finishTime = race.raceTime + (racer.isPlayer && race.jumpStart ? 5 : 0);
        events.push({ type: 'finish', racer });
      }
    }
    racer.totalProgress = total;
    racer.progress = prog;
  }
  // Car-to-car nudges: push apart, scrub speed, throw sparks.
  for (let i = 0; i < race.racers.length; i += 1) {
    for (let j = i + 1; j < race.racers.length; j += 1) {
      const a = race.racers[i].car;
      const b = race.racers[j].car;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = (a.def.length + b.def.length) / 2 - 6;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        a.vx -= nx * 3; a.vy -= ny * 3;
        b.vx += nx * 3; b.vy += ny * 3;
        a.scrape = 0.4; b.scrape = 0.4;
        events.push({ type: 'bump', a, b });
      }
    }
  }
  // Wall scrape: a car running wide of the road throws sparks and loses speed.
  for (const racer of race.racers) {
    const car = racer.car;
    if (Math.abs(car.lateral) > race.track.def.roadWidth / 2 + 2 && car.speed > 8) {
      car.scrape = Math.max(car.scrape, 0.25);
    }
  }
  // The race ends when the player finishes and the rest of the field has either
  // finished or had 45 seconds to catch the line — stragglers are a lap down.
  const playerDone = player.finished;
  if (playerDone && (race.racers.every((r) => r.finished) || race.raceTime > player.finishTime + 45)) {
    race.phase = PHASE_DONE;
    events.push({ type: 'done' });
  }
  race.events = events;
  return events;
}

/** Championship points for a finished race, by finishing order. */
export function racePoints(race) {
  const order = positions(race);
  return order.map((racer, i) => ({ racer, points: POINTS[i] || 0, position: i + 1 }));
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

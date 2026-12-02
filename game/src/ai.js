// AI drivers and the autopilot (the screenshot staging uses the same driver as the
// player). A driver aims at a point ahead on the racing line, brakes for the corner it
// can see coming, and makes small seeded mistakes: a wide line here, a wobble there.
// Rubber-banding is capped at +/-4% of top speed, so the field stays close without
// looking fake.
import { cornerSpeed } from './track.js';

export function createDriver(name, carDef, skill, rng, color) {
  return {
    name, carDef, skill, color,
    // Per-driver racing-line offset (metres left/right of the centreline) and a
    // mistake clock, both seeded so the same seed races the same race.
    lineOffset: (rng() - 0.5) * 26,
    mistakeAt: 6 + rng() * 14,
    mistakeFor: 0,
    wobble: rng() * Math.PI * 2,
  };
}

/**
 * Drive `car` for one step. Returns the input plus the speed cap the caller should
 * apply (top speed adjusted by skill, mistakes and rubber-banding against `gapToPlayer`
 * in metres: positive means this car is ahead of the player). `others` are the other
 * cars on track: a car tucked behind one ahead pulls to the side and passes instead
 * of sitting in its bumper and bouncing off it.
 */
export function driveAI(driver, car, track, dt, time, gapToPlayer, others) {
  const def = driver.carDef;
  const samples = track.samples;
  const n = samples.length;
  // Look ahead further the faster the car goes.
  const speed = Math.max(8, car.speed);
  const look = Math.min(260, 40 + speed * 2.2);
  const lookIdx = Math.floor(look / track.stepLen);
  // A mistake: for a second the driver aims wide and lifts off.
  if (driver.mistakeFor > 0) driver.mistakeFor -= dt;
  else if (time > driver.mistakeAt) {
    driver.mistakeFor = 0.9 + driver.skill * 0.4;
    driver.mistakeAt = time + 7 + (1 - driver.skill) * 12;
    driver.lineOffset = (driver.mistakeFor > 0 ? 1 : -1) * (18 + 14 * (1 - driver.skill));
  }
  const targetIdx = (car.sample + lookIdx) % n;
  const target = samples[targetIdx];
  // Overtaking: if a car is directly ahead within 90 m, pull to the open side and
  // go around it instead of sitting on its bumper.
  let passOffset = 0;
  if (others) {
    for (const other of others) {
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const ahead = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
      const side = -dx * Math.sin(car.heading) + dy * Math.cos(car.heading);
      if (ahead > 4 && ahead < 90 && Math.abs(side) < 30) {
        passOffset = (side >= 0 ? -1 : 1) * 24;
        break;
      }
    }
  }
  // Aim at the racing line (centreline + the driver's offset), with a small wobble.
  const wob = Math.sin(time * 1.7 + driver.wobble) * 3;
  const off = driver.lineOffset + wob + passOffset;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * off;
  const ty = target.y + ny * off;
  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.heading;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  // Corner speed from the curvature ahead; brake when the car is too fast for it.
  const wantSpeed = cornerSpeed(track, car.sample, look + 60, def.grip) * (0.92 + driver.skill * 0.08);
  const fwd = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  let throttle = 1;
  let brake = 0;
  let handbrake = false;
  if (fwd > wantSpeed) {
    brake = Math.min(1, (fwd - wantSpeed) / 12 + 0.35);
    throttle = 0;
  }
  // A very sharp corner taken fast: flick the handbrake, rotate the car and leave
  // skid marks — the same drift a player uses, and what the cover shot shows.
  const sharpAhead = cornerSpeed(track, car.sample, 90, def.grip);
  if (sharpAhead < 34 && fwd > 28 && Math.abs(steer) > 0.45) handbrake = true;
  if (driver.mistakeFor > 0) throttle = Math.min(throttle, 0.55);
  // Rubber-band: a car far ahead of the player eases off, one far behind pushes on.
  // Capped at 6% so it never looks like the field is on elastic.
  const band = Math.max(-0.06, Math.min(0.06, -gapToPlayer * 0.0002));
  const speedCap = def.topSpeed * (0.94 + driver.skill * 0.06) * (1 + band);
  return { steer, throttle, brake, handbrake, speedCap };
}

/** The same driver, but for the player's car in a staged screenshot. */
export function drivePlayerAutopilot(car, track, dt, time) {
  const driver = { carDef: car.def, skill: 1, lineOffset: -6, mistakeFor: 0, mistakeAt: 1e9, wobble: 0.4 };
  return driveAI(driver, car, track, dt, time, 0);
}

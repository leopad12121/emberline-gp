// Car physics: an arcade model with readable trade-offs. Steering bites less at high
// speed, off-track ground scrubs speed hard, and the handbrake trades grip for rotation
// (a drift that leaves skid marks). All state lives in plain objects; nothing here
// touches the DOM, so the same code runs in the browser and in a headless simulation.
import { lateralOffset, nearestIndexLocal } from './track.js';

export function createCar(def, x, y, heading) {
  return {
    def, x, y, heading,
    vx: 0, vy: 0,
    speed: 0,
    sample: 0, lateral: 0, offTrack: false,
    boost: 0, drift: false, scrape: 0, smoke: 0,
    slip: false,
  };
}

/**
 * Advance one car one fixed step. `input` is { steer: -1..1, throttle: 0..1,
 * brake: 0..1, handbrake: bool }. `speedCap` is the car's current top speed after
 * rubber-banding / slipstream (the caller owns those). Returns true while drifting.
 */
export function stepCar(car, input, track, dt, speedCap) {
  const def = car.def;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  let forward = car.vx * fx + car.vy * fy;
  // Lateral velocity (sideways slide) — grip bleeds it away each step.
  const lx = -fy;
  const ly = fx;
  let lateral = car.vx * lx + car.vy * ly;

  const offTrack = car.offTrack;
  const top = speedCap * (offTrack ? 0.55 : 1);
  if (input.throttle > 0 && forward < top) {
    forward += def.accel * input.throttle * (offTrack ? 0.45 : 1) * dt;
    if (forward > top) forward = top;
  }
  if (input.brake > 0) {
    forward -= def.brake * input.brake * dt;
    if (forward < -14) forward = -14;
  }
  // Rolling drag, plus heavy scrub off the road.
  forward -= forward * (offTrack ? 0.55 : 0.12) * dt;
  if (car.boost > 0) {
    car.boost -= dt;
    forward += 9 * dt;
    if (forward > top + 12) forward = top + 12;
  }
  if (forward > -0.5 && forward < 0.5 && input.throttle <= 0 && input.brake <= 0) forward = 0;

  // Steering: less bite at speed, more bite with the handbrake, none standing still.
  const speedFactor = Math.min(1, Math.abs(forward) / 14);
  const highSpeed = 1 - Math.min(0.5, Math.abs(forward) / 140);
  const steerRate = input.steer * def.steer * highSpeed * (input.handbrake ? 1.7 : 1) * speedFactor;
  car.heading += steerRate * dt * (forward >= 0 ? 1 : -1);

  // Grip re-aligns velocity with the heading; the handbrake loosens it (drift).
  const gripRate = input.handbrake ? 2.2 : 10.5 * def.grip;
  lateral *= Math.exp(-gripRate * dt);
  car.drift = input.handbrake && Math.abs(forward) > 12 && Math.abs(input.steer) > 0.2;
  if (car.drift) lateral += input.steer * 6 * dt;

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nlx = -nfy;
  const nly = nfx;
  car.vx = nfx * forward + nlx * lateral;
  car.vy = nfy * forward + nly * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Where the car is relative to the road, and whether it is on a boost pad.
  car.sample = nearestIndexLocal(track, car.x, car.y, car.sample);
  car.lateral = lateralOffset(track, car.sample, car.x, car.y);
  car.offTrack = Math.abs(car.lateral) > track.def.roadWidth / 2 + 6;
  const pad = track.pads;
  const onPad = (car.sample - pad[0] + track.samples.length) % track.samples.length < 14
    || (car.sample - pad[1] + track.samples.length) % track.samples.length < 14;
  if (onPad && Math.abs(car.lateral) < track.def.roadWidth / 2 && car.boost <= 0 && forward > 5) {
    car.boost = 0.9;
  }
  car.slip = Math.abs(lateral) > 7;
  if (car.scrape > 0) car.scrape -= dt;
  if (car.smoke > 0) car.smoke -= dt;
  return car.drift;
}

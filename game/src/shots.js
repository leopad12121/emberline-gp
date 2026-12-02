// Deterministic screenshot staging: each scene plays the real rules forward from a
// fresh race with a fixed seed, steered by the same autopilot that drives the AI, so
// every staged frame is what a real race looks like and the same seed always gives
// the same frame. The page paints the frame and sets window.__shotReady.
import { CARS, LAPS, POINTS, TRACKS } from './config.js';
import { createRace, playerRacer, positions, racePoints, stepRace, PHASE_DONE } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS } from './render.js';

const STEP = 1 / 60;

/** Step a race until `stop(race)` is true, or `maxSteps` runs out. Returns steps run. */
function runUntil(race, stop, maxSteps) {
  for (let i = 0; i < maxSteps; i += 1) {
    stepRace(race, STEP, null);
    if (stop(race)) return i;
  }
  return maxSteps;
}

/** Mid-race on a track: lap 2, approaching the start/finish line, at speed. */
function midRace(trackId, carId, seed) {
  const trackDef = TRACKS.find((t) => t.id === trackId);
  const race = createRace(trackDef, carId, seed, null);
  runUntil(race, (r) => {
    const p = playerRacer(r);
    return r.phase === 'race' && p.lap === 2 && p.car.sample > 655 && p.car.sample < 712 && p.car.speed > 42;
  }, 60 * 400);
  return race;
}

function stageCover() {
  const race = midRace('ember', 'comet', 7);
  return { screen: SCREEN_RACE, race, ui: {}, message: null };
}

function stageStart() {
  const trackDef = TRACKS.find((t) => t.id === 'ember');
  const race = createRace(trackDef, 'comet', 7, null);
  // Run the countdown to the green light, then a beat of the launch.
  runUntil(race, (r) => r.phase === 'race' && r.raceTime > 0.45, 60 * 10);
  return { screen: SCREEN_RACE, race, ui: {}, message: 'GO!' };
}

function stageNight() {
  const race = midRace('neon', 'mantis', 37);
  return { screen: SCREEN_RACE, race, ui: {}, message: null };
}

function stageResults() {
  // A real championship: race 1 on Ember Coast, then race 2 on Juniper Hairpins,
  // both actually driven to the finish by the autopilot. The results screen shows
  // the race-2 table and the standings after two races.
  const totals = new Map();
  const addPoints = (race) => {
    for (const { racer, points } of racePoints(race)) {
      const key = racer.isPlayer ? 'YOU' : racer.driver.name;
      const cur = totals.get(key) || { name: key, points: 0, isPlayer: racer.isPlayer };
      cur.points += points;
      totals.set(key, cur);
    }
  };
  const race1 = createRace(TRACKS[0], 'comet', 7, null);
  runUntil(race1, (r) => r.phase === PHASE_DONE, 60 * 900);
  addPoints(race1);
  const race2 = createRace(TRACKS[1], 'comet', 7, null);
  runUntil(race2, (r) => r.phase === PHASE_DONE, 60 * 900);
  addPoints(race2);
  const ui = {
    championship: { raceIndex: 1, totals: [...totals.values()] },
  };
  return { screen: SCREEN_RESULTS, race: race2, ui, message: null };
}

/** Stage the named scene and return what the renderer needs to paint it. */
export function stageShot(name) {
  if (name === 'start') return stageStart();
  if (name === 'night') return stageNight();
  if (name === 'results') return stageResults();
  return stageCover();
}

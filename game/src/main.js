// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps, and the renderer paints what is there. Screens: title, car select, track
// select, countdown, race, pause, results. The championship runs the three circuits
// in order and keeps points across them.
//
// ?shot=cover|start|night|results (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { CARS, POINTS, STEP, TRACKS } from './config.js';
import { createRace, formatTime, playerRacer, positions, racePoints, stepRace, PHASE_DONE, PHASE_RACE } from './race.js';
import { ACTION_CHAMP, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_CAR, SCREEN_COUNTDOWN, SCREEN_PAUSE, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, SCREEN_TRACK } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

/** An attract-mode race behind the title screen (autopilot drives the player). */
function attractRace() {
  const race = createRace(TRACKS[0], 'comet', 7, null);
  for (let i = 0; i < 60 * 24; i += 1) stepRace(race, STEP, null);
  return race;
}

function runShot(name) {
  const scene = stageShot(name);
  let painted = 0;
  function paint() {
    renderer.draw({ screen: scene.screen, race: scene.race, ui: scene.ui, message: scene.message, snap: true }, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let race = attractRace();
  let carIndex = 0;
  let trackIndex = 0;
  let championship = null;
  let message = null;
  let messageUntil = 0;
  let bestLaps = {};
  let bestChamp = null;
  let accumulator = 0;
  let last = performance.now();
  let prevLights = 0;

  function announce(text) {
    status.textContent = text;
  }
  function showMessage(text, seconds) {
    message = text;
    messageUntil = race ? race.time + seconds : seconds;
  }
  function startRace(trackIdx, carIdx, champ) {
    race = createRace(TRACKS[trackIdx], CARS[carIdx].id, 7 + trackIdx * 13, champ);
    screen = SCREEN_COUNTDOWN;
    prevLights = 0;
    announce(`Race on ${TRACKS[trackIdx].name}. Lights out soon.`);
  }
  function startChampionship() {
    championship = { raceIndex: 0, totals: [] };
    startRace(0, carIndex, championship);
  }
  function finishRace() {
    screen = SCREEN_RESULTS;
    const pts = racePoints(race);
    if (championship) {
      for (const { racer, points } of pts) {
        const key = racer.isPlayer ? 'YOU' : racer.driver.name;
        let row = championship.totals.find((t) => t.name === key);
        if (!row) {
          row = { name: key, points: 0, isPlayer: racer.isPlayer };
          championship.totals.push(row);
        }
        row.points += points;
      }
      const me = championship.totals.find((t) => t.isPlayer);
      const leader = [...championship.totals].sort((a, b) => b.points - a.points)[0];
      if (championship.raceIndex === 2) {
        bestChamp = me.points >= leader.points ? `CHAMPION — ${me.points} PTS` : `${me.points} PTS (CHAMPION: ${leader.name})`;
      }
    }
    const p = playerRacer(race);
    if (p.bestLap !== null) {
      const id = race.trackDef.id;
      if (!bestLaps[id] || p.bestLap < bestLaps[id]) bestLaps[id] = p.bestLap;
    }
    announce(`Race over. ${formatTime(p.finishTime)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_PAUSE || screen === SCREEN_COUNTDOWN)) {
      startRace(trackIndex, carIndex, championship);
      return;
    }
    if (screen === SCREEN_TITLE && actions & ACTION_CONFIRM) {
      audio.unlock();
      screen = SCREEN_CAR;
    } else if (screen === SCREEN_CAR && actions & ACTION_CONFIRM) {
      screen = SCREEN_TRACK;
    } else if (screen === SCREEN_TRACK && actions & ACTION_CONFIRM) {
      startRace(trackIndex, carIndex, null);
    } else if (screen === SCREEN_TRACK && actions & ACTION_CHAMP) {
      startChampionship();
    } else if (screen === SCREEN_RESULTS && actions & ACTION_CONFIRM) {
      if (championship && championship.raceIndex < 2) {
        championship.raceIndex += 1;
        trackIndex = championship.raceIndex;
        startRace(trackIndex, carIndex, championship);
      } else {
        championship = null;
        screen = SCREEN_TRACK;
      }
    } else if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSE;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSE) {
      screen = SCREEN_RACE;
      announce('Racing.');
    }
    // Arrow-key selection on the car/track screens.
    if (screen === SCREEN_CAR || screen === SCREEN_TRACK) {
      const d = input.driving();
      if (d.steer !== 0) {
        const now = performance.now();
        if (!handleActions.lastNav || now - handleActions.lastNav > 220) {
          handleActions.lastNav = now;
          if (screen === SCREEN_CAR) carIndex = (carIndex + d.steer + CARS.length) % CARS.length;
          else trackIndex = (trackIndex + d.steer + TRACKS.length) % TRACKS.length;
        }
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      stepRace(race, STEP, null);
      if (race.phase === PHASE_DONE) race = attractRace();
      return;
    }
    if (screen !== SCREEN_COUNTDOWN && screen !== SCREEN_RACE) return;
    const inputState = input.driving();
    const events = stepRace(race, STEP, inputState);
    for (const e of events) {
      if (e.type === 'light') {
        audio.countdown(false);
      } else if (e.type === 'green') {
        audio.countdown(true);
        screen = SCREEN_RACE;
        showMessage('GO!', 1.2);
      } else if (e.type === 'penalty') {
        showMessage('JUMP START — +5s PENALTY', 3);
      } else if (e.type === 'lap' && e.racer.isPlayer) {
        showMessage(e.lap === 3 ? 'FINAL LAP' : `LAP ${e.lap + 1}`, 1.6);
      } else if (e.type === 'bump') {
        audio.thud();
        renderer.addSparks((e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2);
      } else if (e.type === 'finish' && e.racer.isPlayer) {
        showMessage('FINISH!', 2.5);
      }
    }
    // Wall sparks from the cars' motion (live play only; skid marks now live in the
    // race state and are drawn from there).
    for (const racer of race.racers) {
      const car = racer.car;
      if (car.scrape > 0 && car.speed > 8) {
        renderer.addSparks(car.x + Math.cos(car.heading) * car.def.length * 0.4, car.y + Math.sin(car.heading) * car.def.length * 0.4);
      }
    }
    const player = playerRacer(race);
    audio.engine(Math.min(1, player.car.speed / player.car.def.topSpeed), player.car.drift);
    if (race.time > messageUntil) message = null;
    if (race.phase === PHASE_DONE) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
      step();
      accumulator -= STEP;
    }
    if (screen !== SCREEN_TITLE && screen !== SCREEN_COUNTDOWN && screen !== SCREEN_RACE) accumulator = 0;
    const ui = {
      carIndex, trackIndex, bestLaps, bestChamp,
      championship: championship ? { raceIndex: championship.raceIndex, totals: championship.totals } : null,
    };
    renderer.draw({ screen, race, ui, message, muted: audio.isMuted() }, STEP);
  }

  // Clicking the canvas confirms on menu screens (mouse support alongside keyboard).
  input.setTap(() => {
    if (screen === SCREEN_TITLE || screen === SCREEN_CAR || screen === SCREEN_TRACK || screen === SCREEN_RESULTS) {
      if (screen === SCREEN_TITLE) screen = SCREEN_CAR;
      else if (screen === SCREEN_CAR) screen = SCREEN_TRACK;
      else if (screen === SCREEN_TRACK) startRace(trackIndex, carIndex, null);
      else if (screen === SCREEN_RESULTS) {
        if (championship && championship.raceIndex < 2) {
          championship.raceIndex += 1;
          trackIndex = championship.raceIndex;
          startRace(trackIndex, carIndex, championship);
        } else {
          championship = null;
          screen = SCREEN_TRACK;
        }
      }
    }
  });

  announce('Emberline GP. Press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

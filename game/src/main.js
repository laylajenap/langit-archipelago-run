// LANGIT — Archipelago Run: the game loop, the screens, and the wiring.
// It owns the world, the renderer, the input and the audio, and nothing else:
// physics lives in world.js, drawing in render.js, sound in audio.js.
import { VIEW, MISSIONS } from './config.js';
import { World, STATUS } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { autopilot, stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7) || 7;

const input = new Input(canvas);
const audio = new AudioEngine();
const renderer = new Renderer();

let missionIndex = 0;
let world = new World(MISSIONS[0], seed);
let screen = 'title';

const CARD = { y: 300, w: 290, h: 170 };
function cardAt(i) {
  return { x: 190 + i * 310, y: CARD.y, w: CARD.w, h: CARD.h };
}
function inRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function startMission(i) {
  missionIndex = i;
  world = new World(MISSIONS[i], Math.floor(Math.random() * 90000) + 1000);
  screen = 'play';
  audio.start();
}

function startAudioOnce() {
  audio.start();
}
window.addEventListener('keydown', startAudioOnce, { once: true });
window.addEventListener('pointerdown', startAudioOnce, { once: true });

function handleEvents() {
  for (const ev of world.takeEvents()) {
    if (ev.type === 'ring') audio.ring();
    else if (ev.type === 'land') audio.land();
    else if (ev.type === 'crash') audio.crash();
    else if (ev.type === 'fuelout') audio.blip(220, 0.4, 0.25);
    else if (ev.type === 'takeoff') audio.blip(520, 0.15, 0.15);
  }
}

// ---- screenshot mode: one staged frame, then stop ----
if (shotName) {
  const missionForShot = shotName === 'landing' ? MISSIONS[1] : shotName === 'storm' ? MISSIONS[2] : MISSIONS[0];
  world = new World(missionForShot, seed);
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  renderer.draw(ctx, world, screen);
  document.title = `LANGIT shot ${shotName}`;
  window.__shotReady = true;
  window.__game = { world, screen };
} else {
  // ---- the live game ----
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (input.wasPressed('m')) audio.toggleMute();

    if (screen === 'title') {
      const click = input.takeClick();
      if (click) {
        for (let i = 0; i < 3; i += 1) {
          if (inRect(click.x, click.y, cardAt(i))) startMission(i);
        }
      }
      for (let i = 0; i < 3; i += 1) {
        if (input.wasPressed(String(i + 1))) startMission(i);
      }
      if (input.wasPressed('Enter', ' ')) startMission(missionIndex);
      // The title screen flies itself behind the cards.
      world.step(STEP, autopilot(world));
      if (world.status !== STATUS.FLYING) world.reset();
    } else if (screen === 'play') {
      if (input.wasPressed('p', 'Escape')) {
        screen = 'paused';
      } else {
        acc += dt;
        while (acc >= STEP) {
          world.step(STEP, input.intent());
          acc -= STEP;
        }
        handleEvents();
        audio.update(world.throttle, world.speedMs / 118);
        if (world.status === STATUS.CRASHED) screen = 'over';
        else if (world.status === STATUS.LANDED || world.status === STATUS.DONE) screen = 'complete';
      }
    } else if (screen === 'paused') {
      if (input.wasPressed('p', 'Escape', 'Enter')) screen = 'play';
      if (input.wasPressed('r')) startMission(missionIndex);
    } else {
      // over / complete
      if (input.wasPressed('r')) startMission(missionIndex);
      for (let i = 0; i < 3; i += 1) {
        if (input.wasPressed(String(i + 1))) startMission(i);
      }
    }

    renderer.draw(ctx, world, screen);
    input.endFrame();
  }
  requestAnimationFrame(frame);
  window.__game = { get world() { return world; }, get screen() { return screen; } };
}

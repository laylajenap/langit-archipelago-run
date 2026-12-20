// The screenshot scenes behind ?shot=title|rings|landing|storm. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (aim at the next ring, or at the strip on
// final approach), so the frame is what real play looks like and the same
// seed always gives the same frame. The game itself uses the same autopilot
// to keep the title screen flying.
import { MISSIONS } from './config.js';
import { STATUS } from './world.js';

const STEP = 1 / 60;

/** Steer one step toward the current objective; returns the intent to fly. */
export function autopilot(world) {
  const ring = world.nextRing();
  const rw = world.nextRunway();
  let wantX = 0;
  let wantAlt = 520;
  let wantSpeed = 68;
  // Never fly into a hillside: stay above the terrain ahead, whatever the
  // objective is. The pilot's own eyes do the same with the PULL UP warning.
  const terrainAhead = world.terrainH(world.s + 1200) + 150;
  if (ring && (!rw || ring.s < rw.s)) {
    wantX = ring.x;
    wantAlt = Math.max(ring.alt, terrainAhead);
    wantSpeed = 68;
  } else if (rw) {
    const dist = rw.s - world.s;
    const stripH = world.terrainH(rw.s);
    wantX = 0;
    // A 5-degree glide to the strip's own elevation, flaring in the last
    // 400 m so the sink rate stays inside the landing window. The glide is
    // steep enough that the plane catches the profile from cruise instead
    // of chasing it down the whole final and floating past the threshold.
    // The flare aims just below strip level, so the plane is commanded down
    // through the ground and touches firmly instead of floating a metre
    // above the strip until the plateau runs out. The terrain floor fades
    // out as the strip nears, so the glide takes over smoothly instead of
    // dropping off a cliff 800 m out.
    const glide = dist <= 400
      ? stripH + Math.max(-2, dist * 0.04)
      : stripH + Math.max(12, dist * 0.09);
    const w = Math.max(0, Math.min(1, (dist - 800) / 1700));
    wantAlt = glide + Math.max(0, terrainAhead - glide) * w;
    wantSpeed = 52;
  } else {
    wantAlt = Math.max(520, terrainAhead);
  }
  // Bank by heading error, not by lateral error: aim the nose where the
  // target is, and the lateral offset follows without oscillating.
  const wantHeading = Math.max(-25, Math.min(25, Math.atan2(wantX - world.xM, 800) / Math.PI * 180));
  const bank = Math.max(-1, Math.min(1, (wantHeading - world.headingDeg) * 0.08));
  // Pitch by altitude error, damped by the climb rate so it does not overshoot.
  const pitch = Math.max(-1, Math.min(1, (wantAlt - world.altM) / 60 - world.vspeedMs * 0.02));
  const throttleDelta = world.speedMs < wantSpeed - 2 ? 1 : world.speedMs > wantSpeed + 2 ? -1 : 0;
  return { throttleDelta, pitch, bank, mouseThrottle: null };
}

function fly(world, seconds, stopAt) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.status !== STATUS.FLYING) break;
    if (stopAt && stopAt(world)) break;
    world.step(STEP, autopilot(world));
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Any other name stages the title scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'rings') {
    fly(world, 34);
    return { screen: 'play', best: world.score };
  }
  if (name === 'landing') {
    // Island Hop, second strip: fly until on final for Pasir.
    world.mission = MISSIONS[1];
    world.reset();
    fly(world, 300, (w) => {
      const rw = w.nextRunway();
      if (!rw) return true;
      const dist = rw.s - w.s;
      return rw.name === 'Pasir' && dist < 1400 && w.altM < 130;
    });
    return { screen: 'play', best: world.score };
  }
  if (name === 'storm') {
    world.mission = MISSIONS[2];
    world.reset();
    fly(world, 20);
    return { screen: 'play', best: world.score };
  }
  fly(world, 4);
  return { screen: 'title', best: 0 };
}

// The flight itself: plane physics, the archipelago route, rings, runways,
// fuel and damage, landings and crashes. Rendering never touches these
// numbers except to draw them; input only steers through step().
import { PLANE } from './config.js';
import { makeRng, range } from './random.js';

const DEG = Math.PI / 180;
const MS_TO_KT = 1.94384;
const M_TO_FT = 3.28084;
const MS_TO_FPM = 196.85;

export const STATUS = {
  FLYING: 'flying',
  LANDED: 'landed',
  CRASHED: 'crashed',
  DONE: 'done',
};

export class World {
  constructor(mission, seed = 7) {
    this.mission = mission;
    this.seed = seed;
    this.reset();
  }

  reset() {
    const m = this.mission;
    this.s = 0;
    this.xM = 0;
    this.altM = 60;
    this.vspeedMs = 0;
    this.speedMs = 42;
    this.throttle = 0.55;
    this.pitchDeg = 0;
    this.bankDeg = 0;
    this.headingDeg = 0;
    this.fuel = m.fuel;
    this.damage = 0;
    this.score = 0;
    this.time = 0;
    this.status = STATUS.FLYING;
    this.statusDetail = '';
    this.grounded = false;
    this.fuelWarned = false;
    this.lastLanding = null;
    this.ringsHit = 0;
    this.ringsTotal = m.rings.length;
    this.landings = 0;
    this.landingsTotal = m.runways.length;
    this.ringState = m.rings.map(() => 'pending');
    this.runwayState = m.runways.map(() => 'pending');
    this.events = [];
    this.particles = [];
    this.shake = 0;
    this.stalled = false;
    this.scrapeWarn = false;
    const rng = makeRng(this.seed * 7919 + 13);
    this.clouds = [];
    for (let i = 0; i < 16; i += 1) {
      this.clouds.push({
        xM: range(rng, -1900, 1900),
        altM: range(rng, 480, 1500),
        s: range(rng, 0, 42000),
        r: range(rng, 90, 260),
      });
    }
    this.rainSeed = Math.floor(rng() * 100000);
  }

  // ---- derived readings for the HUD ----

  speedKt() {
    return this.speedMs * MS_TO_KT;
  }

  altFt() {
    return this.altM * M_TO_FT;
  }

  vsFpm() {
    return this.vspeedMs * MS_TO_FPM;
  }

  headingNorm() {
    return ((this.headingDeg % 360) + 360) % 360;
  }

  /** Ground height from the landforms alone, before the strips flatten it. */
  baseTerrainH(s) {
    let h = 0;
    for (const f of this.mission.features) {
      const d = (s - f.s) / f.half;
      if (Math.abs(d) < 1) {
        const prof = 0.5 + 0.5 * Math.cos(Math.PI * d);
        h = Math.max(h, f.h * prof);
      }
    }
    return h;
  }

  terrainH(s) {
    let h = this.baseTerrainH(s);
    // A strip is built on flattened ground: a plateau at the strip's own
    // elevation, blended in over 300 m, so the approach glides over level
    // ground instead of a hillside rising into the flight path. The plateau
    // runs 2500 m past the threshold and blends out over the last 800 m,
    // so a touch-and-go takeoff climbs over level ground instead of into
    // a hillside rising right at the strip's end.
    for (const rw of this.mission.runways) {
      const stripH = this.baseTerrainH(rw.s);
      const start = rw.s - 300;
      const end = rw.s + 2500;
      if (s < start || s > end) continue;
      let t = 1;
      if (s < start + 300) t = (s - start) / 300;
      else if (s > end - 800) t = (end - s) / 800;
      t = t * t * (3 - 2 * t);
      h = stripH * t + h * (1 - t);
    }
    return h;
  }

  clearance() {
    return this.altM - this.terrainH(this.s);
  }

  nextRing() {
    for (let i = 0; i < this.mission.rings.length; i += 1) {
      if (this.ringState[i] === 'pending') return { ...this.mission.rings[i], index: i };
    }
    return null;
  }

  nextRunway() {
    for (let i = 0; i < this.mission.runways.length; i += 1) {
      if (this.runwayState[i] === 'pending') return { ...this.mission.runways[i], index: i };
    }
    return null;
  }

  /** What the pilot is flying toward right now, for the HUD objective line. */
  objective() {
    if (this.status !== STATUS.FLYING) return this.statusDetail;
    const ring = this.nextRing();
    const rw = this.nextRunway();
    if (ring && (!rw || ring.s < rw.s)) {
      return `Ring ${this.ringsHit + 1}/${this.ringsTotal} — thread the glow`;
    }
    if (rw) return `Land at ${rw.name} strip — slow, level, centred`;
    return 'Route complete — fly on';
  }

  // ---- one physics step ----

  step(dt, intent) {
    if (this.status !== STATUS.FLYING) {
      // A landed plane rolls out; a crashed one stays where it fell.
      if (this.status === STATUS.LANDED) {
        this.speedMs = Math.max(0, this.speedMs - 26 * dt);
        this.s += this.speedMs * dt;
      }
      this.updateParticles(dt);
      this.shake = Math.max(0, this.shake - dt * 2.2);
      return;
    }
    this.time += dt;
    const prevS = this.s;

    // Throttle: keyboard nudges it, the mouse sets it outright.
    if (intent.mouseThrottle !== null && intent.mouseThrottle !== undefined) {
      const target = intent.mouseThrottle;
      this.throttle += Math.max(-1.6 * dt, Math.min(1.6 * dt, target - this.throttle));
    } else {
      this.throttle = Math.max(0, Math.min(1, this.throttle + intent.throttleDelta * 0.7 * dt));
    }
    if (this.fuel <= 0) this.throttle = 0;

    // Speed chases the throttle target.
    const targetSpeed = PLANE.minSpeed + this.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    const dv = Math.max(-PLANE.accel * dt, Math.min(PLANE.accel * dt, targetSpeed - this.speedMs));
    this.speedMs += dv;

    // Pitch and bank chase the pilot's command.
    const pitchTarget = intent.pitch * (intent.pitch > 0 ? PLANE.maxPitchUp : -PLANE.maxPitchDown);
    this.pitchDeg += Math.max(-45 * dt, Math.min(45 * dt, pitchTarget - this.pitchDeg));
    const bankTarget = intent.bank * PLANE.maxBank;
    this.bankDeg += Math.max(-70 * dt, Math.min(70 * dt, bankTarget - this.bankDeg));

    // On the ground the plane taxis on its strip; pitch up at speed lifts off.
    if (this.grounded) {
      this.altM = this.terrainH(this.s);
      this.vspeedMs = 0;
      this.s += this.speedMs * Math.cos(this.headingDeg * DEG) * dt;
      this.xM += Math.sin(this.headingDeg * DEG) * this.speedMs * dt;
      if (this.speedMs > 46 && this.pitchDeg > 4) {
        this.grounded = false;
        this.altM += 2;
        this.events.push({ type: 'takeoff' });
      }
      this.updateParticles(dt);
      return;
    }

    // Storm turbulence shoves the plane around — but it eases on short
    // final, so a steady hand can still put the courier down.
    if (this.mission.storm) {
      const rwF = this.nextRunway();
      const distF = rwF !== null ? rwF.s - this.s : Infinity;
      const onFinalF = rwF !== null && distF < 800 && distF > -100 && Math.abs(this.xM) <= 60;
      const tf = onFinalF ? 0.35 : 1;
      const wob = Math.sin(this.time * 2.3) * 0.6 + Math.sin(this.time * 5.1) * 0.4;
      this.bankDeg += wob * 6 * tf * dt;
      this.pitchDeg += Math.sin(this.time * 3.7) * 2.2 * tf * dt;
    }

    // Heading follows the bank; lateral drift follows the heading.
    this.headingDeg += this.bankDeg * PLANE.turnFactor * (this.speedMs / PLANE.cruiseSpeed) * dt;
    this.xM += Math.sin(this.headingDeg * DEG) * this.speedMs * dt;
    if (this.xM > 520) {
      this.xM = 520;
      this.headingDeg *= 0.9;
    } else if (this.xM < -520) {
      this.xM = -520;
      this.headingDeg *= 0.9;
    }

    // Vertical speed from pitch and speed; a stall drops the nose.
    this.stalled = this.speedMs < PLANE.minSpeed + 4;
    let vs = this.speedMs * Math.sin(this.pitchDeg * DEG) * PLANE.climbFactor;
    if (this.stalled) {
      vs = Math.min(vs, -5);
      this.pitchDeg += Math.max(-20 * dt, Math.min(0, -8 - this.pitchDeg));
    }
    this.vspeedMs = Math.max(-13, Math.min(13, vs));
    this.altM += this.vspeedMs * dt;
    if (this.altM < 0) this.altM = 0;

    // Forward progress along the route.
    this.s += this.speedMs * Math.cos(this.headingDeg * DEG) * dt;

    // Fuel burns with the throttle; empty means gliding.
    this.fuel = Math.max(0, this.fuel - (PLANE.fuelBurnBase + PLANE.fuelBurnThrottle * this.throttle) * dt);
    if (this.fuel <= 0 && !this.fuelWarned) {
      this.fuelWarned = true;
      this.events.push({ type: 'fuelout' });
    }

    // Rings: crossing one's station checks the thread.
    for (let i = 0; i < this.mission.rings.length; i += 1) {
      const ring = this.mission.rings[i];
      if (this.ringState[i] !== 'pending') continue;
      if (prevS < ring.s && this.s >= ring.s) {
        const miss = Math.hypot(this.xM - ring.x, this.altM - ring.alt);
        if (miss < ring.r) {
          const acc = 1 - miss / ring.r;
          const pts = Math.round(PLANE.ringScore + PLANE.ringCentreBonus * acc);
          this.score += pts;
          this.ringsHit += 1;
          this.ringState[i] = 'hit';
          this.events.push({ type: 'ring', points: pts, centre: acc > 0.75 });
          this.burst(640, 330, '#ffd166', 26);
        } else {
          this.ringState[i] = 'missed';
          this.events.push({ type: 'ringmiss' });
        }
      }
    }

    // Terrain: the ground the pilot must not meet, except on a strip.
    const ground = this.terrainH(this.s);
    const clear = this.altM - ground;
    const rw = this.nextRunway();
    const onStrip = rw !== null && this.s >= rw.s && this.s <= rw.s + 1500 && Math.abs(this.xM) <= PLANE.landMaxOffsetM;
    // A climb-out over the strip just landed on is the same safe ground,
    // even though that strip is no longer the next objective.
    const onAnyStrip = this.mission.runways.some(r => this.s >= r.s && this.s <= r.s + 1500 && Math.abs(this.xM) <= PLANE.landMaxOffsetM);
    if (clear <= 0) {
      if (onStrip && this.speedMs <= PLANE.landMaxSpeed && this.vsFpm() >= -PLANE.landMaxSinkFpm) {
        const quality = Math.max(0, 1 - Math.abs(this.vsFpm()) / PLANE.landMaxSinkFpm);
        const pts = Math.round(PLANE.landScore * (0.6 + 0.4 * quality));
        this.score += pts;
        this.landings += 1;
        this.runwayState[rw.index] = 'landed';
        this.lastLanding = { runway: rw.name, points: pts };
        this.altM = ground;
        this.vspeedMs = 0;
        this.events.push({ type: 'land', points: pts, runway: rw.name });
        this.burst(640, 620, '#d8c9a3', 30);
        // Last strip of the sortie ends it on the runway; any earlier one
        // is a stop on the way, and the pilot takes off again.
        if (this.nextRing() === null && this.nextRunway() === null) {
          this.status = STATUS.LANDED;
          this.statusDetail = `Landed at ${rw.name} — +${pts} — sortie complete`;
        } else {
          this.grounded = true;
          this.statusDetail = `Landed at ${rw.name} — +${pts}`;
        }
      } else {
        this.crash(onStrip ? 'Too fast or too steep for the strip' : 'Terrain');
      }
    } else if (clear < PLANE.scrapeMarginM && !onAnyStrip) {
      // On short final, aligned with the strip, the hillside is the approach,
      // not a scrape: the glide, not the ground, is judged there.
      const distToStrip = rw !== null ? rw.s - this.s : Infinity;
      const onFinal = rw !== null && distToStrip < 600 && distToStrip > -100 && Math.abs(this.xM) <= 60;
      if (!onFinal) {
        this.damage = Math.min(100, this.damage + PLANE.scrapeDamage * dt);
        this.scrapeWarn = true;
        this.shake = Math.max(this.shake, 0.35);
        if (this.damage >= 100) this.crash('Airframe overstressed');
      } else {
        this.scrapeWarn = false;
      }
    } else {
      this.scrapeWarn = false;
    }

    // Flying past a strip without landing marks it missed and moves on.
    if (rw !== null && this.s > rw.s + 2500 && this.status === STATUS.FLYING) {
      this.runwayState[rw.index] = 'missed';
      this.events.push({ type: 'stripmiss', runway: rw.name });
      if (this.nextRing() === null && this.nextRunway() === null) {
        this.status = STATUS.DONE;
        this.statusDetail = 'Route complete';
      }
    }

    this.updateParticles(dt);
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }

  crash(why) {
    this.status = STATUS.CRASHED;
    this.statusDetail = why;
    this.damage = 100;
    this.shake = 1;
    this.events.push({ type: 'crash', why });
    this.burst(640, 560, '#ff5a3c', 60);
    this.burst(640, 560, '#3a3a3a', 40);
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 260;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        life: 0.5 + Math.random() * 0.7,
        max: 1.2,
        color,
        r: 2 + Math.random() * 4,
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 220 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  /** Drain and clear the events the step produced, for sounds and flashes. */
  takeEvents() {
    const evs = this.events;
    this.events = [];
    return evs;
  }
}

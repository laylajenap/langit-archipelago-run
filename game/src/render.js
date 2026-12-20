// Every pixel of LANGIT: sky, sea, islands, volcano, rings, runway, the
// plane seen from behind, and the lit HUD. It only draws the world's state;
// it never changes it. All art is drawn in code — no image is loaded.
import { VIEW, SKY, STRIP_STYLE } from './config.js';
import { STATUS } from './world.js';

const DEG = Math.PI / 180;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(6, 12, 24, 0.58)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size, color, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

export class Renderer {
  constructor() {
    this.time = 0;
  }

  horizonY(world) {
    return Math.max(300, Math.min(560, 430 + world.pitchDeg * 3.5));
  }

  persp(distM) {
    return 700 / (Math.max(30, distM) + 300);
  }

  /** Project a world point to the screen; scale is pixels per metre there. */
  project(world, xM, altM, distM) {
    const p = this.persp(distM);
    return {
      x: 640 + (xM - world.xM) * p * 3 - world.headingDeg * 5,
      y: this.horizonY(world) - (altM - world.altM) * p * 2.2,
      p,
    };
  }

  draw(ctx, world, screen) {
    this.time += 1 / 60;
    const storm = world.mission.storm;
    ctx.save();
    if (world.shake > 0.01) {
      ctx.translate((Math.random() - 0.5) * world.shake * 14, (Math.random() - 0.5) * world.shake * 10);
    }
    this.drawSky(ctx, world, storm);
    this.drawMountains(ctx, world, storm);
    this.drawSea(ctx, world, storm);
    this.drawFeatures(ctx, world, storm);
    this.drawClouds(ctx, world, storm);
    this.drawRunway(ctx, world);
    this.drawRings(ctx, world);
    this.drawGroundStrip(ctx, world);
    this.drawPlane(ctx, world, screen);
    this.drawParticles(ctx, world);
    if (storm) this.drawRain(ctx);
    ctx.restore();
    this.drawVignette(ctx);
    if (screen === 'title') this.drawTitle(ctx, world);
    else {
      this.drawHud(ctx, world);
      if (screen === 'paused') this.drawCentreCard(ctx, 'PAUSED', 'P to resume · R to restart');
      if (screen === 'over') this.drawCentreCard(ctx, 'CRASHED', `${world.statusDetail} — R to fly again`);
      if (screen === 'complete') {
        const mins = Math.floor(world.time / 60);
        const secs = Math.floor(world.time % 60);
        this.drawCentreCard(
          ctx,
          world.status === 'landed' ? 'SORTIE COMPLETE' : 'ROUTE COMPLETE',
          `${world.statusDetail} · Score ${world.score} · Rings ${world.ringsHit}/${world.ringsTotal} · Landings ${world.landings}/${world.landingsTotal} · ${mins}:${String(secs).padStart(2, '0')} — R to fly again`,
        );
      }
    }
  }

  drawSky(ctx, world, storm) {
    const hy = this.horizonY(world);
    const g = ctx.createLinearGradient(0, 0, 0, hy + 40);
    g.addColorStop(0, storm ? SKY.stormTop : SKY.top);
    g.addColorStop(0.55, storm ? SKY.stormMid : SKY.mid);
    g.addColorStop(0.9, storm ? SKY.stormLow : SKY.low);
    g.addColorStop(1, storm ? SKY.stormHorizon : SKY.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, hy + 40);
    if (!storm) {
      // Low golden sun with a soft halo.
      const sg = ctx.createRadialGradient(SKY.sunX, SKY.sunY, 8, SKY.sunX, SKY.sunY, 190);
      sg.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
      sg.addColorStop(0.25, 'rgba(255, 170, 90, 0.55)');
      sg.addColorStop(1, 'rgba(255, 140, 60, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(SKY.sunX - 200, SKY.sunY - 200, 400, 400);
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.arc(SKY.sunX, SKY.sunY, SKY.sunR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawMountains(ctx, world, storm) {
    const hy = this.horizonY(world);
    const drift = -world.headingDeg * 2.2;
    // Far range: soft purple silhouettes. Near range: darker green ridges.
    for (const [color, amp, base, speed] of [
      [storm ? '#1c2739' : '#4a2d63', 46, 0, 0.5],
      [storm ? '#141d2c' : '#2e4a3a', 66, 26, 1.0],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-20, hy + 2);
      for (let x = -20; x <= VIEW.width + 20; x += 40) {
        const n = Math.sin((x + drift * speed) * 0.011 + base) * 0.5
          + Math.sin((x + drift * speed) * 0.004 + base * 2.7) * 0.5;
        ctx.lineTo(x, hy - 8 - (n * 0.5 + 0.5) * amp);
      }
      ctx.lineTo(VIEW.width + 20, hy + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawSea(ctx, world, storm) {
    const hy = this.horizonY(world);
    const g = ctx.createLinearGradient(0, hy, 0, VIEW.height);
    g.addColorStop(0, storm ? '#2c3e55' : '#2f7f8f');
    g.addColorStop(0.5, storm ? '#1d2c40' : '#1d5a72');
    g.addColorStop(1, storm ? '#101c2c' : '#123f57');
    ctx.fillStyle = g;
    ctx.fillRect(0, hy, VIEW.width, VIEW.height - hy);
    // Sun glitter on the water, scrolling with the flight.
    ctx.fillStyle = storm ? 'rgba(180, 200, 220, 0.10)' : 'rgba(255, 210, 130, 0.16)';
    const off = (world.s * 0.9) % 90;
    for (let i = 0; i < 26; i += 1) {
      const y = hy + 26 + ((i * 53 + off) % 300);
      const w = 26 + ((i * 37) % 60);
      const x = ((i * 211) % VIEW.width) - 40;
      ctx.fillRect(x, y, w, 2);
    }
  }

  featureColor(kind, storm) {
    if (storm) return { body: '#1a2432', sand: '#3d4450', snow: '#5a6a7d' };
    return {
      volcano: { body: '#3d3a4e', sand: '#6b5a44', snow: '#e8e0d0' },
      island: { body: '#2f5d43', sand: '#c9a86a', snow: '#9db98a' },
      atoll: { body: '#3f7a52', sand: '#e8d5a0', snow: '#bcd6a0' },
      terraces: { body: '#476b35', sand: '#b89a5e', snow: '#8fae6a' },
    }[kind] || { body: '#2f5d43', sand: '#c9a86a', snow: '#9db98a' };
  }

  drawFeatures(ctx, world, storm) {
    const hy = this.horizonY(world);
    const list = world.mission.features
      .map((f) => ({ f, dist: f.s - world.s }))
      .filter(({ dist }) => dist > -2500 && dist < 15000)
      .sort((a, b) => b.dist - a.dist);
    for (const { f, dist } of list) {
      const p = this.persp(dist);
      const cx = 640 - world.headingDeg * 5 - world.xM * p * 3;
      const wPx = f.w * p;
      const hPx = f.h * p * 0.62;
      const c = this.featureColor(f.kind, storm);
      const haze = Math.max(0.35, Math.min(1, 1.6 - dist / 9000));
      ctx.globalAlpha = haze;
      ctx.fillStyle = c.body;
      ctx.beginPath();
      if (f.kind === 'volcano') {
        // A cone with a bitten crater and a smoke curl.
        ctx.moveTo(cx - wPx / 2, hy + 2);
        ctx.lineTo(cx - wPx * 0.12, hy - hPx);
        ctx.lineTo(cx - wPx * 0.05, hy - hPx + hPx * 0.12);
        ctx.lineTo(cx + wPx * 0.05, hy - hPx + hPx * 0.12);
        ctx.lineTo(cx + wPx * 0.12, hy - hPx);
        ctx.lineTo(cx + wPx / 2, hy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = c.snow;
        ctx.beginPath();
        ctx.moveTo(cx - wPx * 0.12, hy - hPx);
        ctx.lineTo(cx - wPx * 0.05, hy - hPx + hPx * 0.12);
        ctx.lineTo(cx + wPx * 0.05, hy - hPx + hPx * 0.12);
        ctx.lineTo(cx + wPx * 0.12, hy - hPx);
        ctx.closePath();
        ctx.fill();
        // Smoke rising from the crater, drifting with time.
        ctx.fillStyle = 'rgba(220, 220, 215, 0.5)';
        for (let i = 0; i < 3; i += 1) {
          const t = (this.time * 0.12 + i * 0.33) % 1;
          ctx.beginPath();
          ctx.arc(cx + Math.sin(t * 9) * 8 + t * 26, hy - hPx - t * 70, 7 + t * 16, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (f.kind === 'atoll') {
        ctx.ellipse(cx, hy, wPx / 2, Math.max(6, hPx * 0.24), 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = c.sand;
        ctx.beginPath();
        ctx.ellipse(cx, hy, wPx / 2, Math.max(4, hPx * 0.13), 0, Math.PI, Math.PI * 2);
        ctx.fill();
      } else {
        // Island or terraces: a rounded ridge with a pale beach at its foot.
        ctx.beginPath();
        ctx.moveTo(cx - wPx / 2, hy + 2);
        ctx.quadraticCurveTo(cx - wPx * 0.28, hy - hPx * 0.9, cx, hy - hPx);
        ctx.quadraticCurveTo(cx + wPx * 0.28, hy - hPx * 0.9, cx + wPx / 2, hy + 2);
        ctx.closePath();
        ctx.fill();
        if (f.kind === 'terraces') {
          ctx.strokeStyle = 'rgba(230, 220, 170, 0.55)';
          ctx.lineWidth = 2;
          for (let i = 1; i <= 3; i += 1) {
            const yy = hy - (hPx * i) / 4;
            const ww = (wPx * (4 - i)) / 4.6;
            ctx.beginPath();
            ctx.moveTo(cx - ww / 2, yy);
            ctx.quadraticCurveTo(cx, yy - hPx * 0.08, cx + ww / 2, yy);
            ctx.stroke();
          }
        }
        ctx.fillStyle = c.sand;
        ctx.fillRect(cx - wPx / 2, hy - 2, wPx, 4);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawClouds(ctx, world, storm) {
    for (const c of world.clouds) {
      const dist = c.s - world.s;
      if (dist < -600 || dist > 13000) continue;
      const pr = this.project(world, c.xM, c.altM, dist);
      const r = Math.max(6, c.r * pr.p * 1.5);
      ctx.fillStyle = storm ? 'rgba(120, 130, 150, 0.5)' : 'rgba(255, 244, 230, 0.72)';
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, r, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pr.x - r * 0.5, pr.y + r * 0.08, r * 0.6, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pr.x + r * 0.5, pr.y + r * 0.08, r * 0.6, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawRunway(ctx, world) {
    const rw = world.nextRunway();
    if (!rw) return;
    const dist = rw.s - world.s;
    if (dist < -1700 || dist > 7500) return;
    const groundH = (s) => world.terrainH(s);
    const corner = (xM, s) => {
      const d = Math.max(30, s - world.s);
      return this.project(world, xM, groundH(s), d);
    };
    const style = STRIP_STYLE[rw.kind] || STRIP_STYLE.volcano;
    const a = corner(-19, rw.s);
    const b = corner(19, rw.s);
    const c2 = corner(19, rw.s + 1500);
    const d2 = corner(-19, rw.s + 1500);
    ctx.fillStyle = '#33333d';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(d2.x, d2.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e8e2c8';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Centreline dashes, projected segment by segment.
    ctx.strokeStyle = '#f5efc8';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i += 1) {
      const s0 = rw.s + (i * 1500) / 8 + 20;
      const s1 = rw.s + ((i + 0.55) * 1500) / 8;
      const p0 = corner(0, s0);
      const p1 = corner(0, s1);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    // Threshold bars and edge lights.
    const t0 = corner(-14, rw.s + 40);
    const t1 = corner(14, rw.s + 40);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.min(t0.x, t1.x), Math.min(t0.y, t1.y) - 3, Math.abs(t1.x - t0.x), 5);
    ctx.fillStyle = '#ffb347';
    for (let i = 0; i <= 6; i += 1) {
      const s = rw.s + (i * 1500) / 6;
      const l = corner(-21, s);
      const r = corner(21, s);
      ctx.beginPath();
      ctx.arc(l.x, l.y, 3, 0, Math.PI * 2);
      ctx.arc(r.x, r.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Strip name on the threshold, big enough to read at a glance.
    const name = this.project(world, 0, groundH(rw.s) + 4, Math.max(30, dist));
    label(ctx, rw.name.toUpperCase(), name.x, name.y - 14, Math.max(13, Math.min(30, name.p * 26)), '#ffe9b0', 'center');
    void style;
  }

  drawRings(ctx, world) {
    for (let i = 0; i < world.mission.rings.length; i += 1) {
      const ring = world.mission.rings[i];
      const state = world.ringState[i];
      if (state === 'hit') continue;
      const dist = ring.s - world.s;
      if (dist < -60 || dist > 9000) continue;
      const pr = this.project(world, ring.x, ring.alt, dist);
      const r = Math.max(4, ring.r * pr.p);
      const isNext = world.nextRing() && world.nextRing().index === i;
      ctx.save();
      ctx.globalAlpha = state === 'missed' ? 0.35 : Math.max(0.55, Math.min(1, 1.4 - dist / 7000));
      ctx.strokeStyle = isNext ? '#ffd166' : '#9ad1ff';
      ctx.shadowColor = isNext ? '#ffb347' : '#6db3ff';
      ctx.shadowBlur = isNext ? 22 : 10;
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = isNext ? 'rgba(255, 209, 102, 0.12)' : 'rgba(154, 209, 255, 0.08)';
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, r, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (isNext) {
        label(ctx, `${Math.round(dist)} m`, pr.x, pr.y + r * 0.42 + 20, 15, '#ffe9b0', 'center');
      }
    }
    // A beacon arrow when the next ring sits off-screen.
    const next = world.nextRing();
    if (next) {
      const dist = next.s - world.s;
      if (dist > 0 && dist < 9000) {
        const pr = this.project(world, next.x, next.alt, dist);
        if (pr.x < 60 || pr.x > 1220 || pr.y < 110 || pr.y > 640) {
          const ax = Math.max(60, Math.min(1220, pr.x));
          const ay = Math.max(120, Math.min(620, pr.y));
          ctx.fillStyle = '#ffd166';
          ctx.beginPath();
          ctx.moveTo(ax, ay - 14);
          ctx.lineTo(ax + 11, ay + 8);
          ctx.lineTo(ax - 11, ay + 8);
          ctx.closePath();
          ctx.fill();
          label(ctx, `RING ${Math.round(dist)} m`, ax, ay + 28, 14, '#ffe9b0', 'center');
        }
      }
    }
  }

  drawGroundStrip(ctx, world) {
    // The near ground rushing by: a band at the bottom whose height follows
    // the altitude, so low flight feels low and high flight feels high.
    const h = Math.max(26, Math.min(150, 150 - world.altM * 0.055));
    const y = VIEW.height - h;
    const g = ctx.createLinearGradient(0, y, 0, VIEW.height);
    g.addColorStop(0, '#3d6b35');
    g.addColorStop(1, '#223d1e');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, VIEW.width, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    const off = (world.s * 0.55) % 120;
    for (let i = 0; i < 10; i += 1) {
      const x = ((i * 173 + off) % (VIEW.width + 120)) - 60;
      ctx.fillRect(x, y + 8 + (i % 3) * 14, 70, 3);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, y, VIEW.width, 3);
  }

  drawPlane(ctx, world, screen) {
    const bob = Math.sin(this.time * 2.1) * 2.5;
    const px = 640 + world.bankDeg * 1.1;
    const py = 566 + bob - world.pitchDeg * 1.4;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(world.bankDeg * 0.9 * DEG);
    // Main wings, spread wide behind the fuselage.
    ctx.fillStyle = '#1f7a6d';
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(-168, 26);
    ctx.lineTo(-168, 40);
    ctx.lineTo(-10, 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, -6);
    ctx.lineTo(168, 26);
    ctx.lineTo(168, 40);
    ctx.lineTo(10, 16);
    ctx.closePath();
    ctx.fill();
    // Wingtip navigation lights: red left, green right, blinking white tail.
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(-166, 33, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#37e08a';
    ctx.beginPath();
    ctx.arc(166, 33, 5, 0, Math.PI * 2);
    ctx.fill();
    if (Math.floor(this.time * 1.6) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 62, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tail fin and stabilisers.
    ctx.fillStyle = '#e8542f';
    ctx.beginPath();
    ctx.moveTo(-8, 52);
    ctx.lineTo(0, 12);
    ctx.lineTo(8, 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1f7a6d';
    ctx.beginPath();
    ctx.moveTo(-58, 44);
    ctx.lineTo(-58, 56);
    ctx.lineTo(-6, 52);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(58, 44);
    ctx.lineTo(58, 56);
    ctx.lineTo(6, 52);
    ctx.closePath();
    ctx.fill();
    // Fuselage, wide at the tail and tapering to the nose, with a stripe.
    const fg = ctx.createLinearGradient(-16, 0, 16, 0);
    fg.addColorStop(0, '#c9b98a');
    fg.addColorStop(0.5, '#f6ead0');
    fg.addColorStop(1, '#c9b98a');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-17, 58);
    ctx.quadraticCurveTo(-19, 6, -9, -34);
    ctx.quadraticCurveTo(0, -44, 9, -34);
    ctx.quadraticCurveTo(19, 6, 17, 58);
    ctx.quadraticCurveTo(0, 66, -17, 58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8542f';
    ctx.fillRect(-17, 30, 34, 7);
    // Cockpit windows, lit from inside.
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.ellipse(-6, -14, 5, 9, -0.25, 0, Math.PI * 2);
    ctx.ellipse(6, -14, 5, 9, 0.25, 0, Math.PI * 2);
    ctx.fill();
    // Propeller blur at the nose, seen edge-on from behind.
    ctx.strokeStyle = 'rgba(240, 240, 235, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -40, 26, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    void screen;
  }

  drawParticles(ctx, world) {
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawRain(ctx) {
    ctx.strokeStyle = 'rgba(200, 215, 235, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 97 + this.time * 900) % (VIEW.width + 40) - 20;
      const y = (i * 173 + this.time * 1500) % (VIEW.height + 40) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 9, y + 26);
    }
    ctx.stroke();
  }

  drawVignette(ctx) {
    const g = ctx.createRadialGradient(640, 400, 380, 640, 400, 780);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  // ---- HUD ----

  drawHud(ctx, world) {
    const kt = Math.round(world.speedKt());
    const alt = Math.round(world.altFt());
    const vs = Math.round(world.vsFpm());
    const agl = Math.max(0, Math.round(world.clearance() * 3.28084));
    // Altitude, top left.
    panel(ctx, 24, 24, 232, 108);
    label(ctx, 'ALTITUDE', 42, 52, 13, '#9fb4d8');
    label(ctx, `${alt.toLocaleString('en-US')} ft`, 42, 88, 30, '#ffffff');
    label(ctx, `V/S ${vs >= 0 ? '+' : ''}${vs} fpm · AGL ${agl} ft`, 42, 114, 14, '#cfe0f5');
    // Speed and throttle, top right.
    panel(ctx, 1024, 24, 232, 108);
    label(ctx, 'SPEED', 1042, 52, 13, '#9fb4d8');
    label(ctx, `${kt} kt`, 1042, 88, 30, '#ffffff');
    label(ctx, 'THR', 1042, 114, 13, '#9fb4d8');
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, 1088, 102, 150, 12, 6);
    ctx.fill();
    ctx.fillStyle = world.throttle > 0.85 ? '#ff9a3d' : '#37c978';
    roundRect(ctx, 1088, 102, Math.max(6, 150 * world.throttle), 12, 6);
    ctx.fill();
    // Compass tape, top centre.
    panel(ctx, 430, 24, 420, 74);
    const hdg = world.headingNorm();
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, 430, 24, 420, 74, 10);
    ctx.clip();
    for (let d = -60; d <= 60; d += 5) {
      const deg = Math.round((hdg + d) / 5) * 5;
      const x = 640 + (deg - hdg) * 3.2;
      const major = deg % 45 === 0;
      ctx.strokeStyle = major ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, 62);
      ctx.lineTo(x, major ? 76 : 70);
      ctx.stroke();
      if (major) {
        const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
        const norm = ((deg % 360) + 360) % 360;
        label(ctx, names[norm] || String(norm), x, 52, 13, '#ffffff', 'center');
      }
    }
    ctx.restore();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(640, 24);
    ctx.lineTo(632, 38);
    ctx.lineTo(648, 38);
    ctx.closePath();
    ctx.fill();
    label(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, 640, 92, 15, '#ffe9b0', 'center');
    // Fuel and damage, bottom left.
    panel(ctx, 24, 664, 268, 112);
    label(ctx, 'FUEL', 42, 692, 13, '#9fb4d8');
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, 42, 700, 232, 14, 7);
    ctx.fill();
    ctx.fillStyle = world.fuel < 25 ? '#ff5a3c' : '#37c978';
    roundRect(ctx, 42, 700, Math.max(6, 232 * world.fuel / 100), 14, 7);
    ctx.fill();
    label(ctx, `${Math.round(world.fuel)}%`, 42, 736, 14, '#ffffff');
    label(ctx, 'DAMAGE', 42, 758, 13, '#9fb4d8');
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, 118, 746, 156, 12, 6);
    ctx.fill();
    ctx.fillStyle = world.damage > 60 ? '#ff5a3c' : '#ffb347';
    roundRect(ctx, 118, 746, Math.max(4, 156 * world.damage / 100), 12, 6);
    ctx.fill();
    // Score and objective, bottom right.
    panel(ctx, 988, 664, 268, 112);
    label(ctx, 'SCORE', 1006, 692, 13, '#9fb4d8');
    label(ctx, String(world.score), 1006, 724, 28, '#ffffff');
    label(ctx, `Rings ${world.ringsHit}/${world.ringsTotal} · Landings ${world.landings}/${world.landingsTotal}`, 1006, 748, 13, '#cfe0f5');
    label(ctx, world.objective(), 1006, 768, 13, '#ffe9b0');
    // Warnings, centre.
    const warns = [];
    if (world.stalled && world.status === STATUS.FLYING) warns.push('STALL — NOSE DOWN');
    if (world.fuel > 0 && world.fuel < 25) warns.push('LOW FUEL');
    if (world.scrapeWarn) warns.push('PULL UP — TERRAIN');
    if (world.fuel <= 0 && world.status === STATUS.FLYING) warns.push('FUEL EMPTY — GLIDING');
    if (warns.length > 0 && Math.floor(this.time * 2.4) % 2 === 0) {
      label(ctx, warns.join('   ·   '), 640, 168, 24, '#ff6a4d', 'center');
    }
    if (world.grounded && world.status === STATUS.FLYING) {
      label(ctx, 'ON THE GROUND — throttle up, pitch up to take off', 640, 200, 18, '#ffe9b0', 'center');
    }
  }

  drawTitle(ctx, world) {
    ctx.fillStyle = 'rgba(8, 10, 26, 0.42)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    label(ctx, 'LANGIT', 640, 168, 92, '#ffe9b0', 'center');
    label(ctx, 'A R C H I P E L A G O   R U N', 640, 206, 22, '#ffd166', 'center');
    label(ctx, 'A bush pilot, three sorties, one golden hour over the islands.', 640, 244, 18, '#e8ecf5', 'center');
    const cards = [
      { n: '1', name: 'Cincin Karang', tag: 'RING RUN', brief: 'Thread 8 rings along the volcano valley.' },
      { n: '2', name: 'Lompat Pulau', tag: 'ISLAND HOP', brief: 'Land gently on three island strips.' },
      { n: '3', name: 'Kurir Badai', tag: 'STORM COURIER', brief: 'Six rings through the storm, a tight tank.' },
    ];
    cards.forEach((c, i) => {
      const x = 190 + i * 310;
      panel(ctx, x, 300, 290, 170);
      label(ctx, c.n, x + 24, 340, 26, '#ffd166');
      label(ctx, c.name, x + 24, 376, 22, '#ffffff');
      label(ctx, c.tag, x + 24, 400, 13, '#9fb4d8');
      ctx.fillStyle = '#cfe0f5';
      ctx.font = '400 15px system-ui, sans-serif';
      ctx.textAlign = 'left';
      this.wrapText(ctx, c.brief, x + 24, 428, 242, 20);
    });
    label(ctx, 'Click a mission or press 1 – 3', 640, 520, 18, '#ffe9b0', 'center');
    label(ctx, '↑ ↓ pitch   ·   ← → bank   ·   W / S throttle   ·   mouse steers, hold to boost', 640, 556, 16, '#dfe6f2', 'center');
    label(ctx, 'P pause   ·   M mute   ·   R restart', 640, 584, 16, '#dfe6f2', 'center');
    void world;
  }

  wrapText(ctx, text, x, y, maxW, lh) {
    const words = text.split(' ');
    let line = '';
    let yy = y;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, yy);
        line = w;
        yy += lh;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, yy);
  }

  drawCentreCard(ctx, title, sub) {
    ctx.fillStyle = 'rgba(8, 10, 26, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(ctx, 340, 300, 600, 190);
    label(ctx, title, 640, 372, 44, '#ffe9b0', 'center');
    ctx.fillStyle = '#e8ecf5';
    ctx.font = '400 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    this.wrapText(ctx, sub, 380, 420, 520, 24);
  }
}

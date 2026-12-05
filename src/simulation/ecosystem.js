import { getSandSurfaceY } from '../physics/rigidBodies.js';

/**
 * Simulates swaying kelp, swimming tropical fish, a scuttling sandbed crab,
 * rising air bubbles, and ballistic water splash droplets.
 */
export class EcosystemSimulation {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.time = 0;

    this.kelp = [];
    this.fishes = [];
    this.bubbles = [];
    this.droplets = [];
    this.rocks = [];

    this.crab = {
      x: width * 0.22,
      vx: 0.35,
      dir: 1,
      walkPhase: 0,
      clawPhase: 0,
      startle: 0,
    };

    this.initEnvironment();
  }

  initEnvironment() {
    const w = this.width;
    const h = this.height;

    // Seed kelp clusters on far-left, mid-left, mid-right, and far-right
    const kelpSpecs = [
      { rx: 0.025, height: 210, width: 22, shade: 0 },
      { rx: 0.055, height: 265, width: 25, shade: 1 },
      { rx: 0.088, height: 175, width: 19, shade: 2 },
      { rx: 0.125, height: 120, width: 16, shade: 1 },
      { rx: 0.875, height: 130, width: 17, shade: 2 },
      { rx: 0.915, height: 235, width: 24, shade: 1 },
      { rx: 0.948, height: 275, width: 26, shade: 0 },
      { rx: 0.978, height: 190, width: 20, shade: 2 },
    ];

    this.kelp = kelpSpecs.map((spec, idx) => ({
      ...spec,
      phase: idx * 1.15,
      bend: 0,
      bendVel: 0,
      segments: 10,
    }));

    // Seed seabed rocks & shells
    this.rocks = [
      { rx: 0.07, rw: 44, rh: 24, tone: '#2d3739' },
      { rx: 0.11, rw: 28, rh: 17, tone: '#384344' },
      { rx: 0.37, rw: 36, rh: 18, tone: '#2b3436' },
      { rx: 0.56, rw: 26, rh: 14, tone: '#3a423f' },
      { rx: 0.72, rw: 40, rh: 20, tone: '#2f393b' },
      { rx: 0.89, rw: 46, rh: 24, tone: '#273133' },
      { rx: 0.93, rw: 24, rh: 15, tone: '#3a4648' },
    ];

    // Seed tropical fish school (blue damselfish + orange clownfish)
    const fishColors = [
      { body: '#2ca9ff', fin: '#63d2ff', stripe: '#0b5c9e', size: 1.05 },
      { body: '#2494f2', fin: '#7be0ff', stripe: '#0b4f8c', size: 0.88 },
      { body: '#3ab8ff', fin: '#8ae3ff', stripe: '#1366ab', size: 0.78 },
      { body: '#ff7d3b', fin: '#ffb470', stripe: '#ffffff', size: 0.95 },
      { body: '#1e88e5', fin: '#5ec9ff', stripe: '#0d47a1', size: 0.92 },
      { body: '#2bb3ff', fin: '#7ee6ff', stripe: '#0e5896', size: 0.72 },
      { body: '#ff8a47', fin: '#ffc187', stripe: '#ffffff', size: 0.8 },
    ];

    this.fishes = fishColors.map((palette, i) => ({
      x: w * (0.16 + ((i * 0.12) % 0.7)),
      y: h * (0.56 + ((i % 4) * 0.065)),
      vx: (i % 2 === 0 ? 1 : -1) * (0.85 + Math.random() * 0.8),
      vy: 0,
      targetY: h * (0.56 + ((i % 4) * 0.065)),
      palette,
      tailPhase: Math.random() * Math.PI * 2,
      turnTimer: 1 + Math.random() * 4,
      facing: i % 2 === 0 ? 1 : -1,
    }));

    // Initial ambient bubbles
    this.bubbles = [];
    for (let i = 0; i < 24; i++) {
      this.spawnBubble(
        Math.random() * w,
        h * 0.5 + Math.random() * (h * 0.36),
        1.6 + Math.random() * 3.8
      );
    }

    this.crab.x = w * 0.22;
  }

  resize(width, height) {
    const prevW = this.width || width;
    const prevH = this.height || height;
    this.width = Math.max(320, width);
    this.height = Math.max(320, height);
    const rx = this.width / prevW;
    const ry = this.height / prevH;

    for (const f of this.fishes) {
      f.x *= rx;
      f.y *= ry;
      f.targetY *= ry;
    }
    this.crab.x *= rx;
  }

  spawnBubble = (x, y, r = 2.5) => {
    if (this.bubbles.length > 90) return;
    this.bubbles.push({
      x,
      y,
      r,
      vy: -(0.75 + Math.random() * 1.1 + r * 0.15),
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: 0.35 + Math.random() * 0.55,
      alpha: 0.45 + Math.random() * 0.4,
    });
  };

  spawnDroplet = (x, y, vx, vy, r = 2.4) => {
    if (this.droplets.length > 140) return;
    this.droplets.push({
      x,
      y,
      vx,
      vy,
      r,
      alpha: 0.85,
    });
  };

  startleFish(epicenterX, epicenterY, intensity = 1) {
    for (const f of this.fishes) {
      const dx = f.x - epicenterX;
      const dy = f.y - epicenterY;
      const dist = Math.hypot(dx, dy);
      if (dist < 220) {
        const push = ((220 - dist) / 220) * 3.6 * intensity;
        f.vx += (dx >= 0 ? 1 : -1) * push;
        f.vy += (dy / Math.max(20, dist)) * push * 0.6;
        f.facing = f.vx >= 0 ? 1 : -1;
      }
    }
  }

  step(dt, waterSim) {
    const dtScale = Math.min(2.0, dt * 60);
    this.time += dt;

    // 1. Update kelp sway driven by ambient ocean current + water slosh
    const slosh = waterSim.sloshVelocity;
    for (const k of this.kelp) {
      const ambientTarget = Math.sin(this.time * 1.35 + k.phase) * 16;
      const sloshForce = slosh * 0.55;
      const springForce = (ambientTarget + sloshForce - k.bend) * 0.045;
      k.bendVel = (k.bendVel + springForce * dtScale) * Math.pow(0.92, dtScale);
      k.bend = Math.max(-78, Math.min(78, k.bend + k.bendVel * dtScale));
    }

    // 2. Update swimming fish
    for (const f of this.fishes) {
      f.turnTimer -= dt;
      if (f.turnTimer <= 0) {
        f.turnTimer = 2.2 + Math.random() * 4.5;
        const surfY = waterSim.getSurfaceY(f.x) + 32;
        const sandY = getSandSurfaceY(f.x, this.width, this.height) - 26;
        f.targetY = surfY + Math.random() * Math.max(40, sandY - surfY);
        if (Math.random() < 0.35) {
          f.vx = -f.vx;
        }
      }

      // Gentle cruise speed
      const desiredSpeed = (f.vx >= 0 ? 1 : -1) * (0.9 + (f.palette.size * 0.3));
      f.vx += (desiredSpeed - f.vx) * 0.025 * dtScale + slosh * 0.004 * dtScale;
      f.vy += (f.targetY - f.y) * 0.008 * dtScale;
      f.vy *= Math.pow(0.95, dtScale);

      f.x += f.vx * dtScale;
      f.y += f.vy * dtScale;

      if (Math.abs(f.vx) > 0.12) {
        f.facing = f.vx > 0 ? 1 : -1;
      }

      // Keep inside tank bounds & safely underwater
      const margin = 46;
      if (f.x < margin) {
        f.x = margin;
        f.vx = Math.abs(f.vx) + 0.6;
      } else if (f.x > this.width - margin) {
        f.x = this.width - margin;
        f.vx = -Math.abs(f.vx) - 0.6;
      }

      const minFishY = waterSim.getSurfaceY(f.x) + 22;
      const maxFishY = getSandSurfaceY(f.x, this.width, this.height) - 22;
      if (f.y < minFishY) {
        f.y = minFishY;
        f.vy = Math.abs(f.vy) + 0.5;
      } else if (f.y > maxFishY) {
        f.y = maxFishY;
        f.vy = -Math.abs(f.vy) - 0.4;
      }

      const speed = Math.hypot(f.vx, f.vy);
      f.tailPhase += dt * (5.5 + speed * 4.2);
    }

    // 3. Update animated orange crab patrolling the left sandbed (reacts gently to tilt & slosh)
    const crabMinX = this.width * 0.14;
    const crabMaxX = this.width * 0.33;
    const tiltSlide = Math.sin(waterSim.tiltAngle || 0) * 1.4;
    this.crab.x += (this.crab.vx + tiltSlide) * dtScale + slosh * 0.015 * dtScale;
    if (this.crab.x < crabMinX) {
      this.crab.x = crabMinX;
      this.crab.vx = 0.35 + Math.random() * 0.25;
    } else if (this.crab.x > crabMaxX) {
      this.crab.x = crabMaxX;
      this.crab.vx = -(0.35 + Math.random() * 0.25);
    }
    this.crab.walkPhase += dt * (Math.abs(this.crab.vx) * 14 + 2.5);
    this.crab.clawPhase += dt * 2.8;
    if (this.crab.startle > 0) {
      this.crab.startle = Math.max(0, this.crab.startle - dt * 1.5);
    }

    // 4. Ambient bubble emitter from seafloor & crab
    if (Math.random() < 0.14 * dtScale) {
      const bx = this.width * (0.08 + Math.random() * 0.84);
      const by = getSandSurfaceY(bx, this.width, this.height) - 4;
      this.spawnBubble(bx, by, 1.4 + Math.random() * 3.4);
    }

    // Update bubbles (buoyant direction shifts subtly with gyro tilt)
    const bubbleTiltX = -Math.sin(waterSim.tiltAngle || 0) * 1.4;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.wobblePhase += dt * 4.2;
      b.x += (Math.sin(b.wobblePhase) * b.wobbleAmp + slosh * 0.025 + bubbleTiltX) * dtScale;
      b.y += b.vy * dtScale;
      const surfY = waterSim.getSurfaceY(b.x);
      if (b.y - b.r <= surfY + 2) {
        this.bubbles.splice(i, 1);
      }
    }

    // 5. Update ballistic water splash droplets (gravity shifts with gyro tilt)
    const dropGx = Math.sin(waterSim.tiltAngle || 0) * 0.38;
    const dropGy = Math.cos(waterSim.tiltAngle || 0) * 0.38;
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.vx += dropGx * dtScale;
      d.vy += dropGy * dtScale;
      d.x += d.vx * dtScale;
      d.y += d.vy * dtScale;

      const surfY = waterSim.getSurfaceY(d.x);
      if (d.y >= surfY && d.vy > 0) {
        waterSim.splash(d.x, 18, d.vy * 0.12, d.vx * 0.06, null);
        this.droplets.splice(i, 1);
      } else if (d.x < -20 || d.x > this.width + 20 || d.y > this.height + 20) {
        this.droplets.splice(i, 1);
      }
    }
  }
}

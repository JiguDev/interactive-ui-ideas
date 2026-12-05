/**
 * Computes contoured sandbed height at pixel X.
 * Keeps a warm undulating seafloor around the bottom 11-14% of the tank.
 */
export function getSandSurfaceY(x, width, height) {
  const base = height * 0.885;
  const nx = x / Math.max(1, width);
  const dune1 = Math.sin(nx * Math.PI * 2.2 + 0.4) * 10;
  const dune2 = Math.cos(nx * Math.PI * 5.0 - 0.7) * 5;
  const edgeRise = Math.pow(Math.abs(nx - 0.5) * 2, 2.2) * 8;
  return base - dune1 - dune2 - edgeRise;
}

/**
 * Multi-circle rigid body definition + solver with Archimedes buoyancy,
 * hydrodynamic drag, wave advection, sand/wall bounds, and spring grabber.
 */
export class RigidBodyWorld {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.bodies = [];
    this.grabbedBodyId = null;
    this.grabLocalX = 0;
    this.grabLocalY = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.pointerVx = 0;
    this.pointerVy = 0;
    this.gravityTilt = 0; // radians from mobile gyro, 0 on desktop/fallback
    this.initBodies();
  }

  setGravityTilt(tiltRad) {
    this.gravityTilt = Math.max(-0.48, Math.min(0.48, tiltRad));
  }

  getScale() {
    const wScale = this.width / 1280;
    const hScale = this.height / 760;
    return Math.max(0.54, Math.min(1.18, Math.min(wScale, hScale)));
  }

  initBodies() {
    const w = this.width;
    const h = this.height;
    const s = this.getScale();
    const waterY = h * 0.44;
    const sandBase = h * 0.88;

    this.bodies = [
      {
        id: 'digit-4-left',
        kind: 'digit',
        label: '4',
        x: w * 0.265,
        y: Math.min(sandBase - 78 * s, waterY + 128 * s),
        vx: 0,
        vy: 0,
        angle: -0.16,
        omega: 0,
        width: 132 * s,
        height: 150 * s,
        mass: 3.6,
        inertia: 14500 * s * s,
        buoyancy: 0.975, // sits gracefully low-mid tank above the sandbed
        restitution: 0.32,
        circles: this.makeDigitCircles('4', s),
        submergedRatio: 1,
        wasSubmerged: true,
      },
      {
        id: 'digit-0',
        kind: 'digit',
        label: '0',
        x: w * 0.505,
        y: Math.min(sandBase - 76 * s, waterY + 148 * s),
        vx: 0,
        vy: 0,
        angle: 0.16,
        omega: 0,
        width: 124 * s,
        height: 150 * s,
        mass: 3.8,
        inertia: 14500 * s * s,
        buoyancy: 0.95, // rests calmly in the center on/near the sandbed
        restitution: 0.3,
        circles: this.makeDigitCircles('0', s),
        submergedRatio: 1,
        wasSubmerged: true,
      },
      {
        id: 'digit-4-right',
        kind: 'digit',
        label: '4',
        x: w * 0.72,
        y: Math.min(sandBase - 78 * s, waterY + 122 * s),
        vx: 0,
        vy: 0,
        angle: -0.18,
        omega: 0,
        width: 132 * s,
        height: 150 * s,
        mass: 3.6,
        inertia: 14500 * s * s,
        buoyancy: 0.985,
        restitution: 0.32,
        circles: this.makeDigitCircles('4', s),
        submergedRatio: 1,
        wasSubmerged: true,
      },
      {
        id: 'glass-card',
        kind: 'dom-card',
        x: w * 0.38,
        y: Math.min(sandBase - 55 * s, waterY + 178 * s),
        vx: 0,
        vy: 0,
        angle: -0.03,
        omega: 0,
        width: Math.max(180, 222 * Math.min(1.05, s * 1.05)),
        height: Math.max(60, 72 * Math.min(1.05, s * 1.05)),
        mass: 1.6,
        inertia: 6500 * s * s,
        buoyancy: 1.04,
        restitution: 0.36,
        circles: this.makeBoxCircles(222 * Math.min(1.05, s * 1.05), 72 * Math.min(1.05, s * 1.05)),
        submergedRatio: 1,
        wasSubmerged: true,
      },
      {
        id: 'glass-home',
        kind: 'dom-pill',
        x: w * 0.67,
        y: waterY + 26 * s,
        vx: 0,
        vy: 0,
        angle: 0.03,
        omega: 0,
        width: Math.max(134, 156 * Math.min(1.05, s * 1.05)),
        height: Math.max(36, 42 * Math.min(1.05, s * 1.05)),
        mass: 1.1,
        inertia: 3200 * s * s,
        buoyancy: 1.42, // floats right near the surface!
        restitution: 0.4,
        circles: this.makeBoxCircles(156 * Math.min(1.05, s * 1.05), 42 * Math.min(1.05, s * 1.05)),
        submergedRatio: 0.7,
        wasSubmerged: true,
      },
      {
        id: 'sunken-prop',
        kind: 'anchor',
        x: w * 0.785,
        y: getSandSurfaceY(w * 0.785, w, h) - 22 * s,
        vx: 0,
        vy: 0,
        angle: 0.08,
        omega: 0,
        width: 52 * s,
        height: 54 * s,
        mass: 2.8,
        inertia: 2200 * s * s,
        buoyancy: 0.55, // sinks cleanly to the sandbed
        restitution: 0.25,
        circles: [
          { lx: 0, ly: -8 * s, r: 17 * s },
          { lx: -12 * s, ly: 10 * s, r: 14 * s },
          { lx: 12 * s, ly: 10 * s, r: 14 * s },
        ],
        submergedRatio: 1,
        wasSubmerged: true,
      },
    ];
  }

  makeDigitCircles(label, s) {
    if (label === '4') {
      return [
        { lx: 10 * s, ly: -44 * s, r: 24 * s },
        { lx: -28 * s, ly: 8 * s, r: 23 * s },
        { lx: 15 * s, ly: 12 * s, r: 28 * s },
        { lx: 40 * s, ly: 12 * s, r: 19 * s },
        { lx: 15 * s, ly: 48 * s, r: 23 * s },
      ];
    }
    return [
      { lx: 0, ly: -42 * s, r: 31 * s },
      { lx: -21 * s, ly: 0, r: 27 * s },
      { lx: 21 * s, ly: 0, r: 27 * s },
      { lx: 0, ly: 42 * s, r: 31 * s },
    ];
  }

  makeBoxCircles(w, h) {
    const r = h * 0.48;
    const span = Math.max(0, w * 0.5 - r);
    return [
      { lx: -span, ly: 0, r },
      { lx: -span * 0.33, ly: 0, r },
      { lx: span * 0.33, ly: 0, r },
      { lx: span, ly: 0, r },
    ];
  }

  resize(width, height) {
    const prevW = this.width || width;
    const prevH = this.height || height;
    this.width = Math.max(320, width);
    this.height = Math.max(320, height);
    const s = this.getScale();
    const rx = this.width / prevW;
    const ry = this.height / prevH;

    for (const b of this.bodies) {
      b.x *= rx;
      b.y *= ry;
      if (b.kind === 'digit') {
        b.width = (b.label === '0' ? 124 : 132) * s;
        b.height = 150 * s;
        b.inertia = 12000 * s * s;
        b.circles = this.makeDigitCircles(b.label, s);
      } else if (b.kind === 'dom-card') {
        b.width = Math.max(180, 222 * Math.min(1.05, s * 1.05));
        b.height = Math.max(60, 72 * Math.min(1.05, s * 1.05));
        b.inertia = 5800 * s * s;
        b.circles = this.makeBoxCircles(b.width, b.height);
      } else if (b.kind === 'dom-pill') {
        b.width = Math.max(134, 156 * Math.min(1.05, s * 1.05));
        b.height = Math.max(36, 42 * Math.min(1.05, s * 1.05));
        b.inertia = 2600 * s * s;
        b.circles = this.makeBoxCircles(b.width, b.height);
      } else if (b.kind === 'anchor') {
        b.width = 52 * s;
        b.height = 54 * s;
        b.inertia = 2200 * s * s;
        b.circles = [
          { lx: 0, ly: -8 * s, r: 17 * s },
          { lx: -12 * s, ly: 10 * s, r: 14 * s },
          { lx: 12 * s, ly: 10 * s, r: 14 * s },
        ];
      }
    }
  }

  localToWorld(b, lx, ly) {
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);
    return {
      x: b.x + lx * cos - ly * sin,
      y: b.y + lx * sin + ly * cos,
    };
  }

  worldToLocal(b, wx, wy) {
    const dx = wx - b.x;
    const dy = wy - b.y;
    const cos = Math.cos(-b.angle);
    const sin = Math.sin(-b.angle);
    return {
      x: dx * cos - dy * sin,
      y: dx * sin + dy * cos,
    };
  }

  hitTest(wx, wy, preferDom = false) {
    // Check in reverse render order so frontmost bodies grab first
    const ordered = [...this.bodies].reverse();
    for (const b of ordered) {
      if (preferDom && (b.kind === 'dom-card' || b.kind === 'dom-pill')) {
        const loc = this.worldToLocal(b, wx, wy);
        if (Math.abs(loc.x) <= b.width * 0.56 && Math.abs(loc.y) <= b.height * 0.65) {
          return b;
        }
      }
      for (const c of b.circles) {
        const p = this.localToWorld(b, c.lx, c.ly);
        const dx = wx - p.x;
        const dy = wy - p.y;
        if (dx * dx + dy * dy <= (c.r + 10) * (c.r + 10)) {
          return b;
        }
      }
    }
    return null;
  }

  startGrab(bodyId, wx, wy) {
    const b = this.bodies.find((item) => item.id === bodyId);
    if (!b) return false;
    const loc = this.worldToLocal(b, wx, wy);
    this.grabbedBodyId = bodyId;
    this.grabLocalX = loc.x;
    this.grabLocalY = loc.y;
    this.pointerX = wx;
    this.pointerY = wy;
    this.pointerVx = 0;
    this.pointerVy = 0;
    return true;
  }

  moveGrab(wx, wy, vx, vy) {
    this.pointerX = wx;
    this.pointerY = wy;
    this.pointerVx = vx;
    this.pointerVy = vy;
  }

  releaseGrab() {
    if (!this.grabbedBodyId) return;
    const b = this.bodies.find((item) => item.id === this.grabbedBodyId);
    if (b) {
      // Impart controlled throw momentum on release
      b.vx = b.vx * 0.65 + Math.max(-24, Math.min(24, this.pointerVx * 0.45));
      b.vy = b.vy * 0.65 + Math.max(-24, Math.min(24, this.pointerVy * 0.45));
    }
    this.grabbedBodyId = null;
  }

  applyWindowImpulse(ax, ay) {
    for (const b of this.bodies) {
      if (b.id === this.grabbedBodyId) continue;
      // Objects slosh with the tank acceleration
      b.vx += ax * 0.19;
      b.vy += ay * 0.14;
      b.omega += (ax * 0.00085) * (Math.random() * 0.5 + 0.75);
    }
  }

  resettle() {
    const w = this.width;
    const h = this.height;
    const s = this.getScale();
    const waterY = h * 0.44;
    const sandBase = h * 0.88;
    const targets = {
      'digit-4-left': { x: w * 0.265, y: Math.min(sandBase - 78 * s, waterY + 128 * s), angle: -0.16 },
      'digit-0': { x: w * 0.505, y: Math.min(sandBase - 76 * s, waterY + 148 * s), angle: 0.16 },
      'digit-4-right': { x: w * 0.72, y: Math.min(sandBase - 78 * s, waterY + 122 * s), angle: -0.18 },
      'glass-card': { x: w * 0.38, y: Math.min(sandBase - 55 * s, waterY + 178 * s), angle: -0.03 },
      'glass-home': { x: w * 0.67, y: waterY + 26 * s, angle: 0.03 },
      'sunken-prop': { x: w * 0.785, y: getSandSurfaceY(w * 0.785, w, h) - 22 * s, angle: 0.08 },
    };
    for (const b of this.bodies) {
      const t = targets[b.id];
      if (!t) continue;
      b.vx += (t.x - b.x) * 0.045;
      b.vy += (t.y - b.y) * 0.045;
      b.omega += (t.angle - b.angle) * 0.08;
    }
  }

  step(dt, waterSim, spawnDropletCb = null, spawnBubbleCb = null) {
    const dtScale = Math.min(1.6, dt * 60);
    const baseG = 0.46;
    const gx = Math.sin(this.gravityTilt) * baseG;
    const gy = Math.cos(this.gravityTilt) * baseG;

    // Home x-ratios so 4 - 0 - 4 gently settle back into order after big shakes
    const homeXRatios = {
      'digit-4-left': 0.265,
      'digit-0': 0.505,
      'digit-4-right': 0.72,
    };

    // 1. External forces: gravity, Archimedes buoyancy, water current, grab spring
    for (const b of this.bodies) {
      let fx = b.mass * gx;
      let fy = b.mass * gy;
      let torque = 0;

      // Sample buoyancy across body circles
      let submergedCount = 0;
      const totalSamples = b.circles.length;
      for (const c of b.circles) {
        const p = this.localToWorld(b, c.lx, c.ly);
        const surf = waterSim.getSurfaceState(p.x);
        const depth = p.y + c.r - surf.y;
        const frac = Math.max(0, Math.min(1, depth / Math.max(1, c.r * 2)));
        if (frac > 0) {
          submergedCount += frac;
          const upFx = (-b.mass * gx * b.buoyancy * frac) / totalSamples;
          const upFy = (-b.mass * gy * b.buoyancy * frac) / totalSamples;
          const currForceX = (surf.flowX * 0.0085 * frac * b.mass) / totalSamples;
          fx += upFx + currForceX;
          fy += upFy;

          // Torque = r x F
          const rx = p.x - b.x;
          const ry = p.y - b.y;
          torque += rx * upFy - ry * (upFx + currForceX);
        }
      }

      const prevSub = b.submergedRatio;
      b.submergedRatio = submergedCount / Math.max(1, totalSamples);

      // Splash when entering or exiting water rapidly!
      if ((prevSub < 0.25 && b.submergedRatio >= 0.25) || (prevSub >= 0.25 && b.submergedRatio < 0.25)) {
        const speed = Math.hypot(b.vx, b.vy);
        if (speed > 2.4) {
          const impulse = Math.min(13, Math.max(-13, b.vy * 0.85));
          waterSim.splash(b.x, b.width * 0.65, impulse, b.vx * 0.5, spawnDropletCb);
          if (spawnBubbleCb && b.vy > 2.5) {
            const count = Math.min(12, Math.floor(speed * 1.1));
            for (let k = 0; k < count; k++) {
              spawnBubbleCb(
                b.x + (Math.random() - 0.5) * b.width * 0.7,
                waterSim.getSurfaceY(b.x) + 12 + Math.random() * 26,
                2.5 + Math.random() * 4.5
              );
            }
          }
        }
      } else if (b.submergedRatio > 0.1 && b.submergedRatio < 0.92 && Math.abs(b.vy) > 3.2) {
        // Continuous wake ripple when dragging through the meniscus
        waterSim.splash(b.x, b.width * 0.42, b.vy * 0.14, b.vx * 0.15, null);
      }

      // Very soft lane-keeping bias when resting un-tilted so 4-0-4 don't permanently swap after big shakes
      if (
        b.id !== this.grabbedBodyId &&
        homeXRatios[b.id] !== undefined &&
        Math.abs(this.gravityTilt) < 0.08 &&
        b.submergedRatio > 0.45
      ) {
        const targetX = this.width * homeXRatios[b.id];
        fx += (targetX - b.x) * 0.0042 * b.mass;
      }

      // Gentle upright restoring torque in water so digits & glass controls remain readable
      const uprightStrength = b.kind === 'dom-card' || b.kind === 'dom-pill' ? 140 : 48;
      const targetAngle = b.kind === 'digit' ? (b.id === 'digit-0' ? 0.14 : b.id === 'digit-4-right' ? -0.16 : -0.14) : 0;
      const angleDiff = Math.atan2(Math.sin(b.angle - targetAngle), Math.cos(b.angle - targetAngle));
      if (b.submergedRatio > 0.15) {
        torque -= angleDiff * uprightStrength * b.submergedRatio;
      }

      // Grab spring joint
      if (b.id === this.grabbedBodyId) {
        const worldGrab = this.localToWorld(b, this.grabLocalX, this.grabLocalY);
        const dx = this.pointerX - worldGrab.x;
        const dy = this.pointerY - worldGrab.y;
        const k = 0.55 * b.mass;
        const gForceX = dx * k - b.vx * 0.38 * b.mass;
        const gForceY = dy * k - b.vy * 0.38 * b.mass;
        fx += gForceX;
        fy += gForceY;
        const rx = worldGrab.x - b.x;
        const ry = worldGrab.y - b.y;
        torque += rx * gForceY - ry * gForceX;
      }

      // Integrate velocity
      b.vx += (fx / b.mass) * dtScale;
      b.vy += (fy / b.mass) * dtScale;
      b.omega += (torque / b.inertia) * dtScale;

      // Hydrodynamic drag vs air drag
      const linDrag = 0.992 - b.submergedRatio * 0.052;
      const angDrag = 0.985 - b.submergedRatio * 0.058;
      b.vx *= Math.pow(linDrag, dtScale);
      b.vy *= Math.pow(linDrag, dtScale);
      b.omega *= Math.pow(angDrag, dtScale);

      // Clamp extreme velocities for numerical stability
      b.vx = Math.max(-32, Math.min(32, b.vx));
      b.vy = Math.max(-32, Math.min(32, b.vy));
      b.omega = Math.max(-0.22, Math.min(0.22, b.omega));

      b.x += b.vx * dtScale;
      b.y += b.vy * dtScale;
      b.angle += b.omega * dtScale;
    }

    // 2. Pairwise multi-circle collisions + boundary constraints (3 solver iterations)
    for (let iter = 0; iter < 3; iter++) {
      // Body vs Body
      for (let i = 0; i < this.bodies.length; i++) {
        const a = this.bodies[i];
        for (let j = i + 1; j < this.bodies.length; j++) {
          const b = this.bodies[j];
          // Don't collide glass-pill with anchor or overly aggressively with card unless close
          this.resolveBodyPair(a, b);
        }
      }

      // Body vs Walls & Sandbed
      for (const b of this.bodies) {
        for (const c of b.circles) {
          const p = this.localToWorld(b, c.lx, c.ly);
          // Left wall
          if (p.x - c.r < 10) {
            const pen = 10 - (p.x - c.r);
            b.x += pen;
            if (b.vx < 0) b.vx *= -b.restitution;
          }
          // Right wall
          if (p.x + c.r > this.width - 10) {
            const pen = p.x + c.r - (this.width - 10);
            b.x -= pen;
            if (b.vx > 0) b.vx *= -b.restitution;
          }
          // Top wall
          if (p.y - c.r < 54) {
            const pen = 54 - (p.y - c.r);
            b.y += pen;
            if (b.vy < 0) b.vy *= -0.3;
          }
          // Sandbed bottom
          const sandY = getSandSurfaceY(p.x, this.width, this.height) + 6;
          if (p.y + c.r > sandY) {
            const pen = p.y + c.r - sandY;
            b.y -= pen;
            if (b.vy > 0) {
              b.vy *= -b.restitution * 0.45;
              b.vx *= 0.9;
              const rx = p.x - b.x;
              b.omega -= (rx * b.vy) / Math.max(800, b.inertia);
            }
          }
        }
      }
    }
  }

  resolveBodyPair(a, b) {
    // Broadphase bounding sphere check
    const maxSpanA = (a.width + a.height) * 0.55;
    const maxSpanB = (b.width + b.height) * 0.55;
    if (Math.hypot(b.x - a.x, b.y - a.y) > maxSpanA + maxSpanB) return;

    for (const ca of a.circles) {
      const pa = this.localToWorld(a, ca.lx, ca.ly);
      for (const cb of b.circles) {
        const pb = this.localToWorld(b, cb.lx, cb.ly);
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const minDist = ca.r + cb.r;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;

          const invMa = a.id === this.grabbedBodyId ? 0.15 / a.mass : 1 / a.mass;
          const invMb = b.id === this.grabbedBodyId ? 0.15 / b.mass : 1 / b.mass;
          const invSum = invMa + invMb;

          a.x -= nx * overlap * (invMa / invSum) * 0.72;
          a.y -= ny * overlap * (invMa / invSum) * 0.72;
          b.x += nx * overlap * (invMb / invSum) * 0.72;
          b.y += ny * overlap * (invMb / invSum) * 0.72;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const e = Math.min(a.restitution, b.restitution);
            const j = (-(1 + e) * velAlongNormal) / invSum;
            a.vx -= j * invMa * nx;
            a.vy -= j * invMa * ny;
            b.vx += j * invMb * nx;
            b.vy += j * invMb * ny;
          }
        }
      }
    }
  }
}

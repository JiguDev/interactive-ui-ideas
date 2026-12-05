/**
 * Smooth shallow-water heightfield simulation with surface-tension smoothing,
 * fundamental slosh modes for realistic window-shake inertia, mobile gyro tilt,
 * directional bow waves, and breaking-crest spray emission.
 */
export class WaterSimulation {
  constructor(width, height, columnCount = 220) {
    this.width = width;
    this.height = height;
    this.columnCount = columnCount;
    this.restY = height * 0.44;

    this.heights = new Float32Array(columnCount);
    this.tempHeights = new Float32Array(columnCount);
    this.velocities = new Float32Array(columnCount);
    this.tempVelocities = new Float32Array(columnCount);
    this.foam = new Float32Array(columnCount);
    this.leftDeltas = new Float32Array(columnCount);
    this.rightDeltas = new Float32Array(columnCount);

    this.sloshVelocity = 0;
    this.tiltAngle = 0; // External gravity tilt in radians (from mobile gyro)
    this.ambientTime = 0;
    this.calmFactor = 0;
  }

  resize(width, height) {
    this.width = Math.max(320, width);
    this.height = Math.max(320, height);
    this.restY = this.height * 0.44;
  }

  getColumnWidth() {
    return this.width / (this.columnCount - 1);
  }

  getTargetHeightAt(i) {
    if (Math.abs(this.tiltAngle) < 0.001) return 0;
    const norm = (i / (this.columnCount - 1)) * 2 - 1; // [-1, 1]
    const maxTiltAmp = this.height * 0.28;
    const tiltShift = Math.tan(this.tiltAngle) * (this.width * 0.5) * norm;
    return Math.max(-maxTiltAmp, Math.min(maxTiltAmp, tiltShift));
  }

  getSurfaceY(x) {
    const colW = this.getColumnWidth();
    const clampedX = Math.max(0, Math.min(this.width, x));
    const idxFloat = clampedX / colW;
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(this.columnCount - 1, i0 + 1);
    const t = idxFloat - i0;
    const h = this.heights[i0] * (1 - t) + this.heights[i1] * t;
    return this.restY + h;
  }

  getSurfaceState(x) {
    const colW = this.getColumnWidth();
    const clampedX = Math.max(0, Math.min(this.width, x));
    const i = Math.min(this.columnCount - 3, Math.max(2, Math.floor(clampedX / colW)));
    const slope = (this.heights[i + 2] - this.heights[i - 2]) / Math.max(1, colW * 4);
    return {
      y: this.getSurfaceY(x),
      vy: this.velocities[i],
      slope,
      flowX: this.sloshVelocity - slope * 150,
    };
  }

  setGyroTilt(tiltRadians) {
    this.tiltAngle = Math.max(-0.48, Math.min(0.48, tiltRadians));
  }

  /**
   * Excites smooth rolling slosh waves when the browser window or mobile device shakes.
   * Uses low-order fluid modes (no jagged per-column noise) so waves roll organically.
   */
  applyWindowShake(ax, ay, spawnDropletCb = null) {
    const clampedAx = Math.max(-95, Math.min(95, ax));
    const clampedAy = Math.max(-75, Math.min(75, ay));

    this.sloshVelocity += clampedAx * 0.55;

    const n = this.columnCount;
    const phaseShift = this.ambientTime * 2.4;
    for (let i = 0; i < n; i++) {
      const norm = (i / (n - 1)) * 2 - 1; // [-1, 1]
      // Smooth fundamental slosh + gentle 2nd/3rd fluid harmonics (never jagged grid noise)
      const mode1 = Math.sin(norm * Math.PI * 0.5);
      const mode2 = Math.sin(norm * Math.PI) * 0.25;
      const wallSurge = Math.pow(Math.abs(norm), 2.2) * Math.sign(norm) * 0.45;
      this.velocities[i] += (mode1 + mode2 + wallSurge) * clampedAx * 0.26;

      if (Math.abs(clampedAy) > 2) {
        const verticalRipple = Math.sin(norm * Math.PI * 1.5 + phaseShift) * 0.6;
        this.velocities[i] += clampedAy * 0.14 * verticalRipple;
      }

      if (Math.abs(clampedAx) > 14) {
        this.foam[i] = Math.min(1, this.foam[i] + Math.pow(Math.abs(norm), 2) * 0.09);
      }
    }

    // Emit realistic splash arc from the climbing wall when shaking hard
    if (spawnDropletCb && Math.abs(clampedAx) > 14) {
      const hitRightWall = clampedAx > 0;
      const baseX = hitRightWall ? this.width - 18 : 18;
      const surfY = this.getSurfaceY(baseX);
      const count = Math.min(16, Math.floor(Math.abs(clampedAx) * 0.3));
      for (let k = 0; k < count; k++) {
        const inward = hitRightWall ? -1 : 1;
        spawnDropletCb(
          baseX + inward * Math.random() * 44,
          surfY - 2 - Math.random() * 14,
          inward * (2.2 + Math.random() * 6.5),
          -(4.8 + Math.random() * 8.5),
          1.5 + Math.random() * 3.4
        );
      }
    }
  }

  /**
   * Smooth cosine disturbance for pointer wakes, splashes, and body entries.
   */
  splash(x, radiusPx, verticalImpulse, horizontalImpulse = 0, spawnDropletCb = null) {
    const colW = this.getColumnWidth();
    const centerIdx = x / colW;
    const radiusCols = Math.max(5, radiusPx / colW);
    const start = Math.max(0, Math.floor(centerIdx - radiusCols));
    const end = Math.min(this.columnCount - 1, Math.ceil(centerIdx + radiusCols));

    const dir = Math.sign(horizontalImpulse);
    const hSpeed = Math.min(22, Math.abs(horizontalImpulse));
    const clampedV = Math.max(-16, Math.min(16, verticalImpulse));

    for (let i = start; i <= end; i++) {
      const signedDist = (i - centerIdx) / radiusCols;
      const dist = Math.abs(signedDist);
      if (dist <= 1) {
        const weight = 0.5 * (1 + Math.cos(Math.PI * dist));
        const smoothWeight = weight * weight * (3 - 2 * weight);
        const bowWave = dir * signedDist * hSpeed * 0.24 * (1 - dist * 0.35);
        this.velocities[i] += clampedV * smoothWeight - bowWave;

        const energy = Math.abs(clampedV) + hSpeed * 0.35;
        if (energy > 4.5) {
          this.foam[i] = Math.min(1, this.foam[i] + smoothWeight * Math.min(0.55, energy * 0.03));
        }
      }
    }

    this.sloshVelocity += horizontalImpulse * 0.12;

    if (spawnDropletCb && (Math.abs(clampedV) > 3.6 || hSpeed > 7.5)) {
      const intensity = Math.max(Math.abs(clampedV), hSpeed * 0.55);
      const count = Math.min(20, Math.floor(intensity * 1.15));
      const sy = this.getSurfaceY(x);
      for (let k = 0; k < count; k++) {
        const offsetX = (Math.random() - 0.5) * radiusPx * 0.85;
        const speed = 3.2 + Math.random() * Math.min(12.5, intensity * 0.88);
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.3;
        spawnDropletCb(
          Math.max(8, Math.min(this.width - 8, x + offsetX)),
          sy - 3,
          Math.cos(angle) * speed + horizontalImpulse * 0.25,
          Math.sin(angle) * speed,
          1.4 + Math.random() * 3.1
        );
      }
    }
  }

  unstir() {
    this.calmFactor = 1.0;
  }

  step(dt, spawnDropletCb = null) {
    const clampedDt = Math.min(0.033, Math.max(0.002, dt));
    const substeps = clampedDt > 0.017 ? 2 : 1;
    const subDt = clampedDt / substeps;

    for (let s = 0; s < substeps; s++) {
      this._stepSub(subDt, s === 0 ? spawnDropletCb : null);
    }
  }

  _stepSub(dt, spawnDropletCb) {
    const dtScale = Math.min(1.05, dt * 60);
    this.ambientTime += dt;

    if (this.calmFactor > 0) {
      this.calmFactor = Math.max(0, this.calmFactor - dt * 0.6);
    }

    const tension = 0.016;
    const damping = this.calmFactor > 0 ? 0.905 : 0.989;
    const spread = Math.min(0.2, 0.2 * dtScale);
    const n = this.columnCount;

    // Gentle living ambient swell
    if (this.calmFactor <= 0.05) {
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const micro =
          Math.sin(u * 11.0 + this.ambientTime * 1.55) * 0.013 +
          Math.cos(u * 6.5 - this.ambientTime * 1.05) * 0.01;
        this.velocities[i] += micro * dtScale;
      }
    }

    const maxAmp = this.height * 0.36;
    let heightSum = 0;
    for (let i = 0; i < n; i++) {
      const targetH = this.getTargetHeightAt(i);
      const force = -tension * (this.heights[i] - targetH);
      this.velocities[i] += force * dtScale;
      this.velocities[i] *= Math.pow(damping, dtScale);
      this.heights[i] += this.velocities[i] * dtScale;

      if (this.heights[i] > maxAmp) {
        this.heights[i] = maxAmp;
        this.velocities[i] *= -0.35;
      } else if (this.heights[i] < -maxAmp) {
        this.heights[i] = -maxAmp;
        this.velocities[i] *= -0.35;
      }
      heightSum += this.heights[i];
      this.foam[i] *= Math.pow(0.955, dtScale);
    }

    // Conserve water volume around restY
    const meanDrift = heightSum / n;
    if (Math.abs(meanDrift) > 0.04) {
      const corr = meanDrift * 0.05;
      for (let i = 0; i < n; i++) {
        this.heights[i] -= corr;
      }
    }

    // 4-pass wave propagation
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < n; i++) {
        if (i > 0) {
          this.leftDeltas[i] = spread * (this.heights[i] - this.heights[i - 1]);
          this.velocities[i - 1] += this.leftDeltas[i];
        }
        if (i < n - 1) {
          this.rightDeltas[i] = spread * (this.heights[i] - this.heights[i + 1]);
          this.velocities[i + 1] += this.rightDeltas[i];
        }
      }
      for (let i = 0; i < n; i++) {
        if (i > 0) this.heights[i - 1] += this.leftDeltas[i];
        if (i < n - 1) this.heights[i + 1] += this.rightDeltas[i];
      }
    }

    // Surface-tension / viscous smoothing pass: prevents sharp sawtooth spikes!
    const hVisc = 0.14;
    const vVisc = 0.22;
    this.tempHeights.set(this.heights);
    this.tempVelocities.set(this.velocities);
    for (let i = 1; i < n - 1; i++) {
      this.heights[i] =
        this.tempHeights[i] * (1 - 2 * hVisc) +
        (this.tempHeights[i - 1] + this.tempHeights[i + 1]) * hVisc;
      this.velocities[i] =
        this.tempVelocities[i] * (1 - 2 * vVisc) +
        (this.tempVelocities[i - 1] + this.tempVelocities[i + 1]) * vVisc;
    }

    this.sloshVelocity *= Math.pow(this.calmFactor > 0 ? 0.86 : 0.965, dtScale);

    // Emit realistic breaking-crest spray droplets
    if (spawnDropletCb && this.calmFactor <= 0.1) {
      const colW = this.getColumnWidth();
      for (let i = 3; i < n - 3; i += 2) {
        const v = this.velocities[i];
        const h = this.heights[i];
        const curvature = this.heights[i - 2] - 2 * h + this.heights[i + 2];
        if ((v < -4.4 && h < -14) || (curvature > 5.5 && Math.abs(v) > 3.2)) {
          if (Math.random() < 0.34) {
            const x = i * colW;
            const y = this.restY + h;
            this.foam[i] = Math.min(1, this.foam[i] + 0.28);
            spawnDropletCb(
              x + (Math.random() - 0.5) * 18,
              y - 2,
              this.sloshVelocity * 0.24 + (Math.random() - 0.5) * 5.2,
              Math.min(-3.5, v * 0.78) - Math.random() * 3.6,
              1.3 + Math.random() * 3.1
            );
          }
        }
      }
    }
  }
}

/**
 * Cross-platform gyroscope & accelerometer sensor controller with graceful fallback.
 * - Handles iOS 13+ Safari synchronous user-gesture permission (via click/touchend).
 * - Supports Android/desktop `deviceorientation` and `devicemotion` automatically.
 * - Falls back cleanly when sensors are absent, blocked, or denied.
 */
export function createMotionSensors({ onTilt, onShake, onPermissionChange }) {
  let destroyed = false;
  let listenersAttached = false;
  let permissionState = 'unknown'; // 'unknown' | 'prompt' | 'granted' | 'denied'
  let permissionInFlight = false;

  let hasLiveOrientation = false;
  let hasLiveMotion = false;
  let baseRoll = null;
  let smoothTilt = 0;
  let prevTilt = 0;
  let prevOrientationTs = 0;

  let prevGravX = null;
  let prevGravY = null;
  let motionTiltEstimate = 0;

  const degToRad = Math.PI / 180;
  const isIOS =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  const getScreenAngle = () => {
    const angle =
      (typeof window !== 'undefined' &&
        window.screen &&
        window.screen.orientation &&
        window.screen.orientation.angle) ||
      (typeof window !== 'undefined' && window.orientation) ||
      0;
    return ((angle % 360) + 360) % 360;
  };

  const getScreenRollDeg = (beta, gamma) => {
    const normalized = getScreenAngle();
    if (normalized === 90) return -beta;
    if (normalized === 270) return beta;
    if (normalized === 180) return -gamma;
    return gamma;
  };

  const handleOrientation = (e) => {
    if (destroyed) return;
    if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;

    // Ignore desktop stub events that only emit exact zeros
    if (
      !hasLiveOrientation &&
      Math.abs(e.beta) < 0.001 &&
      Math.abs(e.gamma) < 0.001 &&
      (!Number.isFinite(e.alpha) || Math.abs(e.alpha) < 0.001)
    ) {
      return;
    }
    hasLiveOrientation = true;

    const rollDeg = getScreenRollDeg(e.beta, e.gamma);
    if (baseRoll === null) {
      baseRoll = Math.max(-15, Math.min(15, rollDeg));
    }

    // Dampen Euler gamma amplification when phone is held completely vertical (|beta| > 72 deg)
    const verticalDamp = Math.max(0.35, Math.min(1, Math.cos((Math.abs(e.beta) - 45) * 0.65 * degToRad)));
    const relRad = (rollDeg - baseRoll) * degToRad * verticalDamp;
    const targetTilt = Math.max(-0.46, Math.min(0.46, relRad * 0.9));
    smoothTilt = smoothTilt * 0.8 + targetTilt * 0.2;

    const now = performance.now();
    if (prevOrientationTs > 0) {
      const dtSec = Math.max(0.012, (now - prevOrientationTs) / 1000);
      const angularVel = (smoothTilt - prevTilt) / dtSec;
      if (Math.abs(angularVel) > 1.2) {
        onShake(-angularVel * 16, 0);
      }
    }
    prevTilt = smoothTilt;
    prevOrientationTs = now;

    onTilt(smoothTilt);
  };

  const handleMotion = (e) => {
    if (destroyed) return;
    const lin = e.acceleration;
    const accG = e.accelerationIncludingGravity;
    let ax = 0;
    let ay = 0;

    if (lin && Number.isFinite(lin.x) && Number.isFinite(lin.y)) {
      ax = lin.x;
      ay = lin.y;
      hasLiveMotion = true;
    }

    if (accG && Number.isFinite(accG.x) && Number.isFinite(accG.y)) {
      hasLiveMotion = true;
      const gx = accG.x;
      const gy = accG.y;
      const gz = Number.isFinite(accG.z) ? accG.z : 0;

      if (!lin || !Number.isFinite(lin.x)) {
        if (prevGravX !== null) {
          ax = gx - prevGravX;
          ay = gy - prevGravY;
        }
      }
      prevGravX = gx;
      prevGravY = gy;

      // Fallback tilt from gravity vector if deviceorientation isn't firing on this device
      if (!hasLiveOrientation && Math.hypot(gx, gy, gz) > 3.5) {
        const angle = getScreenAngle();
        let screenXGrav = gx;
        if (angle === 90) screenXGrav = -gy;
        else if (angle === 270) screenXGrav = gy;
        else if (angle === 180) screenXGrav = -gx;

        // iOS and Android report opposite signs for accelerationIncludingGravity
        const sign = isIOS ? 1 : -1;
        const rawTilt = Math.atan2(sign * screenXGrav, Math.max(2.5, Math.hypot(gy, gz)));
        const clamped = Math.max(-0.46, Math.min(0.46, rawTilt * 0.85));
        motionTiltEstimate = motionTiltEstimate * 0.85 + clamped * 0.15;
        onTilt(motionTiltEstimate);
      }
    }

    if (Math.abs(ax) > 1.2 || Math.abs(ay) > 1.2) {
      onShake(ax * 4.8, ay * 3.0);
    }
  };

  const attachListeners = () => {
    if (listenersAttached || destroyed) return;
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    listenersAttached = true;
    if (typeof window.DeviceOrientationEvent !== 'undefined') {
      window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    }
    if (typeof window.DeviceMotionEvent !== 'undefined') {
      window.addEventListener('devicemotion', handleMotion, { passive: true });
    }
  };

  // A sandbox can expose the request API even when its policy blocks the events.
  const policy = document.permissionsPolicy ?? document.featurePolicy;
  const motionAllowed = !policy || (policy.allowsFeature('accelerometer') && policy.allowsFeature('gyroscope'));
  const needsExplicitPermission =
    motionAllowed && typeof window !== 'undefined' &&
    ((typeof window.DeviceOrientationEvent !== 'undefined' &&
      typeof window.DeviceOrientationEvent.requestPermission === 'function') ||
      (typeof window.DeviceMotionEvent !== 'undefined' &&
        typeof window.DeviceMotionEvent.requestPermission === 'function'));

  if (!motionAllowed) {
    permissionState = 'unavailable';
  } else if (needsExplicitPermission) {
    permissionState = 'prompt';
  } else {
    permissionState = 'granted';
    attachListeners();
  }

  /**
   * MUST be invoked synchronously inside a `click` or `touchend` user gesture on iOS Safari.
   */
  const requestPermission = () => {
    if (!needsExplicitPermission || permissionState === 'granted' || permissionInFlight || destroyed) {
      return Promise.resolve(permissionState);
    }

    permissionInFlight = true;
    const promises = [];

    try {
      if (
        typeof window.DeviceOrientationEvent !== 'undefined' &&
        typeof window.DeviceOrientationEvent.requestPermission === 'function'
      ) {
        promises.push(window.DeviceOrientationEvent.requestPermission());
      }
      if (
        typeof window.DeviceMotionEvent !== 'undefined' &&
        typeof window.DeviceMotionEvent.requestPermission === 'function'
      ) {
        promises.push(window.DeviceMotionEvent.requestPermission());
      }
    } catch {
      permissionInFlight = false;
      return Promise.resolve(permissionState);
    }

    return Promise.allSettled(promises).then((results) => {
      permissionInFlight = false;
      if (destroyed) return permissionState;

      const granted = results.some(
        (r) => r.status === 'fulfilled' && r.value === 'granted'
      );
      const explicitlyDenied =
        results.length > 0 &&
        results.every((r) => r.status === 'fulfilled' && r.value === 'denied');

      if (granted) {
        permissionState = 'granted';
        attachListeners();
      } else if (explicitlyDenied) {
        permissionState = 'denied';
      }
      onPermissionChange?.(permissionState);
      return permissionState;
    });
  };

  return {
    needsExplicitPermission,
    getPermissionState: () => permissionState,
    requestPermission,
    recalibrate: () => {
      if (hasLiveOrientation || hasLiveMotion) {
        baseRoll = null;
        smoothTilt = 0;
        motionTiltEstimate = 0;
        onTilt(0);
      }
    },
    isGyroActive: () => hasLiveOrientation || hasLiveMotion,
    destroy: () => {
      destroyed = true;
      if (
        listenersAttached &&
        typeof window !== 'undefined' &&
        typeof window.removeEventListener === 'function'
      ) {
        window.removeEventListener('deviceorientation', handleOrientation);
        window.removeEventListener('devicemotion', handleMotion);
      }
    },
  };
}

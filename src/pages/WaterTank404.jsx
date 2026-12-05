import { useEffect, useRef, useState, useCallback } from 'react';
import { WaterSimulation } from '../physics/waterSim.js';
import { RigidBodyWorld } from '../physics/rigidBodies.js';
import { EcosystemSimulation } from '../simulation/ecosystem.js';
import { createMotionSensors } from '../physics/motionSensors.js';
import {
  renderSceneSource,
  renderDropletsOverlay,
  renderFallback2DWater,
} from '../rendering/tankRenderer.js';
import { WebGLWaterRenderer } from '../rendering/webglWater.js';

export default function WaterTank404({ onNavigateHome }) {
  const stageRef = useRef(null);
  const glCanvasRef = useRef(null);
  const frontCanvasRef = useRef(null);
  const glassCardRef = useRef(null);
  const glassHomeRef = useRef(null);

  const simRef = useRef(null);
  const sensorsRef = useRef(null);
  const pointerDownRef = useRef(false);
  const pointerDragDistRef = useRef(0);
  const pointerDownTargetRef = useRef(null);
  const prevPointerRef = useRef({ x: 0, y: 0, t: 0, vx: 0, vy: 0 });
  const [isGrabbing, setIsGrabbing] = useState(false);
  const [needsMotionPrompt, setNeedsMotionPrompt] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const frontCanvas = frontCanvasRef.current;
    if (!glCanvas || !frontCanvas) return;

    const frontCtx = frontCanvas.getContext('2d');
    const sceneCanvas = document.createElement('canvas');
    const sceneCtx = sceneCanvas.getContext('2d');

    const colCount = 220;
    const glRenderer = new WebGLWaterRenderer(glCanvas, colCount);
    const fallbackCtx = glRenderer.supported ? null : glCanvas.getContext('2d');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const waterSim = new WaterSimulation(width, height, colCount);
    const world = new RigidBodyWorld(width, height);
    const eco = new EcosystemSimulation(width, height);

    simRef.current = { waterSim, world, eco };

    const syncCanvasSizes = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      for (const canvas of [glCanvas, frontCanvas, sceneCanvas]) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      for (const canvas of [glCanvas, frontCanvas]) {
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }

      sceneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      frontCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (fallbackCtx) {
        fallbackCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      waterSim.resize(width, height);
      world.resize(width, height);
      eco.resize(width, height);
    };

    syncCanvasSizes();
    window.addEventListener('resize', syncCanvasSizes);

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const sensors = createMotionSensors({
      onTilt: (tiltRad) => {
        if (reducedMotionQuery.matches) return;
        waterSim.setGyroTilt(tiltRad);
        world.setGravityTilt(tiltRad);
      },
      onShake: (ax, ay) => {
        if (reducedMotionQuery.matches) return;
        waterSim.applyWindowShake(ax, ay, eco.spawnDroplet);
        world.applyWindowImpulse(ax * 0.35, ay * 0.25);
        if (Math.hypot(ax, ay) > 16) {
          eco.startleFish(width * 0.5, height * 0.65, 0.85);
        }
      },
      onPermissionChange: (state) => {
        setNeedsMotionPrompt(state === 'prompt');
        if (state === 'granted') {
          showToast('Motion enabled — tilt or shake your device!');
        } else if (state === 'denied') {
          showToast('Motion denied — drag & touch mode active');
        }
      },
    });
    sensorsRef.current = sensors;
    if (sensors.needsExplicitPermission && sensors.getPermissionState() === 'prompt') {
      setNeedsMotionPrompt(true);
    }

    let prevScreenX = window.screenX;
    let prevScreenY = window.screenY;
    let smoothWinVx = 0;
    let smoothWinVy = 0;
    let prevSmoothVx = 0;
    let prevSmoothVy = 0;

    let lastTime = performance.now();
    let rafId = 0;

    const frame = (now) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.033, Math.max(0.004, rawDt));
      const reducedMotion = reducedMotionQuery.matches;

      const curScreenX = window.screenX;
      const curScreenY = window.screenY;
      const rawWinVx = curScreenX - prevScreenX;
      const rawWinVy = curScreenY - prevScreenY;
      prevScreenX = curScreenX;
      prevScreenY = curScreenY;

      smoothWinVx = smoothWinVx * 0.65 + rawWinVx * 0.35;
      smoothWinVy = smoothWinVy * 0.65 + rawWinVy * 0.35;

      const winAx = smoothWinVx - prevSmoothVx;
      const winAy = smoothWinVy - prevSmoothVy;
      prevSmoothVx = smoothWinVx;
      prevSmoothVy = smoothWinVy;

      if (!reducedMotion && (Math.abs(winAx) > 0.55 || Math.abs(winAy) > 0.55 || Math.abs(smoothWinVx) > 2.0)) {
        const sloshAx = -(winAx * 2.2 + smoothWinVx * 0.34);
        const sloshAy = -(winAy * 1.6 + smoothWinVy * 0.18);
        waterSim.applyWindowShake(sloshAx, sloshAy, eco.spawnDroplet);
        world.applyWindowImpulse(sloshAx * 0.32, sloshAy * 0.2);
        if (Math.hypot(sloshAx, sloshAy) > 16) {
          eco.startleFish(width * 0.5, height * 0.65, 0.85);
        }
      }

      const simDt = reducedMotion ? dt * 0.25 : dt;
      waterSim.step(simDt, reducedMotion ? null : eco.spawnDroplet);
      world.step(
        simDt,
        waterSim,
        reducedMotion ? null : eco.spawnDroplet,
        reducedMotion ? null : eco.spawnBubble
      );
      eco.step(simDt, waterSim);

      renderSceneSource(sceneCtx, width, height, waterSim, world, eco, eco.time);

      if (glRenderer.supported) {
        glRenderer.render(sceneCanvas, width, height, waterSim, eco.time);
        renderDropletsOverlay(frontCtx, width, height, eco);
      } else if (fallbackCtx) {
        fallbackCtx.clearRect(0, 0, width, height);
        fallbackCtx.drawImage(sceneCanvas, 0, 0, width, height);
        renderFallback2DWater(frontCtx, width, height, waterSim, eco);
      }

      const cardBody = world.bodies.find((b) => b.id === 'glass-card');
      if (cardBody && glassCardRef.current) {
        const el = glassCardRef.current;
        el.style.width = `${cardBody.width}px`;
        el.style.height = `${cardBody.height}px`;
        el.style.transform = `translate3d(${(cardBody.x - cardBody.width * 0.5).toFixed(2)}px, ${(
          cardBody.y -
          cardBody.height * 0.5
        ).toFixed(2)}px, 0) rotate(${cardBody.angle.toFixed(4)}rad)`;
      }

      const pillBody = world.bodies.find((b) => b.id === 'glass-home');
      if (pillBody && glassHomeRef.current) {
        const el = glassHomeRef.current;
        el.style.width = `${pillBody.width}px`;
        el.style.height = `${pillBody.height}px`;
        el.style.transform = `translate3d(${(pillBody.x - pillBody.width * 0.5).toFixed(2)}px, ${(
          pillBody.y -
          pillBody.height * 0.5
        ).toFixed(2)}px, 0) rotate(${pillBody.angle.toFixed(4)}rad)`;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncCanvasSizes);
      sensors.destroy();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!simRef.current) return;
      const { waterSim, world, eco } = simRef.current;
      if (e.key === 's' || e.key === 'S') {
        const dir = Math.random() > 0.5 ? 1 : -1;
        waterSim.applyWindowShake(dir * 65, -20, eco.spawnDroplet);
        world.applyWindowImpulse(dir * 24, -10);
        eco.startleFish(window.innerWidth * 0.5, window.innerHeight * 0.65, 1);
      } else if (e.key === 'u' || e.key === 'U') {
        waterSim.unstir();
        world.resettle();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleStagePointerDown = (e) => {
    if (e.target.closest('.top-nav') || e.target.closest('.unstir-btn') || e.target.closest('.motion-enable-btn')) return;
    if (!simRef.current) return;

    const { waterSim, world, eco } = simRef.current;
    const x = e.clientX;
    const y = e.clientY;

    pointerDownRef.current = true;
    pointerDragDistRef.current = 0;
    prevPointerRef.current = { x, y, t: performance.now(), vx: 0, vy: 0 };

    const grabbedDomCard = e.target.closest('[data-body-id]');
    if (grabbedDomCard) {
      const bodyId = grabbedDomCard.getAttribute('data-body-id');
      pointerDownTargetRef.current = bodyId;
      world.startGrab(bodyId, x, y);
      setIsGrabbing(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const hit = world.hitTest(x, y);
    if (hit) {
      pointerDownTargetRef.current = hit.id;
      world.startGrab(hit.id, x, y);
      setIsGrabbing(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    pointerDownTargetRef.current = null;
    const surfY = waterSim.getSurfaceY(x);
    if (y >= surfY - 65) {
      waterSim.splash(x, 78, 10.5, 0, eco.spawnDroplet);
      eco.startleFish(x, y, 0.9);
      for (let i = 0; i < 6; i++) {
        eco.spawnBubble(x + (Math.random() - 0.5) * 34, Math.max(surfY + 12, y), 2 + Math.random() * 3.2);
      }
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e) => {
    if (!simRef.current) return;
    const { waterSim, world, eco } = simRef.current;
    const x = e.clientX;
    const y = e.clientY;
    const now = performance.now();
    const dtMs = Math.max(8, now - prevPointerRef.current.t);
    const dx = x - prevPointerRef.current.x;
    const dy = y - prevPointerRef.current.y;

    const rawVx = (dx / dtMs) * 16.6;
    const rawVy = (dy / dtMs) * 16.6;
    const smoothVx = prevPointerRef.current.vx * 0.4 + rawVx * 0.6;
    const smoothVy = prevPointerRef.current.vy * 0.4 + rawVy * 0.6;

    pointerDragDistRef.current += Math.hypot(dx, dy);
    prevPointerRef.current = { x, y, t: now, vx: smoothVx, vy: smoothVy };

    if (world.grabbedBodyId) {
      world.moveGrab(x, y, smoothVx, smoothVy);
      return;
    }

    const surfY = waterSim.getSurfaceY(x);
    if (pointerDownRef.current) {
      const speed = Math.hypot(dx, dy);
      if (y >= surfY - 110 && speed > 1.2) {
        const vImpulse = Math.max(-18, Math.min(18, smoothVy * 0.72));
        waterSim.splash(x, 92, vImpulse, smoothVx * 1.05, eco.spawnDroplet);
        if (speed > 8) {
          eco.startleFish(x, y, 0.85);
        }
      }
    } else {
      if (Math.abs(y - surfY) < 48 && Math.hypot(dx, dy) > 1.8) {
        waterSim.splash(x, 52, Math.max(-4.0, Math.min(4.0, smoothVy * 0.22)), smoothVx * 0.16, null);
      }
    }
  };

  const handleStagePointerUp = (e) => {
    if (!simRef.current) return;
    const { world } = simRef.current;

    const wasClick = pointerDragDistRef.current < 6;
    const targetId = pointerDownTargetRef.current;

    if (world.grabbedBodyId) {
      world.releaseGrab();
    }
    pointerDownRef.current = false;
    pointerDownTargetRef.current = null;
    setIsGrabbing(false);

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (wasClick && targetId === 'glass-home') {
      handleTakeMeHome();
    } else if (wasClick && targetId === 'glass-card') {
      showToast('Liquid Glass Kit · Grab & toss any widget or digit!');
    }
  };

  const handleUnstir = () => {
    sensorsRef.current?.requestPermission();
    sensorsRef.current?.recalibrate();
    if (!simRef.current) return;
    simRef.current.waterSim.setGyroTilt(0);
    simRef.current.world.setGravityTilt(0);
    simRef.current.waterSim.unstir();
    simRef.current.world.resettle();
    showToast('Water settled');
  };

  const handleTakeMeHome = () => {
    sensorsRef.current?.requestPermission();
    if (onNavigateHome) {
      onNavigateHome();
    } else {
      showToast('You are already home in the Living UI tank');
    }
  };

  const handleEnableMotion = () => {
    sensorsRef.current?.requestPermission();
  };

  return (
    <main
      ref={stageRef}
      className={`tank-stage${isGrabbing ? ' is-grabbing' : ''}`}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      onTouchEnd={() => {
        if (needsMotionPrompt) {
          sensorsRef.current?.requestPermission();
        }
      }}
    >
      {/* Top Navbar (Living UI brand + quick return to collection) */}
      <header className="top-nav">
        <button
          type="button"
          className="nav-brand"
          onClick={() => (onNavigateHome ? onNavigateHome() : showToast('Living UI · Interactive 404 Water Tank'))}
          title="Back to Living UI Collection"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="url(#brandGlow)" />
            <path
              d="M7.5 13.5C9.2 10.2 12.2 8.8 15.8 9.2C14.7 12.5 12.1 14.8 7.5 13.5Z"
              fill="#fff7ed"
              fillOpacity="0.92"
            />
            <circle cx="13.4" cy="10.9" r="1" fill="#1c1917" />
            <defs>
              <linearGradient id="brandGlow" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
                <stop stopColor="#ffb347" />
                <stop offset="1" stopColor="#ea580c" />
              </linearGradient>
            </defs>
          </svg>
          <span>Living UI</span>
        </button>

        {onNavigateHome && (
          <button type="button" className="nav-back-pill" onClick={onNavigateHome}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M15 18L9 12L15 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Collection</span>
          </button>
        )}
      </header>

      {/* Accessible Screen-Reader Hero Copy */}
      <section className="sr-only" aria-label="404 error message">
        <h1>This page sank</h1>
        <p>
          Give the window a shake to stir the water, or fish a digit out and toss it back in.
        </p>
      </section>

      {/* WebGL2 Optical Water Refraction Canvas */}
      <canvas ref={glCanvasRef} className="tank-canvas tank-canvas--webgl" aria-hidden="true" />

      {/* Floating Liquid Glass Card Widget */}
      <div
        ref={glassCardRef}
        data-body-id="glass-card"
        className="liquid-glass-body"
        role="group"
        aria-label="Liquid Glass Kit floating card"
      >
        <div className="liquid-glass-surface liquid-glass-card">
          <div className="glass-card-thumb" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 15.5C6.5 13 9 13 11.5 15.5C14 18 17 18 20 15.5"
                stroke="rgba(255,255,255,0.9)"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M4 10.5C6.5 8 9 8 11.5 10.5C14 13 17 13 20 10.5"
                stroke="rgba(255,255,255,0.55)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="glass-card-meta">
            <span className="glass-card-title">Liquid Glass Kit</span>
            <span className="glass-card-sub">Interactive Physics · 404</span>
          </div>
        </div>
      </div>

      {/* Floating Liquid Glass "Take me home" Pill Button */}
      <div ref={glassHomeRef} data-body-id="glass-home" className="liquid-glass-body">
        <button
          type="button"
          className="liquid-glass-surface liquid-glass-pill"
          onClick={(e) => {
            if (e.detail === 0) {
              handleTakeMeHome();
            }
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 10.5L12 4L20 10.5V19.5C20 20.05 19.55 20.5 19 20.5H14.5V15H9.5V20.5H5C4.45 20.5 4 20.05 4 19.5V10.5Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Take me home</span>
        </button>
      </div>

      {/* Airborne Splash Droplets Overlay */}
      <canvas ref={frontCanvasRef} className="tank-canvas tank-canvas--front" aria-hidden="true" />

      {/* Bottom-left iOS Motion Permission Pill (shown only when iOS requires explicit tap) */}
      {needsMotionPrompt && (
        <button type="button" className="motion-enable-btn" onClick={handleEnableMotion}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 3V5M12 19V21M3 12H5M19 12H21M5.6 5.6L7 7M17 17L18.4 18.4M18.4 5.6L17 7M7 17L5.6 18.4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <span>Enable Gyro</span>
        </button>
      )}

      {/* Bottom-right Unstir Control */}
      <button type="button" className="unstir-btn" onClick={handleUnstir}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3 12C5.2 9.5 7.8 9.5 10 12C12.2 14.5 14.8 14.5 17 12C18.4 10.4 19.8 10 21 10.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M3 17C5.2 14.5 7.8 14.5 10 17C12.2 19.5 14.8 19.5 17 17C18.4 15.4 19.8 15 21 15.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            opacity="0.6"
          />
        </svg>
        <span>Unstir the water</span>
      </button>

      {toast && (
        <div className="glass-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </main>
  );
}

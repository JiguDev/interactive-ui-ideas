import { useEffect, useRef, useState } from 'react';
import './Experiments.css';

const START = 52;
const ARC = 64;

export default function OrbitRelay() {
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [result, setResult] = useState('Launch the satellite to begin.');
  const [target, setTarget] = useState(START);
  const satellite = useRef(null);
  const motion = useRef({ angle: 0, previous: 0 });

  useEffect(() => {
    if (!running) return;
    let frame;
    motion.current.previous = performance.now();
    function animate(now) {
      const state = motion.current;
      const rate = 0.18 + Math.min(streak, 8) * 0.026;
      state.angle = (state.angle + Math.min(now - state.previous, 48) * rate) % 360;
      state.previous = now;
      satellite.current.style.transform = `rotate(${state.angle}deg)`;
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [running, streak]);

  function deploy() {
    if (!running) {
      setRunning(true);
      setResult('Watch for the satellite to enter the green arc.');
      return;
    }
    const distance = (motion.current.angle - target + 360) % 360;
    if (distance <= ARC) {
      setScore(score + 100 + streak * 25);
      setStreak(streak + 1);
      setBest(Math.max(best, streak + 1));
      setTarget((target + 115 + (streak % 4) * 17) % 360);
      setResult('Docked! The next window is open.');
    } else {
      setStreak(0);
      setResult('Missed the window. Try again.');
    }
  }

  function reset() {
    setRunning(false);
    setScore(0);
    setStreak(0);
    setTarget(START);
    motion.current.angle = 0;
    satellite.current.style.transform = '';
    setResult('Launch the satellite to begin.');
  }

  return (
    <main className="experiment orbit-page">
      <header className="experiment-header">
        <a className="nav-back-pill" href="#/">← Collection</a>
      </header>
      <div className="experiment-layout">
        <section className="experiment-copy">
          <h1>Orbit<br />Relay<span>.</span></h1>
          <p>Time your signal as the satellite crosses the green docking window. Each successful relay speeds up the next orbit.</p>
          <dl className="orbit-score">
            <div><dt>Score</dt><dd>{score.toLocaleString()}</dd></div>
            <div><dt>Streak</dt><dd>{streak}</dd></div>
            <div><dt>Best streak</dt><dd>{best}</dd></div>
          </dl>
          <div className="experiment-actions">
            <button className="experiment-primary" onClick={deploy}>{running ? 'Send signal' : 'Launch satellite'}</button>
            <button className="experiment-secondary" onClick={reset}>Reset</button>
          </div>
          <p className="orbit-result" role="status">{result}</p>
        </section>

        <div className="orbit-board" aria-hidden="true">
          <div className="orbit-crosshair" />
          <div className="orbit-track" />
          <div className="orbit-window" style={{ '--window-angle': `${target}deg`, '--window-end': `${ARC}deg` }} />
          <div className="orbit-globe" />
          <div className="orbit-satellite" ref={satellite}><i /></div>
        </div>
      </div>
    </main>
  );
}

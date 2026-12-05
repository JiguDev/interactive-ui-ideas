import { lazy } from 'react';
import { lanes, STEPS } from './sequencerPattern.js';
import '../pages/Experiments.css';

function WaterTankPreview() {
  return (
    <div className="preview-tank" aria-hidden="true">
      <div className="preview-tank-sky">
        <span className="preview-tank-heading">This page sank</span>
        <span className="preview-tank-sub">WebGL2 fluid · Rigid-body 404</span>
      </div>
      <div className="preview-tank-water">
        <svg className="preview-tank-wave" viewBox="0 0 320 36" preserveAspectRatio="none">
          <path
            d="M0,16 Q40,6 80,16 T160,16 T240,16 T320,16 L320,36 L0,36 Z"
            fill="rgba(22, 128, 146, 0.45)"
          />
          <path
            d="M0,16 Q40,6 80,16 T160,16 T240,16 T320,16"
            fill="none"
            stroke="rgba(205, 248, 255, 0.85)"
            strokeWidth="2"
          />
        </svg>
        <div className="preview-tank-digits">
          <span className="preview-digit preview-digit--left">4</span>
          <span className="preview-digit preview-digit--mid">0</span>
          <span className="preview-digit preview-digit--right">4</span>
        </div>
        <div className="preview-tank-pill">Take me home</div>
        <div className="preview-tank-sand" />
      </div>
    </div>
  );
}

function OrbitPreview() {
  return (
    <div className="experiment-preview orbit-thumbnail" aria-hidden="true">
      <div className="orbit-board">
        <div className="orbit-crosshair" />
        <div className="orbit-track" />
        <div className="orbit-window" style={{ '--window-angle': '52deg', '--window-end': '64deg' }} />
        <div className="orbit-globe" />
        <div className="orbit-satellite"><i /></div>
      </div>
    </div>
  );
}

function SequencerPreview() {
  return (
    <div className="experiment-preview sequencer-thumbnail" aria-hidden="true">
      <div>
        {lanes.map(({ name, color, beats }) => (
          <div key={name} style={{ '--lane-color': color }}>
            {Array.from({ length: STEPS }, (_, index) => <i key={index} className={beats.includes(index) ? 'is-lit' : ''} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

export const DESIGNS = [
  {
    id: '404-water-tank',
    title: '404 — This page sank',
    category: '404 & Error',
    description:
      'Interactive aquarium 404 page with real-time WebGL2 water refraction, window-shake sloshing, mobile gyroscope tilt, and grabbable Liquid Glass widgets.',
    tags: ['WebGL2', 'Physics', 'Liquid Glass', 'Gyroscope'],
    accent: '#4fd1e8',
    addedAt: 'Dec 2026',
    featured: true,
    preview: WaterTankPreview,
    component: lazy(() => import('../pages/WaterTank404.jsx')),
  },
  {
    id: 'orbit-relay',
    title: 'Orbit Relay',
    category: 'Games',
    description: 'Launch a satellite and time each signal to hit a moving docking window. Build a streak as the orbit speeds up.',
    tags: ['Timing', 'Animation', 'Keyboard'],
    accent: '#c8ff88',
    addedAt: 'Dec 2026',
    preview: OrbitPreview,
    component: lazy(() => import('../pages/OrbitRelay.jsx')),
  },
  {
    id: 'signal-sequencer',
    title: 'Signal Sequencer',
    category: 'Music & Sound',
    description: 'Build a 16-step loop with drums, Casio-style keys, flute, and more. Audition instruments, add tracks, and hear your edits as you play.',
    tags: ['Web Audio', 'Music', 'Sequencer'],
    accent: '#cfadff',
    addedAt: 'Dec 2026',
    preview: SequencerPreview,
    component: lazy(() => import('../pages/SignalSequencer.jsx')),
  },
];

export function getDesignCategories(designs = DESIGNS) {
  const counts = new Map();
  for (const item of designs) {
    counts.set(item.category, (counts.get(item.category) || 0) + 1);
  }
  return [
    { name: 'All', count: designs.length },
    ...Array.from(counts.entries()).map(([name, count]) => ({ name, count })),
  ];
}

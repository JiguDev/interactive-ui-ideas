import { lazy } from 'react';
import { lanes, STEPS } from './sequencerPattern.js';
import '../pages/Experiments.css';
import '../pages/Arcade.css';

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

function ArcadePreview({ design }) {
  const { theme } = design;
  const artwork = {
    goose: <><span>🪿</span><span>🪿</span></>,
    fridge: <div><i>🥒</i><i>?</i><i>🧁</i><i>?</i><i>🧁</i><i>🥒</i></div>,
    chess: <div><span>♞</span><span>♛</span></div>,
    ink: <div />,
  };
  return <div className={`arcade-thumb arcade-thumb--${theme}`} aria-hidden="true">{artwork[theme]}</div>;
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
  {
    id: 'goose-duel',
    title: 'Goose Duel',
    category: 'Games',
    description: 'Two geese, one pond. Wait for the honk, then race to react before your rival. A false start gives them the point.',
    tags: ['2 Players', 'Reaction', 'Keyboard'],
    accent: '#ffd38b',
    addedAt: 'Dec 2026',
    theme: 'goose',
    preview: ArcadePreview,
    component: lazy(() => import('../pages/GooseDuel.jsx')),
  },
  {
    id: 'fridge-face-off',
    title: 'Fridge Face-Off',
    category: 'Games',
    description: 'Take turns raiding the fridge in a two-player memory match. Find more snack pairs than your opponent to win.',
    tags: ['2 Players', 'Memory', 'Turn-based'],
    accent: '#ffc0d2',
    addedAt: 'Dec 2026',
    theme: 'fridge',
    preview: ArcadePreview,
    component: lazy(() => import('../pages/FridgeFaceOff.jsx')),
  },
  {
    id: 'chess',
    title: 'Chess',
    category: 'Games',
    description: 'Play local two-player chess or challenge four AI levels. Set a custom clock and increment, and follow animated moves and captures.',
    tags: ['2 Players', 'vs AI', 'Chess clocks'],
    accent: '#cee9ae',
    addedAt: 'Dec 2026',
    theme: 'chess',
    preview: ArcadePreview,
    component: lazy(() => import('../pages/ChessGame.jsx')),
  },
  {
    id: 'kaleido-ink',
    title: 'Kaleido Ink',
    category: 'Creative Tools',
    description: 'Draw kaleidoscopic patterns with mirrored strokes, three symmetry settings, and a palette of luminous inks.',
    tags: ['Canvas', 'Drawing', 'Symmetry'],
    accent: '#97f5d9',
    addedAt: 'Dec 2026',
    theme: 'ink',
    preview: ArcadePreview,
    component: lazy(() => import('../pages/KaleidoInk.jsx')),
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

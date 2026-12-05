import catalog from '../../community/catalog.json';
import { BUILT_IN_REVISION, designRevision } from './designIds.js';
import { studioRequest } from './api.js';

const archivedProjects = import.meta.glob('../../community/projects/*.json', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});
const builtInProjects = {
  '404-water-tank': {
    page: 'pages/WaterTank404.jsx',
    files: [
      'physics/waterSim.js', 'physics/rigidBodies.js', 'physics/motionSensors.js',
      'simulation/ecosystem.js', 'rendering/tankRenderer.js', 'rendering/webglWater.js',
    ],
    action: '.tank-stage:has(.tank-canvas[style*="width"]) .unstir-btn',
    expected: 'Water settled',
  },
  'orbit-relay': {
    page: 'pages/OrbitRelay.jsx',
    files: ['pages/Experiments.css'],
    action: '.experiment-primary',
    expected: 'Send signal',
  },
  'signal-sequencer': {
    page: 'pages/SignalSequencer.jsx',
    files: ['pages/Experiments.css', 'audio/sequencerAudio.js', 'data/sequencerPattern.js'],
    action: '.experiment-primary',
    expected: 'Loop playing',
  },
  'goose-duel': {
    page: 'pages/GooseDuel.jsx',
    files: ['pages/ArcadeLayout.jsx', 'pages/Arcade.css'],
    action: '.goose-panel .arcade-primary',
    expected: 'Reset match',
  },
  'fridge-face-off': {
    page: 'pages/FridgeFaceOff.jsx',
    files: ['pages/ArcadeLayout.jsx', 'pages/Arcade.css'],
    action: '.fridge-card',
    expected: 'Player 1, pick another snack.',
  },
  chess: {
    page: 'pages/ChessGame.jsx',
    files: ['pages/ArcadeLayout.jsx', 'pages/Arcade.css', 'pages/ChessGame.css', 'chess/match.js', 'chess/engine.js', 'chess/feedback.js'],
    dependencies: { 'chess.js': '1.4.0' },
    action: '.chess-setup .arcade-primary',
    expected: 'White to move.',
  },
  'kaleido-ink': {
    page: 'pages/KaleidoInk.jsx',
    files: ['pages/ArcadeLayout.jsx', 'pages/Arcade.css'],
    action: '.ink-controls .arcade-primary',
    expected: 'Pattern stamped',
  },
};

export async function loadDesignArtifact(design, { signal, source = false }) {
  const asset = archivedProjects[`../../community/projects/${design.id}.json`];
  const archived = catalog.find(({ id }) => id === design.id);
  if (asset && archived && designRevision(archived) === designRevision(design)) {
    const response = await fetch(asset, { signal });
    if (response.ok) return response.json();
  }
  return studioRequest({ id: design.id, ...(source ? { source: '1' } : {}) }, { signal });
}

export async function loadEditableDesign(design, signal) {
  const project = builtInProjects[design.id];
  if (designRevision(design) !== BUILT_IN_REVISION) {
    const artifact = await loadDesignArtifact(design, { signal, source: true });
    if (!artifact.source?.files) throw new Error('Source files are unavailable for this design.');
    const card = artifact.design ?? design;
    return { action: '', expected: '', ...artifact.source, ...projectDetails(card), preferredFile: project?.page };
  }

  const files = await Promise.all([project.page, 'index.css', ...project.files].map(async (path) => {
    const read = builtInSources[`../${path}`];
    return [path, await read()];
  }));
  return {
    ...projectDetails(design),
    entry: 'index.jsx',
    preferredFile: project.page,
    action: project.action,
    expected: project.expected,
    files: {
      'index.jsx': `import { createRoot } from 'react-dom/client';
import Design from './${project.page}';
import './index.css';

createRoot(document.querySelector('#app')).render(
  <Design onNavigateHome={() => { window.location.hash = '#/'; }} />
);
`,
      ...Object.fromEntries(files),
      'package.json': JSON.stringify({ dependencies: { react: '19.0.0', 'react-dom': '19.0.0', ...project.dependencies } }, null, 2) + '\n',
    },
  };
}

function projectDetails(design) {
  return {
    title: design.title, category: design.category, description: design.description,
    tags: design.tags.join(', '), baseRevision: designRevision(design),
  };
}

const builtInSources = import.meta.glob([
  '../pages/{WaterTank404,OrbitRelay,SignalSequencer,ArcadeLayout,GooseDuel,FridgeFaceOff,ChessGame,KaleidoInk}.jsx',
  '../pages/{Experiments,Arcade,ChessGame}.css',
  '../chess/{match,engine,feedback}.js',
  '../index.css',
  '../{physics,simulation,rendering,audio}/*.js',
  '../data/sequencerPattern.js',
], { query: '?raw', import: 'default' });

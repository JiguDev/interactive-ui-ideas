import { useEffect, useReducer } from 'react';
import ArcadeLayout, { ArcadeScore } from './ArcadeLayout.jsx';

const WIN_SCORE = 5;
const initial = { phase: 'ready', scores: [0, 0], decoy: false, result: '', winner: null };

function roundReducer(state, action) {
  switch (action.type) {
    case 'restart':
      return initial;
    case 'arm':
      if (state.phase !== 'ready' && state.phase !== 'result') return state;
      return { ...state, phase: 'waiting', decoy: false, result: '' };
    case 'decoy':
      return state.phase === 'waiting' ? { ...state, decoy: true } : state;
    case 'signal':
      return state.phase === 'waiting' ? { ...state, phase: 'signal' } : state;
    case 'press': {
      if (state.phase !== 'waiting' && state.phase !== 'signal') return state;
      const early = state.phase === 'waiting';
      const winner = early ? 1 - action.player : action.player;
      const scores = state.scores.map((score, index) => index === winner ? score + 1 : score);
      const result = early
        ? `Player ${action.player + 1} honked early. Point to Player ${winner + 1}!`
        : `Player ${winner + 1} won the honk!`;
      return { ...state, scores, result, winner, phase: scores[winner] === WIN_SCORE ? 'finished' : 'result' };
    }
    default:
      return state;
  }
}

export default function GooseDuel() {
  const [round, dispatch] = useReducer(roundReducer, initial);
  const { phase, decoy, scores, result, winner } = round;
  const armed = phase === 'waiting' || phase === 'signal';

  useEffect(() => {
    if (phase !== 'waiting') return;
    const delay = 1250 + Math.random() * 2200;
    const decoyTimer = setTimeout(() => dispatch({ type: 'decoy' }), delay * .5);
    const signalTimer = setTimeout(() => dispatch({ type: 'signal' }), delay);
    return () => {
      clearTimeout(decoyTimer);
      clearTimeout(signalTimer);
    };
  }, [phase]);

  useEffect(() => {
    function pressKey(event) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      if (key === 'a' || key === 'l') dispatch({ type: 'press', player: key === 'a' ? 0 : 1 });
    }
    window.addEventListener('keydown', pressKey);
    return () => window.removeEventListener('keydown', pressKey);
  }, []);

  let cue = 'Ready to honk?';
  if (phase === 'waiting') cue = decoy ? 'Quack?' : 'Wait for the honk…';
  if (phase === 'signal') cue = 'HONK!';
  if (phase === 'result') cue = result;
  if (phase === 'finished') cue = `Player ${winner + 1} wins the pond!`;

  return (
    <ArcadeLayout theme="goose" title="Goose Duel" instructions="First to five wins. Tap your goose or use A and L when HONK! appears. Honk early and your rival gets the point.">
      <section className="arcade-panel goose-panel" aria-label="Goose Duel arena">
        <ArcadeScore scores={scores} active={phase === 'result' || phase === 'finished' ? winner : undefined} />
        <div className={`goose-signal goose-signal--${phase}`} role="status">{cue}</div>
        <div className="goose-players">
          {['A', 'L'].map((key, player) => (
            <button key={key} type="button" onClick={() => dispatch({ type: 'press', player })}
              disabled={!armed} aria-label={`Honk for Player ${player + 1}`}>
              <span className="goose-bird" aria-hidden="true">🪿</span>
              <span>Player {player + 1} <kbd>{key}</kbd></span>
            </button>
          ))}
        </div>
        <div className="arcade-actions">
          {(phase === 'ready' || phase === 'result') &&
            <button className="arcade-primary" type="button" onClick={() => dispatch({ type: 'arm' })}>{phase === 'ready' ? 'Start round' : 'Next round'}</button>}
          {phase !== 'ready' &&
            <button type="button" className={phase === 'finished' ? 'arcade-primary' : 'arcade-secondary'} onClick={() => dispatch({ type: 'restart' })}>{phase === 'finished' ? 'Play again' : 'Reset match'}</button>}
        </div>
      </section>
    </ArcadeLayout>
  );
}

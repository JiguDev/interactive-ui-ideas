import { useEffect, useReducer } from 'react';
import ArcadeLayout, { ArcadeScore } from './ArcadeLayout.jsx';

const snacks = [
  ['🥒', 'Pickle'], ['🧀', 'Cheese'], ['🧁', 'Cupcake'], ['🍕', 'Pizza'],
  ['🍩', 'Doughnut'], ['🍓', 'Strawberry'], ['🌮', 'Taco'], ['🍉', 'Watermelon'],
];

function startMatch() {
  const deck = snacks.flatMap(([icon, name], index) => [0, 1].map((copy) => ({ icon, name, index, id: index * 2 + copy })));
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const partner = Math.floor(Math.random() * (index + 1));
    [deck[index], deck[partner]] = [deck[partner], deck[index]];
  }
  return { deck, turn: 0, open: [], matched: [], scores: [0, 0], message: 'Player 1, pick two snacks.' };
}

function fridgeReducer(state, action) {
  if (action.type === 'reset') return action.match;
  if (action.type === 'switch') {
    if (state.open.length !== 2 || state.open[0] !== action.open[0] || state.open[1] !== action.open[1]) return state;
    const turn = 1 - state.turn;
    return { ...state, turn, open: [], message: `Player ${turn + 1}, pick two snacks.` };
  }

  const { id } = action;
  if (state.open.length === 2 || state.open.includes(id) || state.matched.includes(id)) return state;
  const open = [...state.open, id];
  if (open.length === 1) return { ...state, open, message: `Player ${state.turn + 1}, pick another snack.` };
  const [first, second] = open.map((cardId) => state.deck.find((card) => card.id === cardId));
  if (first.index !== second.index) return { ...state, open, message: 'Snack mix-up! The fridge changes hands.' };

  const matched = [...state.matched, ...open];
  const scores = state.scores.map((score, index) => index === state.turn ? score + 1 : score);
  const final = scores[0] === scores[1] ? 'It’s a tie. Split the leftovers!' : `Player ${scores[0] > scores[1] ? 1 : 2} raids the fridge!`;
  const message = matched.length === state.deck.length ? final : `Player ${state.turn + 1} found a pair. Go again!`;
  return { ...state, open: [], matched, scores, message };
}

export default function FridgeFaceOff() {
  const [match, dispatch] = useReducer(fridgeReducer, undefined, startMatch);
  const { deck, open, matched, turn, scores, message } = match;
  const finished = matched.length === deck.length;

  useEffect(() => {
    if (open.length !== 2) return;
    const timer = setTimeout(() => dispatch({ type: 'switch', open }), 950);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <ArcadeLayout theme="fridge" title="Fridge Face-Off" instructions="Take turns flipping two snacks. Find a pair and you get another turn. Whoever collects more pairs raids the fridge.">
      <section className="arcade-panel fridge-panel" aria-label="Fridge memory game">
        <ArcadeScore scores={scores} active={finished ? undefined : turn} />
        <p className="arcade-status" role="status">{message}</p>
        <div className="fridge-deck">
          {deck.map(({ id, icon, name }, index) => {
            const found = matched.includes(id);
            const visible = found || open.includes(id);
            return (
              <button key={id} type="button" className={found ? 'fridge-card is-matched' : visible ? 'fridge-card is-revealed' : 'fridge-card'}
                aria-disabled={visible || open.length === 2} tabIndex={found ? -1 : undefined}
                onClick={() => dispatch({ type: 'pick', id })}
                aria-label={visible ? `${name}, ${found ? 'matched' : 'revealed'}` : `Flip snack card ${index + 1}`}>
                <span aria-hidden="true">{visible ? icon : '?'}</span>
              </button>
            );
          })}
        </div>
        <div className="arcade-actions">
          <button className="arcade-secondary" type="button" onClick={() => dispatch({ type: 'reset', match: startMatch() })}>Shuffle and restart</button>
        </div>
      </section>
    </ArcadeLayout>
  );
}

import { useEffect, useReducer, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import ArcadeLayout from './ArcadeLayout.jsx';

const names = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
const glyphs = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const colors = { w: 'White', b: 'Black' };

function gameStatus(game) {
  if (game.isCheckmate()) return `${colors[game.turn() === 'w' ? 'b' : 'w']} wins by checkmate.`;
  if (game.isStalemate()) return 'Draw by stalemate.';
  if (game.isInsufficientMaterial()) return 'Draw by insufficient material.';
  if (game.isThreefoldRepetition()) return 'Draw by threefold repetition.';
  if (game.isDraw()) return 'Draw by the fifty-move rule.';
  return `${colors[game.turn()]} to move${game.isCheck() ? ' · Check' : ''}.`;
}

function Promotion({ moves, onChoose, onCancel }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  function finish(callback) {
    dialog.current.close();
    callback();
  }
  return (
    <dialog ref={dialog} className="chess-promotion" aria-labelledby="promotion-title" onCancel={(event) => { event.preventDefault(); finish(onCancel); }}>
      <h2 id="promotion-title">Promote pawn</h2>
      <div className="chess-promotion-options">
        {moves.map((move) => (
          <button type="button" key={move.promotion} onClick={() => finish(() => onChoose(move))}>
            <span className={`chess-piece chess-piece--${move.color}`} aria-hidden="true">{glyphs[move.promotion]}</span>
            {names[move.promotion]}
          </button>
        ))}
      </div>
      <button type="button" className="arcade-secondary" onClick={() => finish(onCancel)}>Cancel</button>
    </dialog>
  );
}

export default function ChessGame() {
  const [game] = useState(() => new Chess());
  const [, refresh] = useReducer((value) => value + 1, 0);
  const [selected, setSelected] = useState(null);
  const [focusedSquare, setFocusedSquare] = useState('e2');
  const [flipped, setFlipped] = useState(false);
  const [promotion, setPromotion] = useState(null);
  const boardRef = useRef(null);
  const history = game.history({ verbose: true });
  const lastMove = history.at(-1);
  const moves = selected ? game.moves({ square: selected, verbose: true }) : [];
  const rows = game.board();
  if (flipped) rows.reverse().forEach((row) => row.reverse());
  const files = flipped ? 'hgfedcba' : 'abcdefgh';
  const finished = game.isGameOver();

  function focusSquare(square) {
    setFocusedSquare(square);
    boardRef.current?.querySelector(`[data-square="${square}"]`)?.focus();
  }

  function playMove({ from, to, promotion: piece }) {
    game.move({ from, to, promotion: piece });
    setSelected(null);
    setPromotion(null);
    focusSquare(to);
    refresh();
  }

  function chooseSquare(square, piece) {
    if (finished) return;
    const options = moves.filter((move) => move.to === square);
    if (options.length > 1) {
      setPromotion(options);
    } else if (options.length === 1) {
      playMove(options[0]);
    } else {
      setSelected(piece?.color === game.turn() && square !== selected ? square : null);
    }
  }

  function handleBoardKeys(event, row, column) {
    const offsets = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const nextRow = Math.min(7, Math.max(0, row + offset[0]));
    const nextColumn = Math.min(7, Math.max(0, column + offset[1]));
    focusSquare(files[nextColumn] + (flipped ? nextRow + 1 : 8 - nextRow));
  }

  function undoMove() {
    const move = game.undo();
    if (!move) return;
    setSelected(null);
    setFocusedSquare(move.from);
    refresh();
  }

  function newGame() {
    game.reset();
    setSelected(null);
    setFocusedSquare('e2');
    refresh();
  }

  function cancelPromotion() {
    setPromotion(null);
    focusSquare(selected);
  }

  return (
    <ArcadeLayout theme="chess" title="Chess" instructions="Two players, one board. Select a piece to see its legal moves, then choose where to move it.">
      <div className="chess-layout">
        <section className="arcade-panel chess-board-panel" aria-label="Chess board">
          <p className="chess-status" role="status"><span className={`chess-turn chess-turn--${game.turn()}`} aria-hidden="true" />{gameStatus(game)}</p>
          <div className="chess-board" ref={boardRef} role="group" aria-label="Squares. Use arrow keys to move between squares.">
            {rows.flatMap((row, rowIndex) => row.map((piece, column) => {
              const rank = flipped ? rowIndex + 1 : 8 - rowIndex;
              const square = files[column] + rank;
              const checked = piece?.type === 'k' && piece.color === game.turn() && game.isCheck();
              const legal = moves.some((move) => move.to === square);
              const className = [
                'chess-square', (rowIndex + column) % 2 ? 'chess-square--dark' : 'chess-square--light',
                selected === square && 'is-selected', (lastMove?.from === square || lastMove?.to === square) && 'is-last',
                legal && (piece ? 'is-capture' : 'is-legal'), checked && 'is-checked',
              ].filter(Boolean).join(' ');
              return (
                <button type="button" key={square} data-square={square} className={className}
                  tabIndex={square === focusedSquare ? 0 : -1} aria-pressed={selected === square}
                  aria-label={`${square}, ${piece ? `${colors[piece.color]} ${names[piece.type]}` : 'empty'}${legal ? ', legal move' : ''}`}
                  onFocus={() => setFocusedSquare(square)} onKeyDown={(event) => handleBoardKeys(event, rowIndex, column)}
                  onClick={() => { setFocusedSquare(square); chooseSquare(square, piece); }}>
                  {column === 0 && <span className="chess-rank" aria-hidden="true">{rank}</span>}
                  {rowIndex === 7 && <span className="chess-file" aria-hidden="true">{files[column]}</span>}
                  {piece && <span className={`chess-piece chess-piece--${piece.color}`} aria-hidden="true">{glyphs[piece.type]}</span>}
                </button>
              );
            }))}
          </div>
        </section>
        <aside className="arcade-panel chess-side">
          <div className="arcade-actions">
            <button className="arcade-secondary" type="button" onClick={() => setFlipped(!flipped)}>Flip board</button>
            <button className="arcade-secondary" type="button" onClick={undoMove} disabled={!history.length}>Undo move</button>
            <button className="arcade-primary" type="button" onClick={newGame}>New game</button>
          </div>
          <h2>Moves</h2>
          {history.length ? (
            <ol className="chess-moves">
              {history.filter((_, index) => index % 2 === 0).map((move, index) => (
                <li key={index}><span>{index + 1}.</span><span>{move.san}</span><span>{history[index * 2 + 1]?.san}</span></li>
              ))}
            </ol>
          ) : <p className="chess-empty">Moves will appear here as you play.</p>}
        </aside>
      </div>
      {promotion && <Promotion moves={promotion} onChoose={playMove} onCancel={cancelPromotion} />}
    </ArcadeLayout>
  );
}

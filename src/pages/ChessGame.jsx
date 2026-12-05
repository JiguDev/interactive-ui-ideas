import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import ArcadeLayout from './ArcadeLayout.jsx';
import { chooseAiMove, LEVELS } from '../chess/engine.js';
import { useChessFeedback } from '../chess/feedback.js';
import { claimableDraw, clockText, COLORS, createMatch, DEFAULT_SETTINGS, finishMatch, opposite, playMove, remainingTime, settleTimeout, undoMoves } from '../chess/match.js';
import './ChessGame.css';

const names = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
const glyphs = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const MOVE_MS = 260;
const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

function Piece({ type, color }) {
  return <span className={`chess-piece chess-piece--${color}`} aria-hidden="true">{glyphs[type]}</span>;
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
            <Piece type={move.promotion} color={move.color} />
            {names[move.promotion]}
          </button>
        ))}
      </div>
      <button type="button" className="arcade-secondary" onClick={() => finish(onCancel)}>Cancel</button>
    </dialog>
  );
}

function FeedbackControls({ sound, haptics, supportsHaptics, autoFlip, toggle, onFlip }) {
  return (
    <div className="chess-feedback" role="group" aria-label="Game feedback">
      <button type="button" className="arcade-secondary" aria-label="Sound effects" aria-pressed={sound} onClick={() => toggle('sound')}>
        Sound <span>{sound ? 'on' : 'off'}</span>
      </button>
      {onFlip && <button type="button" className="arcade-secondary" aria-label="Auto-flip board" aria-pressed={autoFlip} onClick={onFlip}>
        Flip board <span>{autoFlip ? 'on' : 'off'}</span>
      </button>}
      {supportsHaptics && <button type="button" className="arcade-secondary" aria-label="Haptics" aria-pressed={haptics} onClick={() => toggle('haptics')}>
        Haptics <span>{haptics ? 'on' : 'off'}</span>
      </button>}
    </div>
  );
}

function Setup({ settings, onChange, onStart, onCancel, feedback, onFlip }) {
  const update = (key, value) => onChange((previous) => ({ ...previous, [key]: value }));
  function startIfValid(form) {
    if (form.reportValidity()) onStart();
  }
  return (
    <form className="chess-setup" onSubmit={(event) => { event.preventDefault(); startIfValid(event.currentTarget); }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target.matches('input[type="number"]')) {
          event.preventDefault();
          startIfValid(event.currentTarget);
        }
      }}>
      <h2>Game setup</h2>
      <fieldset className="chess-mode">
        <legend>Opponent</legend>
        <label><input type="radio" name="chess-mode" checked={settings.mode === 'local'} onChange={() => update('mode', 'local')} />2 Players</label>
        <label><input type="radio" name="chess-mode" checked={settings.mode === 'ai'} onChange={() => update('mode', 'ai')} />vs AI</label>
      </fieldset>
      {settings.mode === 'ai' && <div className="chess-setup-fields">
        <label>Difficulty
          <select value={settings.difficulty} onChange={(event) => update('difficulty', event.target.value)}>
            {Object.entries(LEVELS).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>Play as
          <select value={settings.side} onChange={(event) => update('side', event.target.value)}>
            <option value="w">White</option><option value="b">Black</option>
          </select>
        </label>
      </div>}
      <label>Game clock
        <select value={settings.timed ? 'timed' : 'untimed'} onChange={(event) => update('timed', event.target.value === 'timed')}>
          <option value="untimed">Timer off</option><option value="timed">Timer on</option>
        </select>
      </label>
      {settings.timed && <>
        <label>Minutes per player
          <input type="number" min="1" max="180" required value={settings.minutes}
            onChange={(event) => update('minutes', event.target.value)} />
        </label>
        <div className="chess-setup-fields">
          <label>Increment
            <input type="number" min="0" max="180" required value={settings.increment}
              onChange={(event) => update('increment', event.target.value)} />
          </label>
          <label>Increment unit
            <select value={settings.unit} onChange={(event) => update('unit', event.target.value)}>
              <option value="seconds">Seconds</option><option value="minutes">Minutes</option>
            </select>
          </label>
        </div>
      </>}
      <FeedbackControls {...feedback} onFlip={settings.mode === 'local' ? onFlip : null} />
      <div className="arcade-actions">
        <button className="arcade-primary" type="button" onClick={(event) => startIfValid(event.currentTarget.form)}>Start game</button>
        {onCancel && <button className="arcade-secondary" type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

function ChessClock({ color, match, now }) {
  const timed = match.settings.timed;
  const active = !match.result && color === match.game.turn();
  const time = timed ? remainingTime(match, color, now) : null;
  const label = match.settings.mode === 'ai' ? (match.settings.side === color ? 'You' : 'AI') : null;
  return (
    <div className={`chess-player${active ? ' is-active' : ''}${time !== null && time <= 10_000 ? ' is-low' : ''}`}>
      <span><i className={`chess-turn chess-turn--${color}`} aria-hidden="true" />{COLORS[color]}{label ? ` · ${label}` : ''}</span>
      {timed && <output aria-label={`${COLORS[color]} time remaining`} aria-live="off">{clockText(time)}</output>}
    </div>
  );
}

function coordinates(square, flipped) {
  const column = square.charCodeAt(0) - 97;
  const row = 8 - Number(square[1]);
  return flipped ? [7 - column, 7 - row] : [column, row];
}

function motionPieces(move) {
  const result = [{ from: move.from, to: move.to, type: move.piece, color: move.color }];
  if (move.isKingsideCastle()) result.push({ from: `h${move.from[1]}`, to: `f${move.from[1]}`, type: 'r', color: move.color });
  if (move.isQueensideCastle()) result.push({ from: `a${move.from[1]}`, to: `d${move.from[1]}`, type: 'r', color: move.color });
  return result;
}

function MoveEffects({ animation, flipped }) {
  const { move, pieces } = animation;
  const captureSquare = move.isEnPassant() ? move.to[0] + move.from[1] : move.to;
  const [captureX, captureY] = coordinates(captureSquare, flipped);
  return (
    <div className="chess-effects" aria-hidden="true">
      {move.captured && <div className="chess-effect chess-capture-effect" style={{ left: `${captureX * 12.5}%`, top: `${captureY * 12.5}%` }}>
        <Piece type={move.captured} color={opposite(move.color)} />
      </div>}
      {pieces.map(({ from, to, type, color }) => {
        const [x, y] = coordinates(from, flipped);
        const [endX, endY] = coordinates(to, flipped);
        return <div key={from} className="chess-effect chess-moving-piece" style={{
          left: `${x * 12.5}%`, top: `${y * 12.5}%`,
          '--move-x': `${(endX - x) * 100}%`, '--move-y': `${(endY - y) * 100}%`,
        }}><Piece type={type} color={color} /></div>;
      })}
    </div>
  );
}

export default function ChessGame() {
  const feedback = useChessFeedback();
  const { onMove: playFeedback } = feedback;
  const autoFlip = useRef(feedback.autoFlip);
  const [idleBoard] = useState(() => new Chess());
  const [match, setMatch] = useState(null);
  const matchRef = useRef(null);
  const [revision, refresh] = useReducer((value) => value + 1, 0);
  const [setup, setSetup] = useState(DEFAULT_SETTINGS);
  const [configuring, setConfiguring] = useState(true);
  const [selected, setSelected] = useState(null);
  const [focusedSquare, setFocusedSquare] = useState('e2');
  const [flipped, setFlipped] = useState(false);
  const [handoff, setHandoff] = useState(null);
  const [animation, setAnimation] = useState(null);
  const motionLock = useRef(false);
  const [promotion, setPromotion] = useState(null);
  const [resigning, setResigning] = useState(false);
  const [clockMoment, setClockMoment] = useState(0);
  const boardRef = useRef(null);
  const setupRef = useRef(null);
  const game = match?.game ?? idleBoard;
  const turn = game.turn();
  const result = match?.result;
  const aiTurn = match?.settings.mode === 'ai' && match.settings.side !== turn && !result;
  const history = match?.moves ?? [];
  const lastMove = history.at(-1);
  const moves = useMemo(() => selected ? game.moves({ square: selected, verbose: true }) : [], [game, revision, selected]);
  const rows = game.board();
  if (flipped) rows.reverse().forEach((row) => row.reverse());
  const files = flipped ? 'hgfedcba' : 'abcdefgh';
  const checkedSide = match && game.isCheck() ? turn : null;
  const canClaim = match && !aiTurn && claimableDraw(match);
  const canUndo = history.length > 0 && !animation &&
    (!result || result.kind === 'checkmate' || result.kind === 'board-draw') &&
    (match.settings.mode === 'local' || history.some((move) => move.color === match.settings.side));

  const focusSquare = useCallback((square) => {
    if (!square) return;
    setFocusedSquare(square);
    boardRef.current?.querySelector(`[data-square="${square}"]`)?.focus({ preventScroll: true });
  }, []);

  const commitMove = useCallback((current, requestedMove, human) => {
    if (matchRef.current !== current || motionLock.current || current.result) return;
    const now = performance.now();
    const move = playMove(current, requestedMove, now);
    setClockMoment(now);
    setSelected(null);
    setPromotion(null);
    setResigning(false);
    if (!move) {
      refresh();
      return;
    }
    playFeedback(move, current.game.isCheck(), current.result?.kind === 'checkmate');
    if (human) focusSquare(move.to);
    const nextFlip = current.settings.mode === 'local' ? current.game.turn() === 'b' : undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (autoFlip.current && nextFlip !== undefined) setFlipped(nextFlip);
    } else {
      motionLock.current = true;
      setAnimation({ move, pieces: motionPieces(move), nextFlip });
    }
    refresh();
  }, [focusSquare, playFeedback]);

  useEffect(() => {
    if (!match) return;
    if (window.matchMedia('(max-width: 650px)').matches) {
      boardRef.current?.closest('.chess-board-panel')?.scrollIntoView({ block: 'nearest' });
    }
    focusSquare(match.settings.mode === 'ai' && match.settings.side === 'b' ? 'e7' : 'e2');
  }, [focusSquare, match]);

  useEffect(() => {
    if (configuring && match && window.matchMedia('(max-width: 650px)').matches) {
      setupRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [configuring, match]);

  useEffect(() => {
    if (!animation) return;
    const timer = setTimeout(() => {
      if (autoFlip.current && animation.nextFlip !== undefined) {
        setFlipped(animation.nextFlip);
        const focused = document.activeElement;
        setHandoff({ square: boardRef.current?.contains(focused) ? focused.dataset.square : null });
      }
      motionLock.current = false;
      setAnimation(null);
    }, MOVE_MS);
    return () => clearTimeout(timer);
  }, [animation]);

  useEffect(() => {
    if (!handoff) return;
    if (handoff.square) focusSquare(handoff.square);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      boardRef.current?.animate?.([
        { transform: 'perspective(760px) rotateY(-14deg) scale(.975)', opacity: .73 },
        { transform: 'perspective(760px) rotateY(0) scale(1)', opacity: 1 },
      ], { duration: 210, easing: 'ease-out' });
    }
  }, [focusSquare, handoff]);

  useEffect(() => {
    if (!match?.settings.timed || result) return;
    function tick() {
      const now = performance.now();
      setClockMoment(now);
      if (settleTimeout(match, now)) {
        setSelected(null);
        setPromotion(null);
        setResigning(false);
        refresh();
      }
    }
    const timer = setInterval(tick, 120);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [match, result]);

  useEffect(() => {
    if (!aiTurn || animation) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      const now = performance.now();
      if (settleTimeout(match, now)) {
        setClockMoment(now);
        refresh();
        return;
      }
      if (claimableDraw(match)) {
        finishMatch(match, 'claim', now);
        refresh();
        return;
      }
      const time = match.settings.timed ? remainingTime(match, turn, now) : Infinity;
      const fen = match.game.fen();
      let move;
      try {
        move = await chooseAiMove(fen, match.settings.difficulty, request.signal, time);
      } catch {
        if (!request.signal.aborted && match.game.fen() === fen) move = match.game.moves()[0];
      }
      if (!request.signal.aborted && move && match.game.fen() === fen) commitMove(match, move, false);
    }, 180);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [aiTurn, animation, commitMove, match, revision, turn]);

  function chooseSquare(square, piece) {
    if (!match || result || aiTurn || motionLock.current) return;
    const options = moves.filter((move) => move.to === square);
    if (options.length > 1) setPromotion(options);
    else if (options.length === 1) commitMove(match, options[0], true);
    else setSelected(piece?.color === turn && square !== selected ? square : null);
  }

  function handleBoardKeys(event, row, column) {
    if (event.key === 'Escape') setSelected(null);
    const offset = arrows[event.key];
    if (!offset) return;
    event.preventDefault();
    const nextRow = Math.min(7, Math.max(0, row + offset[0]));
    const nextColumn = Math.min(7, Math.max(0, column + offset[1]));
    focusSquare(files[nextColumn] + (flipped ? nextRow + 1 : 8 - nextRow));
  }

  function toggleAutoFlip() {
    autoFlip.current = feedback.toggle('autoFlip');
    if (autoFlip.current && match?.settings.mode === 'local' && !motionLock.current) {
      setFlipped(match.game.turn() === 'b');
    }
  }

  function startGame(settings) {
    feedback.prime();
    const now = performance.now();
    const next = createMatch({ ...settings, minutes: Number(settings.minutes), increment: Number(settings.increment) }, now);
    matchRef.current = next;
    motionLock.current = false;
    setMatch(next);
    setConfiguring(false);
    setSelected(null);
    setAnimation(null);
    setPromotion(null);
    setResigning(false);
    setHandoff(null);
    setFlipped(settings.mode === 'ai' && settings.side === 'b');
    setClockMoment(now);
    setFocusedSquare('e2');
  }

  function undo() {
    if (!canUndo) return;
    const now = performance.now();
    if (settleTimeout(match, now)) {
      setClockMoment(now);
      refresh();
      return;
    }
    const undone = undoMoves(match, now);
    setClockMoment(now);
    setSelected(null);
    setResigning(false);
    setFocusedSquare(undone.from);
    if (autoFlip.current && match.settings.mode === 'local') setFlipped(match.game.turn() === 'b');
    refresh();
  }

  function adjudicate(action) {
    const now = performance.now();
    finishMatch(match, action, now);
    setClockMoment(now);
    setSelected(null);
    setResigning(false);
    refresh();
  }

  const status = !match ? 'Choose your settings to begin.'
    : result ? result.text
      : `${COLORS[turn]} to move.${checkedSide ? ' Check!' : ''}${aiTurn ? ' AI is thinking…' : ''}`;
  const topColor = flipped ? 'w' : 'b';
  const showResult = result && !animation;

  return (
    <ArcadeLayout theme="chess" title="Chess" instructions="Play a friend on this device or challenge the AI. Set a clock and per-move increment, or play at your own pace.">
      <div className={`chess-layout${configuring ? ' is-configuring' : ''}`}>
        <aside ref={setupRef} className="arcade-panel chess-side">
          {configuring
            ? <Setup settings={setup} onChange={setSetup} feedback={feedback} onFlip={toggleAutoFlip} onStart={() => startGame(setup)} onCancel={match ? () => setConfiguring(false) : null} />
            : <div className="chess-match-details">
                <span>{match.settings.mode === 'ai' ? `vs AI · ${LEVELS[match.settings.difficulty].label}` : '2 Players'}</span>
                <span>{match.settings.timed ? `${match.settings.minutes} min + ${match.settings.increment} ${match.settings.unit === 'minutes' ? 'min' : 'sec'}` : 'Untimed'}</span>
              </div>}
          {match && <>
            <h2>Moves</h2>
            {history.length ? (
              <ol className="chess-moves">
                {history.filter((_, index) => index % 2 === 0).map((move, index) => (
                  <li key={index}><span>{index + 1}.</span><span>{move.san}</span><span>{history[index * 2 + 1]?.san}</span></li>
                ))}
              </ol>
            ) : <p className="chess-empty">Moves will appear here as you play.</p>}
          </>}
        </aside>
        <section className="arcade-panel chess-board-panel" aria-label="Chess board">
          <div className={showResult ? `chess-result${result.winner ? ' is-win' : ''}` : undefined}>
            {showResult && <span aria-hidden="true">{result.winner ? '♛' : '½'}</span>}
            <p className="chess-status" role="status">{status}</p>
            {showResult && <button type="button" className="arcade-primary" onClick={() => startGame(match.settings)}>Rematch</button>}
          </div>
          {match && <ChessClock color={topColor} match={match} now={clockMoment} />}
          <div className={`chess-board${result?.kind === 'checkmate' ? ' is-mate' : ''}`}
            ref={boardRef} role="group" aria-label="Squares. Use arrow keys to move between squares.">
            {rows.flatMap((row, rowIndex) => row.map((piece, column) => {
              const rank = flipped ? rowIndex + 1 : 8 - rowIndex;
              const square = files[column] + rank;
              const checked = piece?.type === 'k' && piece.color === checkedSide;
              const legal = moves.some((move) => move.to === square);
              const inMotion = animation?.pieces.some(({ to }) => to === square);
              const className = [
                'chess-square', (rowIndex + column) % 2 ? 'chess-square--dark' : 'chess-square--light',
                selected === square && 'is-selected', (lastMove?.from === square || lastMove?.to === square) && 'is-last',
                legal && (piece ? 'is-capture' : 'is-legal'), checked && 'is-checked',
              ].filter(Boolean).join(' ');
              return (
                <button type="button" key={square} data-square={square} className={className}
                  tabIndex={square === focusedSquare ? 0 : -1} aria-pressed={selected === square}
                  aria-label={`${square}, ${piece ? `${COLORS[piece.color]} ${names[piece.type]}` : 'empty'}${legal ? ', legal move' : ''}`}
                  onFocus={() => setFocusedSquare(square)} onKeyDown={(event) => handleBoardKeys(event, rowIndex, column)}
                  onClick={() => { setFocusedSquare(square); chooseSquare(square, piece); }}>
                  {column === 0 && <span className="chess-rank" aria-hidden="true">{rank}</span>}
                  {rowIndex === 7 && <span className="chess-file" aria-hidden="true">{files[column]}</span>}
                  {piece && !inMotion && <Piece type={piece.type} color={piece.color} />}
                  {checked && !animation && <span key={history.length} className="chess-check-ring" aria-hidden="true" />}
                </button>
              );
            }))}
            {animation && <MoveEffects animation={animation} flipped={flipped} />}
          </div>
          {match && <ChessClock color={opposite(topColor)} match={match} now={clockMoment} />}
          {match && !configuring && <div className="chess-toolbar">
            <div className="chess-toolbar-actions">
              <div className="arcade-actions">
                <button className="arcade-primary" type="button" onClick={() => setConfiguring(true)}>New game</button>
                <button className="arcade-secondary" type="button" onClick={undo} disabled={!canUndo}>Undo</button>
                {match.settings.mode === 'ai' &&
                  <button className="arcade-secondary" type="button" onClick={() => setFlipped(!flipped)} disabled={Boolean(animation)}>Flip board</button>}
                {canClaim && <button className="arcade-secondary" type="button" onClick={() => adjudicate('claim')}>Claim draw</button>}
                {!result && !aiTurn && !resigning &&
                  <button className="arcade-secondary" type="button" onClick={() => setResigning(true)}>Resign</button>}
              </div>
              <FeedbackControls {...feedback} onFlip={match.settings.mode === 'local' ? toggleAutoFlip : null} />
            </div>
              {resigning && <div className="chess-resign">
                <p>Resign as {COLORS[turn]}?</p>
                <div className="arcade-actions">
                  <button className="arcade-secondary" type="button" onClick={() => setResigning(false)}>Cancel</button>
                  <button className="arcade-primary" type="button" onClick={() => adjudicate('resign')}>Confirm resignation</button>
                </div>
              </div>}
          </div>}
        </section>
      </div>
      {promotion && <Promotion moves={promotion} onChoose={(move) => commitMove(match, move, true)}
        onCancel={() => { setPromotion(null); focusSquare(selected); }} />}
    </ArcadeLayout>
  );
}

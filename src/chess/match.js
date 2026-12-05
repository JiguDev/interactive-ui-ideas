import { Chess } from 'chess.js';

export const COLORS = { w: 'White', b: 'Black' };
export const opposite = (color) => color === 'w' ? 'b' : 'w';
export const DEFAULT_SETTINGS = { mode: 'local', difficulty: 'club', side: 'w', timed: false, minutes: 5, increment: 0, unit: 'seconds' };

function positionInfo(game) {
  const fields = game.fen().split(' ');
  return { key: fields.slice(0, 4).join(' '), halfMoves: Number(fields[4]) };
}

export function createMatch(settings, now) {
  const game = new Chess();
  const milliseconds = settings.minutes * 60_000;
  return {
    game, settings, moves: [], snapshots: [],
    positions: new Map([[positionInfo(game).key, 1]]),
    clocks: { w: milliseconds, b: milliseconds }, turnStarted: now,
    result: null,
  };
}

export function remainingTime(match, color, now) {
  const elapsed = !match.result && match.game.turn() === color ? Math.max(0, now - match.turnStarted) : 0;
  return Math.max(0, match.clocks[color] - elapsed);
}

function canPossiblyMate(game, color) {
  if (game.isInsufficientMaterial()) return false;
  return game.board().some((row) => row.some((piece) => piece?.color === color && piece.type !== 'k'));
}

export function settleTimeout(match, now) {
  if (!match.settings.timed || match.result) return false;
  const side = match.game.turn();
  if (remainingTime(match, side, now) > 0) return false;
  match.clocks[side] = 0;
  const opponent = opposite(side);
  match.result = canPossiblyMate(match.game, opponent)
    ? { kind: 'timeout', winner: opponent, text: `${COLORS[opponent]} wins on time.` }
    : { kind: 'timeout', text: 'Draw on time · no mating material.' };
  return true;
}

function resultAfterMove(match, repetitions, halfMoves) {
  const { game } = match;
  if (game.isCheckmate()) {
    const winner = opposite(game.turn());
    return { kind: 'checkmate', winner, text: `${COLORS[winner]} wins by checkmate.` };
  }
  if (game.isStalemate()) return { kind: 'board-draw', text: 'Draw by stalemate.' };
  if (game.isInsufficientMaterial()) return { kind: 'board-draw', text: 'Draw by insufficient material.' };
  if (repetitions >= 5) return { kind: 'board-draw', text: 'Draw by fivefold repetition.' };
  if (halfMoves >= 150) return { kind: 'board-draw', text: 'Draw by the seventy-five-move rule.' };
  return null;
}

export function claimableDraw(match) {
  if (match.result) return null;
  const { key, halfMoves } = positionInfo(match.game);
  if (match.positions.get(key) >= 3) return 'threefold repetition';
  if (halfMoves >= 100) return 'the fifty-move rule';
  return null;
}

export function playMove(match, requestedMove, now) {
  if (match.result || settleTimeout(match, now)) return null;
  const color = match.game.turn();
  const timeLeft = remainingTime(match, color, now);
  const move = match.game.move(requestedMove);
  match.snapshots.push({ ...match.clocks });
  match.moves.push(move);
  if (match.settings.timed) {
    const multiplier = match.settings.unit === 'minutes' ? 60_000 : 1000;
    match.clocks[color] = timeLeft + match.settings.increment * multiplier;
  }
  match.turnStarted = now;
  const { key, halfMoves } = positionInfo(match.game);
  const repetitions = (match.positions.get(key) ?? 0) + 1;
  match.positions.set(key, repetitions);
  match.result = resultAfterMove(match, repetitions, halfMoves);
  return move;
}

export function undoMoves(match, now) {
  if (!match.moves.length) return null;
  const humanColor = match.settings.side;
  const keepGoing = match.settings.mode === 'ai';
  let undone;
  do {
    const { key } = positionInfo(match.game);
    const count = match.positions.get(key);
    if (count === 1) match.positions.delete(key);
    else match.positions.set(key, count - 1);
    undone = match.game.undo();
    match.moves.pop();
    match.clocks = match.snapshots.pop();
  } while (keepGoing && undone.color !== humanColor && match.moves.length);
  match.result = null;
  match.turnStarted = now;
  return undone;
}

export function finishMatch(match, action, now) {
  if (match.result || settleTimeout(match, now)) return;
  const side = match.game.turn();
  const reason = action === 'claim' ? claimableDraw(match) : null;
  if (action === 'claim' && !reason) return;
  if (match.settings.timed) match.clocks[side] = remainingTime(match, side, now);
  if (reason) {
    match.result = { kind: 'claim', text: `Draw claimed by ${reason}.` };
  } else {
    const winner = opposite(side);
    match.result = canPossiblyMate(match.game, winner)
      ? { kind: 'resign', winner, text: `${COLORS[winner]} wins by resignation.` }
      : { kind: 'resign', text: 'Draw after resignation · no mating material.' };
  }
}

export function clockText(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

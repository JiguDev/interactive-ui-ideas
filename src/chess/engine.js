import { Chess } from 'chess.js';

export const LEVELS = {
  beginner: { label: 'Beginner', depth: 1, budget: 140, variation: 140 },
  club: { label: 'Club', depth: 2, budget: 440, variation: 25 },
  advanced: { label: 'Advanced', depth: 3, budget: 1000, variation: 0 },
  expert: { label: 'Expert', depth: 4, budget: 1900, variation: 0 },
};

const material = { p: 100, n: 315, b: 335, r: 510, q: 950, k: 0 };
const mate = 100_000;

function evaluate(position) {
  const board = position.board();
  const endgame = board.flat().filter((piece) => piece && ['q', 'r', 'b', 'n'].includes(piece.type)).length <= 5;
  let white = 0;
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const piece = board[row][column];
      if (!piece) continue;
      const center = 7 - Math.abs(row - 3.5) - Math.abs(column - 3.5);
      const advance = piece.color === 'w' ? 6 - row : row - 1;
      let bonus = center * 3;
      if (piece.type === 'p') bonus = advance * 8 + center * 3;
      if (piece.type === 'n') bonus = center * 11;
      if (piece.type === 'k') bonus = endgame ? center * 8 : -center * 9;
      white += (piece.color === 'w' ? 1 : -1) * (material[piece.type] + bonus);
    }
  }
  return position.turn() === 'w' ? white : -white;
}

function movePriority(move) {
  if (move.endsWith('#')) return 10;
  return (move.includes('=') ? 6 : 0) + (move.includes('x') ? 3 : 0) + (move.endsWith('+') ? 1 : 0);
}

function orderedMoves(position) {
  return position.moves().sort((a, b) => movePriority(b) - movePriority(a));
}

function* search(position, depth, alpha, beta, ply) {
  // Yield between nodes so a time control or navigation can interrupt the search.
  yield;
  if (position.isInsufficientMaterial()) return 0;
  if (!depth && !position.isCheck()) return evaluate(position);
  const moves = orderedMoves(position);
  if (!moves.length) return position.isCheck() ? -mate + ply : 0;
  if (!depth) return evaluate(position) - 35;
  let score = -Infinity;
  for (const move of moves) {
    position.move(move);
    const value = -(yield* search(position, depth - 1, -beta, -alpha, ply + 1));
    position.undo();
    score = Math.max(score, value);
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return score;
}

function* rankMoves(position, choices, depth, variation) {
  const ranked = [];
  let best = -Infinity;
  for (const move of choices) {
    position.move(move);
    const score = -(yield* search(position, depth - 1, -Infinity, variation ? Infinity : -best, 1));
    position.undo();
    ranked.push({ move, score });
    best = Math.max(best, score);
    yield;
  }
  return ranked.sort((a, b) => b.score - a.score);
}

export async function chooseAiMove(fen, difficulty, signal, remaining = Infinity) {
  const level = LEVELS[difficulty];
  const position = new Chess(fen);
  let choices = orderedMoves(position);
  if (!choices.length || signal.aborted) return null;
  const now = performance.now();
  const deadline = now + Math.min(level.budget, Math.max(0, remaining - 120));
  let ranked = [{ move: choices[0], score: 0 }];

  for (let depth = 1; depth <= level.depth && performance.now() < deadline; depth += 1) {
    const iterator = rankMoves(position, choices, depth, level.variation);
    let result;
    do {
      if (signal.aborted) return null;
      const sliceEnd = performance.now() + 10;
      do {
        result = iterator.next();
      } while (!result.done && performance.now() < sliceEnd && performance.now() < deadline);
      if (!result.done && performance.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 0));
    } while (!result.done && performance.now() < deadline);
    if (!result.done) break;
    ranked = result.value;
    choices = ranked.map(({ move }) => move);
    if (ranked[0].score > mate - 20) break;
  }

  const options = ranked.filter(({ score }) => score >= ranked[0].score - level.variation);
  return signal.aborted ? null : (level.variation ? options[Math.floor(Math.random() * options.length)] : ranked[0]).move;
}

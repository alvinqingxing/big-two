/**
 * 3 Computer Opponents for Hong Kong Big Two.
 * Personas:
 * - East (Keung / 阿強): Tactical Blocker — aggressive control & strict endgame blocking
 * - North (Jenny / 阿珍): Combo Hunter — prioritizes forming and keeping 5-card combos & pairs
 * - West (Ming / 阿明): Balanced — steady, disciplined card conservation
 */

import { generateLegalMoves } from '../engine/legalMoves.js';
import {
  analyzeHandStructure,
  inspectOpponents,
  evaluateMove,
  evaluatePass,
} from './evaluator.js';

const PERSONA_WEIGHTS = {
  tactical: { comboPreference: 0.95, aggression: 1.25, blockerUrgency: 1.35 },
  combo: { comboPreference: 1.35, aggression: 1.0, blockerUrgency: 1.0 },
  balanced: { comboPreference: 1.05, aggression: 1.0, blockerUrgency: 1.1 },
};

/**
 * Decide a bot's action: `{ type: 'PLAY', cards, hand }` or `{ type: 'PASS' }`.
 */
export function chooseBotMove(state, playerId, { difficulty = 'standard', rng = Math.random } = {}) {
  const player = state.players[playerId];
  const legal = generateLegalMoves(player.hand, state.tableHand, state.isFirstTurn);

  if (legal.all.length === 0) {
    return { type: 'PASS' };
  }

  const baseWeights = PERSONA_WEIGHTS[player.persona] || PERSONA_WEIGHTS.balanced;
  const weights =
    difficulty === 'expert'
      ? {
          comboPreference: baseWeights.comboPreference * 1.1,
          aggression: baseWeights.aggression * 1.05,
          blockerUrgency: baseWeights.blockerUrgency * 1.25,
        }
      : difficulty === 'beginner'
      ? {
          comboPreference: 0.75,
          aggression: 0.9,
          blockerUrgency: 0.65,
        }
      : baseWeights;

  const baseStructure = analyzeHandStructure(player.hand);
  const opponentInfo = inspectOpponents(state, playerId);

  const scored = legal.all.map((move) =>
    evaluateMove(move, state, playerId, baseStructure, opponentInfo, weights)
  );
  scored.sort((a, b) => b.score - a.score);

  const best = scored[0];

  // Beginner mode occasionally picks a slightly suboptimal legal play for variety
  if (difficulty === 'beginner' && scored.length > 1 && best.score < 5000 && rng() < 0.28) {
    const pickIdx = Math.min(scored.length - 1, 1 + Math.floor(rng() * Math.min(3, scored.length - 1)));
    const candidate = scored[pickIdx];
    if (legal.canPass && candidate.score < -35) {
      return { type: 'PASS' };
    }
    return { type: 'PLAY', cards: candidate.move.cards, hand: candidate.move };
  }

  if (legal.canPass) {
    const passEval = evaluatePass(state, playerId, best, opponentInfo, weights);
    if (passEval.score > best.score) {
      return { type: 'PASS' };
    }
  }

  return { type: 'PLAY', cards: best.move.cards, hand: best.move };
}

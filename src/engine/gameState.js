/**
 * Pure ruleset-aware Big Two game state machine.
 * Seat order (counter-clockwise, classic Chinese card table):
 *   0: South (Human) -> 1: East (Keung) -> 2: North (Jenny) -> 3: West (Ming) -> 0
 */

import { dealHands, sortCardsByRank } from './cards.js';
import { DEFAULT_RULESET_ID, getRuleset } from './rulesets.js';
import { classifyHand, canBeat } from './hands.js';

export const PLAYER_CONFIGS = Object.freeze([
  Object.freeze({ id: 0, seat: 'south', isHuman: true, persona: 'human', nameKey: 'players.human' }),
  Object.freeze({ id: 1, seat: 'east', isHuman: false, persona: 'tactical', nameKey: 'players.east' }),
  Object.freeze({ id: 2, seat: 'north', isHuman: false, persona: 'combo', nameKey: 'players.north' }),
  Object.freeze({ id: 3, seat: 'west', isHuman: false, persona: 'balanced', nameKey: 'players.west' }),
]);

/**
 * Calculate Hong Kong Big Two penalty points for remaining cards in a loser's hand.
 *  1-7 cards: x1
 *  8-9 cards: x2 (炒雙)
 * 10-12 cards: x3 (炒三)
 *   13 cards: x4 (炒四)
 */
export function calculateHongKongPenalty(remainingCount) {
  if (remainingCount <= 0) return { count: 0, multiplier: 0, points: 0 };
  let multiplier = 1;
  if (remainingCount === 13) multiplier = 4;
  else if (remainingCount >= 10) multiplier = 3;
  else if (remainingCount >= 8) multiplier = 2;
  return {
    count: remainingCount,
    multiplier,
    points: remainingCount * multiplier,
  };
}

/**
 * Create a new game state under the chosen ruleset, setting the holder of
 * `ruleset.startingCardId` (3♦ or 3♣) as the opening player.
 */
export function createGameState({
  rng = Math.random,
  hands = null,
  ruleset = DEFAULT_RULESET_ID,
} = {}) {
  const rs = getRuleset(ruleset);
  const dealtHands = hands
    ? hands.map((h) => sortCardsByRank(h, rs))
    : dealHands(rng, rs);

  let startingPlayer = 0;
  for (let i = 0; i < 4; i++) {
    if (dealtHands[i].some((c) => c.id === rs.startingCardId)) {
      startingPlayer = i;
      break;
    }
  }

  return {
    rulesetId: rs.id,
    players: PLAYER_CONFIGS.map((cfg, i) => ({
      ...cfg,
      hand: dealtHands[i],
      passedThisTrick: false,
      lastAction: null,
    })),
    currentPlayer: startingPlayer,
    startingPlayer,
    tableHand: null,
    tableOwner: null,
    consecutivePasses: 0,
    isFirstTurn: true,
    trickNumber: 1,
    turnNumber: 1,
    playedCards: [],
    history: [],
    winner: null,
    roundScores: null,
  };
}

/**
 * Validate and apply a card play by the current player using `state.rulesetId`.
 */
export function applyPlay(state, playerId, cards) {
  if (state.winner !== null) {
    return { ok: false, reason: 'GAME_OVER' };
  }
  if (state.currentPlayer !== playerId) {
    return { ok: false, reason: 'NOT_YOUR_TURN' };
  }

  const rs = getRuleset(state.rulesetId);
  const player = state.players[playerId];
  const handIds = new Set(player.hand.map((c) => c.id));
  if (!Array.isArray(cards) || cards.length === 0 || !cards.every((c) => handIds.has(c.id))) {
    return { ok: false, reason: 'CARDS_NOT_IN_HAND' };
  }

  const classified = classifyHand(cards, rs);
  const check = canBeat(classified, state.tableHand, state.isFirstTurn, rs);
  if (!check.ok) {
    return check;
  }

  const playedIds = new Set(cards.map((c) => c.id));
  const nextPlayers = state.players.map((p, idx) => {
    if (idx !== playerId) {
      return { ...p, passedThisTrick: false };
    }
    const remainingHand = p.hand.filter((c) => !playedIds.has(c.id));
    return {
      ...p,
      hand: remainingHand,
      passedThisTrick: false,
      lastAction: { type: 'PLAY', hand: classified, trickNumber: state.trickNumber },
    };
  });

  const nextPlayedCards = [...state.playedCards, ...classified.cards];
  const nextHistory = [
    ...state.history,
    {
      turnNumber: state.turnNumber,
      trickNumber: state.trickNumber,
      playerId,
      type: 'PLAY',
      hand: classified,
      isBombPlay: Boolean(check.isBombPlay),
    },
  ];

  const remaining = nextPlayers[playerId].hand.length;
  const winner = remaining === 0 ? playerId : null;
  let roundScores = null;

  if (winner !== null) {
    let winnerGain = 0;
    roundScores = nextPlayers.map((p) => {
      if (p.id === winner) {
        return { playerId: p.id, count: 0, multiplier: 0, delta: 0 };
      }
      const penalty = calculateHongKongPenalty(p.hand.length);
      winnerGain += penalty.points;
      return {
        playerId: p.id,
        count: penalty.count,
        multiplier: penalty.multiplier,
        delta: -penalty.points,
      };
    });
    roundScores[winner].delta = winnerGain;
  }

  const nextState = {
    ...state,
    players: nextPlayers,
    currentPlayer: winner !== null ? playerId : (playerId + 1) % 4,
    tableHand: classified,
    tableOwner: playerId,
    consecutivePasses: 0,
    isFirstTurn: false,
    turnNumber: state.turnNumber + 1,
    playedCards: nextPlayedCards,
    history: nextHistory,
    winner,
    roundScores,
  };

  return { ok: true, state: nextState, playedHand: classified, isBombPlay: Boolean(check.isBombPlay) };
}

/**
 * Validate and apply a PASS action by the current player.
 */
export function applyPass(state, playerId) {
  if (state.winner !== null) {
    return { ok: false, reason: 'GAME_OVER' };
  }
  if (state.currentPlayer !== playerId) {
    return { ok: false, reason: 'NOT_YOUR_TURN' };
  }
  if (state.tableHand === null) {
    return { ok: false, reason: 'CANNOT_PASS_ON_LEAD' };
  }

  const newPasses = state.consecutivePasses + 1;
  const trickCleared = newPasses >= 3;
  const nextTrickNumber = trickCleared ? state.trickNumber + 1 : state.trickNumber;
  const nextPlayer = trickCleared ? state.tableOwner : (playerId + 1) % 4;

  const nextPlayers = state.players.map((p, idx) => {
    if (trickCleared) {
      return {
        ...p,
        passedThisTrick: false,
        lastAction:
          idx === playerId
            ? { type: 'PASS', trickNumber: state.trickNumber }
            : p.lastAction,
      };
    }
    if (idx === playerId) {
      return {
        ...p,
        passedThisTrick: true,
        lastAction: { type: 'PASS', trickNumber: state.trickNumber },
      };
    }
    return p;
  });

  const nextHistory = [
    ...state.history,
    {
      turnNumber: state.turnNumber,
      trickNumber: state.trickNumber,
      playerId,
      type: 'PASS',
      trickCleared,
    },
  ];

  const nextState = {
    ...state,
    players: nextPlayers,
    currentPlayer: nextPlayer,
    tableHand: trickCleared ? null : state.tableHand,
    tableOwner: trickCleared ? null : state.tableOwner,
    consecutivePasses: trickCleared ? 0 : newPasses,
    trickNumber: nextTrickNumber,
    turnNumber: state.turnNumber + 1,
    history: nextHistory,
  };

  return { ok: true, state: nextState, trickCleared };
}

/**
 * Strategic hand evaluator shared by both the 3 AI bots and the pedagogical Coach Hint engine.
 * Fully ruleset-aware (suit order, optional Triples, optional Bombs, Straight/Flush rules).
 */

import { createDeck, sortCardsByRank, formatCard } from '../engine/cards.js';
import { getRuleset, getCardValue, getSuitRank, isBombHand } from '../engine/rulesets.js';
import { HAND_TYPES, classifyHand } from '../engine/hands.js';
import { generateLegalMoves } from '../engine/legalMoves.js';

const FULL_DECK = createDeck();

/**
 * Count how many unseen cards (held by opponents) strictly beat `card` as a Single under `ruleset`.
 */
export function countUnseenHigherSingles(card, myHand, playedCards, ruleset) {
  const rs = getRuleset(ruleset);
  const myVal = getCardValue(card, rs);
  const knownIds = new Set([
    ...myHand.map((c) => c.id),
    ...playedCards.map((c) => c.id),
  ]);
  let higher = 0;
  for (const c of FULL_DECK) {
    if (!knownIds.has(c.id) && getCardValue(c, rs) > myVal) {
      higher++;
    }
  }
  return higher;
}

/**
 * Check if `card` is currently unbeatable as a Single by any opponent under `ruleset`.
 */
export function isBossSingle(card, myHand, playedCards, ruleset) {
  return countUnseenHigherSingles(card, myHand, playedCards, ruleset) === 0;
}

/**
 * Greedy high-value hand decomposition into disjoint 5-card combos, optional triples, pairs, and singletons.
 */
export function analyzeHandStructure(hand, ruleset) {
  const rs = getRuleset(ruleset);
  let remaining = sortCardsByRank(hand, rs);
  const fiveCardCombos = [];
  const triples = [];
  const pairs = [];
  const cardRole = new Map();

  // Extract disjoint 5-card combos prioritizing highest tier & lowest card cost
  while (remaining.length >= 5) {
    const legal = generateLegalMoves(remaining, null, false, rs);
    const fiveCandidates = [
      ...legal.byType[HAND_TYPES.STRAIGHT_FLUSH],
      ...legal.byType[HAND_TYPES.FOUR_OF_A_KIND],
      ...legal.byType[HAND_TYPES.FULL_HOUSE],
      ...legal.byType[HAND_TYPES.FLUSH],
      ...legal.byType[HAND_TYPES.STRAIGHT],
    ];
    if (fiveCandidates.length === 0) break;

    fiveCandidates.sort((a, b) => {
      const aTwos = a.cards.filter((c) => c.rankIndex === 12).length;
      const bTwos = b.cards.filter((c) => c.rankIndex === 12).length;
      const aScore = a.tier * 25 - aTwos * 18 - a.keyCard.rankIndex * 0.4;
      const bScore = b.tier * 25 - bTwos * 18 - b.keyCard.rankIndex * 0.4;
      return bScore - aScore;
    });

    const chosen = fiveCandidates[0];
    const chosenTwos = chosen.cards.filter((c) => c.rankIndex === 12).length;
    if (chosen.tier <= 2 && chosenTwos > 0 && remaining.length > 6) {
      const withoutTwos = fiveCandidates.find(
        (c) => c.cards.every((card) => card.rankIndex !== 12)
      );
      if (withoutTwos) {
        fiveCardCombos.push(withoutTwos);
        const used = new Set(withoutTwos.cards.map((c) => c.id));
        for (const c of withoutTwos.cards) {
          cardRole.set(c.id, { role: 'FIVE', comboType: withoutTwos.type });
        }
        remaining = remaining.filter((c) => !used.has(c.id));
        continue;
      }
    }

    fiveCardCombos.push(chosen);
    const used = new Set(chosen.cards.map((c) => c.id));
    for (const c of chosen.cards) {
      cardRole.set(c.id, { role: 'FIVE', comboType: chosen.type });
    }
    remaining = remaining.filter((c) => !used.has(c.id));
  }

  // Extract remaining triples (if enabled), pairs, and singletons
  const byRank = new Map();
  for (const c of remaining) {
    const arr = byRank.get(c.rankIndex) || [];
    arr.push(c);
    byRank.set(c.rankIndex, arr);
  }

  const singletons = [];
  for (const cards of byRank.values()) {
    if (rs.allowTriples && cards.length >= 3) {
      const tripleCards = cards.slice(0, 3);
      triples.push(classifyHand(tripleCards, rs));
      for (const c of tripleCards) {
        cardRole.set(c.id, { role: 'TRIPLE', comboType: HAND_TYPES.TRIPLE });
      }
      if (cards.length === 4) {
        singletons.push(cards[3]);
        cardRole.set(cards[3].id, { role: 'SINGLE', comboType: HAND_TYPES.SINGLE });
      }
    } else if (cards.length >= 2) {
      const pairCards = cards.slice(0, 2);
      pairs.push(classifyHand(pairCards, rs));
      for (const c of pairCards) {
        cardRole.set(c.id, { role: 'PAIR', comboType: HAND_TYPES.PAIR });
      }
      if (cards.length === 3) {
        singletons.push(cards[2]);
        cardRole.set(cards[2].id, { role: 'SINGLE', comboType: HAND_TYPES.SINGLE });
      }
    } else {
      singletons.push(cards[0]);
      cardRole.set(cards[0].id, { role: 'SINGLE', comboType: HAND_TYPES.SINGLE });
    }
  }

  const estimatedTurns = fiveCardCombos.length + triples.length + pairs.length + singletons.length;

  return {
    fiveCardCombos,
    triples,
    pairs,
    singletons,
    cardRole,
    estimatedTurns,
  };
}

/**
 * Find the opponent with the fewest cards remaining (and next player in turn order).
 */
export function inspectOpponents(state, playerId) {
  const opponents = state.players.filter((p) => p.id !== playerId);
  opponents.sort((a, b) => a.hand.length - b.hand.length);
  const mostDangerous = opponents[0];
  const nextPlayer = state.players[(playerId + 1) % 4];
  const minOpponentCards = mostDangerous.hand.length;
  const avgOpponentCards =
    opponents.reduce((sum, p) => sum + p.hand.length, 0) / opponents.length;

  return {
    mostDangerous,
    nextPlayer,
    minOpponentCards,
    avgOpponentCards,
    dangerAlert: minOpponentCards <= 2,
    urgentAlert: minOpponentCards === 1,
  };
}

/**
 * Evaluate a single legal move in context.
 */
export function evaluateMove(move, state, playerId, baseStructure, opponentInfo, weights = {}) {
  const {
    comboPreference = 1.0,
    aggression = 1.0,
    blockerUrgency = 1.0,
  } = weights;

  const rs = getRuleset(state.rulesetId);
  const player = state.players[playerId];
  const hand = player.hand;
  const isLead = state.tableHand === null;
  const isFirstTurn = state.isFirstTurn;
  const moveIds = new Set(move.cards.map((c) => c.id));
  const remaining = hand.filter((c) => !moveIds.has(c.id));

  const tags = [];
  const meta = {};
  let score = 0;

  // 1. Immediate Win!
  if (remaining.length === 0) {
    tags.push('WINNING_PLAY');
    return { move, score: 10000, tags, meta };
  }

  // 2. One-move win setup
  if (remaining.length === 1 && isBossSingle(remaining[0], hand, state.playedCards, rs)) {
    score += 450;
    tags.push('SETS_UP_WIN');
    meta.bossCard = formatCard(remaining[0]);
  } else if (
    remaining.length === 2 &&
    remaining[0].rankIndex === remaining[1].rankIndex &&
    remaining[0].rankIndex === 12
  ) {
    score += 400;
    tags.push('SETS_UP_WIN');
    meta.bossCard = `${formatCard(remaining[0])} ${formatCard(remaining[1])}`;
  }

  // 3. Hand structure improvement
  const afterStructure = analyzeHandStructure(remaining, rs);
  const turnGain = baseStructure.estimatedTurns - afterStructure.estimatedTurns;
  score += turnGain * 26;

  // Check if this move breaks an existing combo in baseStructure
  let brokenComboType = null;
  if (move.count < 5) {
    for (const c of move.cards) {
      const info = baseStructure.cardRole.get(c.id);
      if (info && info.role === 'FIVE') {
        brokenComboType = info.comboType;
        break;
      }
      if (move.count < 3 && info && info.role === 'TRIPLE') {
        brokenComboType = HAND_TYPES.TRIPLE;
        break;
      }
      if (move.count === 1 && info && info.role === 'PAIR') {
        brokenComboType = HAND_TYPES.PAIR;
      }
    }
  }

  if (brokenComboType) {
    const breakPenalty =
      brokenComboType === HAND_TYPES.PAIR ? 28 :
      brokenComboType === HAND_TYPES.TRIPLE ? 40 : 54;
    score -= breakPenalty * comboPreference;
    tags.push('BREAKS_COMBO');
    meta.brokenCombo = brokenComboType;
  } else {
    score += 10;
    tags.push('PRESERVES_COMBOS');
  }

  const avgRank = move.cards.reduce((s, c) => s + c.rankIndex, 0) / move.count;
  const maxRank = Math.max(...move.cards.map((c) => c.rankIndex));
  const keySuitRank = getSuitRank(move.keyCard.suit, rs);
  const twosUsed = move.cards.filter((c) => c.rankIndex === 12).length;
  const acesUsed = move.cards.filter((c) => c.rankIndex === 11).length;
  const earlyGame = hand.length >= 9 && opponentInfo.minOpponentCards >= 6;
  const isCrossSizeBomb =
    !isLead && move.count !== state.tableHand.count && isBombHand(move, rs);

  if (isLead) {
    if (move.count === 5) {
      score += (62 - move.tier * 4 - avgRank * 2.2) * comboPreference;
      // Save cross-size Bombs in bomb rulesets unless endgame or low rank
      if (isBombHand(move, rs) && earlyGame) {
        score -= 32;
      }
      if (isFirstTurn) tags.push('OPENER_FIVE_CARD');
      else tags.push('SHEDS_FIVE_CARDS');
    } else if (move.count === 3) {
      score += (44 - avgRank * 2.5) * comboPreference;
      if (isFirstTurn) tags.push('OPENER_TRIPLE');
      else tags.push('SHEDS_TRIPLE');
    } else if (move.count === 2) {
      score += (34 - avgRank * 2.8) * comboPreference;
      if (isFirstTurn) tags.push('OPENER_PAIR');
      else tags.push('SHEDS_PAIR');
    } else {
      score += 18 - move.keyCard.rankIndex * 2.5 - keySuitRank * 0.4;
      if (isFirstTurn) {
        tags.push('OPENER_SINGLE');
      } else if (!brokenComboType && move.keyCard.rankIndex <= 7) {
        tags.push('LOW_SINGLETON');
      }
    }

    if (opponentInfo.urgentAlert && move.count === 1) {
      const nextHasOne = opponentInfo.nextPlayer.hand.length === 1;
      if (nextHasOne || opponentInfo.minOpponentCards === 1) {
        if (move.keyCard.rankIndex >= 10) {
          score += 65 * blockerUrgency;
          tags.push('BLOCKS_LOW_OPPONENT');
          meta.dangerPlayer = opponentInfo.mostDangerous.id;
          meta.dangerCount = opponentInfo.minOpponentCards;
        } else {
          score -= 85 * blockerUrgency;
        }
      }
    }

    if (twosUsed > 0 && earlyGame && move.count < 5) {
      score -= 48 * twosUsed;
    }
  } else if (isCrossSizeBomb) {
    // Bombing a Single / Pair / Triple!
    const tableIsHigh = state.tableHand.keyCard.rankIndex >= 11;
    if (opponentInfo.dangerAlert || hand.length <= 7 || tableIsHigh) {
      score += (72 + (opponentInfo.dangerAlert ? 50 : 0) - move.tier * 4) * aggression;
      tags.push('BOMB_CONTROL');
      if (opponentInfo.dangerAlert) {
        tags.push('BLOCKS_LOW_OPPONENT');
        meta.dangerPlayer = opponentInfo.mostDangerous.id;
        meta.dangerCount = opponentInfo.minOpponentCards;
      }
    } else {
      // Early game against a low card — don't waste a Bomb lightly
      score -= 40 / aggression;
      tags.push('SPENDS_BOMB_EARLY');
    }
  } else {
    // Same-count follow
    if (move.count === 5) {
      score += (48 - move.tier * 6 - avgRank * 1.5) * comboPreference;
      tags.push('CLEAN_FOLLOW_FIVE');
    } else if (move.count === 3) {
      score += 30 - move.keyCard.rankIndex * 2.3;
      if (move.keyCard.rankIndex <= 9) tags.push('LOWEST_BEATER');
    } else if (move.count === 2) {
      score += 22 - move.keyCard.rankIndex * 2.4 - keySuitRank * 0.3;
      if (move.keyCard.rankIndex <= 9) tags.push('LOWEST_BEATER');
    } else {
      score += 14 - move.keyCard.rankIndex * 2.2 - keySuitRank * 0.35;
      if (move.keyCard.rankIndex <= 9) tags.push('LOWEST_BEATER');
    }

    if (move.count === 1 && isBossSingle(move.keyCard, hand, state.playedCards, rs)) {
      const controlBonus =
        opponentInfo.dangerAlert ? 55 * blockerUrgency :
        hand.length <= 6 ? 38 * aggression :
        earlyGame ? -18 : 14 * aggression;
      score += controlBonus;
      if (controlBonus > 10) {
        tags.push('TAKES_CONTROL_BOSS');
        meta.bossCard = formatCard(move.keyCard);
      }
    }

    if (opponentInfo.dangerAlert) {
      if (move.count === 1 && opponentInfo.minOpponentCards === 1) {
        if (move.keyCard.rankIndex >= 10) {
          score += (58 + move.keyCard.rankIndex * 2) * blockerUrgency;
          tags.push('BLOCKS_LOW_OPPONENT');
          meta.dangerPlayer = opponentInfo.mostDangerous.id;
          meta.dangerCount = opponentInfo.minOpponentCards;
        } else {
          score -= 40 * blockerUrgency;
        }
      } else if (move.count === 2 && opponentInfo.minOpponentCards <= 2) {
        score += 36 * blockerUrgency;
        tags.push('BLOCKS_LOW_OPPONENT');
        meta.dangerPlayer = opponentInfo.mostDangerous.id;
        meta.dangerCount = opponentInfo.minOpponentCards;
      }
    }

    if (twosUsed > 0 && earlyGame && !opponentInfo.dangerAlert) {
      score -= (42 * twosUsed) / aggression;
      tags.push('SPENDS_TWO_EARLY');
      meta.twoCard = formatCard(move.cards.find((c) => c.rankIndex === 12));
    } else if (acesUsed > 0 && earlyGame && move.count === 1 && maxRank === 11 && !opponentInfo.dangerAlert) {
      score -= 10 / aggression;
    }
  }

  if (move.type === HAND_TYPES.FOUR_OF_A_KIND) {
    score -= move.kickerCard.rankIndex * 2.5;
  } else if (move.type === HAND_TYPES.FULL_HOUSE) {
    score -= move.pairRankIndex * 1.8;
  }

  return { move, score, tags, meta };
}

/**
 * Evaluate the value of PASSING (when legal) vs playing.
 */
export function evaluatePass(state, playerId, bestMoveEval, opponentInfo, weights = {}) {
  const { aggression = 1.0, blockerUrgency = 1.0 } = weights;
  const hand = state.players[playerId].hand;

  let score = -4;
  const tags = [];
  const meta = {};

  const earlyGame = hand.length >= 8 && opponentInfo.minOpponentCards >= 6;

  if (opponentInfo.dangerAlert) {
    score -= 75 * blockerUrgency;
  } else if (opponentInfo.minOpponentCards <= 4) {
    score -= 22 * blockerUrgency;
  }

  if (hand.length <= 4) {
    score -= 28 * aggression;
  }

  if (bestMoveEval) {
    if (bestMoveEval.tags.includes('SPENDS_BOMB_EARLY') && earlyGame) {
      score += 28 / aggression;
      tags.push('SMART_PASS_SAVE_BOMB');
    }
    if (bestMoveEval.tags.includes('SPENDS_TWO_EARLY') && earlyGame) {
      score += 24 / aggression;
      tags.push('SMART_PASS_SAVE_TWO');
      meta.twoCard = bestMoveEval.meta.twoCard;
    }
    if (bestMoveEval.tags.includes('BREAKS_COMBO') && earlyGame) {
      score += 18 / aggression;
      tags.push('SMART_PASS_KEEP_COMBO');
      meta.brokenCombo = bestMoveEval.meta.brokenCombo;
    }
  }

  if (tags.length === 0) {
    tags.push('SMART_PASS_CONSERVE');
  }

  score -= (aggression - 1) * 18;

  return { score, tags, meta };
}

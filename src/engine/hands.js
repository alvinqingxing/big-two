/**
 * Hand classification and comparison across all supported Big Two rulesets.
 *
 * Supported hands:
 * - SINGLE (1 card)
 * - PAIR (2 cards of equal rank)
 * - TRIPLE (3 cards of equal rank — enabled when ruleset.allowTriples === true)
 * - 5-card hands (tier 1..5):
 *   1. STRAIGHT (蛇)
 *   2. FLUSH (花)
 *   3. FULL_HOUSE (夫佬)
 *   4. FOUR_OF_A_KIND (四條 / 鐵支) — acts as Bomb when ruleset.allowBombs === true
 *   5. STRAIGHT_FLUSH (同花順) — acts as Bomb when ruleset.allowBombs === true
 */

import { containsStartingCard, sortCardsByRank } from './cards.js';
import {
  RULESETS,
  getRuleset,
  getSuitRank,
  getStraightTable,
  isBombHand,
} from './rulesets.js';

export const HAND_TYPES = Object.freeze({
  SINGLE: 'SINGLE',
  PAIR: 'PAIR',
  TRIPLE: 'TRIPLE',
  STRAIGHT: 'STRAIGHT',
  FLUSH: 'FLUSH',
  FULL_HOUSE: 'FULL_HOUSE',
  FOUR_OF_A_KIND: 'FOUR_OF_A_KIND',
  STRAIGHT_FLUSH: 'STRAIGHT_FLUSH',
});

export const FIVE_CARD_TIERS = Object.freeze({
  STRAIGHT: 1,
  FLUSH: 2,
  FULL_HOUSE: 3,
  FOUR_OF_A_KIND: 4,
  STRAIGHT_FLUSH: 5,
});

function hasUniqueCards(cards) {
  const seen = new Set();
  for (const c of cards) {
    if (!c || seen.has(c.id)) return false;
    seen.add(c.id);
  }
  return true;
}

/**
 * Classify 1, 2, 3 (when enabled), or 5 cards into a Big Two hand object, or null if invalid.
 */
export function classifyHand(cards, ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);
  if (!Array.isArray(cards) || !hasUniqueCards(cards)) return null;

  const count = cards.length;
  if (count === 1) {
    const card = cards[0];
    const suitRank = getSuitRank(card.suit, rs);
    return {
      type: HAND_TYPES.SINGLE,
      count: 1,
      tier: 0,
      cards: [card],
      keyCard: card,
      compareKey: [card.rankIndex, suitRank],
    };
  }

  if (count === 2) {
    const sorted = sortCardsByRank(cards, rs);
    if (sorted[0].rankIndex !== sorted[1].rankIndex) return null;
    const keyCard = sorted[1];
    return {
      type: HAND_TYPES.PAIR,
      count: 2,
      tier: 0,
      cards: sorted,
      keyCard,
      compareKey: [keyCard.rankIndex, getSuitRank(keyCard.suit, rs)],
    };
  }

  if (count === 3) {
    if (!rs.allowTriples) return null;
    const sorted = sortCardsByRank(cards, rs);
    if (sorted[0].rankIndex !== sorted[1].rankIndex || sorted[1].rankIndex !== sorted[2].rankIndex) {
      return null;
    }
    const keyCard = sorted[2];
    return {
      type: HAND_TYPES.TRIPLE,
      count: 3,
      tier: 0,
      cards: sorted,
      keyCard,
      compareKey: [keyCard.rankIndex, getSuitRank(keyCard.suit, rs)],
    };
  }

  if (count !== 5) return null;

  const sorted = sortCardsByRank(cards, rs);
  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);
  const straightTable = getStraightTable(rs);

  // Check Straight / Straight Flush
  const rankSignature = sorted.map((c) => c.rankIndex).join(',');
  const straightPattern = straightTable.bySignature.get(rankSignature);
  if (straightPattern) {
    const byRank = new Map(sorted.map((c) => [c.rankIndex, c]));
    const orderedCards = straightPattern.rankIndices.map((r) => byRank.get(r));
    const keyCard = byRank.get(straightPattern.topRankIndex);
    const keySuitRank = getSuitRank(keyCard.suit, rs);

    if (isFlush) {
      return {
        type: HAND_TYPES.STRAIGHT_FLUSH,
        count: 5,
        tier: FIVE_CARD_TIERS.STRAIGHT_FLUSH,
        cards: orderedCards,
        keyCard,
        straightRank: straightPattern.straightRank,
        straightLabel: straightPattern.label,
        suitId: keyCard.suit,
        suitRank: keySuitRank,
        compareKey: [FIVE_CARD_TIERS.STRAIGHT_FLUSH, straightPattern.straightRank, keySuitRank],
      };
    }

    return {
      type: HAND_TYPES.STRAIGHT,
      count: 5,
      tier: FIVE_CARD_TIERS.STRAIGHT,
      cards: orderedCards,
      keyCard,
      straightRank: straightPattern.straightRank,
      straightLabel: straightPattern.label,
      compareKey: [FIVE_CARD_TIERS.STRAIGHT, straightPattern.straightRank, keySuitRank],
    };
  }

  // Group cards by rank for Four-of-a-Kind & Full House
  const groups = new Map();
  for (const c of sorted) {
    const arr = groups.get(c.rankIndex) || [];
    arr.push(c);
    groups.set(c.rankIndex, arr);
  }
  const groupList = [...groups.values()].sort((a, b) => b.length - a.length);

  if (groupList.length === 2 && groupList[0].length === 4) {
    const quad = groupList[0];
    const kicker = groupList[1][0];
    const keyCard = quad[quad.length - 1];
    return {
      type: HAND_TYPES.FOUR_OF_A_KIND,
      count: 5,
      tier: FIVE_CARD_TIERS.FOUR_OF_A_KIND,
      cards: [...quad, kicker],
      keyCard,
      quadRankIndex: keyCard.rankIndex,
      kickerCard: kicker,
      compareKey: [FIVE_CARD_TIERS.FOUR_OF_A_KIND, keyCard.rankIndex],
    };
  }

  if (groupList.length === 2 && groupList[0].length === 3 && groupList[1].length === 2) {
    const triple = groupList[0];
    const pair = groupList[1];
    const keyCard = triple[triple.length - 1];
    return {
      type: HAND_TYPES.FULL_HOUSE,
      count: 5,
      tier: FIVE_CARD_TIERS.FULL_HOUSE,
      cards: [...triple, ...pair],
      keyCard,
      tripleRankIndex: keyCard.rankIndex,
      pairRankIndex: pair[0].rankIndex,
      compareKey: [FIVE_CARD_TIERS.FULL_HOUSE, keyCard.rankIndex],
    };
  }

  if (isFlush) {
    const suitId = sorted[0].suit;
    const suitRank = getSuitRank(suitId, rs);
    const keyCard = sorted[sorted.length - 1];
    const descRanks = [...sorted].reverse().map((c) => c.rankIndex);
    const compareKey =
      rs.flushCompare === 'rank-first'
        ? [FIVE_CARD_TIERS.FLUSH, ...descRanks, suitRank]
        : [FIVE_CARD_TIERS.FLUSH, suitRank, ...descRanks];

    return {
      type: HAND_TYPES.FLUSH,
      count: 5,
      tier: FIVE_CARD_TIERS.FLUSH,
      cards: sorted,
      keyCard,
      suitId,
      suitRank,
      compareKey,
    };
  }

  return null;
}

/**
 * Compare two classified hands under `ruleset`.
 * Returns > 0 if a beats b, < 0 if b beats a, 0 if equal, or null if incomparable.
 */
export function compareHands(a, b, ruleset = RULESETS.hongkong) {
  if (!a || !b) return null;
  const rs = getRuleset(ruleset);

  if (a.count !== b.count) {
    if (rs.allowBombs) {
      const aBomb = isBombHand(a, rs);
      const bBomb = isBombHand(b, rs);
      if (aBomb && !bBomb) return 1;
      if (!aBomb && bBomb) return -1;
    }
    return null;
  }

  const len = Math.max(a.compareKey.length, b.compareKey.length);
  for (let i = 0; i < len; i++) {
    const av = a.compareKey[i] ?? 0;
    const bv = b.compareKey[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

/**
 * Validate whether `candidateHand` (classified) can legally be played given `tableHand`,
 * `isFirstTurn`, and `ruleset`.
 */
export function canBeat(candidateHand, tableHand, isFirstTurn = false, ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);

  if (!candidateHand) {
    return { ok: false, reason: 'INVALID_COMBO' };
  }
  if (isFirstTurn && !containsStartingCard(candidateHand.cards, rs)) {
    return {
      ok: false,
      reason: 'MUST_INCLUDE_STARTER',
      starterSymbol: rs.startingCardSymbol,
    };
  }
  if (!tableHand) {
    return { ok: true };
  }

  if (candidateHand.count !== tableHand.count) {
    if (rs.allowBombs && isBombHand(candidateHand, rs) && !isBombHand(tableHand, rs)) {
      return { ok: true, isBombPlay: true };
    }
    return { ok: false, reason: 'COUNT_MISMATCH', requiredCount: tableHand.count };
  }

  if (compareHands(candidateHand, tableHand, rs) <= 0) {
    return { ok: false, reason: 'NOT_STRONG_ENOUGH' };
  }
  return { ok: true };
}

/**
 * Unique canonical signature for a hand's cards (order-independent).
 */
export function handSignature(cards) {
  return [...cards].map((c) => c.id).sort().join(',');
}

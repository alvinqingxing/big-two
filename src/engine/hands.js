/**
 * Hand classification and comparison for Hong Kong Big Two (香港鋤大弟).
 *
 * Supported hands:
 * - SINGLE (1 card)
 * - PAIR (2 cards of equal rank)
 * - 5-card hands (tier 1..5):
 *   1. STRAIGHT (蛇): A-2-3-4-5 (lowest, top 5) < 2-3-4-5-6 (top 6) < 3-4-5-6-7 .. < 10-J-Q-K-A (highest, top A)
 *   2. FLUSH (花): compared by suit first (♦ < ♣ < ♥ < ♠), then highest Big Two ranks
 *   3. FULL_HOUSE (夫佬): compared by triplet rank
 *   4. FOUR_OF_A_KIND (四條): 4-of-a-kind + 1 kicker, compared by quad rank
 *   5. STRAIGHT_FLUSH (同花順): compared by straight rank, then suit
 */

import { containsThreeOfDiamonds, sortCardsByRank } from './cards.js';

export const HAND_TYPES = Object.freeze({
  SINGLE: 'SINGLE',
  PAIR: 'PAIR',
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

/**
 * All 10 legal Hong Kong Big Two straight sequences under natural top-card ranking.
 * rankIndices are in visual straight order (low -> high); topRankIndex is the last element.
 */
export const STRAIGHT_PATTERNS = Object.freeze([
  Object.freeze({ straightRank: 0, label: 'A-2-3-4-5', rankIndices: [11, 12, 0, 1, 2], topRankIndex: 2 }),
  Object.freeze({ straightRank: 1, label: '2-3-4-5-6', rankIndices: [12, 0, 1, 2, 3], topRankIndex: 3 }),
  Object.freeze({ straightRank: 2, label: '3-4-5-6-7', rankIndices: [0, 1, 2, 3, 4], topRankIndex: 4 }),
  Object.freeze({ straightRank: 3, label: '4-5-6-7-8', rankIndices: [1, 2, 3, 4, 5], topRankIndex: 5 }),
  Object.freeze({ straightRank: 4, label: '5-6-7-8-9', rankIndices: [2, 3, 4, 5, 6], topRankIndex: 6 }),
  Object.freeze({ straightRank: 5, label: '6-7-8-9-10', rankIndices: [3, 4, 5, 6, 7], topRankIndex: 7 }),
  Object.freeze({ straightRank: 6, label: '7-8-9-10-J', rankIndices: [4, 5, 6, 7, 8], topRankIndex: 8 }),
  Object.freeze({ straightRank: 7, label: '8-9-10-J-Q', rankIndices: [5, 6, 7, 8, 9], topRankIndex: 9 }),
  Object.freeze({ straightRank: 8, label: '9-10-J-Q-K', rankIndices: [6, 7, 8, 9, 10], topRankIndex: 10 }),
  Object.freeze({ straightRank: 9, label: '10-J-Q-K-A', rankIndices: [7, 8, 9, 10, 11], topRankIndex: 11 }),
]);

/**
 * Build lookup map from sorted rankIndex signature -> straight pattern.
 */
const STRAIGHT_BY_SIGNATURE = new Map(
  STRAIGHT_PATTERNS.map((p) => [
    [...p.rankIndices].sort((a, b) => a - b).join(','),
    p,
  ])
);

function hasUniqueCards(cards) {
  const seen = new Set();
  for (const c of cards) {
    if (!c || seen.has(c.id)) return false;
    seen.add(c.id);
  }
  return true;
}

/**
 * Classify 1, 2, or 5 cards into a Hong Kong Big Two hand object, or null if invalid.
 * @param {Array} cards
 */
export function classifyHand(cards) {
  if (!Array.isArray(cards) || !hasUniqueCards(cards)) return null;

  const count = cards.length;
  if (count === 1) {
    const card = cards[0];
    return {
      type: HAND_TYPES.SINGLE,
      count: 1,
      tier: 0,
      cards: [card],
      keyCard: card,
      compareKey: [card.rankIndex, card.suitIndex],
    };
  }

  if (count === 2) {
    const sorted = sortCardsByRank(cards);
    if (sorted[0].rankIndex !== sorted[1].rankIndex) return null;
    const keyCard = sorted[1];
    return {
      type: HAND_TYPES.PAIR,
      count: 2,
      tier: 0,
      cards: sorted,
      keyCard,
      compareKey: [keyCard.rankIndex, keyCard.suitIndex],
    };
  }

  if (count !== 5) return null;

  const sorted = sortCardsByRank(cards);
  const isFlush = sorted.every((c) => c.suitIndex === sorted[0].suitIndex);

  // Check Straight / Straight Flush
  const rankSignature = sorted.map((c) => c.rankIndex).join(',');
  const straightPattern = STRAIGHT_BY_SIGNATURE.get(rankSignature);
  if (straightPattern) {
    const byRank = new Map(sorted.map((c) => [c.rankIndex, c]));
    const orderedCards = straightPattern.rankIndices.map((r) => byRank.get(r));
    const keyCard = byRank.get(straightPattern.topRankIndex);

    if (isFlush) {
      return {
        type: HAND_TYPES.STRAIGHT_FLUSH,
        count: 5,
        tier: FIVE_CARD_TIERS.STRAIGHT_FLUSH,
        cards: orderedCards,
        keyCard,
        straightRank: straightPattern.straightRank,
        straightLabel: straightPattern.label,
        suitIndex: keyCard.suitIndex,
        compareKey: [FIVE_CARD_TIERS.STRAIGHT_FLUSH, straightPattern.straightRank, keyCard.suitIndex],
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
      compareKey: [FIVE_CARD_TIERS.STRAIGHT, straightPattern.straightRank, keyCard.suitIndex],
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
    const suitIndex = sorted[0].suitIndex;
    const keyCard = sorted[sorted.length - 1];
    const descRanks = [...sorted].reverse().map((c) => c.rankIndex);
    return {
      type: HAND_TYPES.FLUSH,
      count: 5,
      tier: FIVE_CARD_TIERS.FLUSH,
      cards: sorted,
      keyCard,
      suitIndex,
      compareKey: [FIVE_CARD_TIERS.FLUSH, suitIndex, ...descRanks],
    };
  }

  return null;
}

/**
 * Compare two classified hands of the same card count.
 * Returns > 0 if a beats b, < 0 if b beats a, 0 if equal, or null if incomparable counts.
 */
export function compareHands(a, b) {
  if (!a || !b || a.count !== b.count) return null;
  const len = Math.max(a.compareKey.length, b.compareKey.length);
  for (let i = 0; i < len; i++) {
    const av = a.compareKey[i] ?? 0;
    const bv = b.compareKey[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

/**
 * Validate whether `candidateHand` (classified) can legally be played given `tableHand` and `isFirstTurn`.
 * Returns `{ ok: boolean, reason?: string, requiredCount?: number }`.
 */
export function canBeat(candidateHand, tableHand, isFirstTurn = false) {
  if (!candidateHand) {
    return { ok: false, reason: 'INVALID_COMBO' };
  }
  if (isFirstTurn && !containsThreeOfDiamonds(candidateHand.cards)) {
    return { ok: false, reason: 'MUST_INCLUDE_3D' };
  }
  if (!tableHand) {
    return { ok: true };
  }
  if (candidateHand.count !== tableHand.count) {
    return { ok: false, reason: 'COUNT_MISMATCH', requiredCount: tableHand.count };
  }
  if (compareHands(candidateHand, tableHand) <= 0) {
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

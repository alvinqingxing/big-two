/**
 * Exhaustive legal-move generator for Hong Kong Big Two.
 * Generates all legal Singles, Pairs, and 5-card hands (Straight, Flush, Full House,
 * Four-of-a-Kind+1, Straight Flush) from a player's hand given the current table state.
 */

import { containsThreeOfDiamonds, sortCardsByRank } from './cards.js';
import {
  HAND_TYPES,
  STRAIGHT_PATTERNS,
  classifyHand,
  compareHands,
  canBeat,
  handSignature,
} from './hands.js';

function combinations(arr, k) {
  const result = [];
  if (k === 0) return [[]];
  if (arr.length < k) return result;
  function backtrack(start, current) {
    if (current.length === k) {
      result.push([...current]);
      return;
    }
    const remainingNeeded = k - current.length;
    for (let i = start; i <= arr.length - remainingNeeded; i++) {
      current.push(arr[i]);
      backtrack(i + 1, current);
      current.pop();
    }
  }
  backtrack(0, []);
  return result;
}

function generateSingles(sortedHand) {
  return sortedHand.map((card) => classifyHand([card]));
}

function generatePairs(byRank) {
  const pairs = [];
  for (const cards of byRank.values()) {
    if (cards.length >= 2) {
      for (const combo of combinations(cards, 2)) {
        const classified = classifyHand(combo);
        if (classified) pairs.push(classified);
      }
    }
  }
  return pairs;
}

function generateStraightsAndStraightFlushes(byRank) {
  const straights = [];
  const straightFlushes = [];

  for (const pattern of STRAIGHT_PATTERNS) {
    const buckets = [];
    let possible = true;
    for (const rIdx of pattern.rankIndices) {
      const bucket = byRank.get(rIdx);
      if (!bucket || bucket.length === 0) {
        possible = false;
        break;
      }
      buckets.push(bucket);
    }
    if (!possible) continue;

    // Cartesian product across the 5 rank buckets
    const current = [];
    function build(depth) {
      if (depth === 5) {
        const classified = classifyHand(current);
        if (classified) {
          if (classified.type === HAND_TYPES.STRAIGHT_FLUSH) {
            straightFlushes.push(classified);
          } else {
            straights.push(classified);
          }
        }
        return;
      }
      for (const card of buckets[depth]) {
        current.push(card);
        build(depth + 1);
        current.pop();
      }
    }
    build(0);
  }

  return { straights, straightFlushes };
}

function generateFlushes(sortedHand) {
  const bySuit = new Map();
  for (const card of sortedHand) {
    const arr = bySuit.get(card.suitIndex) || [];
    arr.push(card);
    bySuit.set(card.suitIndex, arr);
  }

  const flushes = [];
  for (const suitCards of bySuit.values()) {
    if (suitCards.length < 5) continue;
    for (const combo of combinations(suitCards, 5)) {
      const classified = classifyHand(combo);
      // Exclude Straight Flushes (handled in their own category)
      if (classified && classified.type === HAND_TYPES.FLUSH) {
        flushes.push(classified);
      }
    }
  }
  return flushes;
}

function generateFullHouses(byRank) {
  const triples = [];
  const pairs = [];

  for (const [rankIndex, cards] of byRank.entries()) {
    if (cards.length >= 3) {
      for (const combo of combinations(cards, 3)) {
        triples.push({ rankIndex, cards: combo });
      }
    }
    if (cards.length >= 2) {
      for (const combo of combinations(cards, 2)) {
        pairs.push({ rankIndex, cards: combo });
      }
    }
  }

  const fullHouses = [];
  for (const t of triples) {
    for (const p of pairs) {
      if (t.rankIndex === p.rankIndex) continue;
      const classified = classifyHand([...t.cards, ...p.cards]);
      if (classified) fullHouses.push(classified);
    }
  }
  return fullHouses;
}

function generateFourOfAKinds(sortedHand, byRank) {
  const quads = [];
  for (const [rankIndex, cards] of byRank.entries()) {
    if (cards.length !== 4) continue;
    for (const kicker of sortedHand) {
      if (kicker.rankIndex === rankIndex) continue;
      const classified = classifyHand([...cards, kicker]);
      if (classified) quads.push(classified);
    }
  }
  return quads;
}

/**
 * Curate a compact, beginner-friendly subset of legal moves per category
 * so the UI never floods the player with 40 near-identical kicker/suit variants.
 */
function curateMovesForDisplay(byType, isFirstTurn) {
  const curated = {};

  curated[HAND_TYPES.SINGLE] = byType[HAND_TYPES.SINGLE];
  curated[HAND_TYPES.PAIR] = byType[HAND_TYPES.PAIR];
  curated[HAND_TYPES.STRAIGHT_FLUSH] = byType[HAND_TYPES.STRAIGHT_FLUSH];

  // Straights: group by straightLabel, keep lowest-cost & highest-strength (plus 3♦ if first turn)
  const straightGroups = new Map();
  for (const m of byType[HAND_TYPES.STRAIGHT]) {
    const arr = straightGroups.get(m.straightLabel) || [];
    arr.push(m);
    straightGroups.set(m.straightLabel, arr);
  }
  curated[HAND_TYPES.STRAIGHT] = [];
  for (const group of straightGroups.values()) {
    const picked = new Map();
    const lowest = group[0];
    const highest = group[group.length - 1];
    picked.set(handSignature(lowest.cards), lowest);
    picked.set(handSignature(highest.cards), highest);
    if (isFirstTurn) {
      const with3D = group.find((g) => containsThreeOfDiamonds(g.cards));
      if (with3D) picked.set(handSignature(with3D.cards), with3D);
    }
    curated[HAND_TYPES.STRAIGHT].push(...picked.values());
  }

  // Flushes: group by suitIndex, keep up to 3 representative variants (lowest, middle/high, highest)
  const flushGroups = new Map();
  for (const m of byType[HAND_TYPES.FLUSH]) {
    const arr = flushGroups.get(m.suitIndex) || [];
    arr.push(m);
    flushGroups.set(m.suitIndex, arr);
  }
  curated[HAND_TYPES.FLUSH] = [];
  for (const group of flushGroups.values()) {
    if (group.length <= 3) {
      curated[HAND_TYPES.FLUSH].push(...group);
    } else {
      curated[HAND_TYPES.FLUSH].push(
        group[0],
        group[Math.floor(group.length / 2)],
        group[group.length - 1]
      );
    }
  }

  // Full Houses: group by tripleRankIndex, prefer lowest pair attachment (plus 3♦ if first turn)
  const fhGroups = new Map();
  for (const m of byType[HAND_TYPES.FULL_HOUSE]) {
    const arr = fhGroups.get(m.tripleRankIndex) || [];
    arr.push(m);
    fhGroups.set(m.tripleRankIndex, arr);
  }
  curated[HAND_TYPES.FULL_HOUSE] = [];
  for (const group of fhGroups.values()) {
    const sortedByPair = [...group].sort((a, b) => a.pairRankIndex - b.pairRankIndex);
    const seenPairs = new Set();
    for (const item of sortedByPair) {
      if (!seenPairs.has(item.pairRankIndex)) {
        seenPairs.add(item.pairRankIndex);
        curated[HAND_TYPES.FULL_HOUSE].push(item);
        if (seenPairs.size >= 3) break;
      }
    }
  }

  // Four of a Kind: group by quadRankIndex, keep lowest kicker (and 3♦ kicker if first turn)
  const quadGroups = new Map();
  for (const m of byType[HAND_TYPES.FOUR_OF_A_KIND]) {
    const arr = quadGroups.get(m.quadRankIndex) || [];
    arr.push(m);
    quadGroups.set(m.quadRankIndex, arr);
  }
  curated[HAND_TYPES.FOUR_OF_A_KIND] = [];
  for (const group of quadGroups.values()) {
    const sortedByKicker = [...group].sort((a, b) => a.kickerCard.value - b.kickerCard.value);
    curated[HAND_TYPES.FOUR_OF_A_KIND].push(sortedByKicker[0]);
  }

  return curated;
}

/**
 * Generate all legal plays for `hand` against `tableHand` (or free lead if null).
 */
export function generateLegalMoves(hand, tableHand = null, isFirstTurn = false) {
  const sortedHand = sortCardsByRank(hand);
  const byRank = new Map();
  for (const card of sortedHand) {
    const arr = byRank.get(card.rankIndex) || [];
    arr.push(card);
    byRank.set(card.rankIndex, arr);
  }

  const byType = {
    [HAND_TYPES.SINGLE]: [],
    [HAND_TYPES.PAIR]: [],
    [HAND_TYPES.STRAIGHT]: [],
    [HAND_TYPES.FLUSH]: [],
    [HAND_TYPES.FULL_HOUSE]: [],
    [HAND_TYPES.FOUR_OF_A_KIND]: [],
    [HAND_TYPES.STRAIGHT_FLUSH]: [],
  };

  const allowedCount = tableHand ? tableHand.count : null;

  if (!allowedCount || allowedCount === 1) {
    byType[HAND_TYPES.SINGLE] = generateSingles(sortedHand)
      .filter((h) => canBeat(h, tableHand, isFirstTurn).ok)
      .sort(compareHands);
  }

  if (!allowedCount || allowedCount === 2) {
    byType[HAND_TYPES.PAIR] = generatePairs(byRank)
      .filter((h) => canBeat(h, tableHand, isFirstTurn).ok)
      .sort(compareHands);
  }

  if ((!allowedCount || allowedCount === 5) && sortedHand.length >= 5) {
    const { straights, straightFlushes } = generateStraightsAndStraightFlushes(byRank);
    byType[HAND_TYPES.STRAIGHT] = straights
      .filter((h) => canBeat(h, tableHand, isFirstTurn).ok)
      .sort(compareHands);
    byType[HAND_TYPES.FLUSH] = generateFlushes(sortedHand)
      .filter((h) => canBeat(h, tableHand, isFirstTurn).ok)
      .sort(compareHands);
    byType[HAND_TYPES.FULL_HOUSE] = generateFullHouses(byRank)
      .filter((h) => canBeat(h, tableHand, isFirstTurn).ok)
      .sort(compareHands);
    byType[HAND_TYPES.FOUR_OF_A_KIND] = generateFourOfAKinds(sortedHand, byRank)
      .filter((h) => canBeat(h, tableHand, isFirstTurn).ok)
      .sort(compareHands);
    byType[HAND_TYPES.STRAIGHT_FLUSH] = straightFlushes
      .filter((h) => canBeat(h, tableHand, isFirstTurn).ok)
      .sort(compareHands);
  }

  const all = [
    ...byType[HAND_TYPES.SINGLE],
    ...byType[HAND_TYPES.PAIR],
    ...byType[HAND_TYPES.STRAIGHT],
    ...byType[HAND_TYPES.FLUSH],
    ...byType[HAND_TYPES.FULL_HOUSE],
    ...byType[HAND_TYPES.FOUR_OF_A_KIND],
    ...byType[HAND_TYPES.STRAIGHT_FLUSH],
  ];

  // Also detect what combo types exist in hand even if blocked by current tableHand
  const handHasPairs = [...byRank.values()].some((arr) => arr.length >= 2);
  const handHasFiveCard =
    sortedHand.length >= 5 &&
    (generateStraightsAndStraightFlushes(byRank).straights.length > 0 ||
      generateStraightsAndStraightFlushes(byRank).straightFlushes.length > 0 ||
      generateFlushes(sortedHand).length > 0 ||
      generateFullHouses(byRank).length > 0 ||
      generateFourOfAKinds(sortedHand, byRank).length > 0);

  return {
    all,
    byType,
    curatedByType: curateMovesForDisplay(byType, isFirstTurn),
    canPass: tableHand !== null,
    totalCount: all.length,
    handCapabilities: {
      hasPairs: handHasPairs,
      hasFiveCard: handHasFiveCard,
    },
  };
}

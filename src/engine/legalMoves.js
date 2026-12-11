/**
 * Exhaustive legal-move generator across all supported Big Two rulesets.
 * Supports Singles, Pairs, optional Triples, 5-card hands, and optional cross-size Bombs.
 */

import { containsStartingCard, sortCardsByRank } from './cards.js';
import {
  RULESETS,
  getRuleset,
  getCardValue,
  getStraightTable,
} from './rulesets.js';
import {
  HAND_TYPES,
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

function generateSingles(sortedHand, rs) {
  return sortedHand.map((card) => classifyHand([card], rs));
}

function generatePairs(byRank, rs) {
  const pairs = [];
  for (const cards of byRank.values()) {
    if (cards.length >= 2) {
      for (const combo of combinations(cards, 2)) {
        const classified = classifyHand(combo, rs);
        if (classified) pairs.push(classified);
      }
    }
  }
  return pairs;
}

function generateTriples(byRank, rs) {
  if (!rs.allowTriples) return [];
  const triples = [];
  for (const cards of byRank.values()) {
    if (cards.length >= 3) {
      for (const combo of combinations(cards, 3)) {
        const classified = classifyHand(combo, rs);
        if (classified) triples.push(classified);
      }
    }
  }
  return triples;
}

function generateStraightsAndStraightFlushes(byRank, rs) {
  const straights = [];
  const straightFlushes = [];
  const { patterns } = getStraightTable(rs);

  for (const pattern of patterns) {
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

    const current = [];
    function build(depth) {
      if (depth === 5) {
        const classified = classifyHand(current, rs);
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

function generateFlushes(sortedHand, rs) {
  const bySuit = new Map();
  for (const card of sortedHand) {
    const arr = bySuit.get(card.suit) || [];
    arr.push(card);
    bySuit.set(card.suit, arr);
  }

  const flushes = [];
  for (const suitCards of bySuit.values()) {
    if (suitCards.length < 5) continue;
    for (const combo of combinations(suitCards, 5)) {
      const classified = classifyHand(combo, rs);
      if (classified && classified.type === HAND_TYPES.FLUSH) {
        flushes.push(classified);
      }
    }
  }
  return flushes;
}

function generateFullHouses(byRank, rs) {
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
      const classified = classifyHand([...t.cards, ...p.cards], rs);
      if (classified) fullHouses.push(classified);
    }
  }
  return fullHouses;
}

function generateFourOfAKinds(sortedHand, byRank, rs) {
  const quads = [];
  for (const [rankIndex, cards] of byRank.entries()) {
    if (cards.length !== 4) continue;
    for (const kicker of sortedHand) {
      if (kicker.rankIndex === rankIndex) continue;
      const classified = classifyHand([...cards, kicker], rs);
      if (classified) quads.push(classified);
    }
  }
  return quads;
}

function curateMovesForDisplay(byType, isFirstTurn, rs) {
  const curated = {};

  curated[HAND_TYPES.SINGLE] = byType[HAND_TYPES.SINGLE];
  curated[HAND_TYPES.PAIR] = byType[HAND_TYPES.PAIR];
  curated[HAND_TYPES.TRIPLE] = byType[HAND_TYPES.TRIPLE];
  curated[HAND_TYPES.STRAIGHT_FLUSH] = byType[HAND_TYPES.STRAIGHT_FLUSH];

  // Straights
  const straightGroups = new Map();
  for (const m of byType[HAND_TYPES.STRAIGHT]) {
    const arr = straightGroups.get(m.straightLabel) || [];
    arr.push(m);
    straightGroups.set(m.straightLabel, arr);
  }
  curated[HAND_TYPES.STRAIGHT] = [];
  for (const group of straightGroups.values()) {
    const picked = new Map();
    picked.set(handSignature(group[0].cards), group[0]);
    picked.set(handSignature(group[group.length - 1].cards), group[group.length - 1]);
    if (isFirstTurn) {
      const withStarter = group.find((g) => containsStartingCard(g.cards, rs));
      if (withStarter) picked.set(handSignature(withStarter.cards), withStarter);
    }
    curated[HAND_TYPES.STRAIGHT].push(...picked.values());
  }

  // Flushes
  const flushGroups = new Map();
  for (const m of byType[HAND_TYPES.FLUSH]) {
    const arr = flushGroups.get(m.suitId) || [];
    arr.push(m);
    flushGroups.set(m.suitId, arr);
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

  // Full Houses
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

  // Four of a Kind
  const quadGroups = new Map();
  for (const m of byType[HAND_TYPES.FOUR_OF_A_KIND]) {
    const arr = quadGroups.get(m.quadRankIndex) || [];
    arr.push(m);
    quadGroups.set(m.quadRankIndex, arr);
  }
  curated[HAND_TYPES.FOUR_OF_A_KIND] = [];
  for (const group of quadGroups.values()) {
    const sortedByKicker = [...group].sort(
      (a, b) => getCardValue(a.kickerCard, rs) - getCardValue(b.kickerCard, rs)
    );
    curated[HAND_TYPES.FOUR_OF_A_KIND].push(sortedByKicker[0]);
  }

  return curated;
}

/**
 * Generate all legal plays for `hand` against `tableHand` under `ruleset`.
 */
export function generateLegalMoves(
  hand,
  tableHand = null,
  isFirstTurn = false,
  ruleset = RULESETS.hongkong
) {
  const rs = getRuleset(ruleset);
  const sortedHand = sortCardsByRank(hand, rs);
  const byRank = new Map();
  for (const card of sortedHand) {
    const arr = byRank.get(card.rankIndex) || [];
    arr.push(card);
    byRank.set(card.rankIndex, arr);
  }

  const byType = {
    [HAND_TYPES.SINGLE]: [],
    [HAND_TYPES.PAIR]: [],
    [HAND_TYPES.TRIPLE]: [],
    [HAND_TYPES.STRAIGHT]: [],
    [HAND_TYPES.FLUSH]: [],
    [HAND_TYPES.FULL_HOUSE]: [],
    [HAND_TYPES.FOUR_OF_A_KIND]: [],
    [HAND_TYPES.STRAIGHT_FLUSH]: [],
  };

  const allowedCount = tableHand ? tableHand.count : null;
  const cmp = (a, b) => compareHands(a, b, rs);

  if (!allowedCount || allowedCount === 1) {
    byType[HAND_TYPES.SINGLE] = generateSingles(sortedHand, rs)
      .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
      .sort(cmp);
  }

  if (!allowedCount || allowedCount === 2) {
    byType[HAND_TYPES.PAIR] = generatePairs(byRank, rs)
      .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
      .sort(cmp);
  }

  if (rs.allowTriples && (!allowedCount || allowedCount === 3)) {
    byType[HAND_TYPES.TRIPLE] = generateTriples(byRank, rs)
      .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
      .sort(cmp);
  }

  if (sortedHand.length >= 5) {
    const needFullFive = !allowedCount || allowedCount === 5;
    const needBombsOnly = !needFullFive && rs.allowBombs;

    if (needFullFive) {
      const { straights, straightFlushes } = generateStraightsAndStraightFlushes(byRank, rs);
      byType[HAND_TYPES.STRAIGHT] = straights
        .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
        .sort(cmp);
      byType[HAND_TYPES.FLUSH] = generateFlushes(sortedHand, rs)
        .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
        .sort(cmp);
      byType[HAND_TYPES.FULL_HOUSE] = generateFullHouses(byRank, rs)
        .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
        .sort(cmp);
      byType[HAND_TYPES.FOUR_OF_A_KIND] = generateFourOfAKinds(sortedHand, byRank, rs)
        .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
        .sort(cmp);
      byType[HAND_TYPES.STRAIGHT_FLUSH] = straightFlushes
        .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
        .sort(cmp);
    } else if (needBombsOnly) {
      const { straightFlushes } = generateStraightsAndStraightFlushes(byRank, rs);
      byType[HAND_TYPES.FOUR_OF_A_KIND] = generateFourOfAKinds(sortedHand, byRank, rs)
        .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
        .sort(cmp);
      byType[HAND_TYPES.STRAIGHT_FLUSH] = straightFlushes
        .filter((h) => canBeat(h, tableHand, isFirstTurn, rs).ok)
        .sort(cmp);
    }
  }

  const all = [
    ...byType[HAND_TYPES.SINGLE],
    ...byType[HAND_TYPES.PAIR],
    ...byType[HAND_TYPES.TRIPLE],
    ...byType[HAND_TYPES.STRAIGHT],
    ...byType[HAND_TYPES.FLUSH],
    ...byType[HAND_TYPES.FULL_HOUSE],
    ...byType[HAND_TYPES.FOUR_OF_A_KIND],
    ...byType[HAND_TYPES.STRAIGHT_FLUSH],
  ];

  const handHasPairs = [...byRank.values()].some((arr) => arr.length >= 2);
  const handHasTriples = rs.allowTriples && [...byRank.values()].some((arr) => arr.length >= 3);
  const handHasFiveCard =
    sortedHand.length >= 5 &&
    (generateStraightsAndStraightFlushes(byRank, rs).straights.length > 0 ||
      generateStraightsAndStraightFlushes(byRank, rs).straightFlushes.length > 0 ||
      generateFlushes(sortedHand, rs).length > 0 ||
      generateFullHouses(byRank, rs).length > 0 ||
      generateFourOfAKinds(sortedHand, byRank, rs).length > 0);

  return {
    all,
    byType,
    curatedByType: curateMovesForDisplay(byType, isFirstTurn, rs),
    canPass: tableHand !== null,
    totalCount: all.length,
    handCapabilities: {
      hasPairs: handHasPairs,
      hasTriples: handHasTriples,
      hasFiveCard: handHasFiveCard,
    },
  };
}

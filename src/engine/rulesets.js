/**
 * Configurable Big Two (鋤大弟 / 大老二) Ruleset Presets.
 *
 * Each ruleset controls:
 * - suitOrder: ascending suit precedence (lowest -> highest)
 * - startingCardId: card that must be played on Turn 1 ('3D' or '3C')
 * - allowTriples: whether 3-of-a-kind can be played standalone
 * - allowBombs: whether Four-of-a-Kind+1 and Straight Flush can beat Singles/Pairs/Triples
 * - straightOrder:
 *     'natural'    -> A-2-3-4-5 < 2-3-4-5-6 < 3-4-5-6-7 .. < 10-J-Q-K-A
 *     'two-high'   -> 3-4-5-6-7 .. < 10-J-Q-K-A < A-2-3-4-5 < 2-3-4-5-6 (traditional HK street)
 *     'tw-classic' -> A-2-3-4-5 < 3-4-5-6-7 .. < 10-J-Q-K-A < 2-3-4-5-6 (Taiwanese 大老二)
 * - flushCompare: 'suit-first' (Hong Kong) | 'rank-first' (Taiwan / International)
 */

export const DEFAULT_RULESET_ID = 'hongkong';

export const RULESETS = Object.freeze({
  hongkong: Object.freeze({
    id: 'hongkong',
    suitOrder: Object.freeze(['D', 'C', 'H', 'S']),
    startingCardId: '3D',
    startingCardSymbol: '3♦',
    allowTriples: false,
    allowBombs: false,
    straightOrder: 'natural',
    flushCompare: 'suit-first',
  }),
  'hongkong-2high': Object.freeze({
    id: 'hongkong-2high',
    suitOrder: Object.freeze(['D', 'C', 'H', 'S']),
    startingCardId: '3D',
    startingCardSymbol: '3♦',
    allowTriples: false,
    allowBombs: false,
    straightOrder: 'two-high',
    flushCompare: 'suit-first',
  }),
  taiwan: Object.freeze({
    id: 'taiwan',
    suitOrder: Object.freeze(['C', 'D', 'H', 'S']),
    startingCardId: '3C',
    startingCardSymbol: '3♣',
    allowTriples: false,
    allowBombs: true,
    straightOrder: 'tw-classic',
    flushCompare: 'rank-first',
  }),
  international: Object.freeze({
    id: 'international',
    suitOrder: Object.freeze(['D', 'C', 'H', 'S']),
    startingCardId: '3D',
    startingCardSymbol: '3♦',
    allowTriples: true,
    allowBombs: true,
    straightOrder: 'natural',
    flushCompare: 'rank-first',
  }),
});

export const RULESET_LIST = Object.freeze([
  RULESETS.hongkong,
  RULESETS['hongkong-2high'],
  RULESETS.taiwan,
  RULESETS.international,
]);

/**
 * Resolve either a ruleset ID string or a ruleset object to a valid ruleset definition.
 */
export function getRuleset(rulesetOrId) {
  if (rulesetOrId && typeof rulesetOrId === 'object' && RULESETS[rulesetOrId.id]) {
    return RULESETS[rulesetOrId.id];
  }
  if (typeof rulesetOrId === 'string' && RULESETS[rulesetOrId]) {
    return RULESETS[rulesetOrId];
  }
  return RULESETS[DEFAULT_RULESET_ID];
}

/**
 * Return 0..3 suit precedence index under the given ruleset.
 */
export function getSuitRank(suitId, ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);
  return rs.suitOrder.indexOf(suitId);
}

/**
 * Return unique single-card strength (0..51) under the given ruleset.
 */
export function getCardValue(card, ruleset = RULESETS.hongkong) {
  return card.rankIndex * 4 + getSuitRank(card.suit, ruleset);
}

/**
 * Base 10 legal Big Two straight sequences (no J-Q-K-A-2, Q-K-A-2-3, K-A-2-3-4 wrap-arounds).
 */
const BASE_STRAIGHTS = Object.freeze([
  Object.freeze({ key: 'A-5', label: 'A-2-3-4-5', rankIndices: [11, 12, 0, 1, 2], naturalTop: 2 }),
  Object.freeze({ key: '2-6', label: '2-3-4-5-6', rankIndices: [12, 0, 1, 2, 3], naturalTop: 3 }),
  Object.freeze({ key: '3-7', label: '3-4-5-6-7', rankIndices: [0, 1, 2, 3, 4], naturalTop: 4 }),
  Object.freeze({ key: '4-8', label: '4-5-6-7-8', rankIndices: [1, 2, 3, 4, 5], naturalTop: 5 }),
  Object.freeze({ key: '5-9', label: '5-6-7-8-9', rankIndices: [2, 3, 4, 5, 6], naturalTop: 6 }),
  Object.freeze({ key: '6-10', label: '6-7-8-9-10', rankIndices: [3, 4, 5, 6, 7], naturalTop: 7 }),
  Object.freeze({ key: '7-J', label: '7-8-9-10-J', rankIndices: [4, 5, 6, 7, 8], naturalTop: 8 }),
  Object.freeze({ key: '8-Q', label: '8-9-10-J-Q', rankIndices: [5, 6, 7, 8, 9], naturalTop: 9 }),
  Object.freeze({ key: '9-K', label: '9-10-J-Q-K', rankIndices: [6, 7, 8, 9, 10], naturalTop: 10 }),
  Object.freeze({ key: '10-A', label: '10-J-Q-K-A', rankIndices: [7, 8, 9, 10, 11], naturalTop: 11 }),
]);

function buildStraightTable(orderKeys, twoIsTiebreakKeys = new Set()) {
  const byKey = new Map(BASE_STRAIGHTS.map((s) => [s.key, s]));
  const patterns = orderKeys.map((key, idx) => {
    const base = byKey.get(key);
    return Object.freeze({
      straightRank: idx,
      label: base.label,
      rankIndices: base.rankIndices,
      topRankIndex: twoIsTiebreakKeys.has(key) ? 12 : base.naturalTop,
      signature: [...base.rankIndices].sort((a, b) => a - b).join(','),
    });
  });
  const bySignature = new Map(patterns.map((p) => [p.signature, p]));
  return Object.freeze({ patterns: Object.freeze(patterns), bySignature });
}

const STRAIGHT_TABLES = Object.freeze({
  natural: buildStraightTable(['A-5', '2-6', '3-7', '4-8', '5-9', '6-10', '7-J', '8-Q', '9-K', '10-A']),
  'two-high': buildStraightTable(
    ['3-7', '4-8', '5-9', '6-10', '7-J', '8-Q', '9-K', '10-A', 'A-5', '2-6'],
    new Set(['A-5', '2-6'])
  ),
  'tw-classic': buildStraightTable(
    ['A-5', '3-7', '4-8', '5-9', '6-10', '7-J', '8-Q', '9-K', '10-A', '2-6'],
    new Set(['2-6'])
  ),
});

export function getStraightTable(ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);
  return STRAIGHT_TABLES[rs.straightOrder] || STRAIGHT_TABLES.natural;
}

/**
 * Return true if `hand` acts as a cross-size Bomb under `ruleset`.
 */
export function isBombHand(hand, ruleset = RULESETS.hongkong) {
  if (!hand) return false;
  const rs = getRuleset(ruleset);
  return Boolean(
    rs.allowBombs && (hand.type === 'FOUR_OF_A_KIND' || hand.type === 'STRAIGHT_FLUSH')
  );
}

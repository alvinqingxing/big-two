/**
 * Card definitions, ruleset-aware ordering, deck creation, and sorting.
 *
 * Ranks: 3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2
 * Suits: configurable per ruleset (HK/Intl: ♦ < ♣ < ♥ < ♠; Taiwan: ♣ < ♦ < ♥ < ♠)
 */

import { RULESETS, getRuleset, getSuitRank, getCardValue } from './rulesets.js';

export const RANKS = Object.freeze([
  '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2',
]);

export const SUITS = Object.freeze([
  Object.freeze({ id: 'D', index: 0, symbol: '♦', color: 'red', fourColor: 'blue' }),
  Object.freeze({ id: 'C', index: 1, symbol: '♣', color: 'black', fourColor: 'green' }),
  Object.freeze({ id: 'H', index: 2, symbol: '♥', color: 'red', fourColor: 'red' }),
  Object.freeze({ id: 'S', index: 3, symbol: '♠', color: 'black', fourColor: 'black' }),
]);

export const RANK_INDEX = Object.freeze(
  Object.fromEntries(RANKS.map((r, i) => [r, i]))
);

export const SUIT_BY_ID = Object.freeze(
  Object.fromEntries(SUITS.map((s) => [s.id, s]))
);

export const THREE_OF_DIAMONDS_ID = '3D';
export const THREE_OF_CLUBS_ID = '3C';

/**
 * Create a single immutable card object.
 * Note: `suitIndex` and `value` reflect default HK order; use `getSuitRank` / `getCardValue`
 * from `rulesets.js` for ruleset-specific comparisons.
 */
export function makeCard(rank, suitId) {
  const rankIndex = RANK_INDEX[rank];
  const suitObj = SUIT_BY_ID[suitId];
  if (rankIndex === undefined || !suitObj) {
    throw new Error(`Invalid card: ${rank}${suitId}`);
  }
  return Object.freeze({
    id: `${rank}${suitObj.id}`,
    rank,
    rankIndex,
    suit: suitObj.id,
    suitIndex: suitObj.index,
    symbol: suitObj.symbol,
    color: suitObj.color,
    fourColor: suitObj.fourColor,
    value: rankIndex * 4 + suitObj.index,
  });
}

/**
 * Parse a shorthand card string like "3D", "10S", "2H", "AC".
 */
export function parseCard(code) {
  const trimmed = code.trim().toUpperCase();
  const suitId = trimmed.slice(-1);
  const rank = trimmed.slice(0, -1);
  return makeCard(rank, suitId);
}

/**
 * Create a fresh standard 52-card deck in ascending order for the given ruleset.
 */
export function createDeck(ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);
  const deck = [];
  for (const rank of RANKS) {
    for (const suitId of rs.suitOrder) {
      deck.push(makeCard(rank, suitId));
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffleDeck(deck, rng = Math.random) {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Sort cards ascending by Big Two rank, then ruleset suit order.
 */
export function sortCardsByRank(cards, ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);
  return [...cards].sort((a, b) => getCardValue(a, rs) - getCardValue(b, rs));
}

/**
 * Sort cards ascending by ruleset suit order, then Big Two rank.
 */
export function sortCardsBySuit(cards, ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);
  return [...cards].sort((a, b) => {
    const sa = getSuitRank(a.suit, rs);
    const sb = getSuitRank(b.suit, rs);
    return sa !== sb ? sa - sb : a.rankIndex - b.rankIndex;
  });
}

/**
 * Deal 4 hands of 13 cards each, sorted ascending by rank under the given ruleset.
 */
export function dealHands(rng = Math.random, ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);
  const deck = shuffleDeck(createDeck(rs), rng);
  return [
    sortCardsByRank(deck.slice(0, 13), rs),
    sortCardsByRank(deck.slice(13, 26), rs),
    sortCardsByRank(deck.slice(26, 39), rs),
    sortCardsByRank(deck.slice(39, 52), rs),
  ];
}

/**
 * Format a single card for human display, e.g., "3♦" or "10♠".
 */
export function formatCard(card) {
  return `${card.rank}${card.symbol}`;
}

/**
 * Format a list of cards compactly, e.g., "3♦ 4♣ 5♥ 6♠ 7♦".
 */
export function formatCards(cards) {
  return cards.map(formatCard).join(' ');
}

/**
 * Check whether an array of cards contains 3♦.
 */
export function containsThreeOfDiamonds(cards) {
  return cards.some((c) => c.id === THREE_OF_DIAMONDS_ID);
}

/**
 * Check whether an array of cards contains the active ruleset's starting card (3♦ or 3♣).
 */
export function containsStartingCard(cards, ruleset = RULESETS.hongkong) {
  const rs = getRuleset(ruleset);
  return cards.some((c) => c.id === rs.startingCardId);
}

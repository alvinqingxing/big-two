/**
 * Card definitions, Hong Kong Big Two ordering, deck creation, and sorting.
 *
 * Hong Kong Big Two order:
 * - Ranks: 3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2
 * - Suits: Diamonds (♦) < Clubs (♣) < Hearts (♥) < Spades (♠)
 */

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

/**
 * Create a single immutable card object.
 * @param {string} rank - One of RANKS ('3'..'2')
 * @param {string} suitId - One of 'D', 'C', 'H', 'S'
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
 * Create a fresh standard 52-card deck in ascending Big Two order.
 */
export function createDeck() {
  const deck = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      deck.push(makeCard(rank, suit.id));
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
 * Sort cards ascending by Big Two rank, then suit (3♦ .. 2♠).
 */
export function sortCardsByRank(cards) {
  return [...cards].sort((a, b) => a.value - b.value);
}

/**
 * Sort cards ascending by suit (♦, ♣, ♥, ♠), then Big Two rank.
 */
export function sortCardsBySuit(cards) {
  return [...cards].sort((a, b) =>
    a.suitIndex !== b.suitIndex
      ? a.suitIndex - b.suitIndex
      : a.rankIndex - b.rankIndex
  );
}

/**
 * Deal 4 hands of 13 cards each, sorted ascending by Big Two rank.
 */
export function dealHands(rng = Math.random) {
  const deck = shuffleDeck(createDeck(), rng);
  return [
    sortCardsByRank(deck.slice(0, 13)),
    sortCardsByRank(deck.slice(13, 26)),
    sortCardsByRank(deck.slice(26, 39)),
    sortCardsByRank(deck.slice(39, 52)),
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

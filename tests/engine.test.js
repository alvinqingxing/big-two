/**
 * Comprehensive unit tests and 50-game automated AI simulation suite for Hong Kong Big Two.
 */

import {
  createDeck,
  parseCard,
  containsThreeOfDiamonds,
} from '../src/engine/cards.js';
import {
  HAND_TYPES,
  classifyHand,
  compareHands,
  canBeat,
} from '../src/engine/hands.js';
import { generateLegalMoves } from '../src/engine/legalMoves.js';
import {
  createGameState,
  applyPlay,
  applyPass,
  calculateHongKongPenalty,
} from '../src/engine/gameState.js';
import { chooseBotMove } from '../src/ai/botPlayer.js';
import { buildCoachAdvice } from '../src/hints/coach.js';

function cards(...codes) {
  return codes.map(parseCard);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message || 'assertEqual failed'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runAllTests() {
  const results = [];

  function test(name, fn) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (err) {
      results.push({ name, passed: false, error: err.message });
    }
  }

  test('Deck has 52 unique cards ordered from 3♦ (0) to 2♠ (51)', () => {
    const deck = createDeck();
    assertEqual(deck.length, 52, 'deck length');
    assertEqual(deck[0].id, '3D', 'lowest card');
    assertEqual(deck[0].value, 0, '3♦ value');
    assertEqual(deck[51].id, '2S', 'highest card');
    assertEqual(deck[51].value, 51, '2♠ value');
    assert(parseCard('3C').value > parseCard('3D').value, '♣ > ♦');
    assert(parseCard('3H').value > parseCard('3C').value, '♥ > ♣');
    assert(parseCard('3S').value > parseCard('3H').value, '♠ > ♥');
    assert(parseCard('2D').value > parseCard('AS').value, '2♦ > A♠');
  });

  test('Classifies Singles, Pairs, and rejects Triples / 4-card / invalid combos', () => {
    assertEqual(classifyHand(cards('7H')).type, HAND_TYPES.SINGLE, 'Single');
    assertEqual(classifyHand(cards('9D', '9S')).type, HAND_TYPES.PAIR, 'Pair');
    assertEqual(classifyHand(cards('9D', '8S')), null, 'Mixed 2 cards invalid');
    assertEqual(classifyHand(cards('9D', '9C', '9H')), null, 'Triple invalid in HK rules');
    assertEqual(classifyHand(cards('9D', '9C', '9H', '9S')), null, '4 cards invalid');
    assertEqual(classifyHand(cards('3D', '5C', '7H', '9S', 'JD')), null, 'Non-combo 5 cards invalid');
  });

  test('Pair comparison respects rank first, then highest suit (♠ > ♥ > ♣ > ♦)', () => {
    const pairHighSuit = classifyHand(cards('KD', 'KS'));
    const pairLowerSuit = classifyHand(cards('KC', 'KH'));
    assert(compareHands(pairHighSuit, pairLowerSuit) > 0, 'K♠+K♦ beats K♥+K♣');
    const pairHigherRank = classifyHand(cards('AD', 'AC'));
    assert(compareHands(pairHigherRank, pairHighSuit) > 0, 'A♣+A♦ beats K♠+K♦');
  });

  test('Straight classification, wrap-around rejection, and default top-card ranking', () => {
    const sLow = classifyHand(cards('AD', '2C', '3H', '4S', '5D'));
    const sTwoSix = classifyHand(cards('2D', '3C', '4H', '5S', '6D'));
    const sThreeSeven = classifyHand(cards('3D', '4C', '5H', '6S', '7D'));
    const sHigh = classifyHand(cards('10D', 'JC', 'QH', 'KS', 'AD'));
    const sHighSpade = classifyHand(cards('10D', 'JC', 'QH', 'KH', 'AS'));

    assertEqual(sLow.type, HAND_TYPES.STRAIGHT, 'A-2-3-4-5 is Straight');
    assertEqual(sTwoSix.type, HAND_TYPES.STRAIGHT, '2-3-4-5-6 is Straight');
    assertEqual(sHigh.type, HAND_TYPES.STRAIGHT, '10-J-Q-K-A is Straight');

    assert(compareHands(sTwoSix, sLow) > 0, '2-3-4-5-6 > A-2-3-4-5');
    assert(compareHands(sThreeSeven, sTwoSix) > 0, '3-4-5-6-7 > 2-3-4-5-6');
    assert(compareHands(sHigh, sThreeSeven) > 0, '10-J-Q-K-A > 3-4-5-6-7');
    assert(compareHands(sHighSpade, sHigh) > 0, 'Same straight breaks tie by top card suit');

    // Invalid wrap-around straights
    assertEqual(classifyHand(cards('JD', 'QC', 'KH', 'AS', '2D')), null, 'J-Q-K-A-2 invalid');
    assertEqual(classifyHand(cards('QD', 'KC', 'AH', '2S', '3D')), null, 'Q-K-A-2-3 invalid');
    assertEqual(classifyHand(cards('KD', 'AC', '2H', '3S', '4D')), null, 'K-A-2-3-4 invalid');
  });

  test('Hong Kong Flush ranks by suit first (♦ < ♣ < ♥ < ♠), then Big Two card ranks', () => {
    const lowSpadeFlush = classifyHand(cards('3S', '4S', '5S', '7S', '9S'));
    const highHeartFlush = classifyHand(cards('2H', 'AH', 'KH', 'QH', '9H'));
    assertEqual(lowSpadeFlush.type, HAND_TYPES.FLUSH, 'Spade flush');
    assertEqual(highHeartFlush.type, HAND_TYPES.FLUSH, 'Heart flush');
    assert(compareHands(lowSpadeFlush, highHeartFlush) > 0, 'Spade flush beats Heart flush in HK rules');

    const higherHeartFlush = classifyHand(cards('2H', 'AH', 'KH', 'QH', '10H'));
    assert(compareHands(higherHeartFlush, highHeartFlush) > 0, 'Same suit flush compares card ranks');
  });

  test('Full House, Four-of-a-Kind+1, Straight Flush, and 5-card tier hierarchy', () => {
    const straight = classifyHand(cards('10D', 'JC', 'QH', 'KS', 'AS'));
    const flush = classifyHand(cards('3D', '5D', '7D', '9D', 'JD'));
    const fhLow = classifyHand(cards('3D', '3C', '3H', '2S', '2H'));
    const fhHigh = classifyHand(cards('4D', '4C', '4H', '3S', '3D'));
    const quad = classifyHand(cards('5D', '5C', '5H', '5S', '3D'));
    const sf = classifyHand(cards('3D', '4D', '5D', '6D', '7D'));

    assertEqual(fhLow.type, HAND_TYPES.FULL_HOUSE, 'Full House');
    assertEqual(quad.type, HAND_TYPES.FOUR_OF_A_KIND, 'Four of a Kind');
    assertEqual(sf.type, HAND_TYPES.STRAIGHT_FLUSH, 'Straight Flush');

    assert(compareHands(flush, straight) > 0, 'Flush > Straight');
    assert(compareHands(fhLow, flush) > 0, 'Full House > Flush');
    assert(compareHands(fhHigh, fhLow) > 0, '4s Full House > 3s Full House regardless of pair');
    assert(compareHands(quad, fhHigh) > 0, 'Four of a Kind > Full House');
    assert(compareHands(sf, quad) > 0, 'Straight Flush > Four of a Kind');

    // Count mismatch check (no cross-size bombs in HK Big Two)
    const single2S = classifyHand(cards('2S'));
    assertEqual(canBeat(sf, single2S, false).ok, false, '5-card hand cannot beat Single in HK rules');
    assertEqual(canBeat(sf, single2S, false).reason, 'COUNT_MISMATCH', 'Reason is COUNT_MISMATCH');
  });

  test('Opening turn requires 3♦, cannot pass on free lead, 3 passes reset control', () => {
    const state = createGameState({ rng: mulberry32(42) });
    const starter = state.currentPlayer;
    assert(containsThreeOfDiamonds(state.players[starter].hand), 'Starting player holds 3♦');

    // Cannot pass on opening free lead
    assertEqual(applyPass(state, starter).ok, false, 'Cannot pass on free lead');

    // Playing a card that isn't 3♦ on turn 1 fails
    const non3D = state.players[starter].hand.find((c) => c.id !== '3D');
    const badPlay = applyPlay(state, starter, [non3D]);
    assertEqual(badPlay.ok, false, 'Must include 3♦ on turn 1');
    assertEqual(badPlay.reason, 'MUST_INCLUDE_3D', 'Reason is MUST_INCLUDE_3D');

    // Play 3♦ legally
    const threeD = state.players[starter].hand.find((c) => c.id === '3D');
    const okPlay = applyPlay(state, starter, [threeD]);
    assert(okPlay.ok, '3♦ opening single is valid');
    let s = okPlay.state;

    // Next 3 players pass -> control returns to starter with empty table
    for (let i = 0; i < 3; i++) {
      const pRes = applyPass(s, s.currentPlayer);
      assert(pRes.ok, `Pass #${i + 1} succeeds`);
      s = pRes.state;
      if (i === 2) assert(pRes.trickCleared, '3rd pass clears trick');
    }
    assertEqual(s.currentPlayer, starter, 'Control returned to trick owner');
    assertEqual(s.tableHand, null, 'Table cleared for free lead');
  });

  test('Hong Kong scoring multipliers (x1, x2, x3, x4)', () => {
    assertEqual(calculateHongKongPenalty(0).points, 0, '0 cards');
    assertEqual(calculateHongKongPenalty(7).points, 7, '7 cards x1');
    assertEqual(calculateHongKongPenalty(8).points, 16, '8 cards x2');
    assertEqual(calculateHongKongPenalty(9).points, 18, '9 cards x2');
    assertEqual(calculateHongKongPenalty(10).points, 30, '10 cards x3');
    assertEqual(calculateHongKongPenalty(12).points, 36, '12 cards x3');
    assertEqual(calculateHongKongPenalty(13).points, 52, '13 cards x4');
  });

  test('Legal move generator & Coach Hint Engine produce valid bilingual advice', () => {
    const sampleHand = cards(
      '3D', '4C', '5H', '6S', '7D',
      '8C', '8H', 'JD', 'JS', 'QD', 'KD', 'AD', '2S'
    );
    const otherHands = createDeck()
      .filter((c) => !sampleHand.some((h) => h.id === c.id));
    const state = createGameState({
      hands: [
        sampleHand,
        otherHands.slice(0, 13),
        otherHands.slice(13, 26),
        otherHands.slice(26, 39),
      ],
    });

    // Turn 1: every legal move must include 3♦
    const legal1 = generateLegalMoves(state.players[0].hand, null, true);
    assert(legal1.totalCount >= 2, 'Multiple 3♦ openers (Single + Straight + Flush)');
    assert(legal1.all.every((m) => containsThreeOfDiamonds(m.cards)), 'All turn-1 moves include 3♦');
    assert(legal1.byType[HAND_TYPES.STRAIGHT].length >= 1, 'Detects 3♦ Straight');
    assert(legal1.byType[HAND_TYPES.FLUSH].length >= 1, 'Detects ♦ Flush with 3♦');

    const adviceEn = buildCoachAdvice(state, 0, 'en');
    const adviceZh = buildCoachAdvice(state, 0, 'zh-HK');
    assertEqual(adviceEn.situation.mode, 'OPENING_3D', 'Opening mode detected');
    assertEqual(adviceEn.recommendation.action, 'PLAY', 'Recommends play on lead');
    assert(canBeat(adviceEn.recommendation.hand, null, true).ok, 'Recommended move is legal');
    assert(adviceEn.recommendation.reasons.length >= 1, 'English reasons populated');
    assert(adviceZh.recommendation.reasons.length >= 1, 'Traditional Chinese reasons populated');

    // Forced pass scenario: table has 2♠ and player has no 2♠
    const forcedState = {
      ...state,
      isFirstTurn: false,
      tableHand: classifyHand(cards('2S')),
      tableOwner: 1,
      players: state.players.map((p, i) =>
        i === 0 ? { ...p, hand: cards('4D', '6C', '9H', 'AS') } : p
      ),
    };
    const forcedAdvice = buildCoachAdvice(forcedState, 0, 'en');
    assertEqual(forcedAdvice.situation.mode, 'MUST_PASS', 'Forced pass detected');
    assertEqual(forcedAdvice.recommendation.action, 'PASS', 'Recommends PASS when blocked');
  });

  test('50-game full 4-bot simulation completes cleanly with zero illegal moves or deadlocks', () => {
    for (let g = 0; g < 50; g++) {
      const rng = mulberry32(1000 + g);
      let state = createGameState({ rng });
      let steps = 0;

      while (state.winner === null && steps < 400) {
        const pid = state.currentPlayer;
        const move = chooseBotMove(state, pid, { difficulty: 'standard', rng });
        const res =
          move.type === 'PLAY'
            ? applyPlay(state, pid, move.cards)
            : applyPass(state, pid);
        assert(res.ok, `Game ${g} step ${steps} player ${pid} made illegal move: ${res.reason}`);
        state = res.state;
        steps++;
      }

      assert(state.winner !== null, `Game ${g} finished within 400 turns`);
      assertEqual(state.players[state.winner].hand.length, 0, `Game ${g} winner has 0 cards`);
      const scoreSum = state.roundScores.reduce((acc, r) => acc + r.delta, 0);
      assertEqual(scoreSum, 0, `Game ${g} HK round scores are zero-sum`);
    }
  });

  return results;
}

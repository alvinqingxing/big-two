/**
 * Comprehensive unit tests and multi-ruleset AI simulation suite for Big Two (鋤大弟 / 大老二).
 */

import {
  createDeck,
  parseCard,
  containsThreeOfDiamonds,
  containsStartingCard,
} from '../src/engine/cards.js';
import {
  RULESETS,
  RULESET_LIST,
  getCardValue,
} from '../src/engine/rulesets.js';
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
    throw new Error(
      `${message || 'assertEqual failed'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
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

  test('HK Classic deck order: 3♦ (0) to 2♠ (51) and ♦ < ♣ < ♥ < ♠', () => {
    const deck = createDeck(RULESETS.hongkong);
    assertEqual(deck.length, 52, 'deck length');
    assertEqual(deck[0].id, '3D', 'lowest card HK');
    assertEqual(deck[51].id, '2S', 'highest card HK');
    assert(getCardValue(parseCard('3C'), RULESETS.hongkong) > getCardValue(parseCard('3D'), RULESETS.hongkong), '♣ > ♦ in HK');
    assert(getCardValue(parseCard('3H'), RULESETS.hongkong) > getCardValue(parseCard('3C'), RULESETS.hongkong), '♥ > ♣');
    assert(getCardValue(parseCard('3S'), RULESETS.hongkong) > getCardValue(parseCard('3H'), RULESETS.hongkong), '♠ > ♥');
    assert(getCardValue(parseCard('2D'), RULESETS.hongkong) > getCardValue(parseCard('AS'), RULESETS.hongkong), '2♦ > A♠');
  });

  test('Classifies Singles, Pairs, and rejects Triples / 4-card / invalid combos in HK rules', () => {
    assertEqual(classifyHand(cards('7H'), RULESETS.hongkong).type, HAND_TYPES.SINGLE, 'Single');
    assertEqual(classifyHand(cards('9D', '9S'), RULESETS.hongkong).type, HAND_TYPES.PAIR, 'Pair');
    assertEqual(classifyHand(cards('9D', '8S'), RULESETS.hongkong), null, 'Mixed 2 cards invalid');
    assertEqual(classifyHand(cards('9D', '9C', '9H'), RULESETS.hongkong), null, 'Triple invalid in HK');
    assertEqual(classifyHand(cards('9D', '9C', '9H', '9S'), RULESETS.hongkong), null, '4 cards invalid');
    assertEqual(classifyHand(cards('3D', '5C', '7H', '9S', 'JD'), RULESETS.hongkong), null, 'Non-combo 5 cards invalid');
  });

  test('Pair comparison respects rank first, then highest suit (♠ > ♥ > ♣ > ♦)', () => {
    const pairHighSuit = classifyHand(cards('KD', 'KS'), RULESETS.hongkong);
    const pairLowerSuit = classifyHand(cards('KC', 'KH'), RULESETS.hongkong);
    assert(compareHands(pairHighSuit, pairLowerSuit, RULESETS.hongkong) > 0, 'K♠+K♦ beats K♥+K♣');
    const pairHigherRank = classifyHand(cards('AD', 'AC'), RULESETS.hongkong);
    assert(compareHands(pairHigherRank, pairHighSuit, RULESETS.hongkong) > 0, 'A♣+A♦ beats K♠+K♦');
  });

  test('Straight classification, wrap-around rejection, and HK Classic vs HK 2-High straight ranking', () => {
    const rsNat = RULESETS.hongkong;
    const sLow = classifyHand(cards('AD', '2C', '3H', '4S', '5D'), rsNat);
    const sTwoSix = classifyHand(cards('2D', '3C', '4H', '5S', '6D'), rsNat);
    const sThreeSeven = classifyHand(cards('3D', '4C', '5H', '6S', '7D'), rsNat);
    const sHigh = classifyHand(cards('10D', 'JC', 'QH', 'KS', 'AD'), rsNat);
    const sHighSpade = classifyHand(cards('10D', 'JC', 'QH', 'KH', 'AS'), rsNat);

    assert(compareHands(sTwoSix, sLow, rsNat) > 0, 'HK Classic: 2-3-4-5-6 > A-2-3-4-5');
    assert(compareHands(sThreeSeven, sTwoSix, rsNat) > 0, 'HK Classic: 3-4-5-6-7 > 2-3-4-5-6');
    assert(compareHands(sHigh, sThreeSeven, rsNat) > 0, 'HK Classic: 10-J-Q-K-A > 3-4-5-6-7');
    assert(compareHands(sHighSpade, sHigh, rsNat) > 0, 'Same straight breaks tie by top card suit');

    // HK 2-High Street rules: 2-3-4-5-6 > A-2-3-4-5 > 10-J-Q-K-A > 3-4-5-6-7
    const rs2High = RULESETS['hongkong-2high'];
    const h26 = classifyHand(cards('2D', '3C', '4H', '5S', '6D'), rs2High);
    const hA5 = classifyHand(cards('AD', '2C', '3H', '4S', '5D'), rs2High);
    const h10A = classifyHand(cards('10D', 'JC', 'QH', 'KS', 'AS'), rs2High);
    assert(compareHands(h26, hA5, rs2High) > 0, 'HK 2-High: 2-3-4-5-6 > A-2-3-4-5');
    assert(compareHands(hA5, h10A, rs2High) > 0, 'HK 2-High: A-2-3-4-5 > 10-J-Q-K-A');

    // Invalid wrap-around straights rejected in all rulesets
    assertEqual(classifyHand(cards('JD', 'QC', 'KH', 'AS', '2D'), rsNat), null, 'J-Q-K-A-2 invalid');
    assertEqual(classifyHand(cards('QD', 'KC', 'AH', '2S', '3D'), rs2High), null, 'Q-K-A-2-3 invalid');
    assertEqual(classifyHand(cards('KD', 'AC', '2H', '3S', '4D'), RULESETS.taiwan), null, 'K-A-2-3-4 invalid');
  });

  test('Flush comparison: HK suit-first vs Taiwan/International rank-first', () => {
    const lowSpadeFlushHK = classifyHand(cards('3S', '4S', '5S', '7S', '9S'), RULESETS.hongkong);
    const highHeartFlushHK = classifyHand(cards('2H', 'AH', 'KH', 'QH', '9H'), RULESETS.hongkong);
    assert(compareHands(lowSpadeFlushHK, highHeartFlushHK, RULESETS.hongkong) > 0, 'HK: Spade flush beats higher-rank Heart flush');

    const lowSpadeFlushTW = classifyHand(cards('3S', '4S', '5S', '7S', '9S'), RULESETS.taiwan);
    const highHeartFlushTW = classifyHand(cards('2H', 'AH', 'KH', 'QH', '9H'), RULESETS.taiwan);
    assert(compareHands(highHeartFlushTW, lowSpadeFlushTW, RULESETS.taiwan) > 0, 'Taiwan: 2-high Heart flush beats 9-high Spade flush');
  });

  test('Taiwanese ruleset: ♣ < ♦ < ♥ < ♠, 3♣ starts, Bombs beat Singles/Pairs, 2-3-4-5-6 top straight', () => {
    const rs = RULESETS.taiwan;
    assert(getCardValue(parseCard('3D'), rs) > getCardValue(parseCard('3C'), rs), 'Taiwan: ♦ > ♣');
    const deck = createDeck(rs);
    assertEqual(deck[0].id, '3C', 'Taiwan lowest card is 3♣');

    const state = createGameState({ rng: mulberry32(77), ruleset: 'taiwan' });
    assert(containsStartingCard(state.players[state.currentPlayer].hand, rs), 'Taiwan starter holds 3♣');

    // Must include 3♣ on turn 1
    const non3C = state.players[state.currentPlayer].hand.find((c) => c.id !== '3C');
    const bad = applyPlay(state, state.currentPlayer, [non3C]);
    assertEqual(bad.ok, false, 'Taiwan turn 1 without 3♣ rejected');
    assertEqual(bad.reason, 'MUST_INCLUDE_STARTER', 'Reason MUST_INCLUDE_STARTER');

    // Bombs beat 2♠ Single and Pair of 2s!
    const single2S = classifyHand(cards('2S'), rs);
    const pair2 = classifyHand(cards('2D', '2S'), rs);
    const quad = classifyHand(cards('5D', '5C', '5H', '5S', '3C'), rs);
    const sf = classifyHand(cards('3C', '4C', '5C', '6C', '7C'), rs);
    assert(canBeat(quad, single2S, false, rs).ok, 'Taiwan: Four-of-a-Kind Bomb beats 2♠');
    assert(canBeat(sf, pair2, false, rs).ok, 'Taiwan: Straight Flush Bomb beats Pair of 2s');
    assert(canBeat(sf, quad, false, rs).ok, 'Taiwan: Straight Flush beats Four-of-a-Kind');

    // Legal move generator surfaces Bombs against a 2♠ Single!
    const bombHand = cards('5D', '5C', '5H', '5S', '7D', '9H');
    const legal = generateLegalMoves(bombHand, single2S, false, rs);
    assert(legal.byType[HAND_TYPES.FOUR_OF_A_KIND].length >= 1, 'Generator includes Four-of-a-Kind Bomb vs 2♠');

    // Taiwan straight order: 2-3-4-5-6 > 10-J-Q-K-A > 3-4-5-6-7 > A-2-3-4-5
    const tw26 = classifyHand(cards('2C', '3D', '4H', '5S', '6C'), rs);
    const tw10A = classifyHand(cards('10C', 'JD', 'QH', 'KS', 'AC'), rs);
    const twA5 = classifyHand(cards('AC', '2D', '3H', '4S', '5C'), rs);
    const tw37 = classifyHand(cards('3C', '4D', '5H', '6S', '7C'), rs);
    assert(compareHands(tw26, tw10A, rs) > 0, 'Taiwan: 2-3-4-5-6 > 10-J-Q-K-A');
    assert(compareHands(tw37, twA5, rs) > 0, 'Taiwan: 3-4-5-6-7 > A-2-3-4-5');
  });

  test('International ruleset: standalone Triples enabled and Bombs beat Triples', () => {
    const rs = RULESETS.international;
    const t6 = classifyHand(cards('6D', '6C', '6H'), rs);
    const t9 = classifyHand(cards('9D', '9C', '9S'), rs);
    assertEqual(t6.type, HAND_TYPES.TRIPLE, 'Triple classified');
    assert(canBeat(t9, t6, false, rs).ok, 'Triple 9s beats Triple 6s');

    const quad = classifyHand(cards('4D', '4C', '4H', '4S', '3D'), rs);
    assert(canBeat(quad, t9, false, rs).ok, 'Bomb beats Triple in International rules');

    const hand = cards('7D', '7C', '7S', '9H', 'KD');
    const legal = generateLegalMoves(hand, t6, false, rs);
    assertEqual(legal.byType[HAND_TYPES.TRIPLE].length, 1, 'Generator finds beating Triple');
  });

  test('Opening turn requires starter card, cannot pass on free lead, 3 passes reset control', () => {
    const state = createGameState({ rng: mulberry32(42), ruleset: 'hongkong' });
    const starter = state.currentPlayer;
    assert(containsThreeOfDiamonds(state.players[starter].hand), 'Starting player holds 3♦');
    assertEqual(applyPass(state, starter).ok, false, 'Cannot pass on free lead');

    const threeD = state.players[starter].hand.find((c) => c.id === '3D');
    const okPlay = applyPlay(state, starter, [threeD]);
    assert(okPlay.ok, '3♦ opening single is valid');
    let s = okPlay.state;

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
    assertEqual(calculateHongKongPenalty(10).points, 30, '10 cards x3');
    assertEqual(calculateHongKongPenalty(13).points, 52, '13 cards x4');
  });

  test('Coach Hint Engine adapts to every ruleset in both English and Traditional Chinese', () => {
    // 1. HK opening
    const sampleHand = cards(
      '3D', '4C', '5H', '6S', '7D',
      '8C', '8H', 'JD', 'JS', 'QD', 'KD', 'AD', '2S'
    );
    const otherHands = createDeck(RULESETS.hongkong).filter(
      (c) => !sampleHand.some((h) => h.id === c.id)
    );
    const stateHK = createGameState({
      ruleset: 'hongkong',
      hands: [sampleHand, otherHands.slice(0, 13), otherHands.slice(13, 26), otherHands.slice(26, 39)],
    });
    const adviceEn = buildCoachAdvice(stateHK, 0, 'en');
    const adviceZh = buildCoachAdvice(stateHK, 0, 'zh-HK');
    assertEqual(adviceEn.situation.mode, 'OPENING_STARTER', 'HK opening detected');
    assert(canBeat(adviceEn.recommendation.hand, null, true, RULESETS.hongkong).ok, 'HK rec is legal');
    assert(adviceEn.recommendation.reasons.length >= 1, 'EN reasons present');
    assert(adviceZh.recommendation.reasons.length >= 1, 'ZH-HK reasons present');

    // 2. Taiwan Bomb advice vs 2♠
    const twHand = cards('5D', '5C', '5H', '5S', '7D', '9H');
    const twState = {
      ...createGameState({ ruleset: 'taiwan', rng: mulberry32(99) }),
      currentPlayer: 0,
      isFirstTurn: false,
      tableHand: classifyHand(cards('2S'), RULESETS.taiwan),
      tableOwner: 1,
    };
    twState.players[0] = { ...twState.players[0], hand: twHand };
    const twAdvice = buildCoachAdvice(twState, 0, 'zh-HK');
    assert(twAdvice.legalOptions.totalCount >= 1, 'Taiwan Coach finds Bomb legal options vs 2♠');
    assertEqual(twAdvice.recommendation.action, 'PLAY', 'Taiwan Coach recommends Bombing 2♠');
  });

  test('80-game multi-ruleset simulation (20 games × 4 rulesets) completes with zero illegal moves', () => {
    for (const rs of RULESET_LIST) {
      for (let g = 0; g < 20; g++) {
        const rng = mulberry32(2000 + g * 31 + rs.id.length * 7);
        let state = createGameState({ rng, ruleset: rs.id });
        let steps = 0;

        while (state.winner === null && steps < 400) {
          const pid = state.currentPlayer;
          const move = chooseBotMove(state, pid, { difficulty: 'standard', rng });
          const res =
            move.type === 'PLAY'
              ? applyPlay(state, pid, move.cards)
              : applyPass(state, pid);
          assert(res.ok, `[${rs.id}] Game ${g} step ${steps} illegal move: ${res.reason}`);
          state = res.state;
          steps++;
        }

        assert(state.winner !== null, `[${rs.id}] Game ${g} finished`);
        assertEqual(state.players[state.winner].hand.length, 0, `[${rs.id}] Game ${g} winner 0 cards`);
        const scoreSum = state.roundScores.reduce((acc, r) => acc + r.delta, 0);
        assertEqual(scoreSum, 0, `[${rs.id}] Game ${g} zero-sum scores`);
      }
    }
  });

  return results;
}

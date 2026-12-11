/**
 * Interactive Round Coach & Hint Engine (ruleset-aware).
 * Explains current round rules, all legal options, unavailable types, and recommended play + why.
 */

import { formatCards, SUIT_BY_ID } from '../engine/cards.js';
import { getRuleset } from '../engine/rulesets.js';
import { HAND_TYPES, handSignature } from '../engine/hands.js';
import { generateLegalMoves } from '../engine/legalMoves.js';
import {
  analyzeHandStructure,
  inspectOpponents,
  evaluateMove,
  evaluatePass,
} from '../ai/evaluator.js';
import { t, handTypeName, playerName } from '../i18n/index.js';

const DISPLAY_TYPE_ORDER = [
  HAND_TYPES.SINGLE,
  HAND_TYPES.PAIR,
  HAND_TYPES.TRIPLE,
  HAND_TYPES.STRAIGHT,
  HAND_TYPES.FLUSH,
  HAND_TYPES.FULL_HOUSE,
  HAND_TYPES.FOUR_OF_A_KIND,
  HAND_TYPES.STRAIGHT_FLUSH,
];

function formatSuitOrderSymbols(rs) {
  return rs.suitOrder.map((id) => SUIT_BY_ID[id].symbol).join(' < ');
}

function buildSituation(state, legal, rs, lang) {
  const { tableHand, tableOwner, isFirstTurn } = state;
  const starter = rs.startingCardSymbol;
  const suitOrder = formatSuitOrderSymbols(rs);

  if (isFirstTurn) {
    return {
      mode: 'OPENING_STARTER',
      headline: t('coach.situations.OPENING_HEADLINE', { starter }, lang),
      description: t(
        rs.allowTriples ? 'coach.situations.OPENING_DESC_TRIPLES' : 'coach.situations.OPENING_DESC',
        { starter },
        lang
      ),
    };
  }

  if (!tableHand) {
    return {
      mode: 'FREE_LEAD',
      headline: t('coach.situations.FREE_LEAD_HEADLINE', {}, lang),
      description: t(
        rs.allowTriples ? 'coach.situations.FREE_LEAD_DESC_TRIPLES' : 'coach.situations.FREE_LEAD_DESC',
        {},
        lang
      ),
    };
  }

  const ownerName = playerName(tableOwner, lang);
  const tableCards = formatCards(tableHand.cards);
  const tableType = handTypeName(tableHand.type, lang);
  const bombSuffix = rs.allowBombs ? t('coach.situations.BOMB_SUFFIX', {}, lang) : '';

  if (legal.totalCount === 0) {
    return {
      mode: 'MUST_PASS',
      headline: t('coach.situations.MUST_PASS_HEADLINE', {}, lang),
      description: t(
        'coach.situations.MUST_PASS_DESC',
        { player: ownerName, hand: tableType, cards: tableCards },
        lang
      ),
    };
  }

  if (tableHand.count === 1) {
    return {
      mode: 'FOLLOW_SINGLE',
      headline: t('coach.situations.FOLLOW_SINGLE_HEADLINE', { cards: tableCards }, lang),
      description:
        t(
          'coach.situations.FOLLOW_SINGLE_DESC',
          { player: ownerName, cards: tableCards, suitOrder },
          lang
        ) + bombSuffix,
    };
  }

  if (tableHand.count === 2) {
    return {
      mode: 'FOLLOW_PAIR',
      headline: t('coach.situations.FOLLOW_PAIR_HEADLINE', { cards: tableCards }, lang),
      description:
        t('coach.situations.FOLLOW_PAIR_DESC', { player: ownerName, cards: tableCards }, lang) +
        bombSuffix,
    };
  }

  if (tableHand.count === 3) {
    return {
      mode: 'FOLLOW_TRIPLE',
      headline: t('coach.situations.FOLLOW_TRIPLE_HEADLINE', { cards: tableCards }, lang),
      description:
        t('coach.situations.FOLLOW_TRIPLE_DESC', { player: ownerName, cards: tableCards }, lang) +
        bombSuffix,
    };
  }

  return {
    mode: 'FOLLOW_FIVE',
    headline: t(
      'coach.situations.FOLLOW_FIVE_HEADLINE',
      { hand: tableType, cards: tableCards },
      lang
    ),
    description: t(
      'coach.situations.FOLLOW_FIVE_DESC',
      { player: ownerName, hand: tableType, cards: tableCards },
      lang
    ),
  };
}

function buildUnavailableNotes(state, legal, rs, lang) {
  const notes = [];
  const { tableHand, isFirstTurn } = state;

  if (isFirstTurn) {
    notes.push(t('coach.unavailable.mustIncludeStarter', { starter: rs.startingCardSymbol }, lang));
    return notes;
  }

  if (!tableHand) return notes;

  if (
    tableHand.count === 1 &&
    (legal.handCapabilities.hasPairs || legal.handCapabilities.hasTriples || legal.handCapabilities.hasFiveCard)
  ) {
    notes.push(
      t(rs.allowBombs ? 'coach.unavailable.mustMatchSingleBombs' : 'coach.unavailable.mustMatchSingle', {}, lang)
    );
  } else if (tableHand.count === 2) {
    notes.push(
      t(rs.allowBombs ? 'coach.unavailable.mustMatchPairBombs' : 'coach.unavailable.mustMatchPair', {}, lang)
    );
    if (legal.totalCount === 0 && legal.handCapabilities.hasPairs) {
      notes.push(
        t('coach.unavailable.needHigherPair', { cards: formatCards(tableHand.cards) }, lang)
      );
    }
  } else if (tableHand.count === 3) {
    notes.push(
      t(rs.allowBombs ? 'coach.unavailable.mustMatchTripleBombs' : 'coach.unavailable.mustMatchTriple', {}, lang)
    );
  } else if (tableHand.count === 5) {
    notes.push(t('coach.unavailable.mustMatchFive', {}, lang));
    if (legal.totalCount === 0 && legal.handCapabilities.hasFiveCard) {
      notes.push(
        t('coach.unavailable.needHigherFive', { hand: handTypeName(tableHand.type, lang) }, lang)
      );
    }
  }

  return notes;
}

function formatMoveReasons(evalResult, state, rs, lang) {
  const { move, tags, meta } = evalResult;
  const reasons = [];
  const cardsText = formatCards(move.cards);
  const typeText = handTypeName(move.type, lang);
  const starter = rs.startingCardSymbol;

  const pushUnique = (text) => {
    if (text && !reasons.includes(text)) reasons.push(text);
  };

  if (tags.includes('WINNING_PLAY')) {
    pushUnique(t('coach.reasons.WINNING_PLAY', {}, lang));
    return reasons;
  }

  if (tags.includes('SETS_UP_WIN')) {
    pushUnique(t('coach.reasons.SETS_UP_WIN', { card: meta.bossCard }, lang));
  }

  if (tags.includes('BOMB_CONTROL')) {
    pushUnique(t('coach.reasons.BOMB_CONTROL', { hand: typeText }, lang));
  }

  if (tags.includes('BLOCKS_LOW_OPPONENT')) {
    pushUnique(
      t(
        'coach.reasons.BLOCKS_LOW_OPPONENT',
        {
          player: playerName(meta.dangerPlayer, lang),
          n: meta.dangerCount,
          cards: cardsText,
        },
        lang
      )
    );
  }

  if (tags.includes('OPENER_FIVE_CARD')) {
    pushUnique(t('coach.reasons.OPENER_FIVE_CARD', { hand: typeText, starter }, lang));
  } else if (tags.includes('OPENER_TRIPLE')) {
    pushUnique(t('coach.reasons.OPENER_TRIPLE', { starter }, lang));
  } else if (tags.includes('OPENER_PAIR')) {
    pushUnique(t('coach.reasons.OPENER_PAIR', { starter }, lang));
  } else if (tags.includes('OPENER_SINGLE')) {
    pushUnique(t('coach.reasons.OPENER_SINGLE', { starter }, lang));
  } else if (tags.includes('SHEDS_FIVE_CARDS')) {
    pushUnique(t('coach.reasons.SHEDS_FIVE_CARDS', { hand: typeText }, lang));
  } else if (tags.includes('SHEDS_TRIPLE')) {
    pushUnique(t('coach.reasons.SHEDS_TRIPLE', {}, lang));
  } else if (tags.includes('CLEAN_FOLLOW_FIVE')) {
    pushUnique(t('coach.reasons.CLEAN_FOLLOW_FIVE', { hand: typeText }, lang));
  } else if (tags.includes('SHEDS_PAIR')) {
    pushUnique(t('coach.reasons.SHEDS_PAIR', {}, lang));
  } else if (tags.includes('LOW_SINGLETON')) {
    pushUnique(t('coach.reasons.LOW_SINGLETON', { cards: cardsText }, lang));
  } else if (tags.includes('LOWEST_BEATER')) {
    pushUnique(t('coach.reasons.LOWEST_BEATER', {}, lang));
  }

  if (tags.includes('TAKES_CONTROL_BOSS')) {
    pushUnique(t('coach.reasons.TAKES_CONTROL_BOSS', { card: meta.bossCard }, lang));
  }

  if (tags.includes('PRESERVES_COMBOS') && reasons.length < 3 && state.players[0].hand.length > 2) {
    pushUnique(t('coach.reasons.PRESERVES_COMBOS', {}, lang));
  }

  if (reasons.length === 0) {
    pushUnique(t('coach.reasons.LOWEST_BEATER', {}, lang));
  }

  return reasons.slice(0, 3);
}

function formatPassReasons(passEval, lang) {
  const reasons = [];
  if (passEval.tags.includes('SMART_PASS_SAVE_BOMB')) {
    reasons.push(t('coach.reasons.SMART_PASS_SAVE_BOMB', {}, lang));
  }
  if (passEval.tags.includes('SMART_PASS_SAVE_TWO')) {
    reasons.push(t('coach.reasons.SMART_PASS_SAVE_TWO', { card: passEval.meta.twoCard }, lang));
  }
  if (passEval.tags.includes('SMART_PASS_KEEP_COMBO')) {
    reasons.push(
      t(
        'coach.reasons.SMART_PASS_KEEP_COMBO',
        { combo: handTypeName(passEval.meta.brokenCombo, lang) },
        lang
      )
    );
  }
  if (reasons.length === 0) {
    reasons.push(t('coach.reasons.SMART_PASS_CONSERVE', {}, lang));
  }
  return reasons.slice(0, 2);
}

/**
 * Generate full round analysis, legal options, and strategic recommendation for `playerId`.
 */
export function buildCoachAdvice(state, playerId = 0, lang = 'en') {
  const rs = getRuleset(state.rulesetId);
  const player = state.players[playerId];
  const legal = generateLegalMoves(player.hand, state.tableHand, state.isFirstTurn, rs);
  const situation = buildSituation(state, legal, rs, lang);
  const unavailableNotes = buildUnavailableNotes(state, legal, rs, lang);

  const groups = [];
  for (const type of DISPLAY_TYPE_ORDER) {
    const fullList = legal.byType[type];
    if (!fullList || fullList.length === 0) continue;
    const curated = legal.curatedByType[type] || fullList;
    groups.push({
      type,
      label: handTypeName(type, lang),
      totalCount: fullList.length,
      shownMoves: curated,
      hiddenCount: Math.max(0, fullList.length - curated.length),
    });
  }

  if (legal.totalCount === 0) {
    return {
      situation,
      legalOptions: {
        totalCount: 0,
        canPass: legal.canPass,
        groups,
        unavailableNotes,
      },
      recommendation: {
        action: 'PASS',
        hand: null,
        title: t('coach.recommend.passTitle', {}, lang),
        reasons: [t('coach.reasons.FORCED_PASS', {}, lang)],
      },
      alternative: null,
    };
  }

  const baseStructure = analyzeHandStructure(player.hand, rs);
  const opponentInfo = inspectOpponents(state, playerId);
  const coachWeights = { comboPreference: 1.1, aggression: 1.0, blockerUrgency: 1.2 };

  const scoredMoves = legal.all.map((move) =>
    evaluateMove(move, state, playerId, baseStructure, opponentInfo, coachWeights)
  );
  scoredMoves.sort((a, b) => b.score - a.score);

  const bestMove = scoredMoves[0];
  const passEval = legal.canPass
    ? evaluatePass(state, playerId, bestMove, opponentInfo, coachWeights)
    : null;

  let recommendation;
  let alternative = null;

  if (passEval && passEval.score > bestMove.score) {
    recommendation = {
      action: 'PASS',
      hand: null,
      title: t('coach.recommend.passTitle', {}, lang),
      reasons: formatPassReasons(passEval, lang),
    };
    alternative = {
      action: 'PLAY',
      hand: bestMove.move,
      title: t(
        'coach.recommend.altPlayTitle',
        {
          hand: handTypeName(bestMove.move.type, lang),
          cards: formatCards(bestMove.move.cards),
        },
        lang
      ),
      reason: t('coach.reasons.ALT_AGGRESSIVE', {}, lang),
    };
  } else {
    recommendation = {
      action: 'PLAY',
      hand: bestMove.move,
      title: t(
        'coach.recommend.playTitle',
        {
          hand: handTypeName(bestMove.move.type, lang),
          cards: formatCards(bestMove.move.cards),
        },
        lang
      ),
      reasons: formatMoveReasons(bestMove, state, rs, lang),
    };

    if (bestMove.score < 5000) {
      const bestSig = handSignature(bestMove.move.cards);
      const distinctRunnerUp = scoredMoves.find(
        (m) =>
          handSignature(m.move.cards) !== bestSig &&
          (m.move.type !== bestMove.move.type ||
            m.move.keyCard.rankIndex !== bestMove.move.keyCard.rankIndex) &&
          bestMove.score - m.score <= 35
      );

      if (passEval && bestMove.score - passEval.score <= 22) {
        alternative = {
          action: 'PASS',
          hand: null,
          title: t('coach.recommend.altPassTitle', {}, lang),
          reason: t('coach.reasons.ALT_PASS', {}, lang),
        };
      } else if (distinctRunnerUp) {
        alternative = {
          action: 'PLAY',
          hand: distinctRunnerUp.move,
          title: t(
            'coach.recommend.altPlayTitle',
            {
              hand: handTypeName(distinctRunnerUp.move.type, lang),
              cards: formatCards(distinctRunnerUp.move.cards),
            },
            lang
          ),
          reason:
            distinctRunnerUp.move.count > bestMove.move.count
              ? t('coach.reasons.ALT_AGGRESSIVE', {}, lang)
              : t('coach.reasons.ALT_CONSERVATIVE', {}, lang),
        };
      }
    }
  }

  return {
    situation,
    legalOptions: {
      totalCount: legal.totalCount,
      canPass: legal.canPass,
      groups,
      unavailableNotes,
    },
    recommendation,
    alternative,
  };
}

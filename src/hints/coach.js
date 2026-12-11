/**
 * Interactive Round Coach & Hint Engine.
 * Explains:
 *  1) Current round constraints (why certain hands are legal or blocked)
 *  2) All legal options grouped cleanly by hand type
 *  3) Top strategic play recommendation + plain-language "Why?" reasons
 *  4) Optional runner-up alternative play
 */

import { formatCards } from '../engine/cards.js';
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
  HAND_TYPES.STRAIGHT,
  HAND_TYPES.FLUSH,
  HAND_TYPES.FULL_HOUSE,
  HAND_TYPES.FOUR_OF_A_KIND,
  HAND_TYPES.STRAIGHT_FLUSH,
];

function buildSituation(state, legal, lang) {
  const { tableHand, tableOwner, isFirstTurn } = state;

  if (isFirstTurn) {
    return {
      mode: 'OPENING_3D',
      headline: t('coach.situations.OPENING_3D_HEADLINE', {}, lang),
      description: t('coach.situations.OPENING_3D_DESC', {}, lang),
    };
  }

  if (!tableHand) {
    return {
      mode: 'FREE_LEAD',
      headline: t('coach.situations.FREE_LEAD_HEADLINE', {}, lang),
      description: t('coach.situations.FREE_LEAD_DESC', {}, lang),
    };
  }

  const ownerName = playerName(tableOwner, lang);
  const tableCards = formatCards(tableHand.cards);
  const tableType = handTypeName(tableHand.type, lang);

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
      description: t(
        'coach.situations.FOLLOW_SINGLE_DESC',
        { player: ownerName, cards: tableCards },
        lang
      ),
    };
  }

  if (tableHand.count === 2) {
    return {
      mode: 'FOLLOW_PAIR',
      headline: t('coach.situations.FOLLOW_PAIR_HEADLINE', { cards: tableCards }, lang),
      description: t(
        'coach.situations.FOLLOW_PAIR_DESC',
        { player: ownerName, cards: tableCards },
        lang
      ),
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

function buildUnavailableNotes(state, legal, lang) {
  const notes = [];
  const { tableHand, isFirstTurn } = state;

  if (isFirstTurn) {
    notes.push(t('coach.unavailable.mustInclude3D', {}, lang));
    return notes;
  }

  if (!tableHand) return notes;

  if (tableHand.count === 1 && (legal.handCapabilities.hasPairs || legal.handCapabilities.hasFiveCard)) {
    notes.push(t('coach.unavailable.mustMatchSingle', {}, lang));
  } else if (tableHand.count === 2) {
    notes.push(t('coach.unavailable.mustMatchPair', {}, lang));
    if (legal.totalCount === 0 && legal.handCapabilities.hasPairs) {
      notes.push(
        t('coach.unavailable.needHigherPair', { cards: formatCards(tableHand.cards) }, lang)
      );
    }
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

function formatMoveReasons(evalResult, state, lang) {
  const { move, tags, meta } = evalResult;
  const reasons = [];
  const cardsText = formatCards(move.cards);
  const typeText = handTypeName(move.type, lang);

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
    pushUnique(t('coach.reasons.OPENER_FIVE_CARD', { hand: typeText }, lang));
  } else if (tags.includes('OPENER_PAIR')) {
    pushUnique(t('coach.reasons.OPENER_PAIR', {}, lang));
  } else if (tags.includes('OPENER_SINGLE')) {
    pushUnique(t('coach.reasons.OPENER_SINGLE', {}, lang));
  } else if (tags.includes('SHEDS_FIVE_CARDS')) {
    pushUnique(t('coach.reasons.SHEDS_FIVE_CARDS', { hand: typeText }, lang));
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
  const player = state.players[playerId];
  const legal = generateLegalMoves(player.hand, state.tableHand, state.isFirstTurn);
  const situation = buildSituation(state, legal, lang);
  const unavailableNotes = buildUnavailableNotes(state, legal, lang);

  // Organize legal option groups for the UI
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

  // Case 1: No legal card plays -> forced Pass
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

  // Score all legal moves + Pass (if allowed)
  const baseStructure = analyzeHandStructure(player.hand);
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
      reasons: formatMoveReasons(bestMove, state, lang),
    };

    // Find a meaningful runner-up alternative (different type or pass)
    if (bestMove.score < 5000) {
      const bestSig = handSignature(bestMove.move.cards);
      const distinctRunnerUp = scoredMoves.find(
        (m) =>
          handSignature(m.move.cards) !== bestSig &&
          (m.move.type !== bestMove.move.type || m.move.keyCard.rankIndex !== bestMove.move.keyCard.rankIndex) &&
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

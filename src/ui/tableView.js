/**
 * Tabletop Renderer (ruleset-aware): opponent seats (desktop + mobile), center trick stage,
 * human fanned hand, live selection validation pill, and action buttons.
 */

import { sortCardsByRank, sortCardsBySuit, formatCards } from '../engine/cards.js';
import { getRuleset } from '../engine/rulesets.js';
import { classifyHand, canBeat } from '../engine/hands.js';
import { t, handTypeName, playerName } from '../i18n/index.js';
import { createCardElement } from './cardRenderer.js';

function renderOpponentSpeech(player, isActive, lang) {
  if (isActive && player.hand.length > 0) {
    return { text: t('players.thinking', {}, lang), isPass: false };
  }
  if (player.hand.length === 0) {
    return { text: `🏆 ${t('players.winner', {}, lang)}`, isPass: false };
  }
  if (!player.lastAction) {
    return { text: '', isPass: false };
  }
  if (player.lastAction.type === 'PASS') {
    return { text: t('players.passed', {}, lang), isPass: true };
  }
  const h = player.lastAction.hand;
  return {
    text: `${handTypeName(h.type, lang)} ${formatCards(h.cards)}`,
    isPass: false,
  };
}

function buildDesktopOpponentCard(player, isActive, lang) {
  const count = player.hand.length;
  const danger = count > 0 && count <= 2;
  const speech = renderOpponentSpeech(player, isActive, lang);
  const fanCount = Math.min(count, 8);
  const backs = Array.from({ length: fanCount }, () => '<span class="mini-card-back"></span>').join('');

  const card = document.createElement('div');
  card.className = `opponent-card${isActive ? ' is-active' : ''}${danger ? ' is-danger' : ''}`;
  card.innerHTML = `
    <div class="opponent-name">${playerName(player, lang)}</div>
    <div class="opponent-persona">${t(`players.personas.${player.persona}`, {}, lang)}</div>
    <div class="opponent-count-badge">${
      count === 1 ? t('players.oneCardLeft', {}, lang) : t('players.cardsLeft', { n: count }, lang)
    }</div>
    <div class="card-back-fan" aria-hidden="true">${backs}</div>
    <div class="opponent-speech${speech.isPass ? ' is-pass' : ''}">${speech.text}</div>
  `;
  return card;
}

function buildMobileOpponentTile(player, isActive, lang) {
  const count = player.hand.length;
  const danger = count > 0 && count <= 2;
  const speech = renderOpponentSpeech(player, isActive, lang);

  const tile = document.createElement('div');
  tile.className = `mobile-opponent-tile${isActive ? ' is-active' : ''}${danger ? ' is-danger' : ''}`;
  tile.innerHTML = `
    <div class="opponent-name">${playerName(player, lang)}</div>
    <div class="opponent-count-badge">${
      count === 1 ? t('players.oneCardLeft', {}, lang) : t('players.cardsLeft', { n: count }, lang)
    }</div>
    <div class="opponent-speech${speech.isPass ? ' is-pass' : ''}">${speech.text || '·'}</div>
  `;
  return tile;
}

/**
 * Render the entire tabletop area.
 */
export function renderTable({
  state,
  selectedCardIds,
  highlightedCardIds,
  sortBy,
  lang,
  matchNumber,
  trickClearedBanner,
  onToggleCard,
}) {
  const rs = getRuleset(state.rulesetId);

  // Header pills
  document.getElementById('match-pill').textContent = t('app.matchLabel', { n: matchNumber }, lang);
  document.getElementById('trick-pill').textContent = t('app.roundLabel', { n: state.trickNumber }, lang);

  // Desktop seats: West (3), North (2), East (1)
  const seatMap = [
    { elId: 'seat-east', playerIdx: 1 },
    { elId: 'seat-north', playerIdx: 2 },
    { elId: 'seat-west', playerIdx: 3 },
  ];
  for (const { elId, playerIdx } of seatMap) {
    const container = document.getElementById(elId);
    container.innerHTML = '';
    const player = state.players[playerIdx];
    const isActive = state.winner === null && state.currentPlayer === playerIdx;
    container.appendChild(buildDesktopOpponentCard(player, isActive, lang));
  }

  // Mobile compact opponents bar (West, North, East)
  const mobileBar = document.getElementById('mobile-opponents-bar');
  mobileBar.innerHTML = '';
  for (const idx of [3, 2, 1]) {
    const player = state.players[idx];
    const isActive = state.winner === null && state.currentPlayer === idx;
    mobileBar.appendChild(buildMobileOpponentTile(player, isActive, lang));
  }

  // Center table status banner
  const statusBanner = document.getElementById('table-status-banner');
  const playLabel = document.getElementById('table-play-label');
  const stage = document.getElementById('trick-cards-stage');
  stage.innerHTML = '';

  const leadPromptKey = rs.allowTriples ? 'controls.tableControlTriples' : 'controls.tableControl';
  const openingText = t('controls.openingLead', { starter: rs.startingCardSymbol }, lang);

  if (state.winner !== null) {
    const winText =
      state.winner === 0
        ? t('dialogs.youWon', {}, lang)
        : t('dialogs.botWon', { player: playerName(state.winner, lang) }, lang);
    statusBanner.textContent = winText;
  } else if (trickClearedBanner) {
    statusBanner.textContent = trickClearedBanner;
  } else if (state.currentPlayer === 0) {
    if (state.isFirstTurn) {
      statusBanner.textContent = openingText;
    } else if (!state.tableHand) {
      statusBanner.textContent = t(leadPromptKey, {}, lang);
    } else {
      statusBanner.textContent = t(
        'controls.beatToPlay',
        {
          player: playerName(state.tableOwner, lang),
          hand: handTypeName(state.tableHand.type, lang),
          cards: formatCards(state.tableHand.cards),
        },
        lang
      );
    }
  } else {
    statusBanner.textContent = t(
      'controls.waitTurn',
      { player: playerName(state.currentPlayer, lang) },
      lang
    );
  }

  if (state.tableHand) {
    playLabel.textContent = `${playerName(state.tableOwner, lang)} · ${handTypeName(state.tableHand.type, lang)} (${formatCards(state.tableHand.cards)})`;
    const group = document.createElement('div');
    group.className = 'table-cards-group';
    for (const card of state.tableHand.cards) {
      group.appendChild(
        createCardElement(card, { interactive: false, starterCardId: rs.startingCardId, lang })
      );
    }
    stage.appendChild(group);
  } else {
    playLabel.textContent = t('controls.emptyTable', {}, lang);
    const empty = document.createElement('div');
    empty.className = 'trick-empty-hint';
    empty.textContent = state.isFirstTurn ? openingText : t(leadPromptKey, {}, lang);
    stage.appendChild(empty);
  }

  // Human hand (South, player 0) sorted under active ruleset!
  const human = state.players[0];
  const sortedHand =
    sortBy === 'suit' ? sortCardsBySuit(human.hand, rs) : sortCardsByRank(human.hand, rs);
  const handContainer = document.getElementById('human-hand');
  handContainer.innerHTML = '';

  const rows =
    sortedHand.length > 7
      ? [
          sortedHand.slice(0, Math.ceil(sortedHand.length / 2)),
          sortedHand.slice(Math.ceil(sortedHand.length / 2)),
        ]
      : [sortedHand];

  for (const rowCards of rows) {
    if (rowCards.length === 0) continue;
    const rowEl = document.createElement('div');
    rowEl.className = 'hand-row';
    for (const card of rowCards) {
      const isSelected = selectedCardIds.has(card.id);
      const isHighlighted = highlightedCardIds.has(card.id);
      rowEl.appendChild(
        createCardElement(card, {
          interactive: true,
          selected: isSelected,
          highlighted: isHighlighted,
          starterCardId: rs.startingCardId,
          onToggle: onToggleCard,
          lang,
        })
      );
    }
    handContainer.appendChild(rowEl);
  }

  // Validate current selection
  const selectedCards = human.hand.filter((c) => selectedCardIds.has(c.id));
  const isHumanTurn = state.winner === null && state.currentPlayer === 0;
  const pill = document.getElementById('selection-pill');
  pill.className = 'selection-pill';

  let canPlaySelected = false;
  const selectPromptKey = rs.allowTriples ? 'controls.selectPromptTriples' : 'controls.selectPrompt';

  if (selectedCards.length === 0) {
    pill.textContent = isHumanTurn
      ? t(selectPromptKey, {}, lang)
      : t('controls.waitTurn', { player: playerName(state.currentPlayer, lang) }, lang);
  } else {
    const classified = classifyHand(selectedCards, rs);
    const check = canBeat(classified, state.tableHand, state.isFirstTurn, rs);
    if (check.ok) {
      canPlaySelected = isHumanTurn;
      pill.classList.add('is-valid');
      const key = check.isBombPlay
        ? 'validation.validBomb'
        : state.tableHand
        ? 'validation.validBeats'
        : 'validation.valid';
      pill.textContent = `✓ ${t(
        key,
        {
          hand: handTypeName(classified.type, lang),
          cards: formatCards(classified.cards),
        },
        lang
      )}`;
    } else {
      pill.classList.add('is-invalid');
      const reasonKey =
        check.reason === 'COUNT_MISMATCH' && rs.allowBombs
          ? 'validation.COUNT_MISMATCH_BOMBS'
          : `validation.${check.reason}`;
      pill.textContent = `✗ ${t(
        reasonKey,
        {
          n: check.requiredCount || '',
          starter: rs.startingCardSymbol,
          hand: classified ? handTypeName(classified.type, lang) : '',
        },
        lang
      )}`;
    }
  }

  // Update action buttons
  const playBtn = document.getElementById('btn-play');
  const passBtn = document.getElementById('btn-pass');
  const clearBtn = document.getElementById('btn-clear');
  const sortBtn = document.getElementById('btn-sort');

  playBtn.textContent = t('controls.play', {}, lang);
  passBtn.textContent = t('controls.pass', {}, lang);
  clearBtn.textContent = t('controls.clear', {}, lang);
  sortBtn.textContent =
    sortBy === 'suit' ? t('controls.sortSuit', {}, lang) : t('controls.sortRank', {}, lang);

  playBtn.disabled = !canPlaySelected;
  passBtn.disabled = !(isHumanTurn && state.tableHand !== null);
  clearBtn.disabled = selectedCards.length === 0;
}

/**
 * Lightweight card-glow update without rebuilding the whole hand DOM on hover.
 */
export function updateHandHighlights(highlightedCardIds) {
  const cards = document.querySelectorAll('#human-hand .playing-card');
  for (const el of cards) {
    el.classList.toggle('is-hint-glow', highlightedCardIds.has(el.dataset.cardId));
  }
}

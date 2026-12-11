/**
 * Accessible playing card DOM builders and inline mini card chips.
 */

import { THREE_OF_DIAMONDS_ID } from '../engine/cards.js';
import { t } from '../i18n/index.js';

/**
 * Create a full playing card element (interactive `<button>` in human hand, or static `<div>` on table).
 */
export function createCardElement(
  card,
  {
    interactive = false,
    selected = false,
    highlighted = false,
    starterCardId = THREE_OF_DIAMONDS_ID,
    onToggle = null,
    lang = 'en',
  } = {}
) {
  const el = document.createElement(interactive ? 'button' : 'div');
  el.className = 'playing-card';
  el.dataset.cardId = card.id;
  el.dataset.suit = card.suit;

  if (card.id === starterCardId) {
    el.classList.add('is-starter');
  }
  if (selected) {
    el.classList.add('is-selected');
  }
  if (highlighted) {
    el.classList.add('is-hint-glow');
  }

  if (interactive) {
    el.type = 'button';
    el.setAttribute('aria-pressed', String(selected));
    const suitLabel = t(`suits.${card.suit}`, {}, lang);
    el.setAttribute('aria-label', `${card.rank} ${suitLabel}`);
    if (onToggle) {
      el.addEventListener('click', () => onToggle(card.id));
    }
  } else {
    el.setAttribute('aria-hidden', 'true');
  }

  el.innerHTML = `
    <span class="card-corner">
      <span class="card-rank">${card.rank}</span>
      <span class="card-suit-small">${card.symbol}</span>
    </span>
    <span class="card-center-pip">${card.symbol}</span>
    <span class="card-corner card-corner-bottom" aria-hidden="true">
      <span class="card-rank">${card.rank}</span>
      <span class="card-suit-small">${card.symbol}</span>
    </span>
  `;

  return el;
}

/**
 * Create compact inline card pill elements (used inside Coach Hint option buttons).
 */
export function createInlineCardsHTML(cards) {
  return cards
    .map(
      (c) =>
        `<span class="inline-card-chip" data-suit="${c.suit}">${c.rank}${c.symbol}</span>`
    )
    .join('');
}

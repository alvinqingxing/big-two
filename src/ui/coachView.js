/**
 * Interactive Round Coach & Hint Panel Renderer.
 * Shows current round constraints, recommended play with plain-language reasoning,
 * optional alternative play, and all legal options grouped by category with hover preview & 1-click select.
 */

import { handSignature } from '../engine/hands.js';
import { t } from '../i18n/index.js';
import { createInlineCardsHTML } from './cardRenderer.js';

export function renderCoachPanel({
  state,
  advice,
  hintMode,
  hintRevealedThisTurn,
  lang,
  onRevealHint,
  onHoverCards,
  onSelectCards,
  onQuickPass,
}) {
  document.getElementById('coach-title').textContent = `💡 ${t('coach.title', {}, lang)}`;
  const body = document.getElementById('coach-body');
  body.innerHTML = '';

  if (hintMode === 'off') {
    body.innerHTML = `<div class="coach-placeholder">${t('coach.offPrompt', {}, lang)}</div>`;
    return;
  }

  if (state.winner !== null || state.currentPlayer !== 0) {
    body.innerHTML = `<div class="coach-placeholder">${t('coach.waiting', {}, lang)}</div>`;
    return;
  }

  if (hintMode === 'demand' && !hintRevealedThisTurn) {
    const wrap = document.createElement('div');
    wrap.className = 'coach-placeholder';
    wrap.innerHTML = `<p>${t('coach.hiddenPrompt', {}, lang)}</p>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-coach';
    btn.textContent = t('coach.revealBtn', {}, lang);
    btn.addEventListener('click', onRevealHint);
    wrap.appendChild(btn);
    body.appendChild(wrap);
    return;
  }

  if (!advice) return;

  // 1. Current Round Rules / Situation Card
  const sitCard = document.createElement('section');
  sitCard.className = 'coach-card';
  sitCard.innerHTML = `
    <div class="coach-section-label">${t('coach.sectionSituation', {}, lang)}</div>
    <h3 class="coach-headline">${advice.situation.headline}</h3>
    <p class="coach-desc">${advice.situation.description}</p>
  `;
  body.appendChild(sitCard);

  // 2. Recommended Play Card
  const rec = advice.recommendation;
  const recCard = document.createElement('section');
  recCard.className = 'coach-card is-recommendation';

  const recCardsHtml = rec.hand ? `<div class="legal-chips-wrap">${createInlineCardsHTML(rec.hand.cards)}</div>` : '';
  const reasonsHtml = rec.reasons.map((r) => `<li>${r}</li>`).join('');

  recCard.innerHTML = `
    <div class="coach-section-label">${t('coach.sectionSuggestion', {}, lang)}</div>
    <h3 class="coach-headline">${rec.title}</h3>
    ${recCardsHtml}
    <ul class="coach-reasons">${reasonsHtml}</ul>
  `;

  const actionsRow = document.createElement('div');
  actionsRow.className = 'coach-actions-row';

  if (rec.action === 'PLAY' && rec.hand) {
    const ids = rec.hand.cards.map((c) => c.id);
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'btn btn-sm btn-primary';
    applyBtn.textContent = t('coach.applyBtn', {}, lang);
    applyBtn.addEventListener('mouseenter', () => onHoverCards(ids));
    applyBtn.addEventListener('mouseleave', () => onHoverCards([]));
    applyBtn.addEventListener('focus', () => onHoverCards(ids));
    applyBtn.addEventListener('blur', () => onHoverCards([]));
    applyBtn.addEventListener('click', () => onSelectCards(ids));
    actionsRow.appendChild(applyBtn);

    recCard.addEventListener('mouseenter', () => onHoverCards(ids));
    recCard.addEventListener('mouseleave', () => onHoverCards([]));
  } else if (rec.action === 'PASS') {
    const passBtn = document.createElement('button');
    passBtn.type = 'button';
    passBtn.className = 'btn btn-sm btn-primary';
    passBtn.textContent = t('coach.applyPassBtn', {}, lang);
    passBtn.addEventListener('click', onQuickPass);
    actionsRow.appendChild(passBtn);
  }
  recCard.appendChild(actionsRow);

  // Alternative idea (if present)
  if (advice.alternative) {
    const alt = advice.alternative;
    const altBox = document.createElement('div');
    altBox.className = 'coach-alt-box';
    altBox.innerHTML = `
      <div class="coach-section-label">${t('coach.sectionAlternative', {}, lang)}</div>
      <div class="coach-alt-title">${alt.title}</div>
      <div class="coach-alt-reason">${alt.reason}</div>
    `;
    if (alt.action === 'PLAY' && alt.hand) {
      const altIds = alt.hand.cards.map((c) => c.id);
      const altBtn = document.createElement('button');
      altBtn.type = 'button';
      altBtn.className = 'btn btn-sm btn-secondary';
      altBtn.style.alignSelf = 'flex-start';
      altBtn.style.marginTop = '4px';
      altBtn.textContent = t('coach.applyBtn', {}, lang);
      altBtn.addEventListener('mouseenter', () => onHoverCards(altIds));
      altBtn.addEventListener('mouseleave', () => onHoverCards([]));
      altBtn.addEventListener('click', () => onSelectCards(altIds));
      altBox.appendChild(altBtn);
    }
    recCard.appendChild(altBox);
  }
  body.appendChild(recCard);

  // 3. Complete Legal Options Card
  const legalCard = document.createElement('section');
  legalCard.className = 'coach-card';

  const recSig = rec.hand ? handSignature(rec.hand.cards) : null;
  legalCard.innerHTML = `
    <div class="coach-section-label">
      <span>${t('coach.sectionLegal', {}, lang)}</span>
      <span>${t('coach.legalCountBadge', { n: advice.legalOptions.totalCount }, lang)}</span>
    </div>
    <div class="coach-tip">${t('coach.hoverTip', {}, lang)}</div>
  `;

  if (advice.legalOptions.groups.length === 0) {
    const noMoves = document.createElement('p');
    noMoves.className = 'coach-desc';
    noMoves.textContent = t('coach.noMoves', {}, lang);
    legalCard.appendChild(noMoves);
  } else {
    for (const group of advice.legalOptions.groups) {
      const groupEl = document.createElement('div');
      groupEl.className = 'legal-group';

      const header = document.createElement('div');
      header.className = 'legal-group-header';
      header.innerHTML = `<span>${group.label}</span><span>${group.totalCount}</span>`;
      groupEl.appendChild(header);

      const chipsWrap = document.createElement('div');
      chipsWrap.className = 'legal-chips-wrap';

      for (const move of group.shownMoves) {
        const ids = move.cards.map((c) => c.id);
        const isRec = recSig && handSignature(move.cards) === recSig;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `legal-option-btn${isRec ? ' is-recommended' : ''}`;
        btn.innerHTML = `${isRec ? '★ ' : ''}${createInlineCardsHTML(move.cards)}`;
        btn.addEventListener('mouseenter', () => onHoverCards(ids));
        btn.addEventListener('mouseleave', () => onHoverCards([]));
        btn.addEventListener('focus', () => onHoverCards(ids));
        btn.addEventListener('blur', () => onHoverCards([]));
        btn.addEventListener('click', () => onSelectCards(ids));
        chipsWrap.appendChild(btn);
      }

      if (group.hiddenCount > 0) {
        const more = document.createElement('span');
        more.className = 'coach-tip';
        more.style.alignSelf = 'center';
        more.textContent = t('coach.moreCount', { n: group.hiddenCount }, lang);
        chipsWrap.appendChild(more);
      }

      groupEl.appendChild(chipsWrap);
      legalCard.appendChild(groupEl);
    }
  }

  if (advice.legalOptions.canPass) {
    const passWrap = document.createElement('div');
    passWrap.className = 'legal-group';
    const passBtn = document.createElement('button');
    passBtn.type = 'button';
    passBtn.className = 'legal-option-btn';
    passBtn.textContent = `⏭ ${t('coach.passOption', {}, lang)}`;
    passBtn.addEventListener('click', onQuickPass);
    passWrap.appendChild(passBtn);
    legalCard.appendChild(passWrap);
  }

  for (const note of advice.legalOptions.unavailableNotes) {
    const noteEl = document.createElement('div');
    noteEl.className = 'unavailable-note';
    noteEl.textContent = note;
    legalCard.appendChild(noteEl);
  }

  body.appendChild(legalCard);
}

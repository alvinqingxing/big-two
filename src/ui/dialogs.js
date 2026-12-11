/**
 * Native <dialog> Modals: Dynamic Ruleset-Aware Rules Guide, Settings + Ruleset Selector,
 * and Round-End Scoreboard.
 */

import { RULESET_LIST, getRuleset } from '../engine/rulesets.js';
import { t, playerName } from '../i18n/index.js';

export function wireDialogCloseHandlers() {
  document.querySelectorAll('dialog.game-dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });
    dialog.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => dialog.close());
    });
  });
}

export function openRulesDialog(rulesetId, lang) {
  const rs = getRuleset(rulesetId);
  const rulesetName = t(`rulesets.${rs.id}.name`, {}, lang);
  const dialog = document.getElementById('dialog-rules');
  document.getElementById('rules-dialog-title').textContent = t(
    'dialogs.rulesTitle',
    { ruleset: rulesetName },
    lang
  );
  document.getElementById('rules-close-btn').textContent = t('dialogs.close', {}, lang);

  const suitOrderKey =
    rs.suitOrder[0] === 'C'
      ? 'dialogs.rulesContent.orderSuitsTW'
      : 'dialogs.rulesContent.orderSuitsHK';
  const straightKey =
    rs.straightOrder === 'two-high'
      ? 'dialogs.rulesContent.straightTwoHigh'
      : rs.straightOrder === 'tw-classic'
      ? 'dialogs.rulesContent.straightTwClassic'
      : 'dialogs.rulesContent.straightNatural';
  const flushKey =
    rs.flushCompare === 'rank-first'
      ? 'dialogs.rulesContent.flushRankFirst'
      : 'dialogs.rulesContent.flushSuitFirst';
  const tripleKey = rs.allowTriples
    ? 'dialogs.rulesContent.handTripleEnabled'
    : 'dialogs.rulesContent.handTripleDisabled';
  const bombKey = rs.allowBombs
    ? 'dialogs.rulesContent.bombsEnabled'
    : 'dialogs.rulesContent.bombsDisabled';

  const body = document.getElementById('rules-dialog-body');
  body.innerHTML = `
    <div class="rules-section">
      <h3>${t('dialogs.rulesContent.goalTitle', {}, lang)}</h3>
      <p>${t('dialogs.rulesContent.goalBody', { starter: rs.startingCardSymbol }, lang)}</p>
    </div>
    <div class="rules-section">
      <h3>${t('dialogs.rulesContent.orderTitle', {}, lang)}</h3>
      <p><strong>${t('dialogs.rulesContent.orderRanks', {}, lang)}</strong></p>
      <p><strong>${t(suitOrderKey, {}, lang)}</strong></p>
      <p>${t('dialogs.rulesContent.orderNote', { starter: rs.startingCardSymbol }, lang)}</p>
    </div>
    <div class="rules-section">
      <h3>${t('dialogs.rulesContent.handsTitle', {}, lang)}</h3>
      <ul>
        <li>${t('dialogs.rulesContent.handSingle', {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handPair', {}, lang)}</li>
        <li>${t(tripleKey, {}, lang)}</li>
      </ul>
      <p style="margin-top:8px;">${t('dialogs.rulesContent.handFiveIntro', {}, lang)}</p>
      <ul>
        <li>${t(straightKey, {}, lang)}</li>
        <li>${t(flushKey, {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handFullHouse', {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handFour', {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handStraightFlush', {}, lang)}</li>
      </ul>
    </div>
    <div class="rules-section">
      <h3>${t('dialogs.rulesContent.bombsTitle', {}, lang)}</h3>
      <p>${t(bombKey, {}, lang)}</p>
    </div>
    <div class="rules-section">
      <h3>${t('dialogs.rulesContent.scoringTitle', {}, lang)}</h3>
      <p>${t('dialogs.rulesContent.scoringBody', {}, lang)}</p>
    </div>
  `;

  if (!dialog.open) dialog.showModal();
}

export function openSettingsDialog(prefs, lang, onUpdate) {
  const dialog = document.getElementById('dialog-settings');
  document.getElementById('settings-dialog-title').textContent = t('dialogs.settingsTitle', {}, lang);
  document.getElementById('settings-close-btn').textContent = t('dialogs.close', {}, lang);
  document.getElementById('btn-reset-scores').textContent = t('dialogs.resetScores', {}, lang);

  const rulesetCardsHtml = RULESET_LIST.map((rs) => {
    const selected = prefs.ruleset === rs.id;
    return `
      <label class="ruleset-option-card${selected ? ' is-selected' : ''}">
        <input type="radio" name="ruleset-choice" value="${rs.id}" ${selected ? 'checked' : ''} />
        <div>
          <div class="ruleset-option-name">${t(`rulesets.${rs.id}.name`, {}, lang)}</div>
          <div class="ruleset-option-summary">${t(`rulesets.${rs.id}.summary`, {}, lang)}</div>
        </div>
      </label>
    `;
  }).join('');

  const body = document.getElementById('settings-dialog-body');
  body.innerHTML = `
    <div class="ruleset-picker" role="radiogroup" aria-label="${t('dialogs.settings.ruleset', {}, lang)}">
      <div class="ruleset-picker-title">${t('dialogs.settings.ruleset', {}, lang)}</div>
      ${rulesetCardsHtml}
      <p class="ruleset-note">${t('dialogs.rulesetNote', {}, lang)}</p>
    </div>

    <label class="setting-row">
      <span>${t('dialogs.settings.language', {}, lang)}</span>
      <select class="setting-select" id="set-lang">
        <option value="en" ${prefs.lang === 'en' ? 'selected' : ''}>English</option>
        <option value="zh-HK" ${prefs.lang === 'zh-HK' ? 'selected' : ''}>繁體中文（香港 / 台灣）</option>
      </select>
    </label>

    <label class="setting-row">
      <span>${t('dialogs.settings.hintMode', {}, lang)}</span>
      <select class="setting-select" id="set-hint-mode">
        <option value="always" ${prefs.hintMode === 'always' ? 'selected' : ''}>${t('coach.modeAlways', {}, lang)}</option>
        <option value="demand" ${prefs.hintMode === 'demand' ? 'selected' : ''}>${t('coach.modeDemand', {}, lang)}</option>
        <option value="off" ${prefs.hintMode === 'off' ? 'selected' : ''}>${t('coach.modeOff', {}, lang)}</option>
      </select>
    </label>

    <label class="setting-row">
      <span>${t('dialogs.settings.difficulty', {}, lang)}</span>
      <select class="setting-select" id="set-difficulty">
        <option value="beginner" ${prefs.difficulty === 'beginner' ? 'selected' : ''}>${t('dialogs.settings.diffBeginner', {}, lang)}</option>
        <option value="standard" ${prefs.difficulty === 'standard' ? 'selected' : ''}>${t('dialogs.settings.diffStandard', {}, lang)}</option>
        <option value="expert" ${prefs.difficulty === 'expert' ? 'selected' : ''}>${t('dialogs.settings.diffExpert', {}, lang)}</option>
      </select>
    </label>

    <label class="setting-row">
      <span>${t('dialogs.settings.speed', {}, lang)}</span>
      <select class="setting-select" id="set-speed">
        <option value="normal" ${prefs.speed === 'normal' ? 'selected' : ''}>${t('dialogs.settings.speedNormal', {}, lang)}</option>
        <option value="fast" ${prefs.speed === 'fast' ? 'selected' : ''}>${t('dialogs.settings.speedFast', {}, lang)}</option>
      </select>
    </label>

    <label class="setting-row">
      <span>${t('dialogs.settings.fourColor', {}, lang)}</span>
      <input type="checkbox" class="setting-toggle" id="set-four-color" ${prefs.fourColor ? 'checked' : ''} />
    </label>

    <label class="setting-row">
      <span>${t('dialogs.settings.sound', {}, lang)}</span>
      <input type="checkbox" class="setting-toggle" id="set-sound" ${prefs.sound ? 'checked' : ''} />
    </label>
  `;

  body.querySelectorAll('input[name="ruleset-choice"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
      const nextRuleset = e.target.value;
      onUpdate({ ruleset: nextRuleset });
      openSettingsDialog({ ...prefs, ruleset: nextRuleset }, lang, onUpdate);
    });
  });

  body.querySelector('#set-lang').addEventListener('change', (e) => {
    onUpdate({ lang: e.target.value });
    openSettingsDialog({ ...prefs, lang: e.target.value }, e.target.value, onUpdate);
  });
  body.querySelector('#set-hint-mode').addEventListener('change', (e) =>
    onUpdate({ hintMode: e.target.value })
  );
  body.querySelector('#set-difficulty').addEventListener('change', (e) =>
    onUpdate({ difficulty: e.target.value })
  );
  body.querySelector('#set-speed').addEventListener('change', (e) =>
    onUpdate({ speed: e.target.value })
  );
  body.querySelector('#set-four-color').addEventListener('change', (e) =>
    onUpdate({ fourColor: e.target.checked })
  );
  body.querySelector('#set-sound').addEventListener('change', (e) =>
    onUpdate({ sound: e.target.checked })
  );

  if (!dialog.open) dialog.showModal();
}

export function openRoundEndDialog(state, sessionScores, lang) {
  const dialog = document.getElementById('dialog-round-end');
  document.getElementById('round-end-title').textContent = t('dialogs.roundEndTitle', {}, lang);
  document.getElementById('round-end-close-btn').textContent = t('dialogs.close', {}, lang);
  document.getElementById('btn-play-again').textContent = t('dialogs.playAgain', {}, lang);

  const winnerText =
    state.winner === 0
      ? `🎉 ${t('dialogs.youWon', {}, lang)}`
      : `🏆 ${t('dialogs.botWon', { player: playerName(state.winner, lang) }, lang)}`;

  const rows = state.roundScores
    .map((entry) => {
      const total = sessionScores[entry.playerId] || 0;
      const deltaClass = entry.delta > 0 ? 'score-positive' : entry.delta < 0 ? 'score-negative' : '';
      const deltaStr = entry.delta > 0 ? `+${entry.delta}` : `${entry.delta}`;
      const multStr = entry.multiplier === 0 ? '—' : `×${entry.multiplier}`;
      return `
        <tr>
          <td><strong>${playerName(entry.playerId, lang)}</strong></td>
          <td class="num">${entry.count}</td>
          <td class="num">${multStr}</td>
          <td class="num ${deltaClass}">${deltaStr}</td>
          <td class="num"><strong>${total > 0 ? `+${total}` : total}</strong></td>
        </tr>
      `;
    })
    .join('');

  document.getElementById('round-end-body').innerHTML = `
    <div class="winner-banner">${winnerText}</div>
    <div class="score-table-wrap">
      <table class="score-table">
        <thead>
          <tr>
            <th>${t('dialogs.scoreHeaderPlayer', {}, lang)}</th>
            <th class="num">${t('dialogs.scoreHeaderCards', {}, lang)}</th>
            <th class="num">${t('dialogs.scoreHeaderMult', {}, lang)}</th>
            <th class="num">${t('dialogs.scoreHeaderRound', {}, lang)}</th>
            <th class="num">${t('dialogs.scoreHeaderTotal', {}, lang)}</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;

  if (!dialog.open) dialog.showModal();
}

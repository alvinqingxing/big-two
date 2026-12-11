/**
 * Native <dialog> Modals: Rules Guide, Settings, and Round-End Scoreboard.
 * Supports light-dismiss on backdrop click and Escape key.
 */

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

export function openRulesDialog(lang) {
  const dialog = document.getElementById('dialog-rules');
  document.getElementById('rules-dialog-title').textContent = t('dialogs.rulesTitle', {}, lang);
  document.getElementById('rules-close-btn').textContent = t('dialogs.close', {}, lang);

  const body = document.getElementById('rules-dialog-body');
  body.innerHTML = `
    <div class="rules-section">
      <h3>${t('dialogs.rulesContent.goalTitle', {}, lang)}</h3>
      <p>${t('dialogs.rulesContent.goalBody', {}, lang)}</p>
    </div>
    <div class="rules-section">
      <h3>${t('dialogs.rulesContent.orderTitle', {}, lang)}</h3>
      <p><strong>${t('dialogs.rulesContent.orderRanks', {}, lang)}</strong></p>
      <p><strong>${t('dialogs.rulesContent.orderSuits', {}, lang)}</strong></p>
      <p>${t('dialogs.rulesContent.orderNote', {}, lang)}</p>
    </div>
    <div class="rules-section">
      <h3>${t('dialogs.rulesContent.handsTitle', {}, lang)}</h3>
      <ul>
        <li>${t('dialogs.rulesContent.handSingle', {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handPair', {}, lang)}</li>
      </ul>
      <p style="margin-top:8px;">${t('dialogs.rulesContent.handFiveIntro', {}, lang)}</p>
      <ul>
        <li>${t('dialogs.rulesContent.handStraight', {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handFlush', {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handFullHouse', {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handFour', {}, lang)}</li>
        <li>${t('dialogs.rulesContent.handStraightFlush', {}, lang)}</li>
      </ul>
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

  const body = document.getElementById('settings-dialog-body');
  body.innerHTML = `
    <label class="setting-row">
      <span>${t('dialogs.settings.language', {}, lang)}</span>
      <select class="setting-select" id="set-lang">
        <option value="en" ${prefs.lang === 'en' ? 'selected' : ''}>English</option>
        <option value="zh-HK" ${prefs.lang === 'zh-HK' ? 'selected' : ''}>繁體中文（香港）</option>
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
  `;

  if (!dialog.open) dialog.showModal();
}

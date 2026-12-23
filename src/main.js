/**
 * Main Application Controller for 鋤大弟 · Big Two (Hong Kong Rules) PWA.
 */

import { formatCards } from './engine/cards.js';
import { DEFAULT_RULESET_ID, getRuleset } from './engine/rulesets.js';
import { createGameState, applyPlay, applyPass } from './engine/gameState.js';
import { chooseBotMove } from './ai/botPlayer.js';
import { buildCoachAdvice } from './hints/coach.js';
import { getLang, setLang, t, handTypeName, playerName } from './i18n/index.js';
import { renderTable, updateHandHighlights } from './ui/tableView.js';
import { renderCoachPanel } from './ui/coachView.js';
import {
  wireDialogCloseHandlers,
  openRulesDialog,
  openSettingsDialog,
  openRoundEndDialog,
} from './ui/dialogs.js';
import {
  setSoundEnabled,
  playSelectSound,
  playCardDropSound,
  playPassSound,
  playWinSound,
} from './ui/sound.js';

const STORAGE_KEY = 'big-two-hk-prefs-v1';

const DEFAULT_PREFS = {
  ruleset: DEFAULT_RULESET_ID,
  lang: 'en',
  hintMode: 'always', // 'always' | 'demand' | 'off'
  difficulty: 'standard', // 'beginner' | 'standard' | 'expert'
  speed: 'normal', // 'normal' | 'fast'
  fourColor: false,
  sound: true,
  sortBy: 'rank', // 'rank' | 'suit'
  matchNumber: 1,
  sessionScores: [0, 0, 0, 0],
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS, sessionScores: [0, 0, 0, 0] };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      sessionScores: Array.isArray(parsed.sessionScores) && parsed.sessionScores.length === 4
        ? parsed.sessionScores
        : [0, 0, 0, 0],
    };
  } catch {
    return { ...DEFAULT_PREFS, sessionScores: [0, 0, 0, 0] };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

// Application runtime state
let prefs = loadPrefs();
let gameState = null;
let selectedCardIds = new Set();
let highlightedCardIds = new Set();
let currentAdvice = null;
let hintRevealedThisTurn = false;
let trickClearedBanner = '';
let botTimer = null;
let bannerTimer = null;
let coachOpenDesktop = true;
let coachOpenMobile = false;
let deferredInstallPrompt = null;

function announce(text) {
  const el = document.getElementById('sr-announcer');
  if (el) el.textContent = text;
}

function applyVisualPrefs() {
  setLang(prefs.lang);
  document.documentElement.lang = prefs.lang === 'zh-HK' ? 'zh-Hant-HK' : 'en';
  document.body.classList.toggle('four-color', Boolean(prefs.fourColor));
  setSoundEnabled(prefs.sound);
}

function renderStaticChrome() {
  const lang = getLang();
  const rs = getRuleset(prefs.ruleset);
  document.getElementById('app-title').textContent = t('app.title', {}, lang);
  document.getElementById('app-subtitle').textContent = t(
    'app.subtitle',
    { ruleset: t(`rulesets.${rs.id}.name`, {}, lang) },
    lang
  );
  const rulesetPill = document.getElementById('btn-ruleset-pill');
  rulesetPill.textContent = `${t(`rulesets.${rs.id}.short`, {}, lang)} ▾`;
  rulesetPill.title = t('app.rulesetBtnTitle', {}, lang);

  document.getElementById('btn-lang').textContent = t('app.langSwitch', {}, lang);
  document.getElementById('btn-rules').textContent = t('app.rules', {}, lang);
  document.getElementById('btn-settings').textContent = t('app.settings', {}, lang);
  document.getElementById('btn-new-game').textContent = t('app.newGame', {}, lang);
  document.getElementById('btn-install').textContent = t('app.install', {}, lang);
  const footerPrefix = document.getElementById('footer-credit-prefix');
  if (footerPrefix) {
    footerPrefix.textContent = t('app.footerPrefix', {}, lang);
  }

  const coachLabel = t('controls.hint', {}, lang);
  document.getElementById('btn-toggle-coach').textContent = `💡 ${coachLabel}`;
  document.getElementById('btn-coach-inline').textContent = `💡 ${coachLabel}`;

  const workspace = document.getElementById('workspace');
  workspace.classList.toggle('coach-collapsed', !coachOpenDesktop);
  const coachPanel = document.getElementById('coach-panel');
  coachPanel.classList.toggle('mobile-open', coachOpenMobile);
  const coachBackdrop = document.getElementById('coach-backdrop');
  if (coachBackdrop) {
    coachBackdrop.hidden = !coachOpenMobile;
  }
}

function recomputeAdviceIfHumanTurn() {
  if (gameState && gameState.winner === null && gameState.currentPlayer === 0) {
    currentAdvice = buildCoachAdvice(gameState, 0, getLang());
  } else {
    currentAdvice = null;
  }
}

function renderAll() {
  const lang = getLang();
  renderStaticChrome();

  renderTable({
    state: gameState,
    selectedCardIds,
    highlightedCardIds,
    sortBy: prefs.sortBy,
    lang,
    matchNumber: prefs.matchNumber,
    trickClearedBanner,
    onToggleCard: handleToggleCard,
  });

  renderCoachPanel({
    state: gameState,
    advice: currentAdvice,
    hintMode: prefs.hintMode,
    hintRevealedThisTurn,
    lang,
    onRevealHint: () => {
      hintRevealedThisTurn = true;
      renderAll();
    },
    onHoverCards: (ids) => {
      highlightedCardIds = new Set(ids);
      updateHandHighlights(highlightedCardIds);
    },
    onSelectCards: (ids) => {
      selectedCardIds = new Set(ids);
      highlightedCardIds = new Set();
      playSelectSound();
      // On mobile drawer, close after selecting so player immediately sees lifted hand
      if (window.matchMedia('(max-width: 860px)').matches) {
        coachOpenMobile = false;
      }
      renderAll();
    },
    onQuickPass: () => {
      if (window.matchMedia('(max-width: 860px)').matches) {
        coachOpenMobile = false;
      }
      handleHumanPass();
    },
  });
}

function clearTimers() {
  if (botTimer) {
    clearTimeout(botTimer);
    botTimer = null;
  }
  if (bannerTimer) {
    clearTimeout(bannerTimer);
    bannerTimer = null;
  }
}

function flashTrickCleared(winnerId) {
  const lang = getLang();
  trickClearedBanner = t('controls.trickCleared', { player: playerName(winnerId, lang) }, lang);
  announce(trickClearedBanner);
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    trickClearedBanner = '';
    renderAll();
  }, 1400);
}

function handleMatchComplete() {
  clearTimers();
  playWinSound(gameState.winner === 0);

  if (gameState.roundScores) {
    prefs.sessionScores = prefs.sessionScores.map(
      (score, idx) => score + (gameState.roundScores[idx]?.delta || 0)
    );
    savePrefs(prefs);
  }

  renderAll();
  setTimeout(() => {
    openRoundEndDialog(gameState, prefs.sessionScores, getLang());
  }, 450);
}

function scheduleNextTurnIfBot() {
  if (botTimer) clearTimeout(botTimer);
  if (gameState.winner !== null) {
    handleMatchComplete();
    return;
  }

  if (gameState.currentPlayer === 0) {
    hintRevealedThisTurn = false;
    recomputeAdviceIfHumanTurn();
    renderAll();
    return;
  }

  const delay = prefs.speed === 'fast' ? 340 : 780;
  botTimer = setTimeout(() => {
    const botId = gameState.currentPlayer;
    const decision = chooseBotMove(gameState, botId, { difficulty: prefs.difficulty });
    const lang = getLang();

    if (decision.type === 'PLAY') {
      const res = applyPlay(gameState, botId, decision.cards);
      if (res.ok) {
        gameState = res.state;
        trickClearedBanner = '';
        playCardDropSound(res.playedHand.count);
        announce(
          `${playerName(botId, lang)}: ${handTypeName(res.playedHand.type, lang)} ${formatCards(res.playedHand.cards)}`
        );
      }
    } else {
      const res = applyPass(gameState, botId);
      if (res.ok) {
        gameState = res.state;
        playPassSound();
        if (res.trickCleared) {
          flashTrickCleared(gameState.currentPlayer);
        } else {
          announce(`${playerName(botId, lang)}: ${t('players.passed', {}, lang)}`);
        }
      }
    }

    recomputeAdviceIfHumanTurn();
    renderAll();
    scheduleNextTurnIfBot();
  }, delay);
}

function startNewMatch(incrementCounter = false) {
  clearTimers();
  if (incrementCounter) {
    prefs.matchNumber = (prefs.matchNumber || 1) + 1;
    savePrefs(prefs);
  }
  gameState = createGameState({ ruleset: prefs.ruleset });
  selectedCardIds = new Set();
  highlightedCardIds = new Set();
  hintRevealedThisTurn = false;
  trickClearedBanner = '';
  recomputeAdviceIfHumanTurn();
  renderAll();
  scheduleNextTurnIfBot();
}

function handleToggleCard(cardId) {
  if (selectedCardIds.has(cardId)) {
    selectedCardIds.delete(cardId);
  } else {
    selectedCardIds.add(cardId);
  }
  playSelectSound();
  renderAll();
}

function handleHumanPlay() {
  if (!gameState || gameState.winner !== null || gameState.currentPlayer !== 0) return;
  const human = gameState.players[0];
  const cards = human.hand.filter((c) => selectedCardIds.has(c.id));
  const res = applyPlay(gameState, 0, cards);
  if (!res.ok) return;

  gameState = res.state;
  selectedCardIds.clear();
  highlightedCardIds.clear();
  trickClearedBanner = '';
  playCardDropSound(res.playedHand.count);
  recomputeAdviceIfHumanTurn();
  renderAll();
  scheduleNextTurnIfBot();
}

function handleHumanPass() {
  if (!gameState || gameState.winner !== null || gameState.currentPlayer !== 0) return;
  const res = applyPass(gameState, 0);
  if (!res.ok) return;

  gameState = res.state;
  selectedCardIds.clear();
  highlightedCardIds.clear();
  playPassSound();
  if (res.trickCleared) {
    flashTrickCleared(gameState.currentPlayer);
  }
  recomputeAdviceIfHumanTurn();
  renderAll();
  scheduleNextTurnIfBot();
}

function toggleCoachVisibility() {
  const isMobile = window.matchMedia('(max-width: 860px)').matches;
  if (isMobile) {
    coachOpenMobile = !coachOpenMobile;
  } else {
    coachOpenDesktop = !coachOpenDesktop;
  }
  if (prefs.hintMode === 'demand' && (coachOpenMobile || coachOpenDesktop)) {
    hintRevealedThisTurn = true;
  }
  renderAll();
}

function updatePrefs(patch) {
  const rulesetChanged = patch.ruleset && patch.ruleset !== prefs.ruleset;
  prefs = { ...prefs, ...patch };
  savePrefs(prefs);
  applyVisualPrefs();
  if (rulesetChanged) {
    startNewMatch(false);
    return;
  }
  recomputeAdviceIfHumanTurn();
  renderAll();
}

function wireControls() {
  wireDialogCloseHandlers();

  document.getElementById('btn-play').addEventListener('click', handleHumanPlay);
  document.getElementById('btn-pass').addEventListener('click', handleHumanPass);
  document.getElementById('btn-clear').addEventListener('click', () => {
    selectedCardIds.clear();
    renderAll();
  });

  document.getElementById('btn-sort').addEventListener('click', () => {
    updatePrefs({ sortBy: prefs.sortBy === 'rank' ? 'suit' : 'rank' });
  });

  document.getElementById('btn-toggle-coach').addEventListener('click', toggleCoachVisibility);
  document.getElementById('btn-coach-inline').addEventListener('click', toggleCoachVisibility);
  document.getElementById('btn-coach-close-mobile').addEventListener('click', () => {
    coachOpenMobile = false;
    renderAll();
  });

  const coachBackdrop = document.getElementById('coach-backdrop');
  if (coachBackdrop) {
    coachBackdrop.addEventListener('click', () => {
      coachOpenMobile = false;
      renderAll();
    });
  }

  document.getElementById('btn-lang').addEventListener('click', () => {
    updatePrefs({ lang: prefs.lang === 'en' ? 'zh-HK' : 'en' });
  });

  document.getElementById('btn-ruleset-pill').addEventListener('click', () => {
    openSettingsDialog(prefs, getLang(), updatePrefs);
  });

  document.getElementById('btn-rules').addEventListener('click', () => {
    openRulesDialog(prefs.ruleset, getLang());
  });

  document.getElementById('btn-settings').addEventListener('click', () => {
    openSettingsDialog(prefs, getLang(), updatePrefs);
  });

  document.getElementById('btn-reset-scores').addEventListener('click', () => {
    updatePrefs({ sessionScores: [0, 0, 0, 0], matchNumber: 1 });
    document.getElementById('dialog-settings').close();
  });

  document.getElementById('btn-new-game').addEventListener('click', () => {
    startNewMatch(true);
  });

  document.getElementById('btn-play-again').addEventListener('click', () => {
    document.getElementById('dialog-round-end').close();
    startNewMatch(true);
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]')) return;
    if (event.target.matches('input, select, textarea')) return;

    const key = event.key.toLowerCase();
    if (key === 'p') {
      handleHumanPass();
    } else if (key === 'h') {
      toggleCoachVisibility();
    } else if (key === 'escape') {
      if (selectedCardIds.size > 0) {
        selectedCardIds.clear();
        renderAll();
      } else if (coachOpenMobile) {
        coachOpenMobile = false;
        renderAll();
      }
    } else if (key === 'enter' && !event.target.matches('button')) {
      handleHumanPlay();
    }
  });
}

function registerPWA() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  const installBtn = document.getElementById('btn-install');
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installBtn.hidden = false;
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installBtn.hidden = true;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installBtn.hidden = true;
  });
}

// Bootstrap
applyVisualPrefs();
wireControls();
registerPWA();
startNewMatch(false);

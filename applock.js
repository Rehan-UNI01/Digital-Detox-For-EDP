
// ============================================================================
// APP LOCK & AI GATEKEEPER MODULE
// All rules are enforced client-side. AI only decides grant/deny and writes message.
// ============================================================================

// Storage keys for App Lock state
const LOCK_KEYS = {
  LOCKED_APPS:      'digidetox_locked_apps',
  GATEKEEPER_LOG:   'digidetox_gatekeeper_log',
  EXTENSIONS_TODAY: 'digidetox_extensions_today',
  STREAK_BROKEN:    'digidetox_streak_broken',
  EXT_EXPIRES:      'digidetox_ext_expires'    // {cat: timestampMs}
};

// Default apps per category
const DEFAULT_LOCKED_APPS = {
  social:        'Instagram, TikTok',
  entertainment: 'YouTube',
  study:         '',
  other:         ''
};

// In-memory lock state (rebuilt on each renderTodayView call)
let lockState = {
  lockedApps:      { ...DEFAULT_LOCKED_APPS },
  extensionsToday: { social: 0, entertainment: 0, study: 0, other: 0 },
  streakBrokenToday: false,
  extExpires:      {}      // { cat: timestampMs }
};

// Active countdown interval references
let phoneLockCountdownInterval = null;
let extActiveInterval          = null;
let challengeInterval          = null;
let emergencyInterval          = null;

// Which category the overlay is currently showing
let currentLockCat = null;

// ----------------------------------------------------------------------------
// LOAD / SAVE
// ----------------------------------------------------------------------------
function loadLockState() {
  lockState.lockedApps      = safeStorageGet(LOCK_KEYS.LOCKED_APPS,      { ...DEFAULT_LOCKED_APPS });
  lockState.extensionsToday = safeStorageGet(LOCK_KEYS.EXTENSIONS_TODAY, { social: 0, entertainment: 0, study: 0, other: 0 });
  lockState.streakBrokenToday = safeStorageGet(LOCK_KEYS.STREAK_BROKEN,  false);
  lockState.extExpires      = safeStorageGet(LOCK_KEYS.EXT_EXPIRES,      {});

  // Expire old extensions (past their timestamp)
  const now = Date.now();
  let changed = false;
  Object.keys(lockState.extExpires).forEach(cat => {
    if (lockState.extExpires[cat] <= now) { delete lockState.extExpires[cat]; changed = true; }
  });
  if (changed) safeStorageSet(LOCK_KEYS.EXT_EXPIRES, lockState.extExpires);

  // Reset daily counters if stored date ≠ today
  const extDate = safeStorageGet('digidetox_ext_date', '');
  const today   = getTodayString();
  if (extDate !== today) {
    lockState.extensionsToday = { social: 0, entertainment: 0, study: 0, other: 0 };
    lockState.streakBrokenToday = false;
    safeStorageSet(LOCK_KEYS.EXTENSIONS_TODAY, lockState.extensionsToday);
    safeStorageSet(LOCK_KEYS.STREAK_BROKEN, false);
    safeStorageSet('digidetox_ext_date', today);
  }
}

function saveLockState() {
  safeStorageSet(LOCK_KEYS.LOCKED_APPS,      lockState.lockedApps);
  safeStorageSet(LOCK_KEYS.EXTENSIONS_TODAY, lockState.extensionsToday);
  safeStorageSet(LOCK_KEYS.STREAK_BROKEN,    lockState.streakBrokenToday);
  safeStorageSet(LOCK_KEYS.EXT_EXPIRES,      lockState.extExpires);
}

// ----------------------------------------------------------------------------
// DETERMINE LOCK STATUS FOR A CATEGORY
// Returns: 'unlocked' | 'extension' | 'locked'
// ----------------------------------------------------------------------------
function getCatLockStatus(cat) {
  const limits    = getEffectiveLimits();
  const catLimit  = limits.categories[cat] || 60;
  const todayStr  = getTodayString();
  const logged    = (appState.data[todayStr] || {})[cat] || 0;

  if (logged < catLimit) return 'unlocked';

  const extExp = lockState.extExpires[cat] || 0;
  if (extExp > Date.now()) return 'extension';

  return 'locked';
}

// Get app names for a category
function getCatApps(cat) {
  return (lockState.lockedApps[cat] || '').split(',').map(a => a.trim()).filter(Boolean);
}

// Ms until midnight
function msUntilMidnight() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
  return midnight.getTime() - now.getTime();
}

// Format ms as HH:MM:SS
function formatMsAsHMS(ms) {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

// ----------------------------------------------------------------------------
// UPDATE TODAY VIEW WITH LOCK BADGES & BANNERS
// ----------------------------------------------------------------------------
function updateTodayLockUI() {
  const bannerContainer = document.getElementById('lockBannersContainer');
  if (bannerContainer) bannerContainer.innerHTML = '';

  DEFAULT_CATEGORIES.forEach(cat => {
    const status = getCatLockStatus(cat);
    const catCard = document.querySelector(`.cat-card[data-cat="${cat}"]`);
    const catName = document.querySelector(`.cat-card[data-cat="${cat}"] .cat-name`);

    // Remove old badge
    const oldBadge = catCard && catCard.querySelector('.cat-lock-badge');
    if (oldBadge) oldBadge.remove();
    if (catCard) catCard.classList.remove('is-locked');

    if (status === 'locked') {
      if (catCard) catCard.classList.add('is-locked');
      if (catName) {
        const badge = document.createElement('span');
        badge.className = 'cat-lock-badge';
        badge.innerHTML = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Locked`;
        catName.after(badge);
      }

      // Banner
      const apps = getCatApps(cat);
      if (bannerContainer && apps.length) {
        const banner = document.createElement('div');
        banner.className = 'lock-banner';
        banner.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <span><strong>${apps.join(', ')}</strong> locked until tomorrow</span>
          <span class="sim-tag">Simulated lock</span>`;
        bannerContainer.appendChild(banner);
      }
    } else if (status === 'extension') {
      if (catCard) {
        const badge = document.createElement('span');
        badge.className = 'cat-lock-badge';
        badge.style.background = '#FEF3C7';
        badge.style.color = '#B45309';
        badge.innerHTML = `⏳ Ext. active`;
        catCard.querySelector('.cat-name') && catCard.querySelector('.cat-name').after(badge);
      }
    }
  });
}

// ----------------------------------------------------------------------------
// PHONE LOCK OVERLAY
// ----------------------------------------------------------------------------
function openPhoneLockOverlay(cat) {
  currentLockCat = cat;
  const overlay  = document.getElementById('mockPhoneLockOverlay');
  if (!overlay) return;

  const apps = getCatApps(cat);
  const firstApp = apps[0] || cat;
  const limits = getEffectiveLimits();
  const catLimit = limits.categories[cat] || 60;

  // Set dynamic clock
  const clockEl = document.getElementById('phoneLockTime');
  if (clockEl) {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // App icon (emoji map)
  const iconMap = { Instagram: '📸', TikTok: '🎵', YouTube: '▶️', Twitter: '🐦', Reddit: '🤖', Facebook: '👤', Netflix: '🎬', Snapchat: '👻' };
  const icon = iconMap[firstApp] || '📱';
  const iconEl = document.getElementById('phoneLockAppIcon');
  const nameEl = document.getElementById('phoneLockAppName');
  const reasonEl = document.getElementById('phoneLockReason');
  const limitEl  = document.getElementById('phoneLockLimit');
  if (iconEl)  iconEl.textContent = icon;
  if (nameEl)  nameEl.textContent = firstApp;
  if (limitEl) limitEl.textContent = formatMinutesToHours(catLimit);
  if (reasonEl) reasonEl.innerHTML = `You've reached your <strong style="text-transform:capitalize">${cat}</strong> limit of <strong id="phoneLockLimit">${formatMinutesToHours(catLimit)}</strong>`;

  overlay.style.display = 'flex';

  // Start countdown
  clearInterval(phoneLockCountdownInterval);
  function tick() {
    const extExp = lockState.extExpires[cat] || 0;
    const remaining = extExp > Date.now() ? extExp - Date.now() : msUntilMidnight();
    const countdownEl = document.getElementById('phoneLockCountdown');
    if (countdownEl) countdownEl.textContent = formatMsAsHMS(remaining);
  }
  tick();
  phoneLockCountdownInterval = setInterval(tick, 1000);
}

function closePhoneLockOverlay() {
  clearInterval(phoneLockCountdownInterval);
  const overlay = document.getElementById('mockPhoneLockOverlay');
  if (overlay) overlay.style.display = 'none';
  currentLockCat = null;
}

// ----------------------------------------------------------------------------
// GATEKEEPER MODAL
// ----------------------------------------------------------------------------
function openGatekeeperModal() {
  const modal = document.getElementById('gatekeeperModal');
  if (!modal) return;

  // Reset state
  const formArea     = document.getElementById('gatekeeperFormArea');
  const loadingState = document.getElementById('gatekeeperLoadingState');
  const responseArea = document.getElementById('gatekeeperResponseArea');
  const reasonInput  = document.getElementById('gatekeeperReason');
  const extWarning   = document.getElementById('gatekeeperExtWarning');
  const denyFooter   = document.getElementById('gatekeeperDenyFooter');

  if (formArea)     formArea.style.display    = 'block';
  if (loadingState) loadingState.style.display = 'none';
  if (responseArea) responseArea.style.display = 'none';
  if (denyFooter)   denyFooter.style.display   = 'none';
  if (reasonInput)  reasonInput.value = '';
  if (extWarning)   extWarning.style.display = 'none';

  // Check client rules before even letting user type
  const cat = currentLockCat;
  const extsUsed = cat ? (lockState.extensionsToday[cat] || 0) : 0;

  if (lockState.streakBrokenToday) {
    if (extWarning) {
      extWarning.style.display = 'block';
      extWarning.textContent = "Extensions aren't available today because today's streak is already broken. Each new day is a fresh start! 🌱";
    }
    const submitBtn = document.getElementById('submitGatekeeperBtn');
    if (submitBtn) submitBtn.disabled = true;
  } else if (extsUsed >= 2) {
    if (extWarning) {
      extWarning.style.display = 'block';
      extWarning.textContent = `You've used both extension allowances for the ${cat} category today. Tomorrow you get fresh starts. 🌱`;
    }
    const submitBtn = document.getElementById('submitGatekeeperBtn');
    if (submitBtn) submitBtn.disabled = true;
  } else {
    const submitBtn = document.getElementById('submitGatekeeperBtn');
    if (submitBtn) submitBtn.disabled = false;
  }

  modal.style.display = 'flex';
  modal.classList.add('active');
}

function closeGatekeeperModal() {
  const modal = document.getElementById('gatekeeperModal');
  if (modal) { modal.style.display = 'none'; modal.classList.remove('active'); }
}

async function submitGatekeeperRequest() {
  const cat        = currentLockCat;
  const reasonEl   = document.getElementById('gatekeeperReason');
  const reason     = reasonEl ? reasonEl.value.trim() : '';
  const formArea   = document.getElementById('gatekeeperFormArea');
  const loadingSt  = document.getElementById('gatekeeperLoadingState');
  const responseA  = document.getElementById('gatekeeperResponseArea');

  if (!reason || reason.length < 10) {
    showToast('Please describe your reason (at least 10 characters).', '⚠️');
    return;
  }

  // Client-side rule enforcement (BEFORE calling AI)
  const extsUsed = cat ? (lockState.extensionsToday[cat] || 0) : 0;
  if (lockState.streakBrokenToday || extsUsed >= 2) {
    showToast('Extension not available.', '🔒');
    return;
  }

  // Show loading
  if (formArea)   formArea.style.display = 'none';
  if (loadingSt)  loadingSt.style.display = 'block';
  if (responseA)  responseA.style.display = 'none';

  // Build payload
  const limits     = getEffectiveLimits();
  const catLimit   = limits.categories[cat] || 60;
  const todayStr   = getTodayString();
  const logged     = (appState.data[todayStr] || {})[cat] || 0;
  const minutesOver = Math.max(0, logged - catLimit);
  const apps       = getCatApps(cat);

  // Calculate current streak
  let streak = 0;
  const sortedDates = Object.keys(appState.data).sort().reverse();
  for (const dateStr of sortedDates) {
    const dayData = appState.data[dateStr] || {};
    const totalMins = DEFAULT_CATEGORIES.reduce((s, c) => s + (dayData[c] || 0), 0);
    if (totalMins <= limits.total) { streak++; } else { break; }
  }

  const payload = {
    mode: 'gatekeeper',
    reason,
    minutesOver,
    extensionsUsedToday: extsUsed,
    currentStreak: streak,
    goals: appState.goals,
    app: apps[0] || cat,
    category: cat
  };

  let decision = 'deny';
  let extraMinutes = 0;
  let message = 'The gatekeeper is currently resting. To protect your focus, take a gentle 1-minute break away from screens.';
  let challenge = null;

  try {
    if (!checkAiCooldown()) {
      if (loadingSt) loadingSt.style.display = 'none';
      if (formArea)  formArea.style.display = 'block';
      return;
    }
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`Server error ${res.status}`);
    const data = await res.json();
    decision     = data.decision   || 'deny';
    extraMinutes = Math.min(10, Math.max(0, parseInt(data.extra_minutes, 10) || 0));
    message      = data.message    || message;
    challenge    = data.challenge  || null;
  } catch (err) {
    console.warn('[Gatekeeper]', err.message);
    // Falls through to deny with default message
  }

  // Hide loading, show response
  if (loadingSt) loadingSt.style.display = 'none';
  if (responseA) responseA.style.display = 'block';

  const decisionBanner   = document.getElementById('gatekeeperDecisionBanner');
  const messagePara      = document.getElementById('gatekeeperMessage');
  const challengeCard    = document.getElementById('gatekeeperChallengeCard');
  const challengeText    = document.getElementById('gatekeeperChallengeText');
  const denyFooter       = document.getElementById('gatekeeperDenyFooter');
  const challengeDoneBtn = document.getElementById('challengeDoneBtn');

  if (messagePara) messagePara.textContent = message;

  if (decision === 'grant') {
    if (decisionBanner) {
      decisionBanner.className = 'gatekeeper-decision-banner granted';
      decisionBanner.innerHTML = `✅ Request Granted — +${extraMinutes} min`;
    }

    // Log it
    addGatekeeperLog({ type: 'grant', cat, app: apps[0] || cat, reason, message, extraMinutes, timestamp: new Date().toLocaleString() });

    if (challenge && challengeCard) {
      challengeCard.style.display = 'block';
      if (denyFooter) denyFooter.style.display = 'none';
      if (challengeText) challengeText.textContent = challenge;

      // Start 30-second challenge countdown
      let secsLeft = 30;
      const countdownEl = document.getElementById('challengeCountdown');
      if (countdownEl) countdownEl.textContent = secsLeft;
      if (challengeDoneBtn) challengeDoneBtn.disabled = true;

      clearInterval(challengeInterval);
      challengeInterval = setInterval(() => {
        secsLeft--;
        if (countdownEl) countdownEl.textContent = secsLeft;
        if (secsLeft <= 0) {
          clearInterval(challengeInterval);
          if (challengeDoneBtn) {
            challengeDoneBtn.disabled = false;
            challengeDoneBtn.textContent = 'Done — Unlock Now ✓';
          }
        }
      }, 1000);

      // On done
      if (challengeDoneBtn) {
        challengeDoneBtn.onclick = () => {
          grantExtension(cat, extraMinutes);
          closeGatekeeperModal();
        };
      }
    } else {
      // No challenge — unlock immediately
      grantExtension(cat, extraMinutes);
      if (denyFooter) {
        denyFooter.style.display = 'flex';
        const okBtn = document.getElementById('gatekeeperDenyOkBtn');
        if (okBtn) { okBtn.textContent = 'Close'; okBtn.onclick = closeGatekeeperModal; }
      }
    }
  } else {
    // DENY
    if (decisionBanner) {
      decisionBanner.className = 'gatekeeper-decision-banner denied';
      decisionBanner.innerHTML = `🔒 Request Denied`;
    }
    if (challengeCard) challengeCard.style.display = 'none';
    if (denyFooter)   denyFooter.style.display = 'flex';

    // Log deny
    addGatekeeperLog({ type: 'deny', cat, app: apps[0] || cat, reason, message, extraMinutes: 0, timestamp: new Date().toLocaleString() });
  }
}

// ----------------------------------------------------------------------------
// GRANT EXTENSION
// ----------------------------------------------------------------------------
function grantExtension(cat, extraMinutes) {
  const expiry = Date.now() + extraMinutes * 60 * 1000;
  lockState.extExpires[cat] = expiry;
  lockState.extensionsToday[cat] = (lockState.extensionsToday[cat] || 0) + 1;
  saveLockState();
  updateTodayLockUI();
  closePhoneLockOverlay();
  showExtensionActiveModal(cat, expiry);
  showToast(`+${extraMinutes}m extension granted for ${cat}! 🕐`, '✅');
}

// ----------------------------------------------------------------------------
// EXTENSION ACTIVE MODAL
// ----------------------------------------------------------------------------
function showExtensionActiveModal(cat, expiryMs) {
  const modal = document.getElementById('extensionActiveModal');
  if (!modal) return;
  modal.style.display = 'flex';
  modal.classList.add('active');

  const countdownEl = document.getElementById('extActiveCountdown');

  function tickExt() {
    const remaining = expiryMs - Date.now();
    if (remaining <= 0) {
      clearInterval(extActiveInterval);
      // Re-lock
      lockState.extExpires[cat] = 0;
      saveLockState();
      updateTodayLockUI();
      if (countdownEl) countdownEl.textContent = '00:00';
      showToast(`${cat} has re-locked.`, '🔒');
      return;
    }
    const totalSec = Math.ceil(remaining / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    if (countdownEl) countdownEl.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }

  clearInterval(extActiveInterval);
  tickExt();
  extActiveInterval = setInterval(tickExt, 1000);
}

function closeExtensionActiveModal() {
  const modal = document.getElementById('extensionActiveModal');
  if (modal) { modal.style.display = 'none'; modal.classList.remove('active'); }
}

// ----------------------------------------------------------------------------
// EMERGENCY OVERRIDE MODAL
// ----------------------------------------------------------------------------
function openEmergencyOverrideModal() {
  closePhoneLockOverlay();
  const modal = document.getElementById('emergencyOverrideModal');
  if (!modal) return;

  // Reset
  const phraseInput   = document.getElementById('emergencyPhraseInput');
  const waitArea      = document.getElementById('emergencyWaitArea');
  const startBtn      = document.getElementById('startEmergencyWaitBtn');
  const confirmBtn    = document.getElementById('confirmEmergencyBtn');
  const countdownNum  = document.getElementById('emergencyCountdownNum');
  const ringNum       = document.getElementById('emergencyRingNum');
  const ringFill      = document.getElementById('emergencyRingFill');

  if (phraseInput)  phraseInput.value = '';
  if (waitArea)     waitArea.style.display = 'none';
  if (startBtn)     startBtn.style.display = 'block';
  if (confirmBtn)   confirmBtn.style.display = 'none';
  if (countdownNum) countdownNum.textContent = '60';
  if (ringNum)      ringNum.textContent = '60';
  if (ringFill)     ringFill.setAttribute('stroke-dashoffset', '163.4');

  clearInterval(emergencyInterval);

  if (startBtn) {
    startBtn.onclick = () => {
      const phrase = phraseInput ? phraseInput.value.trim() : '';
      const required = "I understand this breaks today's streak and I genuinely need emergency access.";
      if (phrase !== required) {
        showToast('Please type the sentence exactly as shown.', '⚠️');
        return;
      }

      if (waitArea)   waitArea.style.display = 'block';
      if (startBtn)   startBtn.style.display = 'none';

      let secsLeft = 60;
      const totalDash = 163.4;

      function tickEmergency() {
        secsLeft--;
        if (countdownNum) countdownNum.textContent = secsLeft;
        if (ringNum)      ringNum.textContent = secsLeft;
        // Animate ring: start full (0 offset), drain to empty (163.4)
        const filled = ((60 - secsLeft) / 60) * totalDash;
        if (ringFill) ringFill.setAttribute('stroke-dashoffset', String(filled));

        if (secsLeft <= 0) {
          clearInterval(emergencyInterval);
          if (confirmBtn) confirmBtn.style.display = 'block';
        }
      }

      clearInterval(emergencyInterval);
      emergencyInterval = setInterval(tickEmergency, 1000);
    };
  }

  if (confirmBtn) {
    confirmBtn.onclick = () => {
      // Execute emergency unlock
      const cat = currentLockCat || 'social'; // whichever was open, or first one locked
      const emergencyExpiry = Date.now() + 15 * 60 * 1000;
      lockState.extExpires[cat] = emergencyExpiry;
      lockState.streakBrokenToday = true;
      saveLockState();
      updateTodayLockUI();
      addGatekeeperLog({
        type: 'emergency',
        cat,
        app: getCatApps(cat)[0] || cat,
        reason: 'Emergency override — streak broken',
        message: 'Emergency unlock granted for 15 minutes. Streak marked as broken for today.',
        extraMinutes: 15,
        timestamp: new Date().toLocaleString()
      });
      closeEmergencyOverrideModal();
      showExtensionActiveModal(cat, emergencyExpiry);
      showToast('Emergency unlock: 15 min. Streak broken today. 🚨', '⚠️');
    };
  }

  modal.style.display = 'flex';
  modal.classList.add('active');
}

function closeEmergencyOverrideModal() {
  clearInterval(emergencyInterval);
  const modal = document.getElementById('emergencyOverrideModal');
  if (modal) { modal.style.display = 'none'; modal.classList.remove('active'); }
}

// ----------------------------------------------------------------------------
// GATEKEEPER LOG
// ----------------------------------------------------------------------------
function addGatekeeperLog(entry) {
  let log = safeStorageGet(LOCK_KEYS.GATEKEEPER_LOG, []);
  log.unshift(entry); // newest first
  if (log.length > 50) log = log.slice(0, 50);
  safeStorageSet(LOCK_KEYS.GATEKEEPER_LOG, log);
  renderGatekeeperLog();
}

function renderGatekeeperLog() {
  const listEl = document.getElementById('gatekeeperLogList');
  if (!listEl) return;

  const log = safeStorageGet(LOCK_KEYS.GATEKEEPER_LOG, []);
  if (!log.length) {
    listEl.innerHTML = `<div class="empty-state-card">
      <div class="empty-icon-wrap">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
      </div>
      <strong class="empty-title">No gatekeeper events yet</strong>
      <p class="empty-desc">When you request extra time on a locked app, decisions appear here.</p>
    </div>`;
    return;
  }

  listEl.innerHTML = log.map(entry => {
    const pillClass = entry.type === 'emergency' ? 'emergency' : (entry.type === 'grant' ? 'grant' : 'deny');
    const pillLabel = entry.type === 'emergency' ? 'Emergency' : (entry.type === 'grant' ? `Granted +${entry.extraMinutes}m` : 'Denied');
    return `<div class="gatekeeper-log-item">
      <div class="gk-log-header">
        <span class="gk-decision-pill ${pillClass}">${pillLabel}</span>
        <span class="gk-log-app">${escapeHtml(entry.app || entry.cat)}</span>
        <span class="gk-log-time">${escapeHtml(entry.timestamp || '')}</span>
      </div>
      <div class="gk-log-reason">"${escapeHtml(entry.reason || '')}"</div>
      <div class="gk-log-message">${escapeHtml(entry.message || '')}</div>
    </div>`;
  }).join('');
}

// ----------------------------------------------------------------------------
// SAVE LOCKED APPS FROM GOALS VIEW INPUTS
// ----------------------------------------------------------------------------
function saveLockedApps() {
  DEFAULT_CATEGORIES.forEach(cat => {
    const input = document.getElementById(`lockedApps-${cat}`);
    if (input) lockState.lockedApps[cat] = input.value.trim();
  });
  saveLockState();
  updateTodayLockUI();
  showToast('App lock settings saved! 🔒', '✅');
}

// Populate Goals view inputs from lockState
function populateLockedAppsInputs() {
  DEFAULT_CATEGORIES.forEach(cat => {
    const input = document.getElementById(`lockedApps-${cat}`);
    if (input) input.value = lockState.lockedApps[cat] || '';
  });
}

// ----------------------------------------------------------------------------
// WIRE UP ALL LOCK/GATEKEEPER EVENT LISTENERS
// ----------------------------------------------------------------------------
function initAppLock() {
  loadLockState();
  updateTodayLockUI();
  populateLockedAppsInputs();
  renderGatekeeperLog();

  // Try opening Instagram demo button
  const tryBtn = document.getElementById('tryOpenAppBtn');
  if (tryBtn) {
    tryBtn.addEventListener('click', () => {
      // Find the first locked category, or default to social demo
      let targetCat = DEFAULT_CATEGORIES.find(c => getCatLockStatus(c) === 'locked') || 'social';
      openPhoneLockOverlay(targetCat);
    });
  }

  // Phone lock overlay — Okay I'll stop
  const okayBtn = document.getElementById('phoneLockOkayBtn');
  if (okayBtn) okayBtn.addEventListener('click', closePhoneLockOverlay);

  // Phone lock overlay — I need more time
  const moreTimeBtn = document.getElementById('phoneLockMoreTimeBtn');
  if (moreTimeBtn) {
    moreTimeBtn.addEventListener('click', () => {
      closePhoneLockOverlay();
      openGatekeeperModal();
    });
  }

  // Emergency unlock link (inside phone overlay)
  const emergencyLink = document.getElementById('emergencyUnlockLink');
  if (emergencyLink) {
    emergencyLink.addEventListener('click', e => {
      e.preventDefault();
      openEmergencyOverrideModal();
    });
  }

  // Close gatekeeper modal
  const closeGKBtn = document.getElementById('closeGatekeeperModalBtn');
  if (closeGKBtn) closeGKBtn.addEventListener('click', closeGatekeeperModal);

  // Submit gatekeeper request
  const submitGKBtn = document.getElementById('submitGatekeeperBtn');
  if (submitGKBtn) submitGKBtn.addEventListener('click', submitGatekeeperRequest);

  // Gatekeeper deny ok button (default)
  const denyOkBtn = document.getElementById('gatekeeperDenyOkBtn');
  if (denyOkBtn) denyOkBtn.addEventListener('click', closeGatekeeperModal);

  // Extension active close
  const closeExtBtn = document.getElementById('closeExtActiveBtn');
  if (closeExtBtn) closeExtBtn.addEventListener('click', closeExtensionActiveModal);

  // Emergency modal close
  const closeEmergencyBtn = document.getElementById('closeEmergencyModalBtn');
  if (closeEmergencyBtn) closeEmergencyBtn.addEventListener('click', closeEmergencyOverrideModal);

  // Save locked apps button
  const saveLockedBtn = document.getElementById('saveLockedAppsBtn');
  if (saveLockedBtn) saveLockedBtn.addEventListener('click', saveLockedApps);
}

// Expose globals for inline event handlers (none needed but export helpers)
window.saveLockedApps    = saveLockedApps;
window.openPhoneLockOverlay = openPhoneLockOverlay;
window.closePhoneLockOverlay = closePhoneLockOverlay;

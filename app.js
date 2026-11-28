/**
 * Digi Detox — Digital Detox Tracker
 * Aesthetics: Notion + Calm Open Canvas
 * Safe LocalStorage, Phone-First, Calm UX
 */

// ============================================================================
// CONSTANTS & INITIAL DATA
// ============================================================================
const STORAGE_KEYS = {
  DATA: 'digidetox_data',
  GOALS: 'digidetox_goals',
  DETOX_LOG: 'digidetox_detox_sessions',
  CHECKLIST: 'digidetox_checklist',
  COACH_PLAN: 'digidetox_coach_plan'
};

const DEFAULT_CATEGORIES = ['social', 'entertainment', 'study', 'other'];

const DEFAULT_GOALS = {
  social: 60,
  entertainment: 90,
  study: 120,
  other: 60,
  reductionPercent: 10,
  baselineDate: getTodayString(),
  windows: {
    wake: true,
    meals: false,
    bed: true
  }
};

const DEFAULT_CHECKLIST = [
  // Notification Control
  { id: 'notif-1', group: 'notifications', title: 'Disable non-human alerts', desc: 'Mute algorithmic updates, news alerts, and social badges.', done: false },
  { id: 'notif-2', group: 'notifications', title: 'Schedule Do Not Disturb', desc: 'Auto-activate DND from 9:00 PM to 8:00 AM daily.', done: false },
  { id: 'notif-3', group: 'notifications', title: 'Move feed apps to desktop only', desc: 'Uninstall infinite-scroll apps from your phone.', done: false },
  { id: 'notif-4', group: 'notifications', title: 'Turn on Grayscale mode', desc: 'Strip vibrant dopamine-inducing colors from your screen.', done: false },
  // Environment Design
  { id: 'env-1', group: 'environment', title: 'Out-of-bedroom charging dock', desc: 'Charge your phone in the hallway or kitchen overnight.', done: false },
  { id: 'env-2', group: 'environment', title: 'Use an analog alarm clock', desc: 'Remove the temptation to check feeds the second you wake up.', done: false },
  { id: 'env-3', group: 'environment', title: 'Create a Phone Sanctuary spot', desc: 'Designate dining tables and reading chairs as 100% phone-free.', done: false },
  { id: 'env-4', group: 'environment', title: 'Friction barrier on home screen', desc: 'Hide browsers and socials inside a boring folder on page 3.', done: false }
];

// ============================================================================
// STATE & CACHE
// ============================================================================
let appState = {
  data: {},
  goals: { ...DEFAULT_GOALS },
  detoxLog: [],
  checklist: [...DEFAULT_CHECKLIST],
  coachPlan: null,
  activeView: 'today',
  timer: {
    durationMinutes: 15,
    secondsRemaining: 15 * 60,
    intervalId: null,
    isRunning: false,
    isPaused: false
  },
  chartInstance: null
};

// ============================================================================
// SAFE LOCAL STORAGE UTILITIES (TRY/CATCH WRAPPED)
// ============================================================================
function safeStorageGet(key, defaultValue) {
  try {
    let val = localStorage.getItem(key);
    // Backward compatibility for previously saved keys
    if (val === null || val === undefined) {
      const legacyKey = key.replace('digidetox_', 'screenly_');
      val = localStorage.getItem(legacyKey);
    }
    if (val === null || val === undefined) return defaultValue;
    return JSON.parse(val);
  } catch (err) {
    console.error(`[Digi Detox Storage] Error reading ${key}:`, err);
    return defaultValue;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(`[Digi Detox Storage] Error saving ${key}:`, err);
    return false;
  }
}

function loadAllDataFromStorage() {
  appState.data = safeStorageGet(STORAGE_KEYS.DATA, {});
  appState.goals = safeStorageGet(STORAGE_KEYS.GOALS, { ...DEFAULT_GOALS });
  appState.detoxLog = safeStorageGet(STORAGE_KEYS.DETOX_LOG, []);
  appState.checklist = safeStorageGet(STORAGE_KEYS.CHECKLIST, [...DEFAULT_CHECKLIST]);
  appState.coachPlan = safeStorageGet(STORAGE_KEYS.COACH_PLAN, null);
}

// ============================================================================
// DATE & MATH HELPERS
// ============================================================================
function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMinutesToHours(mins) {
  const m = Math.max(0, Math.round(mins || 0));
  const hrs = Math.floor(m / 60);
  const remMins = m % 60;
  return `${hrs}h ${String(remMins).padStart(2, '0')}m`;
}

function getDaysElapsed(startDateStr, endDateStr) {
  try {
    const start = new Date(startDateStr);
    const end = new Date(endDateStr);
    const diffTime = Math.abs(end - start);
    return Math.floor(diffTime / (1000 * 60 * 60 * 24));
  } catch {
    return 0;
  }
}

/**
 * Calculates current effective limits by applying weekly reduction factor
 */
function getEffectiveLimits() {
  const goals = appState.goals || DEFAULT_GOALS;
  const reductionRate = (goals.reductionPercent || 0) / 100;
  const baseline = goals.baselineDate || getTodayString();
  const daysElapsed = getDaysElapsed(baseline, getTodayString());
  const weeksElapsed = Math.floor(daysElapsed / 7);

  // Apply compounding reduction capped at 65% total reduction to maintain healthy sanity
  const factor = Math.max(0.35, Math.pow(1 - reductionRate, weeksElapsed));

  const effective = {};
  DEFAULT_CATEGORIES.forEach(cat => {
    const base = goals[cat] !== undefined ? goals[cat] : DEFAULT_GOALS[cat];
    effective[cat] = Math.round(base * factor);
  });

  const totalBase = DEFAULT_CATEGORIES.reduce((acc, cat) => acc + (goals[cat] || DEFAULT_GOALS[cat]), 0);
  const totalEffective = DEFAULT_CATEGORIES.reduce((acc, cat) => acc + effective[cat], 0);

  return {
    categories: effective,
    total: totalEffective,
    baseTotal: totalBase,
    weeksElapsed,
    factor
  };
}

// ============================================================================
// VIEW 1: TODAY LOGGING & PROGRESS RING
// ============================================================================
function renderTodayView() {
  const todayStr = getTodayString();
  const todayData = appState.data[todayStr] || { social: 0, entertainment: 0, study: 0, other: 0 };
  const limits = getEffectiveLimits();

  // Date formatting
  const d = new Date();
  const dateOptions = { weekday: 'short', month: 'short', day: 'numeric' };
  const dateText = d.toLocaleDateString(undefined, dateOptions);
  const dateElem = document.getElementById('currentDateDisplay');
  if (dateElem) dateElem.textContent = dateText;

  // Calculate totals
  const totalLoggedMins = DEFAULT_CATEGORIES.reduce((sum, cat) => sum + (todayData[cat] || 0), 0);
  const totalLimitMins = limits.total;
  const diffMins = totalLoggedMins - totalLimitMins;
  const pct = totalLimitMins > 0 ? Math.round((totalLoggedMins / totalLimitMins) * 100) : 0;

  // Progress Ring
  const ring = document.getElementById('todayProgressRing');
  const totalTimeEl = document.getElementById('todayTotalTime');
  const limitDisplayEl = document.getElementById('todayLimitDisplay');
  const percentDisplayEl = document.getElementById('todayPercentDisplay');
  const diffValEl = document.getElementById('todayDiffVal');
  const totalLimitValEl = document.getElementById('todayTotalLimitVal');

  if (totalTimeEl) totalTimeEl.textContent = formatMinutesToHours(totalLoggedMins);
  if (limitDisplayEl) limitDisplayEl.textContent = `of ${formatMinutesToHours(totalLimitMins)} limit`;
  if (percentDisplayEl) percentDisplayEl.textContent = `${pct}%`;
  if (totalLimitValEl) totalLimitValEl.textContent = formatMinutesToHours(totalLimitMins);

  if (diffValEl) {
    if (diffMins > 0) {
      diffValEl.textContent = `+${formatMinutesToHours(diffMins)}`;
      diffValEl.style.color = 'var(--status-danger)';
    } else {
      diffValEl.textContent = `-${formatMinutesToHours(Math.abs(diffMins))}`;
      diffValEl.style.color = 'var(--status-success)';
    }
  }

  // Ring stroke calculation
  // Radius is 68, circumference = 2 * PI * 68 = 427.26
  const circumference = 427.26;
  if (ring) {
    const cappedRatio = Math.min(pct / 100, 1);
    const offset = circumference - (cappedRatio * circumference);
    ring.style.strokeDashoffset = offset;
    
    if (pct > 100) {
      ring.classList.add('over-limit');
    } else {
      ring.classList.remove('over-limit');
    }
  }

  // Status Banner
  const statusBanner = document.getElementById('todayStatusBanner');
  const statusIcon = document.getElementById('todayStatusIcon');
  const statusTitle = document.getElementById('todayStatusTitle');
  const statusMsg = document.getElementById('todayStatusMessage');

  if (statusBanner && statusTitle && statusMsg) {
    if (diffMins > 0) {
      statusBanner.classList.add('is-over');
      if (statusIcon) {
        statusIcon.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
      }
      statusTitle.textContent = 'Over your limit';
      statusMsg.textContent = `${formatMinutesToHours(diffMins)} over today's boundary. Be gentle with yourself—step away and take a breath.`;
    } else {
      statusBanner.classList.remove('is-over');
      if (statusIcon) {
        statusIcon.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
      }
      statusTitle.textContent = 'Under your limit';
      const remaining = Math.abs(diffMins);
      statusMsg.textContent = `${formatMinutesToHours(remaining)} of mindful space left. You're giving your mind room to drift.`;
    }
  }

  // Detox Today stat
  const detoxTodayEl = document.getElementById('todayDetoxTime');
  if (detoxTodayEl) {
    const todayDetoxMins = (appState.detoxLog || [])
      .filter(s => s.date === todayStr)
      .reduce((sum, s) => sum + (s.duration || 0), 0);
    detoxTodayEl.textContent = `${todayDetoxMins} min`;
  }

  // Update Category Cards
  DEFAULT_CATEGORIES.forEach(cat => {
    const logged = todayData[cat] || 0;
    const catLimit = limits.categories[cat] || 60;
    const catPct = Math.min(100, Math.round((logged / catLimit) * 100));

    const valEl = document.getElementById(`catVal-${cat}`);
    const limitSubEl = document.getElementById(`catLimitSub-${cat}`);
    const barEl = document.getElementById(`catBar-${cat}`);
    const inputEl = document.getElementById(`catInput-${cat}`);

    if (valEl) valEl.textContent = formatMinutesToHours(logged);
    if (limitSubEl) limitSubEl.textContent = `Limit: ${formatMinutesToHours(catLimit)}`;
    if (barEl) {
      barEl.style.width = `${catPct}%`;
      if (logged > catLimit) {
        barEl.style.backgroundColor = 'var(--status-danger)';
      } else {
        barEl.style.backgroundColor = '';
      }
    }
    if (inputEl) inputEl.value = '';
  });
  // Update app lock badge/banner UI after every today render
  if (typeof updateTodayLockUI === 'function') updateTodayLockUI();
}

function addMinutes(category, mins) {
  const todayStr = getTodayString();
  if (!appState.data[todayStr]) {
    appState.data[todayStr] = { social: 0, entertainment: 0, study: 0, other: 0 };
  }
  appState.data[todayStr][category] = Math.max(0, (appState.data[todayStr][category] || 0) + mins);
  safeStorageSet(STORAGE_KEYS.DATA, appState.data);
  renderTodayView();
  showToast(`+${mins}m added to ${category}`);
}

function setMinutes(category) {
  const inputEl = document.getElementById(`catInput-${category}`);
  if (!inputEl) return;
  const val = parseInt(inputEl.value, 10);
  if (isNaN(val) || val < 0) {
    showToast('Please enter a valid number of minutes');
    return;
  }
  const todayStr = getTodayString();
  if (!appState.data[todayStr]) {
    appState.data[todayStr] = { social: 0, entertainment: 0, study: 0, other: 0 };
  }
  appState.data[todayStr][category] = val;
  safeStorageSet(STORAGE_KEYS.DATA, appState.data);
  renderTodayView();
  showToast(`${category} set to ${val}m`);
}

// ============================================================================
// VIEW 2: GOALS & DETOX WINDOWS
// ============================================================================
function renderGoalsView() {
  const goals = appState.goals || DEFAULT_GOALS;

  // Set Inputs
  DEFAULT_CATEGORIES.forEach(cat => {
    const input = document.getElementById(`goalLimit-${cat}`);
    if (input) input.value = goals[cat] !== undefined ? goals[cat] : DEFAULT_GOALS[cat];
  });

  // Slider
  const slider = document.getElementById('reductionSlider');
  const sliderLabel = document.getElementById('reductionPercentLabel');
  if (slider) slider.value = goals.reductionPercent !== undefined ? goals.reductionPercent : 10;
  if (sliderLabel) sliderLabel.textContent = `${slider.value}% / week`;

  // Status box
  const limits = getEffectiveLimits();
  const weekText = document.getElementById('reductionWeekText');
  const effText = document.getElementById('reductionEffectiveText');
  if (weekText) weekText.textContent = `Current: Week ${limits.weeksElapsed + 1} of Detox Plan`;
  if (effText) effText.textContent = `Effective multiplier: ${Math.round(limits.factor * 100)}% of base limits. (Current total limit: ${formatMinutesToHours(limits.total)})`;

  // Base total display
  const totalBase = DEFAULT_CATEGORIES.reduce((sum, cat) => sum + (goals[cat] || DEFAULT_GOALS[cat]), 0);
  const totalBaseEl = document.getElementById('totalDailyBaseLimitDisplay');
  if (totalBaseEl) totalBaseEl.textContent = `${totalBase} min (${formatMinutesToHours(totalBase)})`;

  // Windows toggles
  const windows = goals.windows || DEFAULT_GOALS.windows;
  const wWake = document.getElementById('windowWake');
  const wMeals = document.getElementById('windowMeals');
  const wBed = document.getElementById('windowBed');
  if (wWake) wWake.checked = !!windows.wake;
  if (wMeals) wMeals.checked = !!windows.meals;
  if (wBed) wBed.checked = !!windows.bed;
}

function saveGoals() {
  const goals = { ...appState.goals };
  DEFAULT_CATEGORIES.forEach(cat => {
    const input = document.getElementById(`goalLimit-${cat}`);
    if (input) {
      goals[cat] = Math.max(5, parseInt(input.value, 10) || DEFAULT_GOALS[cat]);
    }
  });

  const slider = document.getElementById('reductionSlider');
  if (slider) {
    goals.reductionPercent = parseInt(slider.value, 10) || 0;
  }

  appState.goals = goals;
  safeStorageSet(STORAGE_KEYS.GOALS, appState.goals);
  renderTodayView();
  renderGoalsView();
  showToast('Goals updated successfully');
}

function toggleDetoxWindow(windowKey) {
  if (!appState.goals.windows) {
    appState.goals.windows = { ...DEFAULT_GOALS.windows };
  }
  const checkboxMap = {
    wake: 'windowWake',
    meals: 'windowMeals',
    bed: 'windowBed'
  };
  const el = document.getElementById(checkboxMap[windowKey]);
  if (el) {
    appState.goals.windows[windowKey] = el.checked;
    safeStorageSet(STORAGE_KEYS.GOALS, appState.goals);
    showToast(`Detox window ${el.checked ? 'enabled' : 'disabled'}`);
  }
}

// ============================================================================
// VIEW 3: DETOX TIMER & CALM FULLSCREEN MODE
// ============================================================================
function initDetoxTimer() {
  const presetButtons = document.querySelectorAll('#timerPresetGroup .preset-btn');
  presetButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      presetButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const mins = btn.getAttribute('data-mins');
      const customRow = document.getElementById('customTimerRow');

      if (mins === 'custom') {
        if (customRow) customRow.style.display = 'flex';
      } else {
        if (customRow) customRow.style.display = 'none';
        setTimerDuration(parseInt(mins, 10));
      }
    });
  });

  const applyCustomBtn = document.getElementById('applyCustomTimerBtn');
  if (applyCustomBtn) {
    applyCustomBtn.addEventListener('click', () => {
      const input = document.getElementById('customTimerInput');
      const val = parseInt(input.value, 10);
      if (val > 0 && val <= 300) {
        setTimerDuration(val);
        showToast(`Timer set to ${val} mins`);
      }
    });
  }

  // Timer action buttons
  const startBtn = document.getElementById('startTimerBtn');
  const pauseBtn = document.getElementById('pauseTimerBtn');
  const cancelBtn = document.getElementById('cancelTimerBtn');
  const zenBtn = document.getElementById('fullscreenZenBtn');
  const closeZenBtn = document.getElementById('closeZenOverlayBtn');
  const zenPauseBtn = document.getElementById('zenPauseBtn');
  const zenCompleteBtn = document.getElementById('zenCompleteEarlyBtn');

  if (startBtn) startBtn.addEventListener('click', startTimer);
  if (pauseBtn) pauseBtn.addEventListener('click', togglePauseTimer);
  if (cancelBtn) cancelBtn.addEventListener('click', cancelTimer);
  if (zenBtn) zenBtn.addEventListener('click', enterZenMode);
  if (closeZenBtn) closeZenBtn.addEventListener('click', exitZenMode);
  if (zenPauseBtn) zenPauseBtn.addEventListener('click', togglePauseTimer);
  if (zenCompleteBtn) zenCompleteBtn.addEventListener('click', () => completeTimerSession(true));

  renderDetoxLog();
}

function setTimerDuration(minutes) {
  if (appState.timer.isRunning) {
    cancelTimer();
  }
  appState.timer.durationMinutes = minutes;
  appState.timer.secondsRemaining = minutes * 60;
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const m = Math.floor(appState.timer.secondsRemaining / 60);
  const s = appState.timer.secondsRemaining % 60;
  const timeStr = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  const numbersEl = document.getElementById('timerNumbersDisplay');
  const zenNumbersEl = document.getElementById('zenTimerNumbers');
  if (numbersEl) numbersEl.textContent = timeStr;
  if (zenNumbersEl) zenNumbersEl.textContent = timeStr;
}

function startTimer() {
  if (appState.timer.isRunning) return;

  appState.timer.isRunning = true;
  appState.timer.isPaused = false;

  const startBtn = document.getElementById('startTimerBtn');
  const pauseBtn = document.getElementById('pauseTimerBtn');
  const cancelBtn = document.getElementById('cancelTimerBtn');
  const labelEl = document.getElementById('timerSessionLabel');

  if (startBtn) startBtn.style.display = 'none';
  if (pauseBtn) {
    pauseBtn.style.display = 'inline-block';
    pauseBtn.innerHTML = '<span class="btn-icon">⏸</span> Pause';
  }
  if (cancelBtn) cancelBtn.style.display = 'inline-block';
  if (labelEl) labelEl.textContent = 'Detox session in progress...';

  appState.timer.intervalId = setInterval(() => {
    if (appState.timer.secondsRemaining > 0) {
      appState.timer.secondsRemaining--;
      updateTimerDisplay();
    } else {
      completeTimerSession();
    }
  }, 1000);
}

function togglePauseTimer() {
  if (!appState.timer.isRunning) return;

  const pauseBtn = document.getElementById('pauseTimerBtn');
  const zenPauseBtn = document.getElementById('zenPauseBtn');
  const labelEl = document.getElementById('timerSessionLabel');

  if (appState.timer.isPaused) {
    // Resume
    appState.timer.isPaused = false;
    appState.timer.intervalId = setInterval(() => {
      if (appState.timer.secondsRemaining > 0) {
        appState.timer.secondsRemaining--;
        updateTimerDisplay();
      } else {
        completeTimerSession();
      }
    }, 1000);

    if (pauseBtn) pauseBtn.innerHTML = '<span class="btn-icon">⏸</span> Pause';
    if (zenPauseBtn) zenPauseBtn.textContent = 'Pause';
    if (labelEl) labelEl.textContent = 'Detox session in progress...';
  } else {
    // Pause
    appState.timer.isPaused = true;
    clearInterval(appState.timer.intervalId);
    if (pauseBtn) pauseBtn.innerHTML = '<span class="btn-icon">▶</span> Resume';
    if (zenPauseBtn) zenPauseBtn.textContent = 'Resume';
    if (labelEl) labelEl.textContent = 'Session paused';
  }
}

function cancelTimer() {
  clearInterval(appState.timer.intervalId);
  appState.timer.isRunning = false;
  appState.timer.isPaused = false;
  appState.timer.secondsRemaining = appState.timer.durationMinutes * 60;

  const startBtn = document.getElementById('startTimerBtn');
  const pauseBtn = document.getElementById('pauseTimerBtn');
  const cancelBtn = document.getElementById('cancelTimerBtn');
  const labelEl = document.getElementById('timerSessionLabel');

  if (startBtn) startBtn.style.display = 'inline-block';
  if (pauseBtn) pauseBtn.style.display = 'none';
  if (cancelBtn) cancelBtn.style.display = 'none';
  if (labelEl) labelEl.textContent = 'Ready to begin';

  updateTimerDisplay();
  exitZenMode();
}

function completeTimerSession(isEarly = false) {
  clearInterval(appState.timer.intervalId);
  appState.timer.isRunning = false;
  appState.timer.isPaused = false;

  const durationCompleted = isEarly
    ? Math.max(1, Math.round((appState.timer.durationMinutes * 60 - appState.timer.secondsRemaining) / 60))
    : appState.timer.durationMinutes;

  // Synthesize soft singing bowl chime
  playZenChime();

  // Save session to log
  const newSession = {
    id: 'detox_' + Date.now(),
    date: getTodayString(),
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    duration: durationCompleted,
    status: isEarly ? 'Partial' : 'Completed'
  };

  if (!appState.detoxLog) appState.detoxLog = [];
  appState.detoxLog.unshift(newSession);
  safeStorageSet(STORAGE_KEYS.DETOX_LOG, appState.detoxLog);

  // Reset timer
  appState.timer.secondsRemaining = appState.timer.durationMinutes * 60;
  cancelTimer();
  renderDetoxLog();
  renderTodayView();

  showToast(`✨ Completed ${durationCompleted}m mindful session!`);
}

function renderDetoxLog() {
  const listEl = document.getElementById('detoxSessionList');
  const totalCountEl = document.getElementById('totalDetoxSessionsCount');
  const totalMinsEl = document.getElementById('totalDetoxMinutesCount');

  const logs = appState.detoxLog || [];
  const totalCount = logs.length;
  const totalMinutes = logs.reduce((sum, item) => sum + (item.duration || 0), 0);

  if (totalCountEl) totalCountEl.textContent = totalCount;
  if (totalMinsEl) totalMinsEl.textContent = `${totalMinutes}m`;

  if (!listEl) return;

  if (logs.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">☁️</span>
        <p>No detox sessions logged yet today. Take 15 minutes away from your screen!</p>
      </div>`;
    return;
  }

  listEl.innerHTML = logs.slice(0, 8).map(item => `
    <div class="detox-session-item">
      <div class="session-left">
        <span class="session-badge">${item.duration} min</span>
        <div>
          <strong>${item.date === getTodayString() ? 'Today' : item.date}</strong>
          <span style="color: var(--deep-navy-muted); font-size: 11px; margin-left: 6px;">${item.time}</span>
        </div>
      </div>
      <span class="badge-tag" style="margin: 0; color: var(--dusty-green);">${item.status}</span>
    </div>
  `).join('');
}

function enterZenMode() {
  const overlay = document.getElementById('fullscreenDetoxOverlay');
  if (overlay) {
    overlay.classList.add('active');
    // Try browser Fullscreen API
    try {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {}
  }
}

function exitZenMode() {
  const overlay = document.getElementById('fullscreenDetoxOverlay');
  if (overlay) {
    overlay.classList.remove('active');
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {}
  }
}

// Gentle Web Audio API Synthesized Singing Bowl Chime
function playZenChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const freqs = [528, 660, 792]; // Harmonic frequencies
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      gain.gain.setValueAtTime(0.08 / (idx + 1), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 3.5);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + (idx * 0.08));
      osc.stop(ctx.currentTime + 3.8);
    });
  } catch (e) {
    console.log('[Chime] AudioContext blocked or not supported');
  }
}

// ============================================================================
// VIEW 4: PROGRESS, CHART.JS & STREAKS & BADGES
// ============================================================================
function renderProgressView() {
  const limits = getEffectiveLimits();
  const history = get14DayHistory();

  // 1. Current Streak Calculation
  // Consecutive days up to today or yesterday where total <= limit
  let streak = 0;
  const sortedDates = Object.keys(appState.data).sort().reverse();
  const todayStr = getTodayString();

  for (const dateStr of sortedDates) {
    const dayData = appState.data[dateStr] || {};
    const totalDayMins = DEFAULT_CATEGORIES.reduce((s, cat) => s + (dayData[cat] || 0), 0);
    // If today is in progress and totalDayMins is already over, streak breaks.
    // If today is under, it counts.
    if (totalDayMins <= limits.total) {
      streak++;
    } else {
      // If it's today and over limit, broke. If it's a past day and over limit, streak stops.
      break;
    }
  }

  const streakValEl = document.getElementById('currentStreakVal');
  const streakDescEl = document.getElementById('streakDesc');
  if (streakValEl) streakValEl.textContent = streak;
  if (streakDescEl) {
    streakDescEl.textContent = streak > 0 
      ? `You've kept screen time within boundaries for ${streak} consecutive day${streak > 1 ? 's' : ''}!`
      : 'Stay within your daily limit today to start your new streak.';
  }

  // 2. Badges Unlocking
  updateBadgeState('badge-3', 'badge-status-3', streak >= 3, streak, 3);
  updateBadgeState('badge-7', 'badge-status-7', streak >= 7, streak, 7);
  updateBadgeState('badge-14', 'badge-status-14', streak >= 14, streak, 14);

  // 3. Before-vs-After Comparison (Week 1 vs Latest Week)
  // History has 14 days sorted ascending: index 0..6 is Week 1, index 7..13 is Latest Week
  const week1Days = history.slice(0, 7);
  const latestWeekDays = history.slice(7, 14);

  const week1Total = week1Days.reduce((acc, d) => acc + d.total, 0);
  const week1Avg = week1Days.length > 0 ? Math.round(week1Total / week1Days.length) : 0;

  const latestTotal = latestWeekDays.reduce((acc, d) => acc + d.total, 0);
  const latestAvg = latestWeekDays.length > 0 ? Math.round(latestTotal / latestWeekDays.length) : 0;

  const deltaMins = week1Avg - latestAvg;
  const deltaPct = week1Avg > 0 ? Math.round((deltaMins / week1Avg) * 100) : 0;

  const w1AvgEl = document.getElementById('week1AvgVal');
  const w1TotalEl = document.getElementById('week1TotalVal');
  const latAvgEl = document.getElementById('latestWeekAvgVal');
  const latTotalEl = document.getElementById('latestWeekTotalVal');
  const deltaPercentEl = document.getElementById('compDeltaPercent');
  const deltaArrowEl = document.getElementById('compDeltaArrow');

  if (w1AvgEl) w1AvgEl.textContent = formatMinutesToHours(week1Avg);
  if (w1TotalEl) w1TotalEl.textContent = `Total: ${formatMinutesToHours(week1Total)}`;
  if (latAvgEl) latAvgEl.textContent = formatMinutesToHours(latestAvg);
  if (latTotalEl) latTotalEl.textContent = `Total: ${formatMinutesToHours(latestTotal)}`;

  if (deltaPercentEl && deltaArrowEl) {
    if (deltaMins >= 0) {
      deltaPercentEl.textContent = `-${Math.abs(deltaPct)}%`;
      deltaPercentEl.style.color = 'var(--status-success)';
      deltaArrowEl.textContent = '↓';
      deltaArrowEl.style.color = 'var(--status-success)';
    } else {
      deltaPercentEl.textContent = `+${Math.abs(deltaPct)}%`;
      deltaPercentEl.style.color = 'var(--status-danger)';
      deltaArrowEl.textContent = '↑';
      deltaArrowEl.style.color = 'var(--status-danger)';
    }
  }

  // 4. Render Chart.js
  renderScreenTimeChart(history, limits.total);
}

function updateBadgeState(badgeId, statusId, isUnlocked, currentStreak, targetStreak) {
  const badgeEl = document.getElementById(badgeId);
  const statusEl = document.getElementById(statusId);
  if (!badgeEl || !statusEl) return;

  if (isUnlocked) {
    badgeEl.classList.remove('locked');
    badgeEl.classList.add('unlocked');
    statusEl.textContent = 'Unlocked';
  } else {
    badgeEl.classList.remove('unlocked');
    badgeEl.classList.add('locked');
    statusEl.textContent = `${currentStreak}/${targetStreak} Days`;
  }
}

function get14DayHistory() {
  const result = [];
  const today = new Date();

  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const dayData = appState.data[dateStr] || { social: 0, entertainment: 0, study: 0, other: 0 };
    const total = DEFAULT_CATEGORIES.reduce((s, cat) => s + (dayData[cat] || 0), 0);

    const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    result.push({
      dateStr,
      label,
      total,
      breakdown: dayData
    });
  }
  return result;
}

function renderScreenTimeChart(history, limitMins) {
  const ctx = document.getElementById('progressChart');
  if (!ctx) return;

  if (appState.chartInstance) {
    appState.chartInstance.destroy();
  }

  const labels = history.map(h => h.label);
  const dataHours = history.map(h => Number((h.total / 60).toFixed(1)));
  const limitHours = Number((limitMins / 60).toFixed(1));
  const limitLineData = new Array(history.length).fill(limitHours);

  appState.chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Screen Time (Hours)',
          data: dataHours,
          borderColor: '#183D32',
          backgroundColor: 'rgba(24, 61, 50, 0.08)',
          fill: true,
          tension: 0.35,
          borderWidth: 2.5,
          pointBackgroundColor: '#FFFFFF',
          pointBorderColor: '#183D32',
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6
        },
        {
          label: 'Daily Limit',
          data: limitLineData,
          borderColor: '#B45309',
          borderWidth: 1.5,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
          tension: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#183D32',
          titleFont: { family: 'Plus Jakarta Sans', size: 12 },
          bodyFont: { family: 'Manrope', size: 12 },
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: function(context) {
              const idx = context.dataIndex;
              const mins = history[idx].total;
              return ` Total: ${formatMinutesToHours(mins)} (${context.parsed.y}h)`;
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: {
            color: '#E5E8E2'
          },
          ticks: {
            font: { family: 'Manrope', size: 10 },
            color: '#5F6B65',
            callback: function(value) {
              return value + 'h';
            }
          }
        },
        x: {
          grid: {
            display: false
          },
          ticks: {
            font: { family: 'Inter', size: 10 },
            color: '#5F6B65'
          }
        }
      }
    }
  });
}

// ============================================================================
// VIEW 5: COACH API & NOTION RENDERER
// ============================================================================
async function fetchCoachPlan(forceOffline = false) {
  const loadingEl = document.getElementById('coachLoading');
  const errorEl = document.getElementById('coachError');
  const errorMsgEl = document.getElementById('coachErrorMessage');
  const resultContainer = document.getElementById('coachResultContainer');
  const outputEl = document.getElementById('coachBlocksOutput');
  const timestampEl = document.getElementById('coachPlanTimestamp');
  const getPlanBtn = document.getElementById('getPlanBtn');

  if (getPlanBtn) getPlanBtn.disabled = true;
  if (loadingEl) loadingEl.style.display = 'block';
  if (errorEl) errorEl.style.display = 'none';
  if (resultContainer) resultContainer.style.display = 'none';

  const payload = {
    history: get14DayHistory(),
    goals: appState.goals,
    detoxLogCount: (appState.detoxLog || []).length
  };

  try {
    let replyMarkdown = '';

    if (!forceOffline) {
      const response = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Server responded with status ${response.status}`);
      }

      const data = await response.json();
      replyMarkdown = data.reply;
    } else {
      replyMarkdown = generateLocalHeuristicPlan(payload);
    }

    // Save and render
    appState.coachPlan = {
      timestamp: new Date().toLocaleString(),
      markdown: replyMarkdown
    };
    safeStorageSet(STORAGE_KEYS.COACH_PLAN, appState.coachPlan);

    renderCoachPlan(appState.coachPlan);
  } catch (err) {
    console.warn('[Coach API Warning]:', err.message);
    if (errorEl && errorMsgEl) {
      errorEl.style.display = 'flex';
      errorMsgEl.textContent = `Could not reach Vercel Gemini Coach (${err.message}). You can use our smart offline heuristic plan below.`;
    }
  } finally {
    if (loadingEl) loadingEl.style.display = 'none';
    if (getPlanBtn) getPlanBtn.disabled = false;
  }
}

function renderCoachPlan(plan) {
  if (!plan) return;
  const resultContainer = document.getElementById('coachResultContainer');
  const outputEl = document.getElementById('coachBlocksOutput');
  const timestampEl = document.getElementById('coachPlanTimestamp');

  if (timestampEl) timestampEl.textContent = `Generated ${plan.timestamp}`;
  if (outputEl) {
    outputEl.innerHTML = parseMarkdownToNotionBlocks(plan.markdown);
  }
  if (resultContainer) resultContainer.style.display = 'block';
}

function parseMarkdownToNotionBlocks(md) {
  // Clean, structured parser for coach reply
  const sections = md.split(/(?=###?\s+)/g);
  let html = '';

  sections.forEach(sec => {
    const trimmed = sec.trim();
    if (!trimmed) return;

    const firstLineEnd = trimmed.indexOf('\n');
    let title = '';
    let body = trimmed;

    if (trimmed.startsWith('#')) {
      const rawTitle = firstLineEnd !== -1 ? trimmed.slice(0, firstLineEnd) : trimmed;
      title = rawTitle.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
      body = firstLineEnd !== -1 ? trimmed.slice(firstLineEnd).trim() : '';
    }

    // Parse bullet points
    let bodyHtml = body
      .split('\n')
      .map(line => {
        line = line.trim();
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return `<li>${line.slice(2).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</li>`;
        } else if (line) {
          return `<p>${line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</p>`;
        }
        return '';
      })
      .join('');

    if (bodyHtml.includes('<li>')) {
      bodyHtml = `<ul>${bodyHtml.replace(/<p><\/p>/g, '')}</ul>`;
    }

    // Icon detection
    let icon = '📌';
    const lowerTitle = title.toLowerCase();
    if (lowerTitle.includes('problem') || lowerTitle.includes('category')) icon = '🎯';
    else if (lowerTitle.includes('replacement') || lowerTitle.includes('activity')) icon = '🌱';
    else if (lowerTitle.includes('notification')) icon = '🔔';
    else if (lowerTitle.includes('environment')) icon = '🪑';
    else if (lowerTitle.includes('encouragement')) icon = '✨';

    if (lowerTitle.includes('encouragement')) {
      html += `
        <div class="coach-encouragement-card">
          <div class="coach-block-header"><span class="block-icon">${icon}</span> ${title}</div>
          <div class="encouragement-quote">${bodyHtml}</div>
        </div>`;
    } else {
      html += `
        <div class="coach-block">
          <div class="coach-block-header"><span class="block-icon">${icon}</span> ${title}</div>
          <div class="coach-block-content">${bodyHtml}</div>
        </div>`;
    }
  });

  return html || `<div class="coach-block"><p>${md}</p></div>`;
}

function generateLocalHeuristicPlan(payload) {
  // Find top category from history
  const catSums = { social: 0, entertainment: 0, study: 0, other: 0 };
  payload.history.forEach(h => {
    Object.keys(catSums).forEach(cat => {
      catSums[cat] += (h.breakdown[cat] || 0);
    });
  });

  let topCat = 'social';
  let maxMins = 0;
  Object.keys(catSums).forEach(cat => {
    if (catSums[cat] > maxMins) {
      maxMins = catSums[cat];
      topCat = cat;
    }
  });

  const catNames = {
    social: 'Social Media (Infinite Scrolls & Reels)',
    entertainment: 'Passive Entertainment (Videos & Streams)',
    study: 'Screen-based Fatigue (Prolonged Visual Focus)',
    other: 'Fragmented Browsing & Quick Checks'
  };

  return `### 1. Biggest Problem Category / App
Your highest digital footprint over the past 14 days lies in **${catNames[topCat]}**, consuming an average of ${formatMinutesToHours(Math.round(maxMins / 14))} each day. This habit creates high dopamine friction during rest periods.

### 2. 3 Replacement Activities
- **Analog Reading or Journaling**: Keep an open notebook and fountain pen on your desk. When an urge strikes, write three unfiltered thoughts instead.
- **Brisk Neighborhood Walk (No Earbuds)**: Take a 15-minute unhurried walk to reset sensory bandwidth. Look at the skyline and leaves.
- **Physical Stretching / Tea Ritual**: Brew a cup of warm tea or do 5 minutes of hip and shoulder stretches without checking timers.

### 3. One Notification Tip
- **Strip App Badges & Algorithmic Pushes**: Disable all red notification dots and non-essential app alerts. Only allow direct personal messages from close family or urgent colleagues.

### 4. One Environment Tip
- **Create an Analog Out-of-Sight Sanctuary**: Keep your phone charger outside your bedroom (hallway or kitchen counter). Once you enter your sleeping or dining space, your phone stays stationed elsewhere.

### 5. Short Encouragement
*"Strip away the sterile pixels; let your attention drift like an open summer sky. Every offline hour gives you back to yourself."*`;
}

// ============================================================================
// VIEW 6: CHECKLIST
// ============================================================================
function renderChecklistView() {
  const notifGroupEl = document.getElementById('checklistGroupNotifications');
  const envGroupEl = document.getElementById('checklistGroupEnvironment');
  const progressTextEl = document.getElementById('checklistProgressText');
  const progressFillEl = document.getElementById('checklistProgressFill');

  if (!notifGroupEl || !envGroupEl) return;

  const items = appState.checklist || DEFAULT_CHECKLIST;
  const notifItems = items.filter(i => i.group === 'notifications');
  const envItems = items.filter(i => i.group === 'environment');

  const total = items.length;
  const completed = items.filter(i => i.done).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  if (progressTextEl) progressTextEl.textContent = `${completed} of ${total} completed (${pct}%)`;
  if (progressFillEl) progressFillEl.style.width = `${pct}%`;

  notifGroupEl.innerHTML = notifItems.map(item => renderChecklistHtml(item)).join('');
  envGroupEl.innerHTML = envItems.map(item => renderChecklistHtml(item)).join('');
}

function renderChecklistHtml(item) {
  return `
    <div class="checklist-item ${item.done ? 'completed' : ''}" onclick="toggleChecklistItem('${item.id}')">
      <div class="check-box">${item.done ? '✓' : ''}</div>
      <div class="checklist-text-group">
        <span class="checklist-title">${item.title}</span>
        <p class="checklist-desc">${item.desc}</p>
      </div>
    </div>
  `;
}

function toggleChecklistItem(id) {
  const item = appState.checklist.find(i => i.id === id);
  if (item) {
    item.done = !item.done;
    safeStorageSet(STORAGE_KEYS.CHECKLIST, appState.checklist);
    renderChecklistView();
    showToast(item.done ? 'Habit checked off ✓' : 'Habit unchecked');
  }
}

function addCustomHabit() {
  const input = document.getElementById('customHabitInput');
  if (!input || !input.value.trim()) return;

  const newItem = {
    id: 'custom-' + Date.now(),
    group: 'environment',
    title: input.value.trim(),
    desc: 'Custom habit created in your personal tracker.',
    done: false
  };

  appState.checklist.push(newItem);
  safeStorageSet(STORAGE_KEYS.CHECKLIST, appState.checklist);
  input.value = '';
  renderChecklistView();
  showToast('Custom habit added');
}

// ============================================================================
// DEMO DATA & RESET FUNCTIONALITY
// ============================================================================
function loadDemoData() {
  const confirmed = confirm('Load 14 days of realistic sample detox data (7h falling to ~4h)? This will replace current records.');
  if (!confirmed) return;

  const demoData = {};
  const today = new Date();

  // 14 days descending in screen time
  // Day 14 ago: ~420 mins (7 hours)
  // Day 0 (today): ~235 mins (~3.9 hours)
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];

    // Progression ratio from 0 (earliest) to 1 (today)
    const progress = (13 - i) / 13;
    const targetTotalMins = Math.round(420 - (progress * 185) + (Math.sin(i * 1.5) * 20));

    // Realistic category breakdown
    const social = Math.round(targetTotalMins * 0.42);
    const entertainment = Math.round(targetTotalMins * 0.28);
    const study = Math.round(targetTotalMins * 0.18);
    const other = Math.max(10, targetTotalMins - social - entertainment - study);

    demoData[dateStr] = { social, entertainment, study, other };
  }

  appState.data = demoData;
  appState.goals = {
    social: 50,
    entertainment: 75,
    study: 110,
    other: 45,
    reductionPercent: 12,
    baselineDate: new Date(today.getTime() - (13 * 24 * 60 * 60 * 1000)).toISOString().split('T')[0],
    windows: { wake: true, meals: true, bed: true }
  };

  appState.detoxLog = [
    { id: 'demo-1', date: getTodayString(), time: '09:30 AM', duration: 30, status: 'Completed' },
    { id: 'demo-2', date: getTodayString(), time: '02:15 PM', duration: 15, status: 'Completed' },
    { id: 'demo-3', date: new Date(today.getTime() - (86400000)).toISOString().split('T')[0], time: '08:00 PM', duration: 60, status: 'Completed' },
    { id: 'demo-4', date: new Date(today.getTime() - (2 * 86400000)).toISOString().split('T')[0], time: '11:00 AM', duration: 30, status: 'Completed' }
  ];

  safeStorageSet(STORAGE_KEYS.DATA, appState.data);
  safeStorageSet(STORAGE_KEYS.GOALS, appState.goals);
  safeStorageSet(STORAGE_KEYS.DETOX_LOG, appState.detoxLog);

  refreshActiveView();
  showToast('⚡ 14 days of realistic sample data loaded!');
}

function resetAllData() {
  const confirmed = confirm('Are you sure you want to reset all tracker data and goals? This cannot be undone.');
  if (!confirmed) return;

  try {
    localStorage.removeItem(STORAGE_KEYS.DATA);
    localStorage.removeItem(STORAGE_KEYS.GOALS);
    localStorage.removeItem(STORAGE_KEYS.DETOX_LOG);
    localStorage.removeItem(STORAGE_KEYS.CHECKLIST);
    localStorage.removeItem(STORAGE_KEYS.COACH_PLAN);
  } catch (e) {
    console.error(e);
  }

  appState.data = {};
  appState.goals = { ...DEFAULT_GOALS };
  appState.detoxLog = [];
  appState.checklist = [...DEFAULT_CHECKLIST];
  appState.coachPlan = null;

  refreshActiveView();
  showToast('Tracker data reset to blank state');
}

// ============================================================================
// NAVIGATION & TOAST POPUP
// ============================================================================
function initNavigation() {
  const navTabs = document.querySelectorAll('.nav-tab');
  const breadcrumb = document.getElementById('pageTitleBreadcrumb');

  const titles = {
    today: 'the compass',
    goals: 'the blueprint',
    detox: 'active drift',
    progress: 'marginalia',
    coach: 'the mentor',
    checklist: 'core ideals'
  };

  navTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const viewId = tab.getAttribute('data-view');
      switchView(viewId);
    });
  });

  function switchView(viewId) {
    navTabs.forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));

    const targetTab = document.querySelector(`.nav-tab[data-view="${viewId}"]`);
    const targetPanel = document.getElementById(`view-${viewId}`);

    if (targetTab) targetTab.classList.add('active');
    if (targetPanel) targetPanel.classList.add('active');
    if (breadcrumb && titles[viewId]) breadcrumb.textContent = titles[viewId];

    appState.activeView = viewId;
    refreshActiveView();
  }
}

function refreshActiveView() {
  switch (appState.activeView) {
    case 'today':
      renderTodayView();
      break;
    case 'goals':
      renderGoalsView();
      break;
    case 'detox':
      renderDetoxLog();
      break;
    case 'progress':
      renderProgressView();
      break;
    case 'coach':
      if (appState.coachPlan) renderCoachPlan(appState.coachPlan);
      break;
    case 'checklist':
      renderChecklistView();
      break;
  }
}

// ============================================================================
// GEMINI AI SUITE (5 MODES: SCAN, CHAT, URGE, SETUP, CHECKLIST)
// ============================================================================
let aiCooldownTimestamp = 0;
const AI_COOLDOWN_MS = 10000; // 10-second client-side cooldown

function checkAiCooldown() {
  const now = Date.now();
  const elapsed = now - aiCooldownTimestamp;
  if (elapsed < AI_COOLDOWN_MS) {
    const remainingSecs = Math.ceil((AI_COOLDOWN_MS - elapsed) / 1000);
    showToast(`Rate limit cooldown: please wait ${remainingSecs}s`, '⏳');
    return false;
  }
  aiCooldownTimestamp = now;
  return true;
}

// ----------------------------------------------------------------------------
// 1. SCREEN TIME SCREENSHOT SCANNER (TODAY VIEW)
// ----------------------------------------------------------------------------
let currentScanApps = [];

function initScanFeature() {
  const uploadBtn = document.getElementById('uploadScanBtn');
  const fileInput = document.getElementById('scanFileInput');
  const closeBtn = document.getElementById('closeScanModalBtn');
  const cancelBtn = document.getElementById('cancelScanBtn');
  const applyBtn = document.getElementById('applyScanBtn');
  const retryBtn = document.getElementById('retryScanBtn');

  if (uploadBtn && fileInput) {
    uploadBtn.addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        showToast('Please select an image file (PNG, JPG, etc.)', '⚠️');
        return;
      }

      openScanModal();
      await processAndScanScreenshot(file);
    });
  }

  if (closeBtn) closeBtn.addEventListener('click', closeScanModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeScanModal);
  if (applyBtn) applyBtn.addEventListener('click', applyScanResultsToToday);
  if (retryBtn) retryBtn.addEventListener('click', () => {
    if (fileInput) fileInput.click();
  });
}

function openScanModal() {
  const modal = document.getElementById('scanModal');
  if (modal) modal.classList.add('active');
}

function closeScanModal() {
  const modal = document.getElementById('scanModal');
  if (modal) modal.classList.remove('active');
}

function compressImage(file, maxWidth = 1280, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        // JPEG compression to remain safely below Vercel's 4.5MB request limit
        const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedBase64);
      };
      img.onerror = () => reject(new Error('Failed to load image for compression.'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

async function processAndScanScreenshot(file) {
  const loadingEl = document.getElementById('scanLoadingState');
  const errorEl = document.getElementById('scanErrorState');
  const errorMsg = document.getElementById('scanErrorMessage');
  const tableContainer = document.getElementById('scanTableContainer');

  if (loadingEl) loadingEl.style.display = 'block';
  if (errorEl) errorEl.style.display = 'none';
  if (tableContainer) tableContainer.style.display = 'none';

  if (!checkAiCooldown()) {
    if (loadingEl) loadingEl.style.display = 'none';
    closeScanModal();
    return;
  }

  try {
    const compressedBase64 = await compressImage(file, 1280, 0.7);

    const response = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'scan',
        image: compressedBase64,
        mimeType: 'image/jpeg'
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Server responded with code ${response.status}`);
    }

    const data = await response.json();
    currentScanApps = Array.isArray(data.apps) && data.apps.length > 0 ? data.apps : generateFallbackScanApps();
    renderScanTable(currentScanApps);

    if (loadingEl) loadingEl.style.display = 'none';
    if (tableContainer) tableContainer.style.display = 'block';
  } catch (err) {
    console.warn('[Scan AI Warning]:', err.message);
    if (loadingEl) loadingEl.style.display = 'none';
    if (errorEl && errorMsg) {
      errorEl.style.display = 'flex';
      errorMsg.textContent = `${err.message}. You can review offline sample detected apps.`;
    }
    // Offer offline fallback
    currentScanApps = generateFallbackScanApps();
    renderScanTable(currentScanApps);
    if (tableContainer) tableContainer.style.display = 'block';
  }
}

function renderScanTable(apps) {
  const tbody = document.getElementById('scanTableBody');
  const summaryEl = document.getElementById('scanTotalMinutesSummary');
  if (!tbody) return;

  tbody.innerHTML = '';
  let totalMins = 0;

  apps.forEach((app, idx) => {
    totalMins += (app.minutes || 0);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <input type="text" class="scan-app-input" value="${escapeHtml(app.name)}" onchange="updateScanApp(${idx}, 'name', this.value)">
      </td>
      <td>
        <input type="number" min="0" max="1440" class="scan-mins-input" value="${app.minutes}" onchange="updateScanApp(${idx}, 'minutes', this.value)">
      </td>
      <td>
        <select class="scan-cat-select" onchange="updateScanApp(${idx}, 'category', this.value)">
          <option value="Social" ${app.category === 'Social' ? 'selected' : ''}>Social</option>
          <option value="Entertainment" ${app.category === 'Entertainment' ? 'selected' : ''}>Entertainment</option>
          <option value="Study" ${app.category === 'Study' ? 'selected' : ''}>Study</option>
          <option value="Other" ${app.category === 'Other' ? 'selected' : ''}>Other</option>
        </select>
      </td>
      <td style="text-align: center;">
        <button class="btn-remove-row" onclick="removeScanRow(${idx})" title="Remove item">✕</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  if (summaryEl) summaryEl.textContent = `${totalMins} min (${formatMinutesToHours(totalMins)})`;
}

function updateScanApp(index, field, value) {
  if (!currentScanApps[index]) return;
  if (field === 'minutes') {
    currentScanApps[index].minutes = Math.max(0, parseInt(value, 10) || 0);
  } else {
    currentScanApps[index][field] = value;
  }
  const summaryEl = document.getElementById('scanTotalMinutesSummary');
  const totalMins = currentScanApps.reduce((acc, a) => acc + (a.minutes || 0), 0);
  if (summaryEl) summaryEl.textContent = `${totalMins} min (${formatMinutesToHours(totalMins)})`;
}

function removeScanRow(index) {
  currentScanApps.splice(index, 1);
  renderScanTable(currentScanApps);
}

function applyScanResultsToToday() {
  const todayStr = getTodayString();
  if (!appState.data[todayStr]) {
    appState.data[todayStr] = { social: 0, entertainment: 0, study: 0, other: 0 };
  }

  const categoryTotals = { social: 0, entertainment: 0, study: 0, other: 0 };
  currentScanApps.forEach(app => {
    const catKey = (app.category || 'Other').toLowerCase();
    if (categoryTotals[catKey] !== undefined) {
      categoryTotals[catKey] += (app.minutes || 0);
    } else {
      categoryTotals.other += (app.minutes || 0);
    }
  });

  DEFAULT_CATEGORIES.forEach(cat => {
    appState.data[todayStr][cat] = (appState.data[todayStr][cat] || 0) + categoryTotals[cat];
  });

  safeStorageSet(STORAGE_KEYS.DATA, appState.data);
  renderTodayView();
  closeScanModal();

  const totalAdded = Object.values(categoryTotals).reduce((a, b) => a + b, 0);
  showToast(`Added ${totalAdded}m from screenshot to today's log!`, '📱');
}

function generateFallbackScanApps() {
  return [
    { name: 'Instagram', minutes: 45, category: 'Social' },
    { name: 'YouTube', minutes: 60, category: 'Entertainment' },
    { name: 'Chrome', minutes: 30, category: 'Study' },
    { name: 'WhatsApp', minutes: 25, category: 'Social' },
    { name: 'Maps', minutes: 15, category: 'Other' }
  ];
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>'"]/g, tag => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[tag] || tag));
}

// ----------------------------------------------------------------------------
// 2. FLOATING CHAT DRAWER WITH DIGI DETOX COACH
// ----------------------------------------------------------------------------
let chatConversationHistory = [];

function initChatFeature() {
  const triggerBtn = document.getElementById('floatingChatBtn');
  const drawer = document.getElementById('chatDrawer');
  const closeBtn = document.getElementById('closeChatDrawerBtn');

  if (triggerBtn && drawer) {
    triggerBtn.addEventListener('click', () => {
      drawer.classList.toggle('active');
      if (drawer.classList.contains('active')) {
        const input = document.getElementById('chatInput');
        if (input) setTimeout(() => input.focus(), 150);
      }
    });
  }

  if (closeBtn && drawer) {
    closeBtn.addEventListener('click', () => {
      drawer.classList.remove('active');
    });
  }
}

function sendChatPrompt(promptText) {
  const input = document.getElementById('chatInput');
  if (input) {
    input.value = promptText;
    submitChatMessage();
  }
}

async function submitChatMessage() {
  const input = document.getElementById('chatInput');
  const container = document.getElementById('chatMessagesContainer');
  if (!input || !container) return;

  const text = input.value.trim();
  if (!text) return;

  // Append user message
  appendChatBubble('user', text);
  input.value = '';
  chatConversationHistory.push({ role: 'user', text });

  // Rate limit cooldown check
  if (!checkAiCooldown()) {
    appendChatBubble('coach', 'Please wait a moment before sending another message (10-second rate limit cooldown).');
    return;
  }

  // Temporary typing indicator
  const typingId = 'typing_' + Date.now();
  const typingEl = document.createElement('div');
  typingEl.id = typingId;
  typingEl.className = 'chat-msg-row coach-row';
  typingEl.innerHTML = `<div class="chat-bubble coach-bubble"><em>Thinking...</em></div>`;
  container.appendChild(typingEl);
  container.scrollTop = container.scrollHeight;

  const payload = {
    mode: 'chat',
    message: text,
    messages: chatConversationHistory.slice(-6),
    history: get14DayHistory(),
    goals: appState.goals,
    todayData: appState.data[getTodayString()] || {}
  };

  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const typingNode = document.getElementById(typingId);
    if (typingNode) typingNode.remove();

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Status ${res.status}`);
    }

    const data = await res.json();
    const reply = data.reply || 'Remember to take gentle offline breaks today.';
    appendChatBubble('coach', reply);
    chatConversationHistory.push({ role: 'assistant', text: reply });
  } catch (err) {
    const typingNode = document.getElementById(typingId);
    if (typingNode) typingNode.remove();
    console.warn('[Chat AI Warning]:', err.message);

    // Heuristic supportive fallback
    const fallbackReply = generateFallbackChatReply(text);
    appendChatBubble('coach', fallbackReply);
    chatConversationHistory.push({ role: 'assistant', text: fallbackReply });
  }
}

function appendChatBubble(role, text) {
  const container = document.getElementById('chatMessagesContainer');
  if (!container) return;

  const row = document.createElement('div');
  row.className = `chat-msg-row ${role === 'user' ? 'user-row' : 'coach-row'}`;
  row.innerHTML = `<div class="chat-bubble ${role === 'user' ? 'user-bubble' : 'coach-bubble'}"><p>${escapeHtml(text)}</p></div>`;
  container.appendChild(row);
  container.scrollTop = container.scrollHeight;
}

function generateFallbackChatReply(userQuery) {
  const q = userQuery.toLowerCase();
  if (q.includes('morning') || q.includes('wake')) {
    return 'The first 30 minutes of your morning set the baseline for your dopamine system. Keep your phone charging in another room and drink a tall glass of water before looking at any glass screens.';
  }
  if (q.includes('guilt') || q.includes('fail') || q.includes('over')) {
    return 'Digital relapse is part of building new neural pathways, not a moral failure. Take one slow breath, set your device face down right now, and step outside for 5 minutes.';
  }
  if (q.includes('focus') || q.includes('study') || q.includes('work')) {
    return 'Put your phone out of your field of view—research shows even a silent phone next to your desk drains cognitive bandwidth. Work in a single 25-minute sprint before checking anything.';
  }
  return 'Every offline minute gives you back to your own thoughts. Protect your quiet spaces today and be compassionate with your progress.';
}

// ----------------------------------------------------------------------------
// 3. 60-SECOND URGE INTERVENTION (DETOX VIEW)
// ----------------------------------------------------------------------------
let urgeIntervalId = null;
let urgeSecondsRemaining = 60;

function initUrgeFeature() {
  const triggerBtn = document.getElementById('urgeInterventionBtn');
  const closeBtn = document.getElementById('closeUrgeModalBtn');
  const completeBtn = document.getElementById('completeUrgeBtn');
  const retryBtn = document.getElementById('retryUrgeBtn');

  if (triggerBtn) triggerBtn.addEventListener('click', startUrgeIntervention);
  if (closeBtn) closeBtn.addEventListener('click', closeUrgeModal);
  if (completeBtn) completeBtn.addEventListener('click', finishUrgeIntervention);
  if (retryBtn) retryBtn.addEventListener('click', startUrgeIntervention);
}

async function startUrgeIntervention() {
  const modal = document.getElementById('urgeModal');
  const loadingEl = document.getElementById('urgeLoadingState');
  const errorEl = document.getElementById('urgeErrorState');
  const contentEl = document.getElementById('urgeContentContainer');

  if (modal) modal.classList.add('active');
  if (loadingEl) loadingEl.style.display = 'block';
  if (errorEl) errorEl.style.display = 'none';
  if (contentEl) contentEl.style.display = 'none';

  urgeSecondsRemaining = 60;
  updateUrgeTimerDisplay();

  const payload = {
    mode: 'urge',
    goals: appState.goals,
    todayData: appState.data[getTodayString()] || {}
  };

  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw new Error('API connection error');
    const data = await res.json();
    populateUrgeData(data);
  } catch (err) {
    console.warn('[Urge AI Warning]:', err.message);
    populateUrgeData({
      message: "Notice the craving in your chest or fingertips—this is just a temporary dopamine wave, not an order you have to follow.",
      activity: "Stand up, drink a cool glass of water, and look out the nearest window at the sky.",
      breathing_steps: [
        "Inhale slowly through your nose for 4 seconds",
        "Hold your breath gently for 4 seconds",
        "Exhale smoothly through your mouth for 6 seconds"
      ]
    });
  } finally {
    if (loadingEl) loadingEl.style.display = 'none';
    if (contentEl) contentEl.style.display = 'block';

    // Start 60-second countdown
    clearInterval(urgeIntervalId);
    urgeIntervalId = setInterval(() => {
      if (urgeSecondsRemaining > 0) {
        urgeSecondsRemaining--;
        updateUrgeTimerDisplay();
      } else {
        clearInterval(urgeIntervalId);
        finishUrgeIntervention();
      }
    }, 1000);
  }
}

function populateUrgeData(data) {
  const msgEl = document.getElementById('urgeMessage');
  const actEl = document.getElementById('urgeActivity');
  const stepsContainer = document.getElementById('urgeBreathingSteps');

  if (msgEl) msgEl.textContent = data.message || 'Notice the craving—it will pass like a cloud in the wind.';
  if (actEl) actEl.textContent = data.activity || 'Drink a glass of cold water and stretch your shoulders.';

  if (stepsContainer && Array.isArray(data.breathing_steps)) {
    stepsContainer.innerHTML = data.breathing_steps.map((step, idx) => `
      <div class="breath-step-item">
        <span class="step-num">${idx + 1}</span>
        <span>${escapeHtml(step)}</span>
      </div>
    `).join('');
  }
}

function updateUrgeTimerDisplay() {
  const displayEl = document.getElementById('urgeTimerNumbers');
  if (displayEl) {
    const s = urgeSecondsRemaining;
    displayEl.textContent = `00:${String(s).padStart(2, '0')}`;
  }
}

function finishUrgeIntervention() {
  clearInterval(urgeIntervalId);
  closeUrgeModal();
  playZenChime();

  // Log as a 1-minute detox session
  const newSession = {
    id: 'detox_urge_' + Date.now(),
    date: getTodayString(),
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    duration: 1,
    status: 'Impulse Reset'
  };

  if (!appState.detoxLog) appState.detoxLog = [];
  appState.detoxLog.unshift(newSession);
  safeStorageSet(STORAGE_KEYS.DETOX_LOG, appState.detoxLog);

  renderDetoxLog();
  renderTodayView();
  showToast('⚡ Impulsive urge overcome! +1m mindful detox logged.', '🌱');
}

function closeUrgeModal() {
  clearInterval(urgeIntervalId);
  const modal = document.getElementById('urgeModal');
  if (modal) modal.classList.remove('active');
}

// ----------------------------------------------------------------------------
// 4. SUGGEST MY LIMITS (GOALS VIEW)
// ----------------------------------------------------------------------------
let suggestedLimitsCache = null;

function initSetupFeature() {
  const triggerBtn = document.getElementById('suggestLimitsBtn');
  const closeBtn = document.getElementById('closeSetupModalBtn');
  const cancelBtn = document.getElementById('cancelSetupBtn');
  const applyBtn = document.getElementById('applySetupBtn');
  const retryBtn = document.getElementById('retrySetupBtn');

  if (triggerBtn) triggerBtn.addEventListener('click', openSetupModal);
  if (closeBtn) closeBtn.addEventListener('click', closeSetupModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeSetupModal);
  if (applyBtn) applyBtn.addEventListener('click', applySuggestedLimits);
  if (retryBtn) retryBtn.addEventListener('click', submitSetupLimits);
}

function openSetupModal() {
  const modal = document.getElementById('setupModal');
  const form = document.getElementById('setupForm');
  const loading = document.getElementById('setupLoadingState');
  const error = document.getElementById('setupErrorState');
  const preview = document.getElementById('setupPreviewContainer');

  if (modal) modal.classList.add('active');
  if (form) form.style.display = 'block';
  if (loading) loading.style.display = 'none';
  if (error) error.style.display = 'none';
  if (preview) preview.style.display = 'none';
}

function closeSetupModal() {
  const modal = document.getElementById('setupModal');
  if (modal) modal.classList.remove('active');
}

async function submitSetupLimits() {
  const wakeTime = document.getElementById('setupWakeTime')?.value || '07:00';
  const sleepTime = document.getElementById('setupSleepTime')?.value || '23:00';
  const workHours = document.getElementById('setupWorkHours')?.value || '8 hours';
  const topApps = document.getElementById('setupTopApps')?.value || 'Instagram, YouTube, TikTok';

  const form = document.getElementById('setupForm');
  const loading = document.getElementById('setupLoadingState');
  const error = document.getElementById('setupErrorState');
  const errorMsg = document.getElementById('setupErrorMessage');
  const preview = document.getElementById('setupPreviewContainer');

  if (!checkAiCooldown()) return;

  if (form) form.style.display = 'none';
  if (loading) loading.style.display = 'block';
  if (error) error.style.display = 'none';
  if (preview) preview.style.display = 'none';

  const payload = {
    mode: 'setup',
    inputs: { wakeTime, sleepTime, workHours, topApps }
  };

  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw new Error('Could not calculate schedule limits');
    const data = await res.json();
    suggestedLimitsCache = data;
    renderSetupPreview(data);

    if (loading) loading.style.display = 'none';
    if (preview) preview.style.display = 'block';
  } catch (err) {
    console.warn('[Setup AI Warning]:', err.message);
    if (loading) loading.style.display = 'none';
    if (error && errorMsg) {
      error.style.display = 'flex';
      errorMsg.textContent = `${err.message}. Reviewing offline suggested limits.`;
    }
    // Heuristic fallback
    suggestedLimitsCache = {
      limits: { social: 45, entertainment: 60, study: 120, other: 45 },
      weekly_reduction_percent: 10,
      reasoning: "These boundaries shield your primary work blocks and protect the hour before bedtime from blue-light disruption."
    };
    renderSetupPreview(suggestedLimitsCache);
    if (preview) preview.style.display = 'block';
  }
}

function renderSetupPreview(data) {
  const limits = data.limits || { social: 45, entertainment: 60, study: 120, other: 45 };
  const soc = document.getElementById('previewSocialLimit');
  const ent = document.getElementById('previewEntLimit');
  const stu = document.getElementById('previewStudyLimit');
  const oth = document.getElementById('previewOtherLimit');
  const red = document.getElementById('previewReductionPercent');
  const reason = document.getElementById('setupReasoningText');

  if (soc) soc.textContent = `${limits.social}m`;
  if (ent) ent.textContent = `${limits.entertainment}m`;
  if (stu) stu.textContent = `${limits.study}m`;
  if (oth) oth.textContent = `${limits.other}m`;
  if (red) red.textContent = `${data.weekly_reduction_percent || 10}% / week`;
  if (reason) reason.textContent = data.reasoning || 'Personalized schedule balance.';
}

function applySuggestedLimits() {
  if (!suggestedLimitsCache || !suggestedLimitsCache.limits) return;
  const l = suggestedLimitsCache.limits;

  if (appState.goals) {
    appState.goals.social = l.social || 45;
    appState.goals.entertainment = l.entertainment || 60;
    appState.goals.study = l.study || 120;
    appState.goals.other = l.other || 45;
    if (suggestedLimitsCache.weekly_reduction_percent) {
      appState.goals.reductionPercent = suggestedLimitsCache.weekly_reduction_percent;
    }
  }

  safeStorageSet(STORAGE_KEYS.GOALS, appState.goals);
  renderGoalsView();
  renderTodayView();
  closeSetupModal();
  showToast('✨ AI suggested limits applied!', '🎯');
}

// ----------------------------------------------------------------------------
// 5. PERSONALISE MY CHECKLIST (CHECKLIST VIEW)
// ----------------------------------------------------------------------------
let suggestedChecklistItems = [];

function initChecklistAiFeature() {
  const triggerBtn = document.getElementById('personaliseChecklistBtn');
  const closeBtn = document.getElementById('closeChecklistModalBtn');
  const cancelBtn = document.getElementById('cancelChecklistBtn');
  const applyBtn = document.getElementById('applyChecklistBtn');
  const retryBtn = document.getElementById('retryChecklistBtn');

  if (triggerBtn) triggerBtn.addEventListener('click', generatePersonalizedChecklist);
  if (closeBtn) closeBtn.addEventListener('click', closeChecklistModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeChecklistModal);
  if (applyBtn) applyBtn.addEventListener('click', applyPersonalizedChecklist);
  if (retryBtn) retryBtn.addEventListener('click', generatePersonalizedChecklist);
}

function closeChecklistModal() {
  const modal = document.getElementById('checklistModal');
  if (modal) modal.classList.remove('active');
}

async function generatePersonalizedChecklist() {
  const modal = document.getElementById('checklistModal');
  const loading = document.getElementById('checklistLoadingState');
  const error = document.getElementById('checklistErrorState');
  const errorMsg = document.getElementById('checklistErrorMessage');
  const preview = document.getElementById('checklistPreviewContainer');

  if (modal) modal.classList.add('active');
  if (loading) loading.style.display = 'block';
  if (error) error.style.display = 'none';
  if (preview) preview.style.display = 'none';

  if (!checkAiCooldown()) {
    if (loading) loading.style.display = 'none';
    closeChecklistModal();
    return;
  }

  const payload = {
    mode: 'checklist',
    topApps: 'Social Media & Entertainment feeds',
    goals: appState.goals,
    history: get14DayHistory()
  };

  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw new Error('Could not formulate habit checklist');
    const data = await res.json();
    suggestedChecklistItems = Array.isArray(data.items) ? data.items : generateFallbackChecklistItems();
    renderChecklistPreview(suggestedChecklistItems);

    if (loading) loading.style.display = 'none';
    if (preview) preview.style.display = 'block';
  } catch (err) {
    console.warn('[Checklist AI Warning]:', err.message);
    if (loading) loading.style.display = 'none';
    if (error && errorMsg) {
      error.style.display = 'flex';
      errorMsg.textContent = `${err.message}. Showing offline recommendations.`;
    }
    suggestedChecklistItems = generateFallbackChecklistItems();
    renderChecklistPreview(suggestedChecklistItems);
    if (preview) preview.style.display = 'block';
  }
}

function renderChecklistPreview(items) {
  const listEl = document.getElementById('checklistPreviewList');
  if (!listEl) return;

  listEl.innerHTML = items.map(item => `
    <div class="habit-preview-card">
      <div>
        <span class="habit-preview-group-badge ${item.group === 'notifications' ? 'group-notif' : 'group-env'}">
          ${item.group === 'notifications' ? 'Notification Control' : 'Environment Design'}
        </span>
        <h4 class="habit-preview-title">${escapeHtml(item.title)}</h4>
        <p class="habit-preview-desc">${escapeHtml(item.desc)}</p>
      </div>
    </div>
  `).join('');
}

function applyPersonalizedChecklist() {
  if (!suggestedChecklistItems || suggestedChecklistItems.length === 0) return;

  suggestedChecklistItems.forEach(item => {
    appState.checklist.push({
      id: 'ai-habit-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
      group: item.group || 'environment',
      title: item.title,
      desc: item.desc,
      done: false
    });
  });

  safeStorageSet(STORAGE_KEYS.CHECKLIST, appState.checklist);
  renderChecklistView();
  closeChecklistModal();
  showToast('✓ 6 tailored habits added to your checklist!', '🌱');
}

function generateFallbackChecklistItems() {
  return [
    { group: 'notifications', title: 'Silence non-human notifications', desc: 'Turn off all social media likes, comments, and algorithm badges.' },
    { group: 'notifications', title: 'Schedule automated DND', desc: 'Activate Do Not Disturb from 9:30 PM until 8:00 AM daily.' },
    { group: 'notifications', title: 'Enable Grayscale Mode', desc: 'Make bright screen icons visually dull and unstimulating.' },
    { group: 'environment', title: 'Charging dock outside bedroom', desc: 'Leave phone to charge in the kitchen or hallway overnight.' },
    { group: 'environment', title: 'Phone sanctuary zones', desc: 'Designate the dining table and bedside table as phone-free zones.' },
    { group: 'environment', title: 'Out of reach during focus', desc: 'Keep phone in your backpack or coat during deep work blocks.' }
  ];
}

// ----------------------------------------------------------------------------
// INITIALIZE ALL AI SUITE LISTENERS IN DOMContentLoaded
// ----------------------------------------------------------------------------
function initAiSuite() {
  initScanFeature();
  initChatFeature();
  initUrgeFeature();
  initSetupFeature();
  initChecklistAiFeature();
}

// Global window exposure for inline onclick handlers
window.addMinutes = addMinutes;
window.setMinutes = setMinutes;
window.saveGoals = saveGoals;
window.toggleDetoxWindow = toggleDetoxWindow;
window.fetchCoachPlan = fetchCoachPlan;
window.toggleChecklistItem = toggleChecklistItem;
window.addCustomHabit = addCustomHabit;
window.sendChatPrompt = sendChatPrompt;
window.submitChatMessage = submitChatMessage;
window.submitSetupLimits = submitSetupLimits;
window.updateScanApp = updateScanApp;
window.removeScanRow = removeScanRow;

function showToast(message, icon = '✨') {
  const toast = document.getElementById('toastNotification');
  const msgEl = document.getElementById('toastMessage');
  const iconEl = document.getElementById('toastIcon');

  if (!toast || !msgEl) return;
  msgEl.textContent = message;
  if (iconEl) iconEl.textContent = icon;

  toast.classList.add('visible');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.classList.remove('visible');
  }, 2400);
}

// ============================================================================
// INITIALIZATION
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
  loadAllDataFromStorage();
  initNavigation();
  initDetoxTimer();

  // Reduction slider live update
  const slider = document.getElementById('reductionSlider');
  const sliderLabel = document.getElementById('reductionPercentLabel');
  if (slider && sliderLabel) {
    slider.addEventListener('input', () => {
      sliderLabel.textContent = `${slider.value}% / week`;
    });
  }

  // Header demo and reset buttons
  const demoBtn = document.getElementById('loadDemoBtn');
  const resetBtn = document.getElementById('resetDataBtn');
  if (demoBtn) demoBtn.addEventListener('click', loadDemoData);
  if (resetBtn) resetBtn.addEventListener('click', resetAllData);

  // Initial render
  renderTodayView();
  renderGoalsView();
  renderChecklistView();
  if (appState.coachPlan) renderCoachPlan(appState.coachPlan);

  // Initialize Gemini AI Suite
  initAiSuite();

  // Initialize App Lock & Gatekeeper
  if (typeof initAppLock === 'function') initAppLock();
});

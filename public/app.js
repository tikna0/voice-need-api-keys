/* ==========================================================================
   Voice Agent — English text-to-speech studio (front end)
   ========================================================================== */

'use strict';

/* --------------------------------------------------------------------------
   Constants
   -------------------------------------------------------------------------- */

const MAX_CHARS = 3000;
const MAX_HISTORY = 10;

// Keep voice ids in sync with ALLOWED_VOICES in server.py.
const VOICE_CATALOG = [
  { id: 'en-US-AvaNeural', name: 'Ava', region: 'US', regionLabel: 'American English', gender: 'F', genderLabel: 'Female', tagline: 'Warm & expressive', tone: 'lime' },
  { id: 'en-US-AndrewNeural', name: 'Andrew', region: 'US', regionLabel: 'American English', gender: 'M', genderLabel: 'Male', tagline: 'Warm & confident', tone: 'sky' },
  { id: 'en-US-EmmaNeural', name: 'Emma', region: 'US', regionLabel: 'American English', gender: 'F', genderLabel: 'Female', tagline: 'Cheerful & clear', tone: 'peach' },
  { id: 'en-US-BrianNeural', name: 'Brian', region: 'US', regionLabel: 'American English', gender: 'M', genderLabel: 'Male', tagline: 'Casual & sincere', tone: 'mint' },
  { id: 'en-US-AriaNeural', name: 'Aria', region: 'US', regionLabel: 'American English', gender: 'F', genderLabel: 'Female', tagline: 'Confident & polished', tone: 'lilac' },
  { id: 'en-US-GuyNeural', name: 'Guy', region: 'US', regionLabel: 'American English', gender: 'M', genderLabel: 'Male', tagline: 'Bold storyteller', tone: 'gold' },
  { id: 'en-GB-HollieNeural', name: 'Hollie', region: 'UK', regionLabel: 'British English', gender: 'F', genderLabel: 'Female', tagline: 'Friendly & bright', tone: 'peach' },
  { id: 'en-GB-OliverNeural', name: 'Oliver', region: 'UK', regionLabel: 'British English', gender: 'M', genderLabel: 'Male', tagline: 'Calm & articulate', tone: 'sky' },
  { id: 'en-AU-NatashaNeural', name: 'Natasha', region: 'AU', regionLabel: 'Australian English', gender: 'F', genderLabel: 'Female', tagline: 'Friendly & upbeat', tone: 'lime' },
  { id: 'en-AU-WilliamMultilingualNeural', name: 'William', region: 'AU', regionLabel: 'Australian English', gender: 'M', genderLabel: 'Male', tagline: 'Easygoing & friendly', tone: 'mint' },
  { id: 'en-CA-ClaraNeural', name: 'Clara', region: 'CA', regionLabel: 'Canadian English', gender: 'F', genderLabel: 'Female', tagline: 'Warm & clear', tone: 'lilac' },
  { id: 'en-CA-LiamNeural', name: 'Liam', region: 'CA', regionLabel: 'Canadian English', gender: 'M', genderLabel: 'Male', tagline: 'Friendly & positive', tone: 'gold' },
  { id: 'en-IE-EmilyNeural', name: 'Emily', region: 'IE', regionLabel: 'Irish English', gender: 'F', genderLabel: 'Female', tagline: 'Soft & melodic', tone: 'peach' },
  { id: 'en-IN-NeerjaExpressiveNeural', name: 'Neerja', region: 'IN', regionLabel: 'Indian English', gender: 'F', genderLabel: 'Female', tagline: 'Expressive & warm', tone: 'lime' },
  { id: 'en-NZ-MollyNeural', name: 'Molly', region: 'NZ', regionLabel: 'New Zealand English', gender: 'F', genderLabel: 'Female', tagline: 'Friendly & upbeat', tone: 'sky' },
];

const REGION_GROUPS = {
  all: null,
  us: ['US'],
  uk: ['UK'],
  au: ['AU'],
  more: ['CA', 'IE', 'IN', 'NZ'],
};

const PRESETS = {
  natural: { speed: 1, pitch: 0 },
  story: { speed: 0.9, pitch: -2 },
  bright: { speed: 1.1, pitch: 4 },
  calm: { speed: 0.85, pitch: -3 },
};

const SAMPLES = {
  welcome: "Welcome to the show! Today we're talking about the small habits that quietly change everything. Stick around, because the next few minutes might just change your routine for good.",
  story: "It was the kind of morning that felt like a secret. The streets were quiet, the bakery lights were just coming on, and for the first time in weeks, Maya wasn't afraid of what came next.",
  ad: 'Meet Lumen: the tiny lamp that turns any desk into a getaway. Three brightness settings, zero clutter, and up to thirty hours of battery life. Bright ideas start here.',
  calm: "Take a slow breath in. Hold it for a moment. Now let it go. You don't have to solve everything today. One small step is enough.",
};

const DEFAULT_TEXT = "Hello! I'm your new voice agent. Type anything you'd like me to say, and I'll read it aloud in warm, natural English.";

const STORAGE = {
  draft: 'voiceagent.draft.v1',
  voice: 'voiceagent.voice.v1',
  settings: 'voiceagent.settings.v1',
  history: 'voiceagent.history.v1',
  skill: 'voiceagent.skill.v1',
  preferences: 'voiceagent.preferences.v1',
};

// The bundled starting point lives in /skill-template.js (window.SKILL_TEMPLATE).
const SKILL_PLACEHOLDER_RE = /\[[^[\]\n]+\]/g;
const SKILL_BLANK_NAME = '[YOUR NAME]';
const SKILL_INTRO_PREFIX = 'You are writing for ';

function getSkillTemplate() {
  const raw = typeof window.SKILL_TEMPLATE === 'string' ? window.SKILL_TEMPLATE : '';
  return raw.replace(/\r\n?/g, '\n');
}

const ICON_PLAY_SMALL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5L8 5.5Z"/></svg>';
const ICON_PAUSE_SMALL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5.5" width="4" height="13" rx="1.2"/><rect x="13.5" y="5.5" width="4" height="13" rx="1.2"/></svg>';

const FEMALE_HINTS = ['female', 'woman', 'zira', 'aria', 'jenny', 'samantha', 'victoria', 'karen', 'moira', 'tessa', 'susan', 'hazel', 'catherine', 'linda', 'heather', 'sonia', 'libby', 'maisie', 'ava', 'emma', 'michelle', 'sara', 'nancy', 'cora', 'elizabeth', 'monica', 'paulina', 'amelie', 'google us english', 'microsoft aria'];
const MALE_HINTS = ['male', 'man', 'david', 'mark', 'george', 'james', 'daniel', 'alex', 'fred', 'guy', 'ryan', 'thomas', 'oliver', 'william', 'liam', 'brian', 'andrew', 'eric', 'roger', 'steffan', 'christopher', 'gordon', 'aaron', 'arthur', 'tom', 'google uk english male'];

/* --------------------------------------------------------------------------
   DOM references
   -------------------------------------------------------------------------- */

const $ = (id) => document.getElementById(id);

const els = {
  enginePill: $('enginePill'),
  engineText: $('engineText'),
  engineNotice: $('engineNotice'),
  engineNoticeText: $('engineNoticeText'),
  shortcutsBtn: $('shortcutsBtn'),
  settingsBtn: $('settingsBtn'),
  settingsDialog: $('settingsDialog'),
  closeSettingsBtn: $('closeSettingsBtn'),
  settingsGeneralTab: $('settingsGeneralTab'),
  settingsApiKeysTab: $('settingsApiKeysTab'),
  settingsGeneralPanel: $('settingsGeneralPanel'),
  settingsApiKeysPanel: $('settingsApiKeysPanel'),
  speechProvider: $('speechProvider'),
  elevenLabsKey: $('elevenLabsKey'),
  loadElevenLabsVoicesBtn: $('loadElevenLabsVoicesBtn'),
  clearElevenLabsKeyBtn: $('clearElevenLabsKeyBtn'),
  elevenLabsVoice: $('elevenLabsVoice'),
  apiKeyStatus: $('apiKeyStatus'),
  reduceMotion: $('reduceMotion'),
  voiceSkillBtn: $('voiceSkillBtn'),
  profileChip: $('profileChip'),
  profileAvatar: $('profileAvatar'),
  profileName: $('profileName'),

  composerCard: $('composerCard'),
  scriptInput: $('scriptInput'),
  draftHint: $('draftHint'),
  clearTextBtn: $('clearTextBtn'),
  charCount: $('charCount'),
  normalizationCount: $('normalizationCount'),
  normalizationHint: $('normalizationHint'),
  normalizationList: $('normalizationList'),
  generateBtn: $('generateBtn'),
  generateLabel: $('generateLabel'),
  errorBanner: $('errorBanner'),
  errorText: $('errorText'),
  errorDismiss: $('errorDismiss'),

  playerCard: $('playerCard'),
  playerEmpty: $('playerEmpty'),
  emptyWave: $('emptyWave'),
  playerLoading: $('playerLoading'),
  playerLoadingText: $('playerLoadingText'),
  playerBody: $('playerBody'),
  nowLabel: $('nowLabel'),
  nowTitle: $('nowTitle'),
  nowSub: $('nowSub'),
  playerEngineBadge: $('playerEngineBadge'),
  downloadBtn: $('downloadBtn'),
  waveWrap: document.querySelector('.wave-wrap'),
  waveCanvas: $('waveCanvas'),
  waveTooltip: $('waveTooltip'),
  playBtn: $('playBtn'),
  backBtn: $('backBtn'),
  fwdBtn: $('fwdBtn'),
  stopBtn: $('stopBtn'),
  curTime: $('curTime'),
  totalTime: $('totalTime'),
  transcript: $('transcript'),
  transcriptHint: $('transcriptHint'),

  voiceCount: $('voiceCount'),
  selectedVoice: $('selectedVoice'),
  regionFilters: $('regionFilters'),
  voiceGrid: $('voiceGrid'),

  presets: $('presets'),
  resetDeliveryBtn: $('resetDeliveryBtn'),
  speedRange: $('speedRange'),
  speedOut: $('speedOut'),
  pitchRange: $('pitchRange'),
  pitchOut: $('pitchOut'),

  historyList: $('historyList'),
  historyEmpty: $('historyEmpty'),
  clearHistoryBtn: $('clearHistoryBtn'),

  toast: $('toast'),
  infoDialog: $('infoDialog'),
  closeInfoBtn: $('closeInfoBtn'),
  closeInfoBtn2: $('closeInfoBtn2'),

  skillDialog: $('skillDialog'),
  closeSkillBtn: $('closeSkillBtn'),
  skillName: $('skillName'),
  skillEditor: $('skillEditor'),
  skillProgressText: $('skillProgressText'),
  skillProgressBar: $('skillProgressBar'),
  skillProgressFill: $('skillProgressFill'),
  skillSavedHint: $('skillSavedHint'),
  resetSkillBtn: $('resetSkillBtn'),
  copySkillBtn: $('copySkillBtn'),
  downloadSkillBtn: $('downloadSkillBtn'),
  skillStatus: $('skillStatus'),
};

/* --------------------------------------------------------------------------
   State
   -------------------------------------------------------------------------- */

const state = {
  selectedVoiceId: VOICE_CATALOG[0].id,
  speechProvider: 'edge',
  elevenLabsKey: '',
  elevenLabsVoices: [],
  filter: 'all',
  speed: 1,
  pitch: 0,
  preset: 'natural',
  preferences: {
    theme: 'light',
    reduceMotion: false,
    returnFocus: null,
  },

  isGenerating: false,
  backendOnline: false,
  engineChecked: false,
  engineReady: null,

  current: null,
  audioMode: 'none', // 'none' | 'studio' | 'browser'
  playing: false,
  ended: false,
  pausedByUser: false,
  activeWordIndex: -1,
  wordEls: [],

  history: [],
  blobCache: new Map(),
  requestSeq: 0,

  draftTimer: null,
  draftHintTimer: null,
  toastTimer: null,
  historyLoading: false,

  browser: {
    token: 0,
    utterance: null,
    payload: null,
    words: [],
    estimatedMs: 0,
    offsetMs: 0,
    startedAt: 0,
    paused: false,
    sawBoundary: false,
  },

  skill: {
    text: '',
    name: '',
    saveTimer: null,
    hintTimer: null,
    resetTimer: null,
    statusTimer: null,
  },
};

const audio = new Audio();
audio.preload = 'auto';

let audioCtx = null;
let analyser = null;
let freqData = null;
let audioGraphFailed = false;

function shouldReduceMotion() {
  const systemReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return systemReduced || state.preferences.reduceMotion;
}

const wave = {
  bars: [],
  count: 0,
  width: 0,
  step: 1,
  barW: 3,
  key: '',
  hoverIndex: -1,
  dragging: false,
  dragFraction: 0,
  raf: 0,
};

/* --------------------------------------------------------------------------
   Small utilities
   -------------------------------------------------------------------------- */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function pad2(number) {
  return String(number).padStart(2, '0');
}

function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${pad2(seconds)}`;
}

function formatSpeed(speed) {
  return `${Number(speed).toFixed(2).replace(/0$/, '')}×`;
}

function formatPitch(pitch) {
  const rounded = Math.round(Number(pitch) || 0);
  return `${rounded > 0 ? '+' : ''}${rounded} Hz`;
}

function formatRelative(timestamp) {
  const then = Number(timestamp) || 0;
  const seconds = Math.max(0, (Date.now() - then) / 1000);
  if (seconds < 45) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 86400 * 7) return `${Math.floor(seconds / 86400)}d ago`;
  try {
    return new Date(then).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return 'earlier';
  }
}

function makeTitle(text) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return 'Untitled take';
  let title = words.slice(0, 7).join(' ');
  if (words.length > 7) title += '…';
  if (title.length > 54) title = `${title.slice(0, 53).trimEnd()}…`;
  return title;
}

function slugify(value) {
  const slug = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'take';
}

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage can be unavailable (private mode) — the studio still works */
  }
}

function readJSON(key, fallback) {
  const raw = safeGet(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  safeSet(key, JSON.stringify(value));
}

function nextFrame() {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

class StudioError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'StudioError';
    this.userMessage = message;
    this.sessionFallback = !!options.sessionFallback;
    this.network = !!options.network;
  }
}

function voiceById(id) {
  return VOICE_CATALOG.find((voice) => voice.id === id) || null;
}

function getSelectedVoice() {
  return voiceById(state.selectedVoiceId) || VOICE_CATALOG[0];
}

function detectPreset(speed, pitch) {
  const match = Object.keys(PRESETS).find((key) => {
    const preset = PRESETS[key];
    return Math.abs(preset.speed - speed) < 0.0001 && preset.pitch === pitch;
  });
  return match || null;
}

function applyPreferences() {
  const systemDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const theme = state.preferences.theme === 'system'
    ? (systemDark ? 'dark' : 'light')
    : state.preferences.theme;
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.classList.toggle('reduce-motion', shouldReduceMotion());
  document.querySelectorAll('input[name="theme"]').forEach((input) => {
    input.checked = input.value === state.preferences.theme;
  });
  els.reduceMotion.checked = state.preferences.reduceMotion;
}

function loadPreferences() {
  const stored = readJSON(STORAGE.preferences, {});
  if (stored && typeof stored === 'object') {
    if (['system', 'light', 'dark'].includes(stored.theme)) {
      state.preferences.theme = stored.theme;
    }
    if (typeof stored.reduceMotion === 'boolean') {
      state.preferences.reduceMotion = stored.reduceMotion;
    }
  }
  applyPreferences();
}

function savePreferences() {
  writeJSON(STORAGE.preferences, {
    theme: state.preferences.theme,
    reduceMotion: state.preferences.reduceMotion,
  });
}

function loadStoredState() {
  const storedVoice = safeGet(STORAGE.voice);
  if (storedVoice === null) {
    state.selectedVoiceId = VOICE_CATALOG[0].id;
  } else {
    state.selectedVoiceId = storedVoice; // read raw text, not JSON
  }
  if (!voiceById(state.selectedVoiceId)) state.selectedVoiceId = VOICE_CATALOG[0].id;

  const storedSettings = readJSON(STORAGE.settings, null);
  if (storedSettings && typeof storedSettings === 'object') {
    const speed = Number(storedSettings.speed);
    const pitch = Number(storedSettings.pitch);
    if (Number.isFinite(speed) && speed >= 0.5 && speed <= 1.5) state.speed = Math.round(speed * 20) / 20;
    if (Number.isFinite(pitch) && pitch >= -15 && pitch <= 15) state.pitch = Math.round(pitch);
    state.preset = detectPreset(state.speed, state.pitch);
  }

  const storedDraft = safeGet(STORAGE.draft);
  els.scriptInput.value = storedDraft === null ? DEFAULT_TEXT : storedDraft;
}

/* --------------------------------------------------------------------------
   Voice panel
   -------------------------------------------------------------------------- */

function renderVoiceGrid() {
  const regions = REGION_GROUPS[state.filter] || null;
  const visible = VOICE_CATALOG.filter((voice) => !regions || regions.includes(voice.region));

  els.voiceCount.textContent = `${visible.length} voice${visible.length === 1 ? '' : 's'}`;
  els.voiceGrid.innerHTML = '';

  const fragment = document.createDocumentFragment();
  visible.forEach((voice) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'voice-tile';
    tile.dataset.voice = voice.id;
    tile.setAttribute('role', 'option');
    tile.setAttribute('aria-selected', 'false');
    tile.title = `${voice.name} — ${voice.tagline} (${voice.regionLabel})`;

    const avatar = document.createElement('span');
    avatar.className = `voice-avatar tone-${voice.tone}`;
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = voice.name.charAt(0);

    const info = document.createElement('span');
    info.className = 'voice-tile-info';
    const name = document.createElement('span');
    name.className = 'voice-tile-name';
    name.textContent = voice.name;
    const meta = document.createElement('span');
    meta.className = 'voice-tile-meta';
    meta.textContent = `${voice.region} · ${voice.genderLabel}`;
    info.append(name, meta);

    const check = document.createElement('span');
    check.className = 'tile-check';
    check.setAttribute('aria-hidden', 'true');
    check.innerHTML = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"></path></svg>';

    tile.append(avatar, info, check);
    tile.addEventListener('click', () => selectVoice(voice.id));
    fragment.appendChild(tile);
  });

  els.voiceGrid.appendChild(fragment);
  syncVoiceSelectionUI();
}

function syncVoiceSelectionUI() {
  els.voiceGrid.querySelectorAll('.voice-tile').forEach((tile) => {
    const selected = tile.dataset.voice === state.selectedVoiceId;
    tile.classList.toggle('is-selected', selected);
    tile.setAttribute('aria-selected', selected ? 'true' : 'false');
  });
  renderSelectedVoice();
}

function renderSelectedVoice() {
  const voice = getSelectedVoice();
  els.selectedVoice.innerHTML = '';

  const avatar = document.createElement('span');
  avatar.className = `selected-avatar tone-${voice.tone}`;
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = voice.name.charAt(0);

  const info = document.createElement('div');
  info.className = 'selected-info';

  const nameRow = document.createElement('div');
  nameRow.className = 'selected-name-row';
  const name = document.createElement('strong');
  name.textContent = voice.name;
  const genderTag = document.createElement('span');
  genderTag.className = 'selected-tag';
  genderTag.textContent = voice.genderLabel;
  const regionTag = document.createElement('span');
  regionTag.className = 'selected-tag';
  regionTag.textContent = voice.region;
  nameRow.append(name, genderTag, regionTag);

  const tagline = document.createElement('p');
  tagline.textContent = `${voice.tagline} · ${voice.regionLabel}`;
  info.append(nameRow, tagline);

  const spark = document.createElement('span');
  spark.className = 'selected-spark';
  spark.setAttribute('aria-hidden', 'true');
  [7, 16, 22, 11, 6].forEach((height) => {
    const bar = document.createElement('i');
    bar.style.setProperty('--h', `${height}px`);
    spark.appendChild(bar);
  });

  els.selectedVoice.append(avatar, info, spark);
}

function selectVoice(id) {
  if (!voiceById(id) || id === state.selectedVoiceId) return;
  state.selectedVoiceId = id;
  safeSet(STORAGE.voice, id);
  syncVoiceSelectionUI();

  if (!shouldReduceMotion() && typeof els.selectedVoice.animate === 'function') {
    els.selectedVoice.animate(
      [{ transform: 'translateY(2px)', opacity: 0.75 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
    );
  }
}

function setRegionFilter(filter) {
  if (!(filter in REGION_GROUPS) || filter === state.filter) return;
  state.filter = filter;
  els.regionFilters.querySelectorAll('.filter-chip').forEach((chip) => {
    const active = chip.dataset.region === filter;
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  renderVoiceGrid();
}

/* --------------------------------------------------------------------------
   Delivery settings
   -------------------------------------------------------------------------- */

function updateRangeFill(input) {
  const min = Number(input.min);
  const max = Number(input.max);
  const value = Number(input.value);
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 50;
  input.style.setProperty('--fill', `${pct}%`);
}

function saveSettings() {
  writeJSON(STORAGE.settings, { speed: state.speed, pitch: state.pitch });
}

function applySettingsUI(persist = true) {
  els.speedRange.value = String(state.speed);
  els.pitchRange.value = String(state.pitch);
  els.speedOut.textContent = formatSpeed(state.speed);
  els.pitchOut.textContent = formatPitch(state.pitch);
  updateRangeFill(els.speedRange);
  updateRangeFill(els.pitchRange);

  els.presets.querySelectorAll('.preset').forEach((button) => {
    const active = button.dataset.preset === state.preset;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  if (persist) saveSettings();
}

function setPreset(name) {
  const preset = PRESETS[name];
  if (!preset) return;
  state.speed = preset.speed;
  state.pitch = preset.pitch;
  state.preset = name;
  applySettingsUI();
}

function resetDelivery() {
  setPreset('natural');
}

/* --------------------------------------------------------------------------
   Draft + character count
   -------------------------------------------------------------------------- */

function updateCharCount() {
  const length = els.scriptInput.value.length;
  els.charCount.textContent = `${length.toLocaleString('en-US')} / ${MAX_CHARS.toLocaleString('en-US')}`;
  els.charCount.classList.toggle('is-near', length >= MAX_CHARS * 0.9 && length < MAX_CHARS);
  els.charCount.classList.toggle('is-limit', length >= MAX_CHARS);
  renderNormalizationReview();
}

function spellEnglishInteger(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0 || number > 999999999999) return null;
  if (number === 0) return 'zero';

  const small = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const scales = ['', 'thousand', 'million', 'billion'];

  function spellGroup(group) {
    const words = [];
    if (group >= 100) {
      words.push(small[Math.floor(group / 100)], 'hundred');
      group %= 100;
    }
    if (group >= 20) {
      words.push(tens[Math.floor(group / 10)]);
      if (group % 10) words.push(small[group % 10]);
    } else if (group > 0) {
      words.push(small[group]);
    }
    return words;
  }

  const groups = [];
  let remainder = number;
  while (remainder > 0) {
    groups.push(remainder % 1000);
    remainder = Math.floor(remainder / 1000);
  }

  const words = [];
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    if (groups[index]) {
      words.push(...spellGroup(groups[index]));
      if (scales[index]) words.push(scales[index]);
    }
  }
  return words.join(' ');
}

function spellEnglishNumber(value) {
  const [integer, fraction] = value.replace(/,/g, '').split('.');
  const whole = spellEnglishInteger(integer);
  if (!whole) return null;
  if (!fraction) return whole;
  const digitNames = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  return `${whole} point ${Array.from(fraction, (digit) => digitNames[Number(digit)]).join(' ')}`;
}

function spellEnglishCurrency(value) {
  const [integer, fraction = ''] = value.replace(/,/g, '').split('.');
  if (fraction.length > 2) return null;
  const dollars = Number(integer);
  if (!Number.isSafeInteger(dollars) || dollars > 999999999999) return null;
  const cents = Number(fraction.padEnd(2, '0'));
  const parts = [];

  if (dollars || !cents) {
    parts.push(`${spellEnglishInteger(integer)} ${dollars === 1 ? 'dollar' : 'dollars'}`);
  }
  if (cents) {
    const centsInWords = spellEnglishInteger(String(cents));
    parts.push(`${centsInWords} ${cents === 1 ? 'cent' : 'cents'}`);
  }
  return parts.join(' and ');
}

function sentenceHasDevanagari(text, index) {
  const left = Math.max(
    text.lastIndexOf('.', index - 1),
    text.lastIndexOf('?', index - 1),
    text.lastIndexOf('!', index - 1),
    text.lastIndexOf('।', index - 1),
    text.lastIndexOf('\n', index - 1),
  ) + 1;
  const rightEdges = ['.', '?', '!', '।', '\n']
    .map((mark) => text.indexOf(mark, index))
    .filter((edge) => edge >= 0);
  const right = rightEdges.length ? Math.min(...rightEdges) : text.length;
  return /[\u0900-\u097f]/u.test(text.slice(left, right));
}

function findNormalizationIssues(text) {
  const findings = [];
  const addFinding = (start, end, kind, suggestion) => {
    if (findings.some((item) => start < item.end && end > item.start)) return;
    const mixedLanguage = sentenceHasDevanagari(text, start);
    findings.push({
      start,
      end,
      original: text.slice(start, end),
      kind,
      suggestion: mixedLanguage ? '' : suggestion,
      mixedLanguage,
    });
  };

  const numberPattern = /\$?[0-9\u0966-\u096F]+(?:,[0-9\u0966-\u096F]{3})*(?:\.[0-9\u0966-\u096F]+)?%?/g;
  let match;
  while ((match = numberPattern.exec(text))) {
    const before = match.index > 0 ? text[match.index - 1] : '';
    const after = text[match.index + match[0].length] || '';
    if (/[\p{L}\p{N}_]/u.test(before) || /[\p{L}\p{N}_]/u.test(after)) continue;
    if ((before === ',' && /[0-9\u0966-\u096F]/.test(text[match.index - 2] || '')) || (after === ',' && /[0-9\u0966-\u096F]/.test(text[match.index + match[0].length + 1] || ''))) continue;

    const numberMatch = match[0].match(/^(\$?)([0-9\u0966-\u096F]+(?:,[0-9\u0966-\u096F]{3})*(?:\.[0-9\u0966-\u096F]+)?)(%)?$/);
    if (!numberMatch) continue;
    const [, currency, numericValue, percent] = numberMatch;
    const mixedLanguage = sentenceHasDevanagari(text, match.index);
    let suggestion = mixedLanguage ? '' : spellEnglishNumber(numericValue);
    if (!suggestion && !mixedLanguage) continue;
    if (currency && suggestion) {
      suggestion = spellEnglishCurrency(numericValue) || `${suggestion} dollars`;
    }
    if (percent && suggestion) suggestion += ' percent';
    addFinding(match.index, match.index + match[0].length, 'Number or symbol', suggestion);
  }

  const abbreviations = {
    'dr.': 'Doctor',
    'mr.': 'Mister',
    'mrs.': 'Misses',
    'ms.': 'Miz',
    'prof.': 'Professor',
    'etc.': 'et cetera',
    'vs.': 'versus',
    'e.g.': 'for example',
    'i.e.': 'that is',
  };
  const abbreviationPattern = /\b(?:Dr|Mr|Mrs|Ms|Prof|etc|vs|e\.g|i\.e)\./gi;
  while ((match = abbreviationPattern.exec(text))) {
    addFinding(match.index, match.index + match[0].length, 'Abbreviation', abbreviations[match[0].toLowerCase()]);
  }

  const symbolWords = { '&': 'and', '@': 'at', '#': 'number', '$': 'dollar', '%': 'percent' };
  const symbolPattern = /[&@#$%]/g;
  while ((match = symbolPattern.exec(text))) {
    addFinding(match.index, match.index + 1, 'Symbol', symbolWords[match[0]]);
  }

  const sentencePattern = /[^.!?।\n]+(?:[.!?।\n]|$)/gu;
  while ((match = sentencePattern.exec(text))) {
    if (!/[\u0900-\u097f]/u.test(match[0])) continue;
    const latinWordPattern = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
    let latinWord;
    while ((latinWord = latinWordPattern.exec(match[0]))) {
      const start = match.index + latinWord.index;
      addFinding(start, start + latinWord[0].length, 'Mixed-script word', '');
    }
  }

  return findings.sort((first, second) => first.start - second.start);
}

function renderNormalizationReview() {
  if (!els.normalizationList) return;

  const text = els.scriptInput.value;
  const findings = findNormalizationIssues(text);
  const visibleFindings = findings.slice(0, 24);
  els.normalizationCount.textContent = `${findings.length} item${findings.length === 1 ? '' : 's'}`;
  els.normalizationList.replaceChildren();

  const hasDevanagari = /[\u0900-\u097f]/u.test(text);
  if (hasDevanagari) {
    els.normalizationHint.textContent = 'Devanagari detected. This studio currently generates English speech only; the preview flags text for review but does not add Hindi voice support.';
  } else if (!text.trim()) {
    els.normalizationHint.textContent = 'Type a script to check numbers, symbols, abbreviations, and mixed-script words.';
  } else if (!findings.length) {
    els.normalizationHint.textContent = 'No common pronunciation issues found. Always listen to the generated take before publishing.';
  } else {
    els.normalizationHint.textContent = 'English suggestions are approximate, especially for years and dates. Review before applying; nothing changes unless you choose Replace.';
  }

  visibleFindings.forEach((finding) => {
    const row = document.createElement('div');
    row.className = 'normalization-item';

    const source = document.createElement('div');
    source.className = 'normalization-source';
    const original = document.createElement('strong');
    original.textContent = finding.original;
    const kind = document.createElement('span');
    kind.textContent = finding.kind;
    source.append(original, kind);

    const replacement = document.createElement('input');
    replacement.type = 'text';
    replacement.value = finding.suggestion;
    replacement.placeholder = finding.mixedLanguage
      ? 'Enter a language-appropriate pronunciation'
      : 'Enter a spoken version';
    replacement.setAttribute('aria-label', `Spoken version for ${finding.original}`);

    const apply = document.createElement('button');
    apply.className = 'normalization-apply';
    apply.type = 'button';
    apply.textContent = 'Replace';
    apply.disabled = !finding.suggestion;
    replacement.addEventListener('input', () => {
      apply.disabled = !replacement.value.trim();
    });
    apply.addEventListener('click', () => {
      const currentText = els.scriptInput.value;
      if (currentText.slice(finding.start, finding.end) !== finding.original) {
        renderNormalizationReview();
        return;
      }
      const spokenVersion = replacement.value.trim();
      if (!spokenVersion) return;
      const updated = `${currentText.slice(0, finding.start)}${spokenVersion}${currentText.slice(finding.end)}`;
      setScriptText(updated, { save: true, flash: true });
    });

    row.append(source, replacement, apply);
    els.normalizationList.appendChild(row);
  });

  if (findings.length > visibleFindings.length) {
    const more = document.createElement('p');
    more.className = 'normalization-hint';
    more.textContent = `Showing the first ${visibleFindings.length} of ${findings.length} items.`;
    els.normalizationList.appendChild(more);
  }
}

function flashDraftSaved() {
  els.draftHint.textContent = 'Draft saved';
  els.draftHint.classList.add('is-visible');
  window.clearTimeout(state.draftHintTimer);
  state.draftHintTimer = window.setTimeout(() => {
    els.draftHint.classList.remove('is-visible');
  }, 1900);
}

function saveDraftNow(flash = false) {
  window.clearTimeout(state.draftTimer);
  state.draftTimer = null;
  safeSet(STORAGE.draft, els.scriptInput.value);
  if (flash) flashDraftSaved();
}

function scheduleDraftSave() {
  window.clearTimeout(state.draftTimer);
  els.draftHint.classList.remove('is-visible');
  state.draftTimer = window.setTimeout(() => {
    state.draftTimer = null;
    safeSet(STORAGE.draft, els.scriptInput.value);
    flashDraftSaved();
  }, 500);
}

function setScriptText(text, { save = true, flash = false } = {}) {
  els.scriptInput.value = text;
  updateCharCount();
  hideError();
  if (save) saveDraftNow(flash);
}

/* --------------------------------------------------------------------------
   History
   -------------------------------------------------------------------------- */

function loadStoredHistory() {
  const stored = readJSON(STORAGE.history, []);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((entry) => entry && typeof entry === 'object' && typeof entry.id === 'string' && typeof entry.text === 'string')
    .slice(0, MAX_HISTORY)
    .map((entry) => {
      const catalogVoice = voiceById(entry.voiceId);
      return {
        id: entry.id,
        text: entry.text,
        title: typeof entry.title === 'string' && entry.title ? entry.title : makeTitle(entry.text),
        voiceId: typeof entry.voiceId === 'string' ? entry.voiceId : '',
        voiceName: entry.voiceName || (catalogVoice && catalogVoice.name) || 'Voice',
        voiceTone: entry.voiceTone || (catalogVoice && catalogVoice.tone) || 'lime',
        provider: entry.provider === 'elevenlabs' ? 'elevenlabs' : 'edge',
        rate: Number(entry.rate) || 0,
        pitch: Number(entry.pitch) || 0,
        speed: Number(entry.speed) || 1,
        durationMs: Number(entry.durationMs) || 0,
        words: Array.isArray(entry.words) ? entry.words : [],
        audioUrl: typeof entry.audioUrl === 'string' ? entry.audioUrl : null,
        engine: entry.engine === 'browser' ? 'browser' : 'studio',
        createdAt: Number(entry.createdAt) || Date.now(),
      };
    });
}

function persistHistory() {
  writeJSON(STORAGE.history, state.history);
}

function upsertHistory(entry) {
  const catalogVoice = voiceById(entry.voiceId);
  const cleaned = {
    id: entry.id,
    text: entry.text,
    title: entry.title || makeTitle(entry.text),
    voiceId: entry.voiceId,
    voiceName: entry.voiceName || (catalogVoice && catalogVoice.name) || 'Voice',
    voiceTone: entry.voiceTone || (catalogVoice && catalogVoice.tone) || 'lime',
    provider: entry.provider === 'elevenlabs' ? 'elevenlabs' : 'edge',
    rate: Number(entry.rate) || 0,
    pitch: Number(entry.pitch) || 0,
    speed: Number(entry.speed) || 1,
    durationMs: Number(entry.durationMs) || 0,
    words: Array.isArray(entry.words) ? entry.words : [],
    audioUrl: entry.audioUrl || null,
    engine: entry.engine === 'browser' ? 'browser' : 'studio',
    createdAt: Date.now(),
  };
  state.history = [cleaned, ...state.history.filter((item) => item.id !== cleaned.id)].slice(0, MAX_HISTORY);
  persistHistory();
  renderHistory();
  updateHistoryRowStates();
}

function renderHistory() {
  els.historyList.innerHTML = '';
  const hasHistory = state.history.length > 0;
  els.historyEmpty.hidden = hasHistory;
  els.clearHistoryBtn.hidden = !hasHistory;

  const fragment = document.createDocumentFragment();
  state.history.forEach((entry) => {
    const catalogVoice = voiceById(entry.voiceId);
    const tone = entry.voiceTone || (catalogVoice && catalogVoice.tone) || 'lime';
    const name = entry.voiceName || (catalogVoice && catalogVoice.name) || 'Voice';

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'history-item';
    row.dataset.historyId = entry.id;

    const avatar = document.createElement('span');
    avatar.className = `history-avatar tone-${tone}`;
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = name.trim().charAt(0).toUpperCase() || 'V';

    const copy = document.createElement('span');
    copy.className = 'history-copy';
    const title = document.createElement('span');
    title.className = 'history-title';
    title.textContent = entry.title;
    const meta = document.createElement('span');
    meta.className = 'history-meta';
    meta.textContent = `${name} · ${formatTime(entry.durationMs)} · ${formatRelative(entry.createdAt)}`;
    copy.append(title, meta);

    const play = document.createElement('span');
    play.className = 'history-play';
    play.setAttribute('aria-hidden', 'true');
    play.innerHTML = ICON_PLAY_SMALL;

    row.append(avatar, copy, play);
    fragment.appendChild(row);
  });

  els.historyList.appendChild(fragment);
  updateHistoryRowStates();
}

function updateHistoryRowStates() {
  const currentId = state.current ? state.current.historyId : null;
  els.historyList.querySelectorAll('.history-item').forEach((row) => {
    const id = row.dataset.historyId;
    const isCurrent = !!currentId && currentId === id;
    const isPlaying = isCurrent && state.playing;
    row.classList.toggle('is-current', isCurrent);
    row.classList.toggle('is-playing', isPlaying);

    const icon = row.querySelector('.history-play');
    if (icon) icon.innerHTML = isPlaying ? ICON_PAUSE_SMALL : ICON_PLAY_SMALL;

    const entry = state.history.find((item) => item.id === id);
    if (entry) {
      row.setAttribute('aria-label', `${isPlaying ? 'Pause' : 'Play'} take: ${entry.title}, voiced by ${entry.voiceName}`);
    }
  });
}

function clearHistory() {
  if (!state.history.length) return;
  state.history = [];
  persistHistory();
  renderHistory();
  showToast('Recent takes cleared.');
}

/* --------------------------------------------------------------------------
   Feedback + player shell
   -------------------------------------------------------------------------- */

function showToast(message, { error = false, duration = 3200 } = {}) {
  els.toast.textContent = message;
  els.toast.classList.toggle('is-error', error);
  els.toast.classList.add('is-visible');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, duration);
}

function showError(message) {
  els.errorText.textContent = message;
  els.errorBanner.hidden = false;
}

function hideError() {
  els.errorBanner.hidden = true;
  els.errorText.textContent = '';
}

function setPlayerStage(stage) {
  els.playerEmpty.hidden = stage !== 'empty';
  els.playerLoading.hidden = stage !== 'loading';
  els.playerBody.hidden = stage !== 'body';
}

function setPlayerLoading(loading, text) {
  if (loading) {
    els.playerLoadingText.textContent = text || 'Finding the right tone…';
    setPlayerStage('loading');
  } else {
    restorePlayerStage();
  }
}

function restorePlayerStage() {
  if (!state.current) {
    setPlayerStage('empty');
    return;
  }
  setPlayerStage('body');
  if (state.audioMode === 'browser') {
    updateBrowserTime(0, state.browser.estimatedMs || state.current.durationMs || 0);
    setActiveWord(-1, false);
    window.requestAnimationFrame(() => {
      if (state.audioMode === 'browser') {
        rebuildWave(waveKey());
        drawWave();
      }
    });
  } else if (state.audioMode === 'studio') {
    updateStudioUI();
    window.requestAnimationFrame(() => {
      if (state.audioMode === 'studio') {
        rebuildWave(waveKey());
        drawWave();
      }
    });
  }
  syncPlayerUI();
}

function applyPlayerMeta(entry) {
  const voice = voiceById(entry.voiceId);
  const voiceName = entry.voiceName || (voice && voice.name) || 'Voice';
  const regionLabel = (voice && voice.regionLabel) || entry.voiceRegionLabel || 'English';
  const isBrowser = entry.engine === 'browser';

  els.nowTitle.textContent = entry.title || makeTitle(entry.text);
  els.nowTitle.title = entry.text || '';
  els.nowSub.textContent = `${voiceName} · ${regionLabel} · ${formatSpeed(entry.speed || 1)}`;
  els.playerEngineBadge.hidden = !isBrowser;

  els.downloadBtn.disabled = isBrowser;
  els.downloadBtn.title = isBrowser
    ? 'MP3 downloads need studio voices — browser speech cannot be recorded'
    : 'Download this take as an MP3';
  els.backBtn.disabled = isBrowser;
  els.fwdBtn.disabled = isBrowser;
  els.waveCanvas.classList.toggle('is-static', isBrowser);
  els.waveCanvas.setAttribute('aria-disabled', isBrowser ? 'true' : 'false');
  els.waveCanvas.tabIndex = isBrowser ? -1 : 0;
  els.transcriptHint.textContent = isBrowser ? 'Words light up as they are spoken' : 'Click any word to jump';
}

function syncPlayerUI() {
  document.body.classList.toggle('is-playing', !!state.playing);

  const label = state.playing
    ? 'Now playing'
    : state.ended
      ? 'Ready to replay'
      : state.pausedByUser
        ? 'Paused'
        : 'Ready to play';
  els.nowLabel.textContent = label;

  const action = state.playing ? 'Pause' : state.ended ? 'Replay' : 'Play';
  els.playBtn.setAttribute('aria-label', action);
  els.playBtn.title = action;

  updateHistoryRowStates();
}

/* --------------------------------------------------------------------------
   Transcript + karaoke
   -------------------------------------------------------------------------- */

function renderTranscript(words, mode) {
  els.transcript.innerHTML = '';
  state.wordEls = [];
  state.activeWordIndex = -1;
  els.transcript.classList.toggle('is-browser-mode', mode === 'browser');

  if (!words || !words.length) {
    const empty = document.createElement('span');
    empty.className = 'transcript-empty';
    empty.textContent = 'The transcript will appear here.';
    els.transcript.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  words.forEach((word, index) => {
    const span = document.createElement('span');
    span.className = 'word';
    span.dataset.index = String(index);
    span.textContent = word.t;
    state.wordEls.push(span);
    fragment.appendChild(span);
    if (index < words.length - 1) fragment.appendChild(document.createTextNode(' '));
  });
  els.transcript.appendChild(fragment);
  els.transcript.scrollTop = 0;
}

function scrollWordIntoView(element) {
  if (!element || !els.transcript) return;
  const container = els.transcript;
  const top = element.offsetTop;
  const height = element.offsetHeight || 24;
  const visibleTop = container.scrollTop;
  const visibleBottom = visibleTop + container.clientHeight;
  if (top < visibleTop + 8 || top + height > visibleBottom - 8) {
    container.scrollTo({
      top: Math.max(0, top - container.clientHeight / 2 + height / 2),
      behavior: shouldReduceMotion() ? 'auto' : 'smooth',
    });
  }
}

function setActiveWord(index, scroll = true) {
  if (index === state.activeWordIndex) return;
  const previous = state.wordEls[state.activeWordIndex];
  if (previous) previous.classList.remove('is-active');
  state.activeWordIndex = index;
  const element = index >= 0 ? state.wordEls[index] : null;
  if (element) {
    element.classList.add('is-active');
    if (scroll) scrollWordIntoView(element);
  }
}

function updateKaraoke(ms, scroll = true) {
  const words = state.current && state.audioMode === 'studio' ? state.current.words : null;
  if (!Array.isArray(words) || !words.length) {
    if (state.activeWordIndex !== -1) setActiveWord(-1, false);
    return;
  }

  let low = 0;
  let high = words.length - 1;
  let index = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if ((words[mid].s || 0) <= ms) {
      index = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  if (index >= 0) {
    const word = words[index];
    const tail = index + 1 < words.length ? words[index + 1].s : (word.e || 0) + 450;
    if (index === words.length - 1 && ms > tail) index = -1;
  }

  if (index !== state.activeWordIndex) setActiveWord(index, scroll);
}

function highlightBrowserChar(charIndex) {
  const words = state.browser.words;
  if (!words.length) return;
  let index = 0;
  for (let i = 0; i < words.length; i += 1) {
    if ((words[i].c || 0) <= charIndex) index = i;
    else break;
  }
  setActiveWord(index, true);
}

/* --------------------------------------------------------------------------
   Empty-state decoration
   -------------------------------------------------------------------------- */

function buildEmptyWave() {
  const pattern = [0.2, 0.45, 0.28, 0.7, 0.48, 0.9, 0.36, 0.6, 0.3, 0.78, 1, 0.42, 0.64, 0.3, 0.55, 0.94, 0.4, 0.68, 0.26, 0.5, 0.84, 0.34, 0.58, 0.9, 0.44, 0.7, 0.3, 0.56, 0.38, 0.74, 0.48, 0.26, 0.4, 0.2];
  const count = 34;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const x = count > 1 ? i / (count - 1) : 0.5;
    const envelope = 0.42 + 0.58 * Math.sin(Math.PI * x);
    const amp = clamp((pattern[i % pattern.length] || 0.5) * envelope, 0.12, 1);
    const bar = document.createElement('span');
    bar.style.setProperty('--h', `${Math.max(6, Math.round(amp * 58))}px`);
    bar.style.setProperty('--d', `${(i * 0.07).toFixed(2)}s`);
    fragment.appendChild(bar);
  }
  els.emptyWave.appendChild(fragment);
}

/* --------------------------------------------------------------------------
   Studio audio engine
   -------------------------------------------------------------------------- */

function ensureAudioGraph() {
  if (audioGraphFailed) return;
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return;
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    audioGraphFailed = true;
    return;
  }
  try {
    audioCtx = new AudioContextClass();
    const source = audioCtx.createMediaElementSource(audio);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.78;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    source.connect(analyser);
    analyser.connect(audioCtx.destination);
  } catch {
    audioGraphFailed = true;
    audioCtx = null;
    analyser = null;
    freqData = null;
  }
}

function warmAudioGraph() {
  ensureAudioGraph();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}

function currentDurationSec() {
  if (Number.isFinite(audio.duration) && audio.duration > 0) return audio.duration;
  if (state.current && Number.isFinite(state.current.durationMs) && state.current.durationMs > 0) {
    return state.current.durationMs / 1000;
  }
  return 0;
}

function updateStudioUI() {
  if (!state.current) return;
  const duration = currentDurationSec();
  const current = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  els.curTime.textContent = formatTime(current * 1000);
  els.totalTime.textContent = formatTime(duration * 1000);
  const progress = duration > 0 ? clamp(current / duration, 0, 1) : 0;
  els.waveCanvas.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
  els.waveCanvas.setAttribute('aria-valuetext', `${formatTime(current * 1000)} of ${formatTime(duration * 1000)}`);
}

function updateBrowserTime(elapsedMs, totalMs) {
  const total = Math.max(0, totalMs || 0);
  const elapsed = clamp(elapsedMs || 0, 0, total || 0);
  els.curTime.textContent = formatTime(elapsed);
  els.totalTime.textContent = formatTime(total);
  const progress = total > 0 ? clamp(elapsed / total, 0, 1) : 0;
  els.waveCanvas.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
  els.waveCanvas.setAttribute('aria-valuetext', `${formatTime(elapsed)} of ${formatTime(total)}`);
}

function applyStudioItem(entry, blobUrl) {
  cancelBrowserSpeech();
  try {
    audio.pause();
  } catch {
    /* noop */
  }
  stopWaveLoop();

  state.audioMode = 'studio';
  state.playing = false;
  state.ended = false;
  state.pausedByUser = false;
  state.current = { ...entry, blobUrl, historyId: entry.id };
  state.activeWordIndex = -1;

  try {
    audio.src = blobUrl;
    audio.load();
  } catch {
    showToast('That audio clip could not be loaded. Please generate it again.', { error: true });
  }

  applyPlayerMeta(state.current);
  renderTranscript(entry.words || [], 'studio');
  setPlayerStage('body');
  updateStudioUI();
  updateKaraoke(0, false);
  syncPlayerUI();

  window.requestAnimationFrame(() => {
    if (state.current && state.audioMode === 'studio') {
      rebuildWave(waveKey());
      drawWave();
    }
  });
}

async function startStudioPlayback() {
  if (state.audioMode !== 'studio' || !state.current) return;
  ensureAudioGraph();
  if (audioCtx && audioCtx.state === 'suspended') {
    try {
      await audioCtx.resume();
    } catch {
      /* the browser may still allow the media element to play */
    }
  }

  try {
    await audio.play();
  } catch (error) {
    state.playing = false;
    stopWaveLoop();
    syncPlayerUI();
    drawWave();
    if (error && error.name === 'NotAllowedError') {
      showToast('Press play to hear your take.');
    } else if (!error || error.name !== 'AbortError') {
      showToast('Playback could not start. Press play and try again.', { error: true });
    }
  }
}

function cancelBrowserSpeech() {
  const browser = state.browser;
  browser.token += 1;
  window.clearTimeout(browser.watchdog);
  browser.utterance = null;
  browser.paused = false;
  try {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
}

function haltCurrentPlayback() {
  try {
    audio.pause();
  } catch {
    /* noop */
  }
  cancelBrowserSpeech();
  stopWaveLoop();
  state.playing = false;
  state.ended = false;
  state.pausedByUser = false;
  document.body.classList.remove('is-playing');
  hideWaveTooltip();
}

function stopPlayback() {
  if (!state.current) return;
  if (state.audioMode === 'browser') {
    stopBrowserPlayback();
    return;
  }
  if (state.audioMode !== 'studio') return;

  state.playing = false;
  state.ended = false;
  state.pausedByUser = false;
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    /* noop */
  }
  stopWaveLoop();
  setActiveWord(-1, false);
  updateStudioUI();
  syncPlayerUI();
  drawWave();
}

async function togglePlay() {
  if (!state.current) return;

  if (state.audioMode === 'browser') {
    toggleBrowserPlayback();
    return;
  }
  if (state.audioMode !== 'studio' || !audio.src) return;

  if (!audio.paused) {
    state.pausedByUser = true;
    audio.pause();
    return;
  }

  if (state.ended) {
    state.ended = false;
    try {
      audio.currentTime = 0;
    } catch {
      /* noop */
    }
  }
  await startStudioPlayback();
}

function seekStudioMs(ms) {
  if (state.audioMode !== 'studio' || !state.current) return;
  const duration = currentDurationSec();
  if (!duration) return;
  const target = clamp(ms / 1000, 0, Math.max(0, duration - 0.03));
  state.ended = false;
  try {
    audio.currentTime = target;
  } catch {
    return;
  }
  updateStudioUI();
  updateKaraoke(Math.round(target * 1000), !audio.paused);
  syncPlayerUI();
  drawWave();
}

function seekBy(deltaMs) {
  if (state.audioMode !== 'studio') return;
  seekStudioMs((audio.currentTime || 0) * 1000 + deltaMs);
}

function handleDownload() {
  if (!state.current || state.audioMode !== 'studio' || !state.current.blobUrl) return;
  const anchor = document.createElement('a');
  anchor.href = state.current.blobUrl;
  anchor.download = `voice-agent-${slugify(state.current.title || 'take')}.mp3`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  showToast('MP3 download started.');
}

function bindAudioEvents() {
  audio.addEventListener('loadedmetadata', () => {
    if (state.audioMode !== 'studio' || !state.current) return;
    updateStudioUI();
    drawWave();
  });

  audio.addEventListener('timeupdate', () => {
    if (state.audioMode !== 'studio' || !state.current) return;
    updateStudioUI();
    updateKaraoke(Math.round((audio.currentTime || 0) * 1000), !audio.paused);
    drawWave();
  });

  audio.addEventListener('play', () => {
    if (state.audioMode !== 'studio') return;
    state.playing = true;
    state.ended = false;
    state.pausedByUser = false;
    startWaveLoop();
    syncPlayerUI();
  });

  audio.addEventListener('pause', () => {
    if (state.audioMode !== 'studio' || !audio.paused) return;
    if (state.ended) return;
    state.playing = false;
    stopWaveLoop();
    syncPlayerUI();
    drawWave();
  });

  audio.addEventListener('ended', () => {
    if (state.audioMode !== 'studio' || !state.current) return;
    state.playing = false;
    state.ended = true;
    state.pausedByUser = false;
    stopWaveLoop();
    setActiveWord(-1, false);
    try {
      audio.currentTime = 0;
    } catch {
      /* noop */
    }
    updateStudioUI();
    syncPlayerUI();
    drawWave();
  });

  audio.addEventListener('error', () => {
    if (state.audioMode !== 'studio' || !state.current || !audio.src) return;
    showToast('The audio clip had trouble loading. Generate it again if this keeps happening.', { error: true });
  });
}

/* --------------------------------------------------------------------------
   Waveform canvas
   -------------------------------------------------------------------------- */

function waveKey() {
  return state.current ? (state.current.id || 'take') : 'empty';
}

function sizeCanvas() {
  const canvas = els.waveCanvas;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  return { width, height, dpr };
}

function rebuildWave(key) {
  const rect = els.waveCanvas.getBoundingClientRect();
  const width = Math.max(220, rect.width || 480);
  let seed = 2166136261 ^ 0x9e3779b9;
  for (let i = 0; i < key.length; i += 1) {
    seed ^= key.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const random = () => {
    seed += 0x6d2b79f5;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  const count = Math.round(clamp(width / 8, 36, 96));
  const bars = [];
  for (let i = 0; i < count; i += 1) {
    const x = count > 1 ? i / (count - 1) : 0.5;
    const envelope = 0.62 + 0.38 * Math.sin(Math.PI * x);
    const amp = clamp((0.2 + 0.8 * Math.pow(random(), 1.45)) * envelope, 0.16, 1);
    bars.push(amp);
  }

  wave.bars = bars;
  wave.count = count;
  wave.width = width;
  wave.step = width / count;
  wave.barW = clamp(wave.step * 0.56, 2.2, 4.2);
  wave.key = key;
}

function progressForWave() {
  if (wave.dragging) return wave.dragFraction;
  if (state.audioMode === 'studio') {
    const duration = currentDurationSec();
    return duration > 0 ? clamp((audio.currentTime || 0) / duration, 0, 1) : 0;
  }
  if (state.audioMode === 'browser') {
    if (state.ended) return 0;
    const browser = state.browser;
    const elapsed = browser.paused
      ? browser.offsetMs
      : browser.offsetMs + Math.max(0, performance.now() - browser.startedAt);
    return browser.estimatedMs > 0 ? clamp(elapsed / browser.estimatedMs, 0, 1) : 0;
  }
  return 0;
}

function roundedBar(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
  ctx.fill();
}

function drawWave() {
  if (els.playerBody.hidden) return;
  const { width, height, dpr } = sizeCanvas();
  if (width < 10) return;

  if (!wave.bars.length || Math.abs(width - wave.width) > 2) rebuildWave(waveKey());

  const ctx = els.waveCanvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const progress = progressForWave();
  const mid = height / 2;
  const maxHeight = Math.max(16, height - 16);
  const now = performance.now() / 1000;
  const useLive = state.playing && state.audioMode === 'studio' && analyser && freqData && !shouldReduceMotion();
  const useSimulated = state.playing && state.audioMode === 'browser' && !shouldReduceMotion();

  if (useLive) {
    try {
      analyser.getByteFrequencyData(freqData);
    } catch {
      /* analyser can be unavailable if the graph failed */
    }
  }

  for (let i = 0; i < wave.count; i += 1) {
    const x = (i + 0.5) * wave.step;
    let amp = wave.bars[i];

    if (useLive && freqData) {
      const bin = Math.min(freqData.length - 1, Math.floor(1 + (i / Math.max(1, wave.count)) * 22));
      const level = (freqData[bin] || 0) / 255;
      amp = clamp(amp * (0.56 + level * 1.15), 0.1, 1);
    } else if (useSimulated) {
      const wobble = Math.abs(Math.sin(now * 4.4 + i * 0.52) * Math.sin(now * 2.15 + i * 0.21));
      amp = clamp(amp * (0.58 + wobble * 0.62), 0.12, 1);
    }

    const barHeight = Math.max(4, amp * maxHeight);
    const played = (i + 0.5) / wave.count <= progress + 0.0001;
    const hovered = wave.hoverIndex === i;
    ctx.fillStyle = played
      ? hovered ? '#c4c4c4' : '#ffffff'
      : hovered ? 'rgba(255, 255, 255, 0.42)' : 'rgba(255, 255, 255, 0.2)';
    roundedBar(ctx, x - wave.barW / 2, mid - barHeight / 2, wave.barW, barHeight, wave.barW / 2);
  }
}

function startWaveLoop() {
  if (wave.raf) return;
  const tick = () => {
    if (!state.playing) {
      wave.raf = 0;
      drawWave();
      return;
    }
    if (state.audioMode === 'browser') {
      const browser = state.browser;
      const elapsed = browser.paused
        ? browser.offsetMs
        : browser.offsetMs + Math.max(0, performance.now() - browser.startedAt);
      const shown = Math.min(elapsed, browser.estimatedMs);
      updateBrowserTime(shown, browser.estimatedMs);
      if (!browser.sawBoundary && browser.words.length && elapsed > 250 && browser.estimatedMs > 0) {
        const index = Math.min(browser.words.length - 1, Math.floor((shown / browser.estimatedMs) * browser.words.length));
        setActiveWord(index, true);
      }
    }
    drawWave();
    wave.raf = window.requestAnimationFrame(tick);
  };
  wave.raf = window.requestAnimationFrame(tick);
}

function stopWaveLoop() {
  if (!wave.raf) return;
  window.cancelAnimationFrame(wave.raf);
  wave.raf = 0;
}

function fractionFromPointer(event) {
  const rect = els.waveCanvas.getBoundingClientRect();
  return clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
}

function showWaveTooltipAt(fraction, clientX) {
  if (!els.waveTooltip) return;
  const duration = currentDurationSec();
  if (!duration) {
    hideWaveTooltip();
    return;
  }
  const wrapRect = els.waveWrap.getBoundingClientRect();
  const x = clamp(clientX - wrapRect.left, 30, Math.max(30, wrapRect.width - 30));
  els.waveTooltip.textContent = formatTime(fraction * duration * 1000);
  els.waveTooltip.style.left = `${x}px`;
  els.waveTooltip.hidden = false;
}

function hideWaveTooltip() {
  if (els.waveTooltip) els.waveTooltip.hidden = true;
  wave.hoverIndex = -1;
}

function onWavePointerDown(event) {
  if (state.audioMode !== 'studio' || !state.current) return;
  if (typeof event.button === 'number' && event.button !== 0) return;
  wave.dragging = true;
  wave.dragFraction = fractionFromPointer(event);
  try {
    els.waveCanvas.setPointerCapture(event.pointerId);
  } catch {
    /* noop */
  }
  showWaveTooltipAt(wave.dragFraction, event.clientX);
  drawWave();
  event.preventDefault();
}

function onWavePointerMove(event) {
  if (state.audioMode !== 'studio' || !state.current) return;
  const fraction = fractionFromPointer(event);
  wave.hoverIndex = Math.min(wave.count - 1, Math.floor(fraction * wave.count));
  if (wave.dragging) wave.dragFraction = fraction;
  showWaveTooltipAt(fraction, event.clientX);
  if (wave.dragging) drawWave();
}

function onWavePointerUp(event) {
  if (!wave.dragging) return;
  const fraction = fractionFromPointer(event);
  wave.dragging = false;
  try {
    els.waveCanvas.releasePointerCapture(event.pointerId);
  } catch {
    /* noop */
  }
  const duration = currentDurationSec();
  if (duration > 0) seekStudioMs(fraction * duration * 1000);
  hideWaveTooltip();
  drawWave();
}

function onWavePointerLeave() {
  if (wave.dragging) return;
  hideWaveTooltip();
  drawWave();
}

function bindWaveEvents() {
  els.waveCanvas.addEventListener('pointerdown', onWavePointerDown);
  els.waveCanvas.addEventListener('pointermove', onWavePointerMove);
  els.waveCanvas.addEventListener('pointerup', onWavePointerUp);
  els.waveCanvas.addEventListener('pointercancel', onWavePointerUp);
  els.waveCanvas.addEventListener('pointerleave', onWavePointerLeave);

  els.waveCanvas.addEventListener('keydown', (event) => {
    if (state.audioMode !== 'studio' || !state.current) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      togglePlay();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      seekBy(-5000);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      seekBy(5000);
    } else if (event.key === 'Home') {
      event.preventDefault();
      seekStudioMs(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      const duration = currentDurationSec();
      seekStudioMs(Math.max(0, duration * 1000 - 120));
    }
  });

  els.transcript.addEventListener('click', (event) => {
    if (state.audioMode !== 'studio' || !state.current) return;
    const target = event.target instanceof Element ? event.target.closest('.word') : null;
    if (!target) return;
    const index = Number(target.dataset.index);
    const word = state.current.words[index];
    if (word && Number.isFinite(word.s)) seekStudioMs(word.s);
  });

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => {
      if (!els.playerBody.hidden) {
        wave.width = 0;
        drawWave();
      }
    });
    observer.observe(els.waveCanvas);
  } else {
    window.addEventListener('resize', () => {
      if (!els.playerBody.hidden) {
        wave.width = 0;
        drawWave();
      }
    });
  }
}

/* --------------------------------------------------------------------------
   Browser speech fallback
   -------------------------------------------------------------------------- */

function getBrowserVoices() {
  if (!('speechSynthesis' in window)) return [];
  try {
    return Array.from(window.speechSynthesis.getVoices() || []);
  } catch {
    return [];
  }
}

function primeBrowserVoices() {
  if (!('speechSynthesis' in window)) return;
  getBrowserVoices();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      getBrowserVoices();
    });
  } catch {
    /* older browsers may not support the event */
  }
}

function pickBrowserVoice(voice) {
  const english = getBrowserVoices().filter((item) => /^en([-_]|$)/i.test(item.lang || ''));
  if (!english.length) return null;

  const langByRegion = {
    US: 'en-us', UK: 'en-gb', AU: 'en-au', CA: 'en-ca', IE: 'en-ie', IN: 'en-in', NZ: 'en-nz',
  };
  const target = langByRegion[voice.region] || 'en-us';
  const normalise = (item) => (item.lang || '').toLowerCase().replace('_', '-');

  let pool = english.filter((item) => normalise(item) === target);
  if (!pool.length) pool = english.filter((item) => normalise(item).startsWith('en-us'));
  if (!pool.length) pool = english;

  const hints = voice.gender === 'F' ? FEMALE_HINTS : MALE_HINTS;
  const genderMatch = pool.find((item) => hints.some((hint) => (item.name || '').toLowerCase().includes(hint)));
  return genderMatch || pool[0] || null;
}

function tokenizeText(text) {
  const tokens = [];
  const pattern = /\S+/g;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    tokens.push({ t: match[0], c: match.index });
  }
  return tokens;
}

function startBrowserSpeech(payload) {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    throw new StudioError('Studio voices are offline, and this browser does not support speech synthesis.');
  }

  const text = payload.text;
  const voice = payload.voice || getSelectedVoice();
  const speed = Number(payload.speed) || 1;
  const pitch = Number(payload.pitch) || 0;
  const tokens = tokenizeText(text);
  const estimate = Math.max(900, Math.round((tokens.length / (2.45 * Math.max(0.5, speed))) * 1000));
  const durationMs = Number(payload.durationMs) > 0 ? Number(payload.durationMs) : estimate;
  const id = payload.historyId || `browser-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  cancelBrowserSpeech();
  try {
    audio.pause();
  } catch {
    /* noop */
  }
  stopWaveLoop();

  const entry = {
    id,
    text,
    title: payload.title || makeTitle(text),
    voiceId: voice.id,
    voiceName: voice.name,
    voiceTone: voice.tone,
    rate: Math.round((speed - 1) * 100),
    pitch: Math.round(pitch),
    speed,
    durationMs,
    words: tokens,
    audioUrl: null,
    engine: 'browser',
    createdAt: Date.now(),
  };

  state.audioMode = 'browser';
  state.playing = false;
  state.ended = false;
  state.pausedByUser = false;
  state.current = { ...entry, blobUrl: null, historyId: entry.id };

  state.browser.payload = {
    text,
    voice,
    speed,
    pitch,
    title: entry.title,
    historyId: entry.id,
    durationMs,
  };
  state.browser.words = tokens;
  state.browser.estimatedMs = durationMs;
  state.browser.offsetMs = 0;
  state.browser.startedAt = 0;
  state.browser.paused = false;
  state.browser.sawBoundary = false;
  state.browser.started = false;
  state.browser.utterance = null;

  applyPlayerMeta(state.current);
  renderTranscript(tokens, 'browser');
  setPlayerStage('body');
  updateBrowserTime(0, durationMs);
  syncPlayerUI();

  window.requestAnimationFrame(() => {
    if (state.audioMode === 'browser') {
      rebuildWave(entry.id);
      drawWave();
    }
  });

  speakBrowserNow(false);

  if (payload.saveHistory !== false) {
    upsertHistory(entry);
  }
  return entry;
}

function speakBrowserNow(restart) {
  const browser = state.browser;
  const payload = browser.payload;
  if (!payload) return;

  browser.token += 1;
  const token = browser.token;
  window.clearTimeout(browser.watchdog);
  if (browser.utterance) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) window.speechSynthesis.cancel();
    } catch {
      /* noop */
    }
  }

  if (restart) {
    browser.offsetMs = 0;
    browser.startedAt = 0;
    browser.paused = false;
    browser.sawBoundary = false;
    browser.started = false;
    state.ended = false;
    state.pausedByUser = false;
    setActiveWord(-1, false);
    updateBrowserTime(0, browser.estimatedMs);
  }

  const utterance = new SpeechSynthesisUtterance(payload.text);
  const browserVoice = pickBrowserVoice(payload.voice);
  const langByRegion = {
    US: 'en-US', UK: 'en-GB', AU: 'en-AU', CA: 'en-CA', IE: 'en-IE', IN: 'en-IN', NZ: 'en-NZ',
  };
  if (browserVoice) utterance.voice = browserVoice;
  utterance.lang = (browserVoice && browserVoice.lang) || langByRegion[payload.voice.region] || 'en-US';
  utterance.rate = clamp(payload.speed, 0.5, 2);
  utterance.pitch = clamp(1 + payload.pitch / 22, 0.4, 2);
  utterance.volume = 1;

  browser.utterance = utterance;
  browser.startedAt = performance.now() - browser.offsetMs;

  utterance.onstart = () => {
    if (token !== browser.token) return;
    window.clearTimeout(browser.watchdog);
    browser.started = true;
    state.playing = true;
    state.ended = false;
    state.pausedByUser = false;
    startWaveLoop();
    syncPlayerUI();
  };

  utterance.onboundary = (event) => {
    if (token !== browser.token) return;
    if (typeof event.charIndex !== 'number') return;
    browser.sawBoundary = true;
    highlightBrowserChar(event.charIndex);
  };

  utterance.onend = () => {
    if (token !== browser.token) return;
    window.clearTimeout(browser.watchdog);
    browser.offsetMs = 0;
    browser.paused = false;
    browser.started = false;
    state.playing = false;
    state.ended = true;
    state.pausedByUser = false;
    stopWaveLoop();
    setActiveWord(-1, false);
    updateBrowserTime(0, browser.estimatedMs);
    syncPlayerUI();
    drawWave();
  };

  utterance.onerror = (event) => {
    if (token !== browser.token) return;
    window.clearTimeout(browser.watchdog);
    const reason = event && event.error;
    if (reason === 'interrupted' || reason === 'canceled') return;
    browser.offsetMs = 0;
    browser.paused = false;
    browser.started = false;
    state.playing = false;
    state.ended = false;
    state.pausedByUser = false;
    stopWaveLoop();
    syncPlayerUI();
    drawWave();
    showToast('Your browser could not speak that take. Chrome or Edge usually works best.', { error: true });
  };

  browser.watchdog = window.setTimeout(() => {
    if (token !== browser.token || browser.started) return;
    browser.token += 1;
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* noop */
    }
    state.playing = false;
    stopWaveLoop();
    syncPlayerUI();
    drawWave();
    showToast('This browser could not start its built-in voice. Start the local studio for neural voices.', { error: true, duration: 5200 });
  }, 2600);

  // Show an optimistic playing state while the browser engine spins up.
  state.playing = true;
  state.ended = false;
  state.pausedByUser = false;
  document.body.classList.add('is-playing');
  startWaveLoop();
  syncPlayerUI();

  try {
    window.speechSynthesis.speak(utterance);
  } catch (error) {
    window.clearTimeout(browser.watchdog);
    state.playing = false;
    stopWaveLoop();
    syncPlayerUI();
    throw new StudioError('Your browser could not start speech playback.');
  }
}

function toggleBrowserPlayback() {
  const browser = state.browser;
  if (state.playing) {
    try {
      window.speechSynthesis.pause();
    } catch {
      /* noop */
    }
    browser.offsetMs += Math.max(0, performance.now() - browser.startedAt);
    browser.paused = true;
    state.playing = false;
    state.pausedByUser = true;
    stopWaveLoop();
    updateBrowserTime(browser.offsetMs, browser.estimatedMs);
    syncPlayerUI();
    drawWave();
    return;
  }

  if (browser.paused && !state.ended) {
    try {
      window.speechSynthesis.resume();
    } catch {
      /* noop */
    }
    browser.startedAt = performance.now() - browser.offsetMs;
    browser.paused = false;
    state.playing = true;
    state.pausedByUser = false;
    startWaveLoop();
    syncPlayerUI();
    return;
  }

  try {
    speakBrowserNow(true);
  } catch (error) {
    showToast(error.userMessage || 'Your browser could not replay that take.', { error: true });
  }
}

function stopBrowserPlayback() {
  const browser = state.browser;
  browser.token += 1;
  window.clearTimeout(browser.watchdog);
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* noop */
  }
  browser.utterance = null;
  browser.paused = false;
  browser.offsetMs = 0;
  browser.started = false;
  state.playing = false;
  state.ended = false;
  state.pausedByUser = false;
  stopWaveLoop();
  setActiveWord(-1, false);
  updateBrowserTime(0, browser.estimatedMs);
  syncPlayerUI();
  drawWave();
}

/* --------------------------------------------------------------------------
   Synthesis API + generation
   -------------------------------------------------------------------------- */

async function loadElevenLabsVoices() {
  const apiKey = els.elevenLabsKey.value.trim();
  if (!apiKey || /[\u0000-\u0020]/.test(apiKey)) {
    els.apiKeyStatus.textContent = 'Enter a valid ElevenLabs API key first.';
    els.elevenLabsKey.focus();
    return;
  }

  els.loadElevenLabsVoicesBtn.disabled = true;
  els.apiKeyStatus.textContent = 'Checking your key and loading voices…';
  try {
    const response = await fetch('/api/elevenlabs/voices', {
      method: 'GET',
      headers: { 'X-Provider-API-Key': apiKey },
      cache: 'no-store',
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || !Array.isArray(data.voices)) {
      throw new Error(data && typeof data.error === 'string' ? data.error : 'Could not load your ElevenLabs voices.');
    }

    state.elevenLabsKey = apiKey;
    state.elevenLabsVoices = data.voices.filter((voice) => (
      voice && typeof voice.id === 'string' && typeof voice.name === 'string'
    ));
    els.elevenLabsVoice.replaceChildren();
    state.elevenLabsVoices.forEach((voice) => {
      const option = document.createElement('option');
      option.value = voice.id;
      option.textContent = voice.name;
      els.elevenLabsVoice.append(option);
    });
    els.elevenLabsVoice.disabled = state.elevenLabsVoices.length === 0;
    if (state.elevenLabsVoices.length) {
      state.speechProvider = 'elevenlabs';
      els.speechProvider.value = 'elevenlabs';
      els.apiKeyStatus.textContent = `${state.elevenLabsVoices.length} voices loaded. Your key is held only in this page's memory.`;
    } else {
      els.apiKeyStatus.textContent = 'No voices were returned for this key.';
    }
  } catch (error) {
    state.elevenLabsKey = '';
    state.elevenLabsVoices = [];
    els.elevenLabsVoice.replaceChildren(new Option('Enter your key and load voices', ''));
    els.elevenLabsVoice.disabled = true;
    els.apiKeyStatus.textContent = error instanceof Error ? error.message : 'Could not load your ElevenLabs voices.';
  } finally {
    els.loadElevenLabsVoicesBtn.disabled = false;
  }
}

async function synthesizeApi(text, voiceId, rate, pitch, provider = state.speechProvider) {
  const apiKey = provider === 'elevenlabs' ? state.elevenLabsKey : '';
  if (provider === 'elevenlabs' && !apiKey) {
    throw new StudioError('Enter your ElevenLabs API key in Settings → API Keys, then load your voices.');
  }
  if (provider === 'elevenlabs' && !voiceId) {
    throw new StudioError('Choose an ElevenLabs voice in Settings → API Keys.');
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 75000);
  let response;

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers['X-Provider-API-Key'] = apiKey;
    response = await fetch('/api/synthesize', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text, voice: voiceId, rate, pitch, provider }),
      signal: controller.signal,
    });
  } catch (error) {
    const timedOut = error && error.name === 'AbortError';
    throw new StudioError(
      timedOut
        ? 'The studio took too long to respond. Check your connection and try again.'
        : 'The studio service could not be reached. Check your internet connection and try again.',
      { sessionFallback: true, network: true }
    );
  } finally {
    window.clearTimeout(timeout);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = data && typeof data.error === 'string'
      ? data.error
      : 'The studio could not generate that take. Please try again.';
    if (response.status === 502 || response.status === 504) {
      throw new StudioError(message, { sessionFallback: true, network: true });
    }
    throw new StudioError(message);
  }

  if (!data || !data.id || !data.audioUrl || !Array.isArray(data.words)) {
    throw new StudioError('The studio sent back an unexpected response. Please try again.', { sessionFallback: true });
  }
  return data;
}

async function getAudioBlob(entry) {
  if (!entry || !entry.audioUrl) {
    const error = new StudioError('That take has no audio file.');
    error.cacheMissing = true;
    throw error;
  }
  const cached = state.blobCache.get(entry.id);
  if (cached) return cached;

  // Studio clips are addressed without a file extension. Some download managers
  // hijack requests that end in ".mp3", which would break in-page playback.
  const audioUrl = /^[a-f0-9]{24}$/.test(entry.id) ? `/api/audio/${entry.id}` : entry.audioUrl;

  let response;
  try {
    response = await fetch(audioUrl, { cache: 'force-cache' });
  } catch {
    throw new StudioError('The audio clip could not be loaded. Check your connection and try again.');
  }
  if (!response.ok) {
    const error = new StudioError('That audio clip is no longer in the studio cache.');
    error.cacheMissing = true;
    throw error;
  }

  const blob = await response.blob();
  if (!blob || !blob.size) {
    const error = new StudioError('That audio clip came back empty.');
    error.cacheMissing = true;
    throw error;
  }
  const url = URL.createObjectURL(blob);
  state.blobCache.set(entry.id, url);
  return url;
}

function buildStudioEntry({ text, voice, rate, pitch, speed, data, createdAt }) {
  return {
    id: data.id,
    text,
    title: makeTitle(text),
    voiceId: voice.id,
    voiceName: voice.name,
    voiceTone: voice.tone,
    provider: data.provider === 'elevenlabs' ? 'elevenlabs' : 'edge',
    rate,
    pitch,
    speed,
    durationMs: Number(data.durationMs) || 0,
    words: Array.isArray(data.words) ? data.words : [],
    audioUrl: data.audioUrl,
    engine: 'studio',
    createdAt: createdAt || Date.now(),
  };
}

function setGeneratingUI(loading) {
  els.generateBtn.disabled = loading;
  els.generateBtn.classList.toggle('is-loading', loading);
  els.generateBtn.setAttribute('aria-busy', loading ? 'true' : 'false');
  els.generateLabel.textContent = loading ? 'Generating voice…' : 'Generate voice';
  els.composerCard.classList.toggle('is-generating', loading);
}

async function handleGenerate() {
  if (state.isGenerating) return;
  if (els.infoDialog.open) return;

  const text = els.scriptInput.value.replace(/\r\n/g, '\n').trim();
  if (!text) {
    showError('Write something first — even one sentence is enough.');
    els.scriptInput.focus();
    return;
  }
  if (!/[A-Za-z0-9]/.test(text)) {
    showError("Add a few words — punctuation alone can't be read aloud.");
    els.scriptInput.focus();
    return;
  }
  if (text.length > MAX_CHARS) {
    showError(`That script is ${text.length.toLocaleString('en-US')} characters. The limit is ${MAX_CHARS.toLocaleString('en-US')} — trim it down and try again.`);
    return;
  }

  hideError();
  saveDraftNow(false);
  const sequence = ++state.requestSeq;
  state.isGenerating = true;
  state.historyLoading = false;
  setGeneratingUI(true);
  haltCurrentPlayback();

  const selectedVoice = getSelectedVoice();
  const elevenLabsVoiceOption = els.elevenLabsVoice.selectedOptions[0];
  const voice = state.speechProvider === 'elevenlabs'
    ? {
      ...selectedVoice,
      id: els.elevenLabsVoice.value,
      name: elevenLabsVoiceOption ? elevenLabsVoiceOption.textContent : 'ElevenLabs voice',
      regionLabel: 'ElevenLabs',
    }
    : selectedVoice;
  const speed = state.speed;
  const pitch = Math.round(state.pitch);
  const rate = Math.round((speed - 1) * 100);

  try {
    if (!state.engineChecked && state.engineReady) {
      try {
        await state.engineReady;
      } catch {
        /* checkStudio resolves either way */
      }
    }
    if (sequence !== state.requestSeq) return;

    if (!state.backendOnline && state.speechProvider === 'elevenlabs') {
      throw new StudioError('The local studio service must be running to send your ElevenLabs request.');
    }

    if (!state.backendOnline) {
      setPlayerLoading(true, 'Waking up your browser voice…');
      await nextFrame();
      if (sequence !== state.requestSeq) return;
      try {
        startBrowserSpeech({ text, voice, speed, pitch, title: makeTitle(text), saveHistory: true });
      } catch (error) {
        restorePlayerStage();
        showError(error.userMessage || 'Your browser could not speak that take.');
      }
      return;
    }

    setPlayerLoading(true, 'Finding the right tone…');
    const data = await synthesizeApi(text, voice.id, rate, pitch);
    if (sequence !== state.requestSeq) return;

    const entry = buildStudioEntry({ text, voice, rate, pitch, speed, data, createdAt: Date.now() });
    const blobUrl = await getAudioBlob(entry);
    if (sequence !== state.requestSeq) return;

    applyStudioItem(entry, blobUrl);
    upsertHistory(entry);
    await startStudioPlayback();
  } catch (error) {
    if (sequence !== state.requestSeq) return;

    if (error && error.sessionFallback) {
      switchToBrowserFallback({
        toastMessage: 'Studio voice unavailable — switching to your browser voice.',
      });
      setPlayerLoading(true, 'Waking up your browser voice…');
      await nextFrame();
      if (sequence !== state.requestSeq) return;
      try {
        startBrowserSpeech({ text, voice, speed, pitch, title: makeTitle(text), saveHistory: true });
      } catch (fallbackError) {
        restorePlayerStage();
        showError(fallbackError.userMessage || 'Studio voices are offline and your browser could not speak that take.');
      }
    } else {
      restorePlayerStage();
      showError((error && (error.userMessage || error.message)) || 'The studio could not generate that take. Please try again.');
    }
  } finally {
    if (sequence === state.requestSeq) {
      state.isGenerating = false;
      setGeneratingUI(false);
    }
  }
}

/* --------------------------------------------------------------------------
   Recent takes
   -------------------------------------------------------------------------- */

async function handleHistoryClick(entry) {
  if (!entry) return;
  if (state.isGenerating) {
    showToast('One moment — still generating your last take.');
    return;
  }
  if (state.historyLoading) return;

  const isSameTake = state.current && state.current.historyId === entry.id;
  if (isSameTake && (state.audioMode === 'studio' || state.audioMode === 'browser')) {
    await togglePlay();
    return;
  }

  const sequence = ++state.requestSeq;
  hideError();
  haltCurrentPlayback();
  state.historyLoading = true;

  if (entry.engine === 'browser') {
    try {
      startBrowserSpeech({
        text: entry.text,
        voice: voiceById(entry.voiceId) || getSelectedVoice(),
        speed: entry.speed,
        pitch: entry.pitch,
        title: entry.title,
        historyId: entry.id,
        durationMs: entry.durationMs,
        saveHistory: false,
      });
    } catch (error) {
      restorePlayerStage();
      showError(error.userMessage || 'That take could not be played.');
    } finally {
      state.historyLoading = false;
    }
    return;
  }

  setPlayerLoading(true, 'Loading your take…');
  let target = entry;

  try {
    let blobUrl;
    try {
      blobUrl = await getAudioBlob(target);
    } catch (missingError) {
      if (sequence !== state.requestSeq) return;
      if (!state.backendOnline) throw missingError;

      // The local cache was pruned. Rebuild the same take through the studio.
      const data = await synthesizeApi(target.text, target.voiceId, target.rate, target.pitch, target.provider);
      if (sequence !== state.requestSeq) return;
      const catalogVoice = voiceById(target.voiceId) || getSelectedVoice();
      const voice = target.provider === 'elevenlabs'
        ? { ...catalogVoice, id: target.voiceId, name: target.voiceName, tone: target.voiceTone, regionLabel: 'ElevenLabs' }
        : catalogVoice;
      target = buildStudioEntry({
        text: target.text,
        voice,
        rate: target.rate,
        pitch: target.pitch,
        speed: target.speed,
        data,
        createdAt: Date.now(),
      });
      blobUrl = await getAudioBlob(target);
      if (sequence !== state.requestSeq) return;
      if (target.id !== entry.id) state.history = state.history.filter((item) => item.id !== entry.id);
      upsertHistory(target);
    }

    if (sequence !== state.requestSeq) return;
    applyStudioItem(target, blobUrl);
    await startStudioPlayback();
  } catch (error) {
    if (sequence !== state.requestSeq) return;

    if (error && error.sessionFallback) {
      switchToBrowserFallback({ toastMessage: 'Studio voice unavailable — using your browser voice.' });
      try {
        startBrowserSpeech({
          text: target.text,
          voice: voiceById(target.voiceId) || getSelectedVoice(),
          speed: target.speed,
          pitch: target.pitch,
          title: target.title,
          historyId: target.id,
          durationMs: target.durationMs,
          saveHistory: false,
        });
      } catch (fallbackError) {
        restorePlayerStage();
        showError(fallbackError.userMessage || 'That take could not be played.');
      }
    } else {
      restorePlayerStage();
      showError((error && (error.userMessage || error.message)) || 'That take could not be loaded. Please try again.');
    }
  } finally {
    state.historyLoading = false;
  }
}

/* --------------------------------------------------------------------------
   Studio availability
   -------------------------------------------------------------------------- */

function setEngineState(status, text, title) {
  els.enginePill.dataset.state = status;
  els.engineText.textContent = text;
  els.enginePill.title = title || text;
}

function switchToBrowserFallback({ toastMessage = '' } = {}) {
  state.backendOnline = false;
  state.engineChecked = true;
  setEngineState(
    'fallback',
    'Browser voice mode',
    "Studio voices are offline. Voice Agent is using your browser's built-in English voice."
  );
  els.engineNotice.hidden = false;
  els.engineNoticeText.textContent = "Studio voices are offline, so I'll use your browser's built-in English voice. Start the local server for neural voices and MP3 downloads.";
  if (toastMessage) showToast(toastMessage, { duration: 4600 });
}

async function checkStudio() {
  if (window.location.protocol === 'file:') {
    switchToBrowserFallback();
    return;
  }

  setEngineState('checking', 'Checking studio', 'Checking the local studio service…');
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);

  try {
    const response = await fetch('/api/health', { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error('The studio health check failed.');
    const data = await response.json();
    const hasEdge = Boolean(data && data.edgeTtsAvailable !== false);
    const hasApiProvider = Boolean(data && Array.isArray(data.apiProviders) && data.apiProviders.includes('elevenlabs'));
    if (!data || data.ok !== true || (!hasEdge && !hasApiProvider)) {
      throw new Error('The neural voice service is not available.');
    }
    state.backendOnline = true;
    state.engineChecked = true;
    setEngineState('online', 'Studio ready', 'Speech providers are ready. Internet is required for new takes.');
    els.engineNotice.hidden = true;
  } catch {
    switchToBrowserFallback();
  } finally {
    window.clearTimeout(timeout);
    state.engineChecked = true;
  }
}

/* --------------------------------------------------------------------------
   Dialog
   -------------------------------------------------------------------------- */

function openInfoDialog() {
  if (!els.infoDialog) return;
  if (typeof els.infoDialog.showModal === 'function') {
    if (!els.infoDialog.open) els.infoDialog.showModal();
  } else {
    els.infoDialog.setAttribute('open', '');
  }
}

function closeInfoDialog() {
  if (!els.infoDialog) return;
  if (typeof els.infoDialog.close === 'function' && els.infoDialog.open) {
    els.infoDialog.close();
  } else {
    els.infoDialog.removeAttribute('open');
  }
}

function openSettingsDialog() {
  if (!els.settingsDialog || els.settingsDialog.open) return;
  state.preferences.returnFocus = document.activeElement;
  if (typeof els.settingsDialog.showModal === 'function') {
    els.settingsDialog.showModal();
  } else {
    els.settingsDialog.setAttribute('open', '');
  }
}

function closeSettingsDialog() {
  if (!els.settingsDialog) return;
  if (typeof els.settingsDialog.close === 'function' && els.settingsDialog.open) {
    els.settingsDialog.close();
  } else {
    els.settingsDialog.removeAttribute('open');
    const opener = state.preferences.returnFocus;
    state.preferences.returnFocus = null;
    if (opener && typeof opener.focus === 'function') opener.focus();
  }
}

function activateSettingsTab(tab, focus = false) {
  const tabs = [
    { button: els.settingsGeneralTab, panel: els.settingsGeneralPanel },
    { button: els.settingsApiKeysTab, panel: els.settingsApiKeysPanel },
  ];
  if (!tabs.some((item) => item.button === tab)) return;

  tabs.forEach(({ button, panel }) => {
    const active = button === tab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    panel.hidden = !active;
  });
  if (focus) tab.focus();
}

/* --------------------------------------------------------------------------
   Writing voice skill (editable template, autosaved + exportable)
   -------------------------------------------------------------------------- */

function countSkillPlaceholders(text) {
  return (String(text || '').match(SKILL_PLACEHOLDER_RE) || []).length;
}

function skillTemplateTotal() {
  return countSkillPlaceholders(getSkillTemplate());
}

function loadSkillState() {
  const template = getSkillTemplate();
  const saved = readJSON(STORAGE.skill, null);
  if (saved && typeof saved === 'object' && typeof saved.text === 'string' && saved.text.trim()) {
    state.skill.text = saved.text.replace(/\r\n?/g, '\n');
    state.skill.name = typeof saved.name === 'string' ? saved.name.replace(/[\r\n]+/g, ' ').slice(0, 60) : '';
  } else {
    state.skill.text = template;
    state.skill.name = '';
  }
}

function renderSkillProfile() {
  if (!els.profileChip) return;
  const name = state.skill.name.trim();
  if (name) {
    els.profileChip.hidden = false;
    els.profileAvatar.textContent = Array.from(name)[0].toUpperCase();
    els.profileName.textContent = name;
    els.profileChip.title = `${name} — open your writing voice skill`;
    els.profileChip.setAttribute('aria-label', `Open ${name}'s writing voice skill`);
  } else {
    els.profileChip.hidden = true;
    els.profileAvatar.textContent = 'Y';
    els.profileName.textContent = '';
    els.profileChip.title = 'Open your writing voice skill';
    els.profileChip.setAttribute('aria-label', 'Open your writing voice skill');
  }
}

function updateSkillProgress() {
  if (!els.skillProgressText) return;
  const total = skillTemplateTotal();
  const remaining = countSkillPlaceholders(state.skill.text);
  const filled = Math.min(total, Math.max(0, total - remaining));
  const complete = total > 0 && filled >= total;
  const pct = total ? Math.round((filled / total) * 100) : 0;

  els.skillProgressText.textContent = total === 0
    ? 'Template not loaded'
    : complete
      ? 'All prompts filled — sounding like you'
      : `${filled} of ${total} prompts filled`;
  els.skillProgressFill.style.width = `${pct}%`;
  els.skillProgressFill.classList.toggle('is-complete', complete);
  els.skillProgressBar.setAttribute('aria-valuenow', String(filled));
  els.skillProgressBar.setAttribute('aria-valuemax', String(total));
}

function flashSkillSaved() {
  if (!els.skillSavedHint) return;
  els.skillSavedHint.classList.add('is-visible');
  window.clearTimeout(state.skill.hintTimer);
  state.skill.hintTimer = window.setTimeout(() => {
    els.skillSavedHint.classList.remove('is-visible');
  }, 1700);
}

function setSkillStatus(message, tone = 'ok') {
  if (!els.skillStatus) return;
  window.clearTimeout(state.skill.statusTimer);
  els.skillStatus.textContent = message;
  els.skillStatus.classList.toggle('is-error', tone === 'error');
  els.skillStatus.classList.toggle('is-visible', !!message);
  if (message) {
    state.skill.statusTimer = window.setTimeout(() => {
      els.skillStatus.classList.remove('is-visible');
    }, 3600);
  }
}

function saveSkillNow(flash = true) {
  window.clearTimeout(state.skill.saveTimer);
  state.skill.saveTimer = null;
  writeJSON(STORAGE.skill, {
    text: state.skill.text,
    name: state.skill.name.trim(),
    updatedAt: Date.now(),
  });
  if (flash) flashSkillSaved();
}

function scheduleSkillSave() {
  window.clearTimeout(state.skill.saveTimer);
  state.skill.saveTimer = window.setTimeout(() => saveSkillNow(true), 350);
}

function applySkillName(previousName) {
  const previous = String(previousName || '').trim();
  const next = state.skill.name.trim();
  const lineFor = (value) => `${SKILL_INTRO_PREFIX}${value},`;
  const previousLine = previous ? lineFor(previous) : '';
  let text = state.skill.text;

  if (next && next === previous) return;
  if (next) {
    if (previousLine && text.includes(previousLine)) {
      text = text.replace(previousLine, () => lineFor(next));
    } else if (text.includes(SKILL_BLANK_NAME)) {
      text = text.replace(SKILL_BLANK_NAME, () => next);
    }
  } else if (previousLine && text.includes(previousLine)) {
    text = text.replace(previousLine, () => lineFor(SKILL_BLANK_NAME));
  }
  state.skill.text = text;
}

function disarmSkillReset() {
  window.clearTimeout(state.skill.resetTimer);
  if (!els.resetSkillBtn) return;
  els.resetSkillBtn.dataset.armed = 'false';
  els.resetSkillBtn.textContent = 'Reset to template';
  els.resetSkillBtn.classList.remove('is-armed');
}

function resetSkillToTemplate() {
  if (els.resetSkillBtn.dataset.armed !== 'true') {
    els.resetSkillBtn.dataset.armed = 'true';
    els.resetSkillBtn.textContent = 'Click again to reset';
    els.resetSkillBtn.classList.add('is-armed');
    window.clearTimeout(state.skill.resetTimer);
    state.skill.resetTimer = window.setTimeout(disarmSkillReset, 3400);
    return;
  }
  disarmSkillReset();
  const name = state.skill.name.trim();
  let text = getSkillTemplate();
  if (name) text = text.replace(SKILL_BLANK_NAME, () => name);
  state.skill.text = text;
  els.skillEditor.value = text;
  els.skillEditor.setSelectionRange(0, 0);
  updateSkillProgress();
  saveSkillNow(true);
  renderSkillProfile();
  setSkillStatus('Template restored. Add your name and fill in the prompts.');
  els.skillEditor.focus();
  els.skillEditor.scrollTop = 0;
}

function openSkillDialog() {
  if (!els.skillDialog) return;
  els.skillName.value = state.skill.name;
  els.skillEditor.value = state.skill.text;
  els.skillEditor.scrollTop = 0;
  updateSkillProgress();
  renderSkillProfile();
  disarmSkillReset();
  setSkillStatus('');
  if (typeof els.skillDialog.showModal === 'function') {
    if (!els.skillDialog.open) els.skillDialog.showModal();
  } else {
    els.skillDialog.setAttribute('open', '');
  }
}

function closeSkillDialog() {
  if (!els.skillDialog) return;
  if (state.skill.saveTimer) saveSkillNow(false);
  if (typeof els.skillDialog.close === 'function' && els.skillDialog.open) {
    els.skillDialog.close();
  } else {
    els.skillDialog.removeAttribute('open');
  }
}

function handleSkillNameInput() {
  const previous = state.skill.name;
  const next = els.skillName.value.replace(/[\r\n]+/g, ' ').slice(0, 60);
  state.skill.name = next;
  if (next.trim() !== previous.trim()) {
    applySkillName(previous);
    els.skillEditor.value = state.skill.text;
    updateSkillProgress();
  }
  renderSkillProfile();
  scheduleSkillSave();
}

function handleSkillEditorInput() {
  state.skill.text = els.skillEditor.value;
  disarmSkillReset();
  updateSkillProgress();
  scheduleSkillSave();
}

async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* permission denied or unfocused document — fall back below */
  }
  try {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.top = '-1000px';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    helper.setSelectionRange(0, helper.value.length);
    const ok = document.execCommand('copy');
    helper.remove();
    return ok;
  } catch {
    return false;
  }
}

async function handleCopySkill() {
  saveSkillNow(false);
  const ok = await copyTextToClipboard(state.skill.text);
  if (ok) {
    setSkillStatus('Copied to clipboard. Paste it into any AI assistant.');
  } else {
    setSkillStatus("Couldn't copy automatically — select the text above and press Ctrl+C.", 'error');
  }
}

function handleDownloadSkill() {
  saveSkillNow(false);
  const text = state.skill.text.endsWith('\n') ? state.skill.text : `${state.skill.text}\n`;
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'SKILL.md';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  setSkillStatus('SKILL.md downloaded.');
}

/* --------------------------------------------------------------------------
   Event wiring
   -------------------------------------------------------------------------- */

function bindEvents() {
  els.generateBtn.addEventListener('click', handleGenerate);

  els.scriptInput.addEventListener('input', () => {
    updateCharCount();
    hideError();
    scheduleDraftSave();
  });

  els.clearTextBtn.addEventListener('click', () => {
    setScriptText('', { save: true, flash: true });
    els.scriptInput.focus();
  });

  document.querySelectorAll('[data-sample]').forEach((button) => {
    button.addEventListener('click', () => {
      const sample = SAMPLES[button.dataset.sample];
      if (!sample) return;
      setScriptText(sample, { save: true, flash: true });
      els.scriptInput.focus();
      els.scriptInput.setSelectionRange(sample.length, sample.length);
    });
  });

  els.errorDismiss.addEventListener('click', hideError);

  els.regionFilters.addEventListener('click', (event) => {
    const chip = event.target instanceof Element ? event.target.closest('.filter-chip') : null;
    if (chip && chip.dataset.region) setRegionFilter(chip.dataset.region);
  });

  els.presets.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('.preset') : null;
    if (button && button.dataset.preset) setPreset(button.dataset.preset);
  });

  els.resetDeliveryBtn.addEventListener('click', resetDelivery);

  els.speedRange.addEventListener('input', () => {
    state.speed = clamp(Number(els.speedRange.value) || 1, 0.5, 1.5);
    state.preset = detectPreset(state.speed, state.pitch);
    applySettingsUI();
  });

  els.pitchRange.addEventListener('input', () => {
    state.pitch = clamp(Math.round(Number(els.pitchRange.value) || 0), -15, 15);
    state.preset = detectPreset(state.speed, state.pitch);
    applySettingsUI();
  });

  els.playBtn.addEventListener('click', togglePlay);
  els.backBtn.addEventListener('click', () => seekBy(-5000));
  els.fwdBtn.addEventListener('click', () => seekBy(5000));
  els.stopBtn.addEventListener('click', stopPlayback);
  els.downloadBtn.addEventListener('click', handleDownload);

  els.historyList.addEventListener('click', (event) => {
    const row = event.target instanceof Element ? event.target.closest('.history-item') : null;
    if (!row) return;
    const entry = state.history.find((item) => item.id === row.dataset.historyId);
    if (entry) handleHistoryClick(entry);
  });

  els.clearHistoryBtn.addEventListener('click', clearHistory);

  els.shortcutsBtn.addEventListener('click', openInfoDialog);
  els.closeInfoBtn.addEventListener('click', closeInfoDialog);
  els.closeInfoBtn2.addEventListener('click', closeInfoDialog);
  els.infoDialog.addEventListener('click', (event) => {
    if (event.target === els.infoDialog) closeInfoDialog();
  });

  els.settingsBtn.addEventListener('click', openSettingsDialog);
  els.closeSettingsBtn.addEventListener('click', closeSettingsDialog);
  els.speechProvider.addEventListener('change', () => {
    state.speechProvider = els.speechProvider.value;
    if (state.speechProvider === 'elevenlabs' && !state.elevenLabsKey) {
      els.apiKeyStatus.textContent = 'Enter your ElevenLabs API key and load your voices before generating.';
    }
  });
  els.elevenLabsKey.addEventListener('input', () => {
    const apiKey = els.elevenLabsKey.value.trim();
    if (apiKey !== state.elevenLabsKey) {
      state.elevenLabsKey = '';
      state.elevenLabsVoices = [];
      els.elevenLabsVoice.replaceChildren(new Option('Load voices after entering your key', ''));
      els.elevenLabsVoice.disabled = true;
    }
    if (apiKey) {
      els.apiKeyStatus.textContent = 'Key is held only in this page. Load your voices to check it.';
    } else {
      els.apiKeyStatus.textContent = 'Keys are not saved. They will be cleared when you reload or close this page.';
    }
  });
  els.loadElevenLabsVoicesBtn.addEventListener('click', loadElevenLabsVoices);
  els.clearElevenLabsKeyBtn.addEventListener('click', () => {
    state.elevenLabsKey = '';
    state.elevenLabsVoices = [];
    state.speechProvider = 'edge';
    els.elevenLabsKey.value = '';
    els.elevenLabsVoice.replaceChildren(new Option('Enter your key and load voices', ''));
    els.elevenLabsVoice.disabled = true;
    els.speechProvider.value = 'edge';
    els.apiKeyStatus.textContent = 'API key cleared from this page.';
    els.elevenLabsKey.focus();
  });
  [els.settingsGeneralTab, els.settingsApiKeysTab].forEach((tab) => {
    tab.addEventListener('click', () => activateSettingsTab(tab));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const tabs = [els.settingsGeneralTab, els.settingsApiKeysTab];
      const currentIndex = tabs.indexOf(tab);
      const nextIndex = event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tabs.length - 1
          : (currentIndex + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      activateSettingsTab(tabs[nextIndex], true);
    });
  });
  els.settingsDialog.addEventListener('click', (event) => {
    if (event.target === els.settingsDialog) closeSettingsDialog();
  });
  els.settingsDialog.addEventListener('close', () => {
    const opener = state.preferences.returnFocus;
    state.preferences.returnFocus = null;
    if (opener && typeof opener.focus === 'function') opener.focus();
  });
  document.querySelectorAll('input[name="theme"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      state.preferences.theme = input.value;
      applyPreferences();
      savePreferences();
    });
  });
  els.reduceMotion.addEventListener('change', () => {
    state.preferences.reduceMotion = els.reduceMotion.checked;
    applyPreferences();
    savePreferences();
  });
  if (window.matchMedia) {
    const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
    const updateSystemTheme = () => {
      if (state.preferences.theme === 'system') applyPreferences();
    };
    if (typeof colorScheme.addEventListener === 'function') {
      colorScheme.addEventListener('change', updateSystemTheme);
    } else if (typeof colorScheme.addListener === 'function') {
      colorScheme.addListener(updateSystemTheme);
    }

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateSystemMotion = () => applyPreferences();
    if (typeof motionPreference.addEventListener === 'function') {
      motionPreference.addEventListener('change', updateSystemMotion);
    } else if (typeof motionPreference.addListener === 'function') {
      motionPreference.addListener(updateSystemMotion);
    }
  }

  els.voiceSkillBtn.addEventListener('click', openSkillDialog);
  els.profileChip.addEventListener('click', openSkillDialog);
  els.closeSkillBtn.addEventListener('click', closeSkillDialog);
  els.skillDialog.addEventListener('click', (event) => {
    if (event.target === els.skillDialog) closeSkillDialog();
  });
  els.skillDialog.addEventListener('close', () => {
    if (state.skill.saveTimer) saveSkillNow(false);
  });
  els.skillName.addEventListener('input', handleSkillNameInput);
  els.skillEditor.addEventListener('input', handleSkillEditorInput);
  els.resetSkillBtn.addEventListener('click', resetSkillToTemplate);
  els.copySkillBtn.addEventListener('click', handleCopySkill);
  els.downloadSkillBtn.addEventListener('click', handleDownloadSkill);

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented) return;

    if (event.key === 'Escape' && els.settingsDialog.open) {
      event.preventDefault();
      closeSettingsDialog();
      return;
    }

    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key === ',') {
      event.preventDefault();
      if (els.settingsDialog.open) closeSettingsDialog();
      else openSettingsDialog();
      return;
    }

    const dialogOpen = (els.infoDialog && els.infoDialog.open)
      || (els.skillDialog && els.skillDialog.open)
      || (els.settingsDialog && els.settingsDialog.open);
    if (mod && event.key === 'Enter') {
      if (dialogOpen) return;
      event.preventDefault();
      handleGenerate();
      return;
    }

    if (event.code !== 'Space' || mod || event.altKey) return;
    if (dialogOpen) return;

    const target = event.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    if (
      tag === 'textarea' ||
      tag === 'input' ||
      tag === 'button' ||
      tag === 'a' ||
      tag === 'select' ||
      (target && target.isContentEditable) ||
      target === els.waveCanvas
    ) {
      return;
    }

    if (state.current) {
      event.preventDefault();
      togglePlay();
    }
  });

  document.addEventListener('pointerdown', warmAudioGraph, { once: true, capture: true });
  document.addEventListener('keydown', warmAudioGraph, { once: true, capture: true });

  const saveOnLeave = () => {
    if (state.draftTimer) saveDraftNow(false);
    if (state.skill.saveTimer) saveSkillNow(false);
    saveSettings();
  };
  window.addEventListener('pagehide', saveOnLeave);
  window.addEventListener('beforeunload', saveOnLeave);
}

/* --------------------------------------------------------------------------
   Init
   -------------------------------------------------------------------------- */

function init() {
  loadPreferences();
  loadStoredState();
  loadSkillState();
  state.history = loadStoredHistory();

  buildEmptyWave();
  renderVoiceGrid();
  renderSkillProfile();
  applySettingsUI(false);
  updateCharCount();
  renderHistory();

  bindAudioEvents();
  bindWaveEvents();
  bindEvents();
  primeBrowserVoices();

  setPlayerStage('empty');
  state.engineReady = checkStudio();
}

init();




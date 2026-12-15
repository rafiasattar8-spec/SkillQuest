/**
 * SkillQuest — Optional Subtle UI Sound Effects (sound.js)
 * Uses pure Web Audio API synthesis (zero external audio files, zero tracking).
 * Default is OFF ("false") and persisted in localStorage.
 */

const SOUND_STORAGE_KEY = "skillquest_sound_enabled_v1";

let _soundEnabled = loadSoundInitial();
let _audioCtx = null;
const _soundListeners = new Set();

function loadSoundInitial() {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function isSoundEnabled() {
  return _soundEnabled;
}

export function setSoundEnabled(enabled) {
  _soundEnabled = Boolean(enabled);
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, _soundEnabled ? "true" : "false");
  } catch {
    // ignore storage quota/privacy mode errors
  }
  syncSoundToggleDom();
  _soundListeners.forEach((fn) => {
    try {
      fn(_soundEnabled);
    } catch {
      // ignore
    }
  });
  if (_soundEnabled) {
    playUiSound("toggle");
  }
}

export function syncSoundToggleDom() {
  document.querySelectorAll("[data-sound-toggle]").forEach((el) => {
    if (el instanceof HTMLInputElement) {
      el.checked = _soundEnabled;
    } else if (el instanceof HTMLButtonElement) {
      el.setAttribute("aria-pressed", String(_soundEnabled));
      el.classList.toggle("is-active", _soundEnabled);
      const label = el.querySelector("[data-sound-label]");
      if (label) {
        label.textContent = _soundEnabled ? "Sound: On" : "Sound: Off";
      }
    }
  });
}

function getContext() {
  if (_audioCtx) return _audioCtx;
  const Ctx =
    window.AudioContext ||
    /** @type {any} */ (window).webkitAudioContext;
  if (!Ctx) return null;
  try {
    _audioCtx = new Ctx();
    return _audioCtx;
  } catch {
    return null;
  }
}

function playTone(freq, duration = 0.08, { type = "sine", volume = 0.045, delay = 0 } = {}) {
  const ctx = getContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/**
 * Play a subtle RPG UI sound if sound is toggled ON.
 * Kinds: "click" | "toggle" | "success" | "quest" | "levelup" | "error"
 */
export function playUiSound(kind = "click") {
  if (!_soundEnabled) return;

  switch (kind) {
    case "click":
      playTone(540, 0.055, { type: "triangle", volume: 0.03 });
      break;
    case "toggle":
      playTone(440, 0.07, { type: "sine", volume: 0.04, delay: 0 });
      playTone(660, 0.09, { type: "sine", volume: 0.04, delay: 0.05 });
      break;
    case "success":
      playTone(523.25, 0.09, { type: "sine", volume: 0.045, delay: 0 });
      playTone(659.25, 0.11, { type: "sine", volume: 0.045, delay: 0.06 });
      break;
    case "quest":
      playTone(440, 0.09, { type: "triangle", volume: 0.04, delay: 0 });
      playTone(554.37, 0.09, { type: "triangle", volume: 0.04, delay: 0.07 });
      playTone(659.25, 0.14, { type: "sine", volume: 0.045, delay: 0.14 });
      break;
    case "levelup":
      playTone(523.25, 0.1, { type: "triangle", volume: 0.05, delay: 0 });
      playTone(659.25, 0.1, { type: "triangle", volume: 0.05, delay: 0.08 });
      playTone(783.99, 0.12, { type: "triangle", volume: 0.05, delay: 0.16 });
      playTone(1046.5, 0.22, { type: "sine", volume: 0.055, delay: 0.24 });
      break;
    case "error":
      playTone(220, 0.1, { type: "sine", volume: 0.04, delay: 0 });
      playTone(185, 0.12, { type: "sine", volume: 0.035, delay: 0.06 });
      break;
    default:
      playTone(500, 0.05, { type: "sine", volume: 0.03 });
  }
}

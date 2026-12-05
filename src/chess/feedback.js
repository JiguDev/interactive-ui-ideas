import { useCallback, useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'living-ui:chess:feedback';
const DEFAULTS = { sound: true, haptics: true, autoFlip: true };
const HAPTICS = { check: [35], mate: [70, 55, 140] };
const FADE = 0.0001;

// Offset, pitch, duration, volume, waveform, and optional ending pitch.
const sounds = {
  move: [[0, 505, .055, .12, 'triangle', 270], [.003, 890, .026, .045, 'sine', 540]],
  capture: [[0, 360, .088, .16, 'triangle', 152], [.014, 730, .037, .07, 'triangle', 410]],
  castle: [[0, 460, .07, .13, 'triangle', 245], [.076, 600, .07, .14, 'triangle', 325]],
  check: [[.10, 620, .095, .09, 'sine'], [.19, 878, .13, .10, 'triangle']],
  mate: [[.12, 393, .15, .1, 'triangle'], [.209, 494, .19, .105, 'triangle'],
    [.30, 587, .23, .095, 'triangle'], [.39, 786, .32, .08, 'sine']],
};

function note(context, time, [offset, pitch, duration, volume, wave, endPitch], active) {
  const starts = time + offset;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(pitch, starts);
  if (endPitch) oscillator.frequency.exponentialRampToValueAtTime(endPitch, starts + duration);
  gain.gain.setValueAtTime(FADE, starts);
  gain.gain.exponentialRampToValueAtTime(volume, starts + .004);
  gain.gain.exponentialRampToValueAtTime(FADE, starts + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  active.add(oscillator);
  oscillator.addEventListener('ended', () => {
    active.delete(oscillator);
    oscillator.disconnect();
    gain.disconnect();
  }, { once: true });
  oscillator.start(starts);
  oscillator.stop(starts + duration);
}

function createChessAudio() {
  let context;
  let generation = 0;
  const active = new Set();

  async function ready() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context ??= new AudioContext();
    const current = context;
    if (current.state !== 'running') await current.resume();
    return current.state === 'running' && current === context ? current : null;
  }

  function stop() {
    generation += 1;
    for (const oscillator of active) oscillator.stop();
    active.clear();
  }

  return {
    prime() { void ready().catch(() => {}); },
    play(cue, alert) {
      const request = ++generation;
      void ready().then((current) => {
        if (!current || request !== generation) return;
        const start = current.currentTime + .008;
        for (const spec of sounds[cue]) note(current, start, spec, active);
        if (alert) for (const spec of sounds[alert]) note(current, start, spec, active);
      }).catch(() => {});
    },
    stop,
    dispose() {
      stop();
      if (context) void context.close().catch(() => {});
      context = null;
    },
  };
}

function loadPreferences() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    return {
      sound: typeof saved?.sound === 'boolean' ? saved.sound : DEFAULTS.sound,
      haptics: typeof saved?.haptics === 'boolean' ? saved.haptics : DEFAULTS.haptics,
      autoFlip: typeof saved?.autoFlip === 'boolean' ? saved.autoFlip : DEFAULTS.autoFlip,
    };
  } catch {
    return DEFAULTS;
  }
}

function vibrate(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Embedded contexts or device settings can block vibration.
  }
}

export function useChessFeedback() {
  const [preferences, setPreferences] = useState(loadPreferences);
  const current = useRef(preferences);
  const audio = useRef(null);
  const supportsHaptics = typeof navigator.vibrate === 'function' &&
    (navigator.maxTouchPoints > 0 || window.matchMedia('(any-pointer: coarse)').matches);

  useEffect(() => () => {
    audio.current?.dispose();
    audio.current = null;
    if (supportsHaptics && current.current.haptics) vibrate(0);
  }, [supportsHaptics]);

  const toggle = (key) => {
    const next = { ...current.current, [key]: !current.current[key] };
    current.current = next;
    setPreferences(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Preferences still apply when browser storage is unavailable.
    }
    if (key === 'sound') {
      if (next.sound) {
        audio.current ??= createChessAudio();
        audio.current.play('move');
      } else {
        audio.current?.dispose();
      }
    }
    if (key === 'haptics' && !next.haptics) vibrate(0);
    return next[key];
  };

  const prime = useCallback(() => {
    if (!current.current.sound) return;
    audio.current ??= createChessAudio();
    audio.current.stop();
    audio.current.prime();
  }, []);

  const onMove = useCallback((move, checked, checkmate) => {
    const alert = checkmate ? 'mate' : checked ? 'check' : null;
    if (current.current.sound) {
      const cue = move.isKingsideCastle() || move.isQueensideCastle() ? 'castle' : move.captured ? 'capture' : 'move';
      audio.current ??= createChessAudio();
      audio.current.play(cue, alert);
    }
    if (alert && supportsHaptics && current.current.haptics) vibrate(HAPTICS[alert]);
  }, [supportsHaptics]);

  return { ...preferences, supportsHaptics, toggle, prime, onMove };
}

const MELODY = [0, 3, 7, 10, 7, 5, 3, 0];
const BASS_LINE = [0, 3, -2, 5];
const MIN_GAIN = 0.0001;

// Older iOS versions use the media category while an HTML audio element is playing.
function silentWave() {
  const frames = 1000;
  const bytes = new Uint8Array(44 + frames);
  const header = new DataView(bytes.buffer);
  const writeLabel = (offset, text) => bytes.set([...text].map((character) => character.charCodeAt(0)), offset);
  writeLabel(0, 'RIFF');
  header.setUint32(4, bytes.length - 8, true);
  writeLabel(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, 8000, true);
  header.setUint32(28, 8000, true);
  header.setUint16(32, 1, true);
  header.setUint16(34, 8, true);
  writeLabel(36, 'data');
  header.setUint32(40, frames, true);
  bytes.fill(128, 44);
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
}

export function createPlaybackRoute() {
  const session = navigator.audioSession;
  const legacyIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let previousType;
  let carrier;

  return {
    activate() {
      if (session) {
        try {
          const type = session.type;
          session.type = 'playback';
          previousType ??= type;
          return;
        } catch {
          // Embedded browsers can expose the API without allowing the category change.
        }
      }
      if (legacyIOS && !carrier) {
        carrier = new Audio(silentWave());
        carrier.loop = true;
        carrier.setAttribute('playsinline', '');
      }
      if (carrier?.paused) void carrier.play().catch(() => {});
    },
    release() {
      carrier?.pause();
      if (previousType !== undefined) {
        try {
          if (session.type === 'playback') session.type = previousType;
        } catch {
          // The browser can revoke access to the audio session.
        }
        previousType = undefined;
      }
    },
  };
}

export async function resumeSequencerAudio(context) {
  let timer;
  try {
    await Promise.race([
      context.resume(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Audio resume timed out.')), 3000);
      }),
    ]);
    if (context.state !== 'running') throw new Error('Audio output is interrupted.');
  } finally {
    clearTimeout(timer);
  }
}

const melodicVoices = {
  bass: { wave: 'triangle', volume: .12, length: .20, attack: .006, falloff: .07 },
  subBass: { wave: 'sine', volume: .25, length: .48, attack: .008, falloff: .16, bend: 65, overtones: [[2, .12]] },
  casio: { wave: 'square', volume: .115, length: .25, attack: .004, falloff: .075, filter: 2300, overtones: [[2, .28], [3, .13]] },
  electricPiano: { wave: 'sine', volume: .19, length: .50, attack: .008, falloff: .12, overtones: [[2, .36, .16], [5.02, .16, .095], [7, .07, .06]] },
  organ: { wave: 'sine', volume: .13, length: .34, attack: .014, falloff: .10, overtones: [[2, .55], [3, .28], [4, .17]] },
  synthLead: { wave: 'sawtooth', volume: .085, length: .30, attack: .012, falloff: .09, filter: 2900, vibrato: 14 },
  synthPad: { wave: 'triangle', volume: .10, length: .65, attack: .092, falloff: .24, filter: 1450, detune: 10, overtones: [[2, .22]] },
  flute: { wave: 'sine', volume: .19, length: .36, attack: .034, falloff: .12, vibrato: 14, overtones: [[2, .17], [3, .045]], breath: .045 },
  clarinet: { wave: 'sine', volume: .15, length: .36, attack: .025, falloff: .115, overtones: [[3, .44], [5, .17], [7, .075]], breath: .016 },
  trumpet: { wave: 'sawtooth', volume: .10, length: .28, attack: .03, falloff: .095, filter: 1850, vibrato: 10, bend: -30 },
  guitar: { wave: 'triangle', volume: .21, length: .35, attack: .004, falloff: .08, overtones: [[2, .31, .12], [3, .18, .08], [4, .08, .055]] },
  strings: { wave: 'sawtooth', volume: .09, length: .61, attack: .075, falloff: .25, filter: 1300, detune: 6, vibrato: 10 },
  marimba: { wave: 'sine', volume: .24, length: .29, attack: .003, falloff: .065, overtones: [[4, .28, .075], [9.2, .05, .045]] },
  bell: { wave: 'sine', volume: .20, length: .57, attack: .003, falloff: .15, overtones: [[2.76, .31, .43], [5.4, .15, .24], [8.93, .065, .15]] },
};

const drums = {
  kick: { tone: [138, 42, .43, .20] },
  clap: { noise: [.16, .115, 1350, 'bandpass'], repeats: [0, .016, .031] },
  hat: { noise: [.086, .063, 6800, 'highpass'] },
  openHat: { noise: [.093, .22, 6450, 'highpass'] },
  shaker: { noise: [.105, .084, 4800, 'bandpass'], repeats: [0, .024] },
  snare: { tone: [188, 121, .15, .10], noise: [.25, .17, 2000, 'highpass'] },
  tom: { tone: [184, 74, .29, .29], noise: [.055, .070, 500, 'lowpass'] },
  rim: { tone: [870, 630, .14, .052], noise: [.12, .039, 3250, 'bandpass'] },
};

function envelope(context, output, time, volume, attack, length, falloff) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(MIN_GAIN, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + attack);
  gain.gain.setTargetAtTime(MIN_GAIN, time + attack, falloff);
  const release = length - Math.min(.025, length / 4);
  const releaseGain = MIN_GAIN + (volume - MIN_GAIN) * Math.exp(-(release - attack) / falloff);
  gain.gain.setValueAtTime(releaseGain, time + release);
  gain.gain.exponentialRampToValueAtTime(MIN_GAIN, time + length);
  gain.connect(output);
  return gain;
}

function playOscillator(context, output, options) {
  const { time, frequency, length, wave = 'sine', bend = 0, endFrequency = frequency, detune = 0, vibrato } = options;
  const oscillator = context.createOscillator();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(frequency * 2 ** (bend / 1200), time);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + Math.min(length * .8, bend ? .07 : .16));
  oscillator.detune.value = detune;
  vibrato?.connect(oscillator.detune);
  oscillator.connect(output);
  oscillator.start(time);
  oscillator.stop(time + length);
}

function playNoise(context, output, buffer, time, settings, attack = .004) {
  const [volume, length, frequency, type] = settings;
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = .7;
  source.connect(filter).connect(envelope(context, output, time, volume, attack, length, length / 3.5));
  source.start(time, Math.random() * (buffer.duration - length), length);
}

function playMelodic(context, output, buffer, voice, note, time) {
  const { wave, attack, length, falloff, volume, filter, bend, detune, overtones = [], breath } = voice;
  const frequency = 440 * 2 ** ((note - 69) / 12);
  let destination = output;
  if (filter) {
    destination = context.createBiquadFilter();
    destination.type = 'lowpass';
    destination.frequency.value = filter;
    destination.connect(output);
  }
  let vibrato;
  if (voice.vibrato) {
    const lfo = context.createOscillator();
    vibrato = context.createGain();
    lfo.frequency.value = 5.2;
    vibrato.gain.setValueAtTime(0, time);
    vibrato.gain.linearRampToValueAtTime(voice.vibrato, time + .14);
    lfo.connect(vibrato);
    lfo.start(time);
    lfo.stop(time + length);
  }
  const base = envelope(context, destination, time, volume, attack, length, falloff);
  playOscillator(context, base, { time, frequency, wave, length, bend, vibrato });
  if (detune) {
    const layer = envelope(context, destination, time, volume * .55, attack, length, falloff);
    playOscillator(context, layer, { time, frequency, wave, length, detune, vibrato });
  }
  for (const [ratio, level, duration = length] of overtones) {
    const partial = envelope(context, destination, time, volume * level, Math.min(attack, duration / 4), duration, Math.min(falloff, duration / 3));
    playOscillator(context, partial, { time, frequency: frequency * ratio, length: duration, vibrato });
  }
  if (breath) playNoise(context, output, buffer, time, [breath, length, 2500, 'bandpass'], attack);
}

export function createSequencerAudio(context) {
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -17;
  compressor.ratio.value = 4;
  compressor.connect(context.destination);
  const loop = context.createGain();
  loop.connect(compressor);
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;

  return {
    setLoopAudible(audible) {
      loop.gain.setTargetAtTime(audible ? 1 : 0, context.currentTime, .008);
    },
    play(track, step) {
      const output = step === undefined ? compressor : loop;
      const time = context.currentTime;
      const drum = drums[track.id];
      if (drum) {
        if (drum.tone) {
          const [frequency, endFrequency, volume, length] = drum.tone;
          const gain = envelope(context, output, time, volume, .004, length, length / 3.5);
          playOscillator(context, gain, { time, frequency, endFrequency, length });
        }
        if (drum.noise) {
          for (const offset of drum.repeats ?? [0]) playNoise(context, output, noise, time + offset, drum.noise);
        }
        return;
      }
      const motif = track.id === 'bass' || track.id === 'subBass' ? BASS_LINE : MELODY;
      const note = track.note + (step === undefined ? 0 : motif[step % motif.length]);
      playMelodic(context, output, noise, melodicVoices[track.id], note, time);
    },
  };
}

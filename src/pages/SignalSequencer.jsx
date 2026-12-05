import { useEffect, useRef, useState } from 'react';
import './Experiments.css';

import { lanes, STEPS } from '../data/sequencerPattern.js';

const defaultPattern = () => lanes.map(({ beats }) => Array.from({ length: STEPS }, (_, step) => beats.includes(step)));

function playSound(context, lane, step) {
  const now = context.currentTime;
  const gain = context.createGain();
  gain.connect(context.destination);
  if (lane === 1 || lane === 2) {
    const length = lane === 1 ? 0.13 : 0.06;
    const noise = context.createBuffer(1, context.sampleRate * length, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'highpass';
    filter.frequency.value = lane === 1 ? 1100 : 6500;
    gain.gain.setValueAtTime(lane === 1 ? 0.16 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);
    source.connect(filter).connect(gain);
    source.start(now);
    return;
  }
  const tone = context.createOscillator();
  const kick = lane === 0;
  tone.type = kick ? 'sine' : 'triangle';
  tone.frequency.setValueAtTime(kick ? 138 : [82.4, 98, 73.4, 110][step % 4], now);
  if (kick) tone.frequency.exponentialRampToValueAtTime(42, now + 0.16);
  gain.gain.setValueAtTime(kick ? 0.5 : 0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
  tone.connect(gain);
  tone.start(now);
  tone.stop(now + 0.2);
}

export default function SignalSequencer() {
  const [pattern, setPattern] = useState(defaultPattern);
  const [bpm, setBpm] = useState(112);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const [muted, setMuted] = useState(false);
  const [message, setMessage] = useState('');
  const context = useRef(null);
  const nextStep = useRef(0);
  const live = useRef({ pattern, muted });

  useEffect(() => { live.current = { pattern, muted }; }, [pattern, muted]);
  useEffect(() => () => { void context.current?.close().catch(() => {}); }, []);

  useEffect(() => {
    if (!playing) return;
    function tick() {
      const index = nextStep.current;
      setStep(index);
      nextStep.current = (index + 1) % STEPS;
      if (!live.current.muted) {
        live.current.pattern.forEach((row, lane) => {
          if (row[index]) playSound(context.current, lane, index);
        });
      }
    }
    tick();
    const timer = window.setInterval(tick, 60000 / bpm / 4);
    return () => clearInterval(timer);
  }, [bpm, playing]);

  async function togglePlayback() {
    if (playing) {
      setPlaying(false);
      setStep(-1);
      nextStep.current = 0;
      return;
    }
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      context.current ??= new Audio();
      await context.current.resume();
      setMessage('');
      setPlaying(true);
    } catch {
      setMessage('Audio playback is unavailable in this browser.');
    }
  }

  function togglePad(row, column) {
    setPattern((previous) => previous.map((line, index) => (
      index === row ? line.map((active, position) => position === column ? !active : active) : line
    )));
  }

  return (
    <main className="experiment sequencer-page">
      <header className="experiment-header"><a className="nav-back-pill" href="#/">← Collection</a></header>
      <section className="sequencer-layout">
        <div className="experiment-copy">
          <h1>Signal Sequencer<span>.</span></h1>
          <p>Turn on pads to layer kick, clap, hi-hat, and bass into a looping beat.</p>
        </div>
        <div className="sequencer-board">
          <div className="sequencer-controls">
            <div className="experiment-actions">
              <button className="experiment-primary" onClick={togglePlayback}>{playing ? 'Stop' : 'Play loop'}</button>
              <button className="experiment-secondary" aria-pressed={muted} onClick={() => setMuted(!muted)}>{muted ? 'Unmute' : 'Mute'}</button>
            </div>
            <label className="tempo-control">Tempo <input type="range" min="65" max="165" value={bpm} onChange={(e) => setBpm(Number(e.target.value))} />
              <output>{bpm} BPM</output>
            </label>
          </div>
          <div className="sequencer-scroll">
            <div className="sequencer-grid">
              <div className="sequencer-row sequencer-marks" aria-hidden="true">
                <span />
                {Array.from({ length: STEPS }, (_, index) => <span key={index}>{index % 4 === 0 ? index / 4 + 1 : '·'}</span>)}
              </div>
              {lanes.map(({ name, color }, row) => (
                <div key={name} className="sequencer-row" style={{ '--lane-color': color }}>
                  <span>{name}</span>
                  {pattern[row].map((active, column) => (
                    <button key={column} className={column === step ? 'is-playing' : ''}
                      onClick={() => togglePad(row, column)} aria-pressed={active} aria-label={`${name}, step ${column + 1}`} />
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="sequencer-footer">
            <p role="status">{message || (playing ? 'Loop playing' : 'Loop stopped')}</p>
            <div className="experiment-actions">
              <button className="experiment-secondary" onClick={() => setPattern(lanes.map(() => Array(STEPS).fill(false)))}>Clear</button>
              <button className="experiment-secondary" onClick={() => setPattern(defaultPattern())}>Reset pattern</button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

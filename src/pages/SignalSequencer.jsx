import { useEffect, useRef, useState } from 'react';
import { createPlaybackRoute, createSequencerAudio, resumeSequencerAudio } from '../audio/sequencerAudio.js';
import { createPads, createTrack, instrumentGroups, instrumentsById, lanes, STEPS } from '../data/sequencerPattern.js';
import './Experiments.css';

const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const STEPS_PER_BEAT = 4;
const beatRanges = Array.from({ length: STEPS / STEPS_PER_BEAT }, (_, index) => index * STEPS_PER_BEAT);
const defaultTracks = () => lanes.map((instrument) => createTrack(instrument, instrument.beats));

function RootNoteSelect({ name, note, onChange }) {
  const octaveStart = Math.floor(note / 12) * 12;
  const octave = octaveStart / 12 - 1;
  return (
    <select value={note} aria-label={`Root note for ${name}`} title="Root note"
      onChange={(e) => onChange(Number(e.target.value))}>
      {notes.map((pitch, index) => <option key={pitch} value={octaveStart + index}>{pitch}{octave}</option>)}
    </select>
  );
}

export default function SignalSequencer() {
  const [tracks, setTracks] = useState(defaultTracks);
  const [selection, setSelection] = useState('casio');
  const [bpm, setBpm] = useState(112);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const [visibleBeat, setVisibleBeat] = useState(0);
  const [audioState, setAudioState] = useState('idle');
  const [starting, setStarting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [message, setMessage] = useState('');
  const trackPicker = useRef(null);
  const audio = useRef(null);
  const output = useRef(null);
  const playIntent = useRef(false);
  const releaseTimer = useRef(null);
  const nextStep = useRef(0);
  const live = useRef({ tracks, muted });
  const selectedInstrument = instrumentsById[selection];
  const alreadyInLoop = tracks.some(({ id }) => id === selection);

  useEffect(() => { live.current = { tracks, muted }; }, [tracks, muted]);
  useEffect(() => { audio.current?.sampler.setLoopAudible(playing && !muted); }, [playing, muted]);
  useEffect(() => () => {
    clearTimeout(releaseTimer.current);
    output.current?.release();
    const engine = audio.current;
    audio.current = null;
    if (engine) {
      engine.context.removeEventListener('statechange', engine.onStateChange);
      void engine.context.close().catch(() => {});
    }
  }, []);
  const interrupted = playing && audioState !== 'running';
  const visibleStart = visibleBeat * STEPS_PER_BEAT;
  const isOutsideBeat = (index) => index < visibleStart || index >= visibleStart + STEPS_PER_BEAT;

  useEffect(() => {
    if (!playing || interrupted) return;
    function tick() {
      const index = nextStep.current;
      setStep(index);
      nextStep.current = (index + 1) % STEPS;
      if (live.current.muted) return;
      for (const track of live.current.tracks) {
        if (track.pads[index]) audio.current.sampler.play(track, index);
      }
    }
    tick();
    const timer = window.setInterval(tick, 60000 / bpm / 4);
    return () => clearInterval(timer);
  }, [bpm, interrupted, playing]);

  function releaseOutput() {
    clearTimeout(releaseTimer.current);
    output.current?.release();
    const context = audio.current?.context;
    if (context) void context.suspend().catch(() => {});
  }

  async function getAudio() {
    clearTimeout(releaseTimer.current);
    output.current ??= createPlaybackRoute();
    output.current.activate();
    if (!audio.current) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      const context = new Audio();
      const onStateChange = () => setAudioState(context.state);
      audio.current = { context, sampler: createSequencerAudio(context), onStateChange };
      context.addEventListener('statechange', onStateChange);
    }
    const engine = audio.current;
    await resumeSequencerAudio(engine.context);
    if (audio.current !== engine) throw new Error('The sequencer has closed.');
    setAudioState(engine.context.state);
    return engine.sampler;
  }

  async function startPlayback() {
    playIntent.current = true;
    setStarting(true);
    setMessage('');
    try {
      await getAudio();
      setPlaying(true);
    } catch {
      if (!playing) {
        playIntent.current = false;
        releaseOutput();
      }
      setMessage('Audio could not start. Check your media volume and try again.');
    } finally {
      setStarting(false);
    }
  }

  function togglePlayback() {
    if (!playing) {
      void startPlayback();
      return;
    }
    playIntent.current = false;
    setPlaying(false);
    setStep(-1);
    nextStep.current = 0;
    setMessage('');
    audio.current?.sampler.setLoopAudible(false);
    releaseOutput();
  }

  async function audition() {
    const track = tracks.find(({ id }) => id === selection) ?? selectedInstrument;
    try {
      const sampler = await getAudio();
      sampler.play(track);
      setMessage('');
      if (!playIntent.current) {
        clearTimeout(releaseTimer.current);
        releaseTimer.current = setTimeout(releaseOutput, 850);
      }
    } catch {
      if (!playIntent.current) releaseOutput();
      setMessage('Audio could not start. Check your media volume and try again.');
    }
  }

  function addTrack() {
    setTracks((previous) => previous.some(({ id }) => id === selection)
      ? previous : [...previous, createTrack(selectedInstrument)]);
    setMessage(`${selectedInstrument.name} added. Turn on pads to play it in the loop.`);
    trackPicker.current.focus();
  }

  function removeTrack(id) {
    setTracks((previous) => previous.filter((track) => track.id !== id));
    setMessage(`${instrumentsById[id].name} removed.`);
    trackPicker.current.focus();
  }

  function togglePad(id, column) {
    setTracks((previous) => previous.map((track) => track.id === id ? {
      ...track,
      pads: track.pads.map((active, index) => index === column ? !active : active),
    } : track));
    setMessage('');
  }

  function changeNote(id, note) {
    setTracks((previous) => previous.map((track) => track.id === id ? { ...track, note } : track));
  }

  function resetPads(restorePattern) {
    setTracks((previous) => previous.map((track) => {
      const beats = restorePattern ? instrumentsById[track.id].beats : undefined;
      return { ...track, pads: createPads(beats) };
    }));
    setMessage('');
  }

  return (
    <main className="experiment sequencer-page">
      <header className="experiment-header"><a className="nav-back-pill" href="#/">← Collection</a></header>
      <section className="sequencer-layout">
        <div className="experiment-copy">
          <h1>Signal Sequencer<span>.</span></h1>
          <p>Add instruments, then turn on pads to hear them in the loop.</p>
        </div>
        <div className="sequencer-board">
          <div className="sequencer-controls">
            <div className="experiment-actions">
              <button className="experiment-primary" onClick={togglePlayback} disabled={starting}>
                {playing ? 'Stop' : starting ? 'Starting…' : 'Play loop'}
              </button>
              <button className="experiment-secondary" aria-pressed={muted} onClick={() => setMuted(!muted)}>{muted ? 'Unmute' : 'Mute'}</button>
              {interrupted && <button className="experiment-secondary" onClick={startPlayback} disabled={starting}>
                {starting ? 'Resuming…' : 'Resume audio'}
              </button>}
            </div>
            <label className="tempo-control">Tempo <input type="range" min="65" max="165" value={bpm} onChange={(e) => setBpm(Number(e.target.value))} />
              <output>{bpm} BPM</output>
            </label>
          </div>

          <div className="sequencer-library">
            <label htmlFor="instrument-picker">Instrument</label>
            <select id="instrument-picker" ref={trackPicker} value={selection} onChange={(e) => setSelection(e.target.value)}>
              {instrumentGroups.map(({ name, instruments }) => (
                <optgroup key={name} label={name}>
                  {instruments.map(({ id, name: instrumentName }) => <option key={id} value={id}>{instrumentName}</option>)}
                </optgroup>
              ))}
            </select>
            <div className="experiment-actions">
              <button className="experiment-secondary" onClick={audition} disabled={starting}>Audition</button>
              <button className="experiment-primary" onClick={addTrack} disabled={alreadyInLoop}>
                {alreadyInLoop ? 'Already in loop' : 'Add to loop'}
              </button>
            </div>
          </div>

          {tracks.length ? <>
            <div className="sequencer-beats" role="group" aria-label="Steps to edit">
              {beatRanges.map((first, index) => (
                <button type="button" key={first} aria-pressed={visibleBeat === index}
                  aria-label={`Steps ${first + 1} to ${first + STEPS_PER_BEAT}`}
                  className={step >= first && step < first + STEPS_PER_BEAT ? 'has-playhead' : undefined}
                  onClick={() => setVisibleBeat(index)}>
                  {first + 1}–{first + STEPS_PER_BEAT}
                </button>
              ))}
            </div>
            <div className="sequencer-scroll">
              <div className="sequencer-grid">
                <div className="sequencer-row sequencer-marks" aria-hidden="true">
                  <span />
                  {Array.from({ length: STEPS }, (_, index) => (
                    <span key={index} className={isOutsideBeat(index) ? 'is-outside-beat' : undefined}>
                      <span className="sequencer-beat-mark">{index % STEPS_PER_BEAT === 0 ? index / STEPS_PER_BEAT + 1 : '·'}</span>
                      <span className="sequencer-step-number">{index + 1}</span>
                    </span>
                  ))}
                </div>
                {tracks.map(({ id, pads, note }) => {
                  const { name, color } = instrumentsById[id];
                  return (
                    <div key={id} className="sequencer-row" style={{ '--lane-color': color }}>
                      <div className="sequencer-track">
                        <span>{name}</span>
                        {note !== undefined && <RootNoteSelect name={name} note={note} onChange={(pitch) => changeNote(id, pitch)} />}
                        <button className="sequencer-remove" type="button" onClick={() => removeTrack(id)}
                          aria-label={`Remove ${name}`} title={`Remove ${name}`}>×</button>
                      </div>
                      {pads.map((active, column) => (
                        <button key={column} className={`sequencer-pad${column === step ? ' is-playing' : ''}${isOutsideBeat(column) ? ' is-outside-beat' : ''}`}
                          onClick={() => togglePad(id, column)} aria-pressed={active} aria-label={`${name}, step ${column + 1}`} />
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </> : <p className="sequencer-empty">Choose an instrument to start a track.</p>}

          <div className="sequencer-footer">
            <p role="status">{message || (interrupted ? 'Audio paused. Tap Resume audio to continue.' : playing ? 'Loop playing' : 'Loop stopped')}</p>
            <div className="experiment-actions">
              <button className="experiment-secondary" onClick={() => resetPads(false)} disabled={!tracks.length}>Clear</button>
              <button className="experiment-secondary" onClick={() => resetPads(true)} disabled={!tracks.length}>Reset pattern</button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import { createSequencerAudio } from '../audio/sequencerAudio.js';
import { createPads, createTrack, instrumentGroups, instrumentsById, lanes, STEPS } from '../data/sequencerPattern.js';
import './Experiments.css';

const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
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
  const [muted, setMuted] = useState(false);
  const [message, setMessage] = useState('');
  const trackPicker = useRef(null);
  const audio = useRef(null);
  const nextStep = useRef(0);
  const live = useRef({ tracks, muted });
  const selectedInstrument = instrumentsById[selection];
  const alreadyInLoop = tracks.some(({ id }) => id === selection);

  useEffect(() => { live.current = { tracks, muted }; }, [tracks, muted]);
  useEffect(() => { audio.current?.sampler.setLoopAudible(playing && !muted); }, [playing, muted]);
  useEffect(() => () => { void audio.current?.context.close().catch(() => {}); }, []);

  useEffect(() => {
    if (!playing) return;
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
  }, [bpm, playing]);

  async function getAudio() {
    if (!audio.current) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      const context = new Audio();
      audio.current = { context, sampler: createSequencerAudio(context) };
    }
    const { context, sampler } = audio.current;
    if (context.state !== 'running') await context.resume();
    return sampler;
  }

  async function togglePlayback() {
    setMessage('');
    if (playing) {
      setPlaying(false);
      setStep(-1);
      nextStep.current = 0;
      return;
    }
    try {
      await getAudio();
      setPlaying(true);
    } catch {
      setMessage('Audio playback is unavailable in this browser.');
    }
  }

  async function audition() {
    const track = tracks.find(({ id }) => id === selection) ?? selectedInstrument;
    try {
      const sampler = await getAudio();
      sampler.play(track);
      setMessage('');
    } catch {
      setMessage('Audio playback is unavailable in this browser.');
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
              <button className="experiment-primary" onClick={togglePlayback}>{playing ? 'Stop' : 'Play loop'}</button>
              <button className="experiment-secondary" aria-pressed={muted} onClick={() => setMuted(!muted)}>{muted ? 'Unmute' : 'Mute'}</button>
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
              <button className="experiment-secondary" onClick={audition}>Audition</button>
              <button className="experiment-primary" onClick={addTrack} disabled={alreadyInLoop}>
                {alreadyInLoop ? 'Already in loop' : 'Add to loop'}
              </button>
            </div>
          </div>

          {tracks.length ? <div className="sequencer-scroll">
            <div className="sequencer-grid">
              <div className="sequencer-row sequencer-marks" aria-hidden="true">
                <span />
                {Array.from({ length: STEPS }, (_, index) => <span key={index}>{index % 4 === 0 ? index / 4 + 1 : '·'}</span>)}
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
                      <button key={column} className={column === step ? 'sequencer-pad is-playing' : 'sequencer-pad'}
                        onClick={() => togglePad(id, column)} aria-pressed={active} aria-label={`${name}, step ${column + 1}`} />
                    ))}
                  </div>
                );
              })}
            </div>
          </div> : <p className="sequencer-empty">Choose an instrument to start a track.</p>}

          <div className="sequencer-footer">
            <p role="status">{message || (playing ? 'Loop playing' : 'Loop stopped')}</p>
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

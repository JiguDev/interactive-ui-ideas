export const STEPS = 16;

export const lanes = [
  { id: 'kick', name: 'Kick', color: '#cfadff', beats: [0, 4, 8, 12] },
  { id: 'clap', name: 'Clap', color: '#fba8ce', beats: [4, 12] },
  { id: 'hat', name: 'Hi-hat', color: '#a3f9e4', beats: [2, 6, 10, 14] },
  { id: 'bass', name: 'Bass', color: '#edda91', beats: [0, 3, 7, 10, 14], note: 40 },
];

export const instrumentGroups = [
  {
    name: 'Keys & synths',
    instruments: [
      { id: 'casio', name: 'Casio-style Keys', color: '#ffc298', note: 57 },
      { id: 'electricPiano', name: 'Electric Piano', color: '#e3c2ff', note: 57 },
      { id: 'organ', name: 'Organ', color: '#d7ec9e', note: 57 },
      { id: 'synthLead', name: 'Synth Lead', color: '#ffaac5', note: 69 },
      { id: 'synthPad', name: 'Synth Pad', color: '#a7e3ee', note: 57 },
      lanes[3],
      { id: 'subBass', name: '808 Bass', color: '#f0c48d', note: 33 },
    ],
  },
  {
    name: 'Winds & strings',
    instruments: [
      { id: 'flute', name: 'Flute', color: '#9ce6f4', note: 69 },
      { id: 'clarinet', name: 'Clarinet', color: '#afc7ff', note: 57 },
      { id: 'trumpet', name: 'Trumpet', color: '#f5d08b', note: 57 },
      { id: 'guitar', name: 'Plucked Guitar', color: '#b8e6ae', note: 57 },
      { id: 'strings', name: 'Strings', color: '#e7b9d9', note: 57 },
    ],
  },
  {
    name: 'Drums & percussion',
    instruments: [
      ...lanes.slice(0, 3),
      { id: 'snare', name: 'Snare', color: '#f3aab1' },
      { id: 'openHat', name: 'Open Hi-hat', color: '#adefde' },
      { id: 'shaker', name: 'Shaker', color: '#d7e2b0' },
      { id: 'tom', name: 'Tom', color: '#c7b4f0' },
      { id: 'rim', name: 'Rim Click', color: '#f4b6d7' },
      { id: 'marimba', name: 'Marimba', color: '#fbd0a8', note: 57 },
      { id: 'bell', name: 'Bell', color: '#f6e999', note: 69 },
    ],
  },
];

export const instrumentsById = Object.fromEntries(
  instrumentGroups.flatMap(({ instruments }) => instruments.map((instrument) => [instrument.id, instrument]))
);

export function createPads(beats = []) {
  return Array.from({ length: STEPS }, (_, step) => beats.includes(step));
}

export function createTrack(instrument, beats) {
  return {
    id: instrument.id,
    note: instrument.note,
    pads: createPads(beats),
  };
}

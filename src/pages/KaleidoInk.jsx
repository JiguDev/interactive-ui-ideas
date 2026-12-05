import { useRef, useState } from 'react';
import ArcadeLayout from './ArcadeLayout.jsx';

const SIZE = 600;
const CENTER = SIZE / 2;
const palette = [
  ['Mint', '#73f5c4'], ['Gold', '#ffce76'], ['Rose', '#ff8abc'], ['Sky', '#76c9ff'], ['Lilac', '#c2a5ff'],
];

function stroke(canvas, from, to, repeat, color, width) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (let ray = 0; ray < repeat; ray += 1) {
    context.save();
    context.translate(CENTER, CENTER);
    context.rotate((ray + ray % 2) * 2 * Math.PI / repeat);
    if (ray % 2) context.scale(1, -1);
    context.beginPath();
    context.moveTo(from.x - CENTER, from.y - CENTER);
    context.lineTo(to.x - CENTER, to.y - CENTER);
    context.stroke();
    context.restore();
  }
}

export default function KaleidoInk() {
  const canvas = useRef(null);
  const pointer = useRef(null);
  const [repeat, setRepeat] = useState(8);
  const [color, setColor] = useState(palette[0][1]);
  const [width, setWidth] = useState(5);
  const [status, setStatus] = useState('');

  function point(event) {
    const bounds = canvas.current.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * SIZE / bounds.width,
      y: (event.clientY - bounds.top) * SIZE / bounds.height,
    };
  }

  function begin(event) {
    if (pointer.current || event.button !== 0) return;
    canvas.current.setPointerCapture(event.pointerId);
    const start = point(event);
    pointer.current = { id: event.pointerId, point: start };
    stroke(canvas.current, start, { x: start.x + .05, y: start.y }, repeat, color, width);
    setStatus('');
  }

  function draw(event) {
    if (pointer.current?.id !== event.pointerId) return;
    const samples = event.nativeEvent.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) {
      const next = point(sample);
      stroke(canvas.current, pointer.current.point, next, repeat, color, width);
      pointer.current.point = next;
    }
  }

  function end(event) {
    if (pointer.current?.id === event.pointerId) pointer.current = null;
  }

  function stamp() {
    let previous;
    for (let step = 0; step <= 100; step += 1) {
      const t = step * Math.PI / 100;
      const radius = 65 + 120 * Math.sin(t) ** 2;
      const angle = t * 2 / repeat;
      const next = { x: CENTER + radius * Math.cos(angle), y: CENTER + radius * Math.sin(angle) };
      if (previous) stroke(canvas.current, previous, next, repeat, color, width);
      previous = next;
    }
    setStatus('Pattern stamped');
  }

  function clear() {
    canvas.current.getContext('2d')?.clearRect(0, 0, SIZE, SIZE);
    setStatus('Canvas cleared');
  }

  return (
    <ArcadeLayout theme="ink" title="Kaleido Ink" instructions="Draw with your mouse or finger to see each stroke repeat around the center. Try changing the symmetry as you go.">
      <div className="ink-layout">
        <canvas className="ink-canvas" ref={canvas} width={SIZE} height={SIZE} aria-label="Symmetrical drawing canvas"
          onPointerDown={begin} onPointerMove={draw} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
          Your browser does not support the drawing canvas.
        </canvas>
        <section className="arcade-panel ink-controls" aria-label="Drawing tools">
          <label>Symmetry
            <select value={repeat} onChange={(event) => setRepeat(Number(event.target.value))}>
              <option value="4">4 repeats</option><option value="8">8 repeats</option><option value="12">12 repeats</option>
            </select>
          </label>
          <label>Brush size <input type="range" min="2" max="22" value={width} onChange={(event) => setWidth(Number(event.target.value))} /></label>
          <div className="ink-palette" role="group" aria-label="Ink color">
            {palette.map(([name, hex]) => <button type="button" key={hex} aria-label={name} aria-pressed={color === hex}
              onClick={() => setColor(hex)} style={{ '--ink-color': hex }} />)}
          </div>
          <div className="arcade-actions">
            <button type="button" className="arcade-primary" onClick={stamp}>Stamp pattern</button>
            <button type="button" className="arcade-secondary" onClick={clear}>Clear canvas</button>
          </div>
          <p className="ink-status" role="status">{status}</p>
        </section>
      </div>
    </ArcadeLayout>
  );
}

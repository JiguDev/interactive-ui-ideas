export const FILE_PATH = /^(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:js|jsx|ts|tsx|css|json)$/;
export const PROJECT_ID = /^community-[a-z\d-]{1,70}-[a-f\d]{16}$/;
export const FILE_LIMIT = 24;

export const newProject = {
  title: 'Color playground',
  category: 'Community',
  description: 'Tap to switch between three playful color palettes.',
  tags: 'Color, JavaScript',
  entry: 'index.js',
  action: 'button',
  expected: 'Lavender sky',
  files: {
    'index.js': `import './style.css';
import { palettes } from './palettes.js';

const root = document.querySelector('#app');
root.innerHTML = \`
  <main>
    <p>COLOR PLAYGROUND</p>
    <h1></h1>
    <button type="button">Change palette</button>
  </main>
\`;

let step = 0;
const heading = root.querySelector('h1');
function paint() {
  const [name, color] = palettes[step];
  heading.textContent = name;
  document.body.style.background = color;
}

root.querySelector('button').addEventListener('click', () => {
  step = (step + 1) % palettes.length;
  paint();
});
paint();
`,
    'palettes.js': `export const palettes = [
  ['Mint condition', '#aff2d2'],
  ['Lavender sky', '#d9caff'],
  ['Peach season', '#ffc7a8'],
];
`,
    'style.css': `body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  text-align: center;
  color: #20212a;
  transition: background 300ms;
}
main { padding: 24px; }
p { font-size: 12px; letter-spacing: .18em; }
h1 { font-size: clamp(2rem, 8vw, 5rem); margin: .25em 0 .5em; }
button {
  background: #20212a;
  color: white;
  border: 0;
  border-radius: 24px;
  padding: 12px 20px;
  font: inherit;
  cursor: pointer;
}
`,
    'package.json': '{\n  "dependencies": {}\n}\n',
  },
};

export function frameDocument({ js, css }, channel = '') {
  // Escape HTML parser delimiters before embedding untrusted strings in the bootstrap.
  const value = (input) => JSON.stringify(input).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'">
<style>body{margin:0;font-family:system-ui,sans-serif}*,*::before,*::after{box-sizing:border-box}</style>
<div id="app"></div>
<script>
const report = (error) => parent.postMessage({ channel: ${value(channel)}, error }, '*');
addEventListener('hashchange', () => {
  if (location.hash === '#/') parent.postMessage({ channel: ${value(channel)}, goHome: true }, '*');
});
addEventListener('error', (event) => report(event.message || 'A resource failed to load.'));
addEventListener('unhandledrejection', (event) => report(String(event.reason)));
const style = document.createElement('style');
style.textContent = ${value(css)};
document.head.append(style);
const url = URL.createObjectURL(new Blob([${value(js)}], { type: 'text/javascript' }));
import(url).then(() => {
  document.documentElement.dataset.studioLoaded = 'true';
  report(null);
}).catch((error) => {
  document.documentElement.dataset.studioError = String(error);
  report(String(error));
}).finally(() => URL.revokeObjectURL(url));
</script>
</html>`;
}

import { build, formatMessages } from 'esbuild';
import { posix } from 'node:path';
import { FILE_LIMIT, FILE_PATH } from '../src/studio/project.js';

const CDN = 'https://esm.sh';
const PACKAGE = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[\da-z.-]+)?(?:\+[\da-z.-]+)?$/i;
const SOURCE_BYTES = 160 * 1024;
const BUNDLE_BYTES = 600 * 1024;
const CDN_BYTES = 4 * 1024 * 1024;
const loaders = { '.js': 'js', '.jsx': 'jsx', '.ts': 'ts', '.tsx': 'tsx', '.css': 'css', '.json': 'json' };

export class StudioError extends Error {
  constructor(message, status = 400, diagnostics) {
    super(message);
    this.status = status;
    this.diagnostics = diagnostics;
  }
}

function field(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

export function readProject(input, publishing) {
  const entries = Object.entries(input?.files ?? {}).sort(([a], [b]) => a.localeCompare(b));
  if (!entries.length || entries.length > FILE_LIMIT || entries.some(([name, content]) =>
    name.length > 120 || !FILE_PATH.test(name) || typeof content !== 'string'
  )) {
    throw new StudioError('Use up to 24 JavaScript, TypeScript, CSS or JSON files. Check your file paths.');
  }
  if (entries.reduce((bytes, [, source]) => bytes + Buffer.byteLength(source), 0) > SOURCE_BYTES) {
    throw new StudioError('Project source is limited to 160 KB.');
  }
  const files = new Map(entries);
  const entry = field(input.entry, 120);
  if (!files.has(entry) || !/\.(?:jsx?|tsx?)$/.test(entry)) {
    throw new StudioError('Choose a JavaScript or TypeScript entry file.');
  }
  let dependencies;
  try {
    const manifest = JSON.parse(files.get('package.json') ?? '{}');
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new Error();
    dependencies = manifest.dependencies ?? {};
    if (typeof dependencies !== 'object' || Array.isArray(dependencies)) throw new Error();
  } catch {
    throw new StudioError('package.json must contain a valid JSON object with a dependencies object.');
  }
  const packages = Object.entries(dependencies).sort(([a], [b]) => a.localeCompare(b));
  if (packages.length > 12 || packages.some(([name, version]) =>
    name.length > 214 || !PACKAGE.test(name) || typeof version !== 'string' || version.length > 128 || !VERSION.test(version)
  )) {
    throw new StudioError('Use up to 12 public npm packages with exact versions, such as 4.17.21.');
  }

  const title = field(input.title, 80);
  const category = field(input.category, 32);
  const description = field(input.description, 240);
  const action = field(input.action, 180);
  const expected = field(input.expected, 180);
  if (publishing && (!title || !description)) throw new StudioError('Add a title and description before publishing.');
  if (publishing && expected && !action) throw new StudioError('Enter a click selector for the expected result.');
  return {
    files: Object.fromEntries(entries), entry, dependencies: Object.fromEntries(packages),
    title, description, action, expected,
    category: category && category.toLowerCase() !== 'all' ? category : 'Community',
    tags: [...new Set(field(input.tags, 180).split(',').map((tag) => field(tag, 24)).filter(Boolean))].slice(0, 5),
  };
}

export async function compileProject({ entry, files, dependencies }) {
  const sources = new Map(Object.entries(files));
  const versions = new Map(Object.entries(dependencies));
  // Resolve explicitly declared packages through this compiler, including peer
  // imports from the CDN. This gives React and similar libraries one instance.
  const externals = [...versions.keys()].join(',');
  const deadline = AbortSignal.timeout(10000);
  let dependencyRequests = 0;
  let dependencyBytes = 0;
  const entryOptions = '?target=es2022&standalone' + (externals ? `&external=${encodeURIComponent(externals)}` : '');

  try {
    const result = await build({
      absWorkingDir: '/',
      tsconfigRaw: {},
      entryPoints: [entry],
      bundle: true,
      write: false,
      outdir: '/studio-output',
      entryNames: 'app',
      format: 'esm',
      target: 'es2022',
      jsx: 'automatic',
      minify: true,
      legalComments: 'inline',
      logLevel: 'silent',
      plugins: [{
        name: 'studio-files',
        setup(plugin) {
          plugin.onResolve({ filter: /.*/ }, (args) => {
            if (args.kind === 'entry-point') return { path: entry, namespace: 'project' };
            if (args.namespace === 'npm' && /^(?:[./]|[a-z][a-z+.-]*:)/i.test(args.path)) {
              const url = new URL(args.path, args.importer);
              if (url.origin !== CDN || url.username || url.password ||
                  !/^(?:\/npm\/|\/\@?[\w.-]+(?:\/[\w.-]+)?@[^/]+\/)/.test(url.pathname)) {
                throw new Error('An npm dependency imports a resource outside the supported CDN module paths.');
              }
              return { path: url.href, namespace: 'npm' };
            }
            if (args.path.startsWith('./') || args.path.startsWith('../')) {
              const path = posix.normalize(posix.join(posix.dirname(args.importer), args.path));
              const candidates = [path, ...Object.keys(loaders).map((ext) => path + ext),
                ...Object.keys(loaders).map((ext) => path + '/index' + ext)];
              const match = candidates.find((candidate) => sources.has(candidate));
              if (!match) throw new Error(`File not found: ${args.path}`);
              return { path: match, namespace: 'project' };
            }

            const parts = args.path.split('/');
            const name = parts.splice(0, args.path.startsWith('@') ? 2 : 1).join('/');
            if (!versions.has(name) || args.path.length > 300 || parts.some((part) => !/^[\w.-]+$/.test(part) || part === '..' || part === '.')) {
              throw new Error(`Add a pinned browser-compatible npm dependency for ${args.path} in package.json.`);
            }
            const subpath = parts.length ? '/' + parts.join('/') : '';
            return { path: `${CDN}/${name}@${versions.get(name)}${subpath}${entryOptions}`, namespace: 'npm' };
          });

          plugin.onLoad({ filter: /.*/, namespace: 'project' }, ({ path }) => ({
            contents: sources.get(path),
            loader: loaders[posix.extname(path)],
          }));

          plugin.onLoad({ filter: /.*/, namespace: 'npm' }, async ({ path }) => {
            if (++dependencyRequests > 70) throw new Error('The npm dependency graph exceeds 70 modules.');
            const response = await fetch(path, { signal: deadline, redirect: 'error' });
            if (!response.ok) throw new Error(`Could not load ${new URL(path).pathname} (HTTP ${response.status}).`);
            const chunks = [];
            for await (const chunk of response.body) {
              dependencyBytes += chunk.length;
              if (dependencyBytes > CDN_BYTES) throw new Error('The npm dependency graph exceeds 4 MB.');
              chunks.push(chunk);
            }
            return {
              contents: Buffer.concat(chunks),
              loader: new URL(path).pathname.endsWith('.css') ? 'css' : 'js',
            };
          });
        },
      }],
    });
    if (result.outputFiles.reduce((bytes, file) => bytes + file.contents.length, 0) > BUNDLE_BYTES) {
      throw new StudioError('Compiled projects are limited to 600 KB.');
    }
    return {
      js: result.outputFiles.find(({ path }) => path.endsWith('.js'))?.text ?? '',
      css: result.outputFiles.find(({ path }) => path.endsWith('.css'))?.text ?? '',
    };
  } catch (error) {
    if (!error.errors) throw error;
    const problems = error.errors.slice(0, 6);
    const messages = await formatMessages(problems, { kind: 'error', color: false });
    const diagnostics = problems.flatMap(({ text, location }) => {
      const file = location?.file.replace(/^project:/, '');
      if (!sources.has(file) || !location.line) return [];
      // esbuild reports byte offsets while the editor uses UTF-16 positions.
      const bytes = Buffer.from(location.lineText);
      const column = bytes.subarray(0, location.column).toString().length;
      const length = bytes.subarray(location.column, location.column + location.length).toString().length;
      return [{ file, line: location.line, column, length, message: text }];
    });
    throw new StudioError(messages.join('\n').trim(), 422, diagnostics);
  }
}

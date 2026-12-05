import { compileProject, readProject, StudioError } from './compile.js';
import { PROJECT_ID } from '../src/studio/project.js';
import { createRepository } from './github.js';
import { smokeTest } from './smoke.js';

const json = (value, status = 200) => Response.json(value, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

let activeBuilds = 0;

async function parseBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new StudioError('A Studio project is required.');
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1024 * 1024) {
        await reader.cancel();
        throw new StudioError('The project request is too large.', 413);
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    if (error instanceof StudioError) throw error;
    throw new StudioError('Send a valid Studio project as JSON.');
  } finally {
    reader.releaseLock();
  }
}

export async function handleStudio(request, env = process.env) {
  const repository = createRepository(env);
  try {
    const url = new URL(request.url);
    if (request.method === 'GET') {
      if (!url.searchParams.has('id')) return json({ designs: await repository.catalog() });
      const id = url.searchParams.get('id');
      if (!PROJECT_ID.test(id)) throw new StudioError('Design not found.', 404);
      const project = await repository.artifact(id);
      if (!project) throw new StudioError('Design not found.', 404);
      return json({ js: project.js, css: project.css });
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    const intent = url.searchParams.get('action');
    if (intent !== 'preview' && intent !== 'publish') throw new StudioError('Choose preview or publish.');
    const publishing = intent === 'publish';
    if (publishing) repository.authorize(request);
    if (activeBuilds >= 4) throw new StudioError('Studio is busy. Try again in a moment.', 429);
    activeBuilds += 1;
    try {
      const project = readProject(await parseBody(request), publishing);
      const bundle = await compileProject(project);
      if (!publishing) return json(bundle);
      await smokeTest(bundle, project, env);
      return json(await repository.commit(project, bundle));
    } finally {
      activeBuilds -= 1;
    }
  } catch (error) {
    if (error instanceof StudioError) return json({ error: error.message }, error.status);
    // Avoid exposing credentials and upstream URLs through API errors or server logs.
    return json({ error: 'Studio could not finish the request. Try again in a moment.' }, 502);
  }
}

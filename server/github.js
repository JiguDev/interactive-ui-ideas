import { createHash, timingSafeEqual } from 'node:crypto';
import { StudioError } from './compile.js';

const CATALOG_PATH = 'community/catalog.json';

export function createRepository(env) {
  const configuredRepo = env.STUDIO_GITHUB_REPOSITORY;
  const repo = /^[\w.-]+\/[\w.-]+$/.test(configuredRepo ?? '') ? configuredRepo : null;
  const token = env.STUDIO_GITHUB_TOKEN;
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  async function github(path, options = {}) {
    const response = await fetch(`https://api.github.com${path}`, {
      ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(5500),
    });
    if (!response.ok) {
      if (response.status === 404 && options.allowMissing) return null;
      throw new StudioError('GitHub could not read or update the collection. Check repository access and try again.', 502);
    }
    return response.json();
  }

  async function readFile(path, ref = 'main', allowMissing = false) {
    return github(`/repos/${repo}/contents/${path}?ref=${ref}`, {
      allowMissing, headers: { Accept: 'application/vnd.github.raw+json' },
    });
  }

  return {
    authorize(request) {
      if (!repo || !token || !env.STUDIO_PUBLISH_KEY) {
        throw new StudioError('Publishing is unavailable. The site owner must configure GitHub and a contributor key.', 503);
      }
      const digest = (value) => createHash('sha256').update(value).digest();
      if (!timingSafeEqual(digest(request.headers.get('authorization') || ''), digest(`Bearer ${env.STUDIO_PUBLISH_KEY}`))) {
        throw new StudioError('Enter a valid contributor key to publish.', 403);
      }
    },
    async catalog() {
      return repo ? readFile(CATALOG_PATH) : null;
    },
    async artifact(id) {
      return repo ? readFile(`community/projects/${id}.json`, 'main', true) : null;
    },
    async commit(project, bundle) {
      const { title, category, description, tags, ...source } = project;
      const slug = title.toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'design';
      const fingerprint = createHash('sha256').update(JSON.stringify(project)).digest('hex').slice(0, 16);
      const id = `community-${slug}-${fingerprint}`;
      const design = { id, title, category, description, tags, publishedAt: new Date().toISOString() };
      const artifact = { ...bundle, source: { files: source.files, entry: source.entry, action: source.action, expected: source.expected } };

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const head = (await github(`/repos/${repo}/git/ref/heads/main`)).object.sha;
        const catalog = await readFile(CATALOG_PATH, head);
        const existing = catalog.find((item) => item.id === id);
        if (existing) return { design: existing, duplicate: true };
        if (catalog.length >= 500) throw new StudioError('The community collection has reached 500 designs.', 409);
        const addition = (path, data) => ({
          path, contents: Buffer.from(JSON.stringify(data, null, 2) + '\n').toString('base64'),
        });
        const result = await github('/graphql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: 'mutation Publish($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { url } } }',
            variables: { input: {
              branch: { repositoryNameWithOwner: repo, branchName: 'main' },
              expectedHeadOid: head,
              message: { headline: `Publish design ${id}` },
              fileChanges: { additions: [
                addition(CATALOG_PATH, [design, ...catalog]),
                addition(`community/projects/${id}.json`, artifact),
              ] },
            } },
          }),
        });
        const commit = result.data?.createCommitOnBranch?.commit;
        if (commit) return { design, commitUrl: commit.url };
        // Retry only when another commit moved the branch during publication.
        const latest = (await github(`/repos/${repo}/git/ref/heads/main`)).object.sha;
        if (latest === head) {
          throw new StudioError('GitHub declined the commit. Check the token’s Contents permission and main branch rules.', 502);
        }
      }
      throw new StudioError('The branch changed during publishing. Try submitting again.', 409);
    },
  };
}

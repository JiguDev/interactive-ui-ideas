import { useEffect, useState } from 'react';
import DesignFrame from '../studio/DesignFrame.jsx';
import { studioRequest } from '../studio/api.js';
import './Studio.css';

const archivedProjects = import.meta.glob('../../community/projects/*.json', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});

export default function CommunityDesign({ design }) {
  const [bundle, setBundle] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const request = new AbortController();
    const asset = archivedProjects[`../../community/projects/${design.id}.json`];
    const load = asset
      ? fetch(asset, { signal: request.signal }).then((response) => {
        if (!response.ok) throw new Error('Unable to load this design.');
        return response.json();
      })
      : studioRequest({ id: design.id }, { signal: request.signal });
    load.then(setBundle).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message);
    });
    return () => request.abort();
  }, [design.id]);

  return (
    <main className="community-stage">
      <header>
        <a className="nav-back-pill" href="#/">← Collection</a>
        <h1>{design.title}</h1>
      </header>
      {error ? <p role="alert" className="route-loading">{error}</p>
        : bundle ? <DesignFrame bundle={bundle} title={design.title} />
          : <p className="route-loading" role="status">Loading design…</p>}
    </main>
  );
}

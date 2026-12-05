import { useEffect, useState } from 'react';
import DesignFrame from '../studio/DesignFrame.jsx';
import { loadDesignArtifact } from '../studio/designSource.js';
import './Studio.css';

export default function CommunityDesign({ design, onNavigateHome }) {
  const [bundle, setBundle] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const request = new AbortController();
    loadDesignArtifact(design, { signal: request.signal }).then(setBundle).catch((failure) => {
      if (!request.signal.aborted) setError(failure.message);
    });
    return () => request.abort();
  }, [design]);

  return (
    <main className="community-stage">
      <header>
        <a className="nav-back-pill" href="#/">← Collection</a>
        <h1>{design.title}</h1>
        <a className="nav-back-pill community-edit" href={`#/studio/${design.id}`}>Edit code</a>
      </header>
      {error ? <p role="alert" className="route-loading">{error}</p>
        : bundle ? <DesignFrame bundle={bundle} title={design.title} onNavigateHome={onNavigateHome} />
          : <p className="route-loading" role="status">Loading design…</p>}
    </main>
  );
}

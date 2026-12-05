import { useEffect, useRef, useState } from 'react';
import { frameDocument } from './project.js';

export default function DesignFrame({ bundle, title, onNavigateHome }) {
  const frame = useRef(null);
  const [{ channel, document }] = useState(() => {
    const channel = crypto.randomUUID?.() ?? Math.random().toString(36);
    return { channel, document: frameDocument(bundle, channel) };
  });
  const [error, setError] = useState('');

  useEffect(() => {
    function onMessage(event) {
      const data = event.data;
      if (event.source !== frame.current?.contentWindow || data?.channel !== channel) return;
      if (typeof data.error === 'string') setError(data.error.slice(0, 600));
      if (data.goHome === true && navigator.userActivation?.isActive) onNavigateHome?.();
    }
    window.addEventListener('message', onMessage);
    const element = frame.current;
    element.srcdoc = document;
    return () => window.removeEventListener('message', onMessage);
  }, [channel, document, onNavigateHome]);

  return (
    <div className="design-frame">
      {error && <p className="frame-error" role="alert">{error}</p>}
      <iframe ref={frame} title={title} sandbox="allow-scripts" referrerPolicy="no-referrer" />
    </div>
  );
}

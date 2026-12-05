import { Suspense, useCallback, useEffect, useState } from 'react';
import HomeGallery from './pages/HomeGallery.jsx';
import { DESIGNS, findDesignById } from './data/designsRegistry.jsx';

function parseRouteFromHash() {
  const hash = window.location.hash || '';
  const match = hash.match(/^#\/design\/([^/?#]+)/);
  if (match) {
    return { view: 'design', id: decodeURIComponent(match[1]) };
  }
  return { view: 'home', id: null };
}

export default function App() {
  const [route, setRoute] = useState(parseRouteFromHash);

  useEffect(() => {
    const onHashChange = () => setRoute(parseRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateWithTransition = useCallback((nextHash, nextRoute) => {
    const apply = () => {
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      setRoute(nextRoute);
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReduced && typeof document.startViewTransition === 'function') {
      document.startViewTransition(() => apply());
    } else {
      apply();
    }
  }, []);

  const openDesign = useCallback(
    (id) => {
      navigateWithTransition(`#/design/${encodeURIComponent(id)}`, { view: 'design', id });
    },
    [navigateWithTransition]
  );

  const goHome = useCallback(() => {
    navigateWithTransition('#/', { view: 'home', id: null });
  }, [navigateWithTransition]);

  if (route.view === 'design') {
    const matched = findDesignById(route.id) || DESIGNS[0];
    const DesignPage = matched.component;
    return (
      <Suspense
        fallback={
          <div className="route-loading" role="status">
            Loading {matched.title}...
          </div>
        }
      >
        <DesignPage onNavigateHome={goHome} design={matched} />
      </Suspense>
    );
  }

  return <HomeGallery onOpenDesign={openDesign} />;
}

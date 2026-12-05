import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import HomeGallery from './pages/HomeGallery.jsx';
import { DESIGNS } from './data/designsRegistry.jsx';
import catalog from '../community/catalog.json';
import { studioRequest } from './studio/api.js';
import { PROJECT_ID } from './studio/project.js';

const Studio = lazy(() => import('./pages/Studio.jsx'));
const CommunityDesign = lazy(() => import('./pages/CommunityDesign.jsx'));
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' });

function parseRouteFromHash() {
  const path = window.location.hash.split('?')[0];
  if (path === '#/studio') return { view: 'studio' };
  const match = path.match(/^#\/design\/([\w-]+)\/?$/);
  return match ? { view: 'design', id: match[1] } : { view: 'home' };
}

export default function App() {
  const [route, setRoute] = useState(parseRouteFromHash);
  const [community, setCommunity] = useState(catalog);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  useEffect(() => {
    const onHashChange = () => setRoute(parseRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const request = new AbortController();
    const timer = setTimeout(() => {
      request.abort();
      setLoadingCatalog(false);
    }, 9000);
    studioRequest({}, { signal: request.signal })
      .then(({ designs }) => {
        if (Array.isArray(designs)) {
          setCommunity((previous) => [
            ...previous.filter((item) => !catalog.some(({ id }) => id === item.id) && !designs.some(({ id }) => id === item.id)),
            ...designs,
          ]);
        }
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        if (!request.signal.aborted) setLoadingCatalog(false);
      });
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, []);

  const navigateWithTransition = useCallback((nextHash, nextRoute) => {
    const apply = () => {
      if (window.location.hash !== nextHash) window.location.hash = nextHash;
      setRoute(nextRoute);
    };
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && typeof document.startViewTransition === 'function') {
      document.startViewTransition(apply);
    } else {
      apply();
    }
  }, []);

  const openDesign = useCallback((id) => {
    navigateWithTransition(`#/design/${id}`, { view: 'design', id });
  }, [navigateWithTransition]);

  const goHome = useCallback(() => {
    navigateWithTransition('#/', { view: 'home' });
  }, [navigateWithTransition]);

  const onPublished = useCallback((design) => {
    setCommunity((previous) => [design, ...previous.filter(({ id }) => id !== design.id)]);
  }, []);

  if (route.view === 'studio') {
    return <Suspense fallback={<div className="route-loading" role="status">Opening Studio…</div>}>
      <Studio onPublished={onPublished} />
    </Suspense>;
  }

  const communityDesigns = community.filter((item) => PROJECT_ID.test(item.id)).map((item) => ({
    ...item,
    addedAt: Number.isFinite(Date.parse(item.publishedAt)) ? dateFormat.format(new Date(item.publishedAt)) : '',
    component: CommunityDesign,
    accent: '#b9a1fa',
  }));
  const designs = [...DESIGNS, ...communityDesigns];
  if (route.view === 'design') {
    const design = designs.find((item) => item.id === route.id);
    if (!design && loadingCatalog && PROJECT_ID.test(route.id)) {
      return <div className="route-loading" role="status">Loading design…</div>;
    }
    const matched = design || DESIGNS[0];
    const DesignPage = matched.component;
    return (
      <Suspense fallback={<div className="route-loading" role="status">Loading {matched.title}…</div>}>
        <DesignPage key={matched.id} onNavigateHome={goHome} design={matched} />
      </Suspense>
    );
  }

  return <HomeGallery designs={designs} onOpenDesign={openDesign} />;
}

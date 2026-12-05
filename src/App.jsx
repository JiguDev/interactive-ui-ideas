import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import HomeGallery from './pages/HomeGallery.jsx';
import { DESIGNS } from './data/designsRegistry.jsx';
import catalog from '../community/catalog.json';
import { studioRequest } from './studio/api.js';
import { isDesignId } from './studio/designIds.js';

const Studio = lazy(() => import('./pages/Studio.jsx'));
const CommunityDesign = lazy(() => import('./pages/CommunityDesign.jsx'));
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' });

function parseRouteFromHash() {
  const path = window.location.hash.split('?')[0];
  if (path === '#/studio') return { view: 'studio' };
  const edit = path.match(/^#\/studio\/([\w-]+)\/?$/);
  if (edit) return { view: 'studio', id: edit[1] };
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
          setCommunity((previous) => {
            const merged = new Map(designs.map((item) => [item.id, item]));
            for (const item of previous) {
              const remote = merged.get(item.id);
              if (remote ? (item.updatedAt ?? item.publishedAt) > (remote.updatedAt ?? remote.publishedAt)
                : !catalog.some(({ id }) => id === item.id)) {
                merged.set(item.id, item);
              }
            }
            return [...merged.values()];
          });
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
    setCommunity((previous) => previous.some(({ id }) => id === design.id)
      ? previous.map((item) => item.id === design.id ? design : item)
      : [design, ...previous]);
  }, []);

  const designs = useMemo(() => {
    const published = new Map(community.filter((item) => isDesignId(item.id)).map((item) => [item.id, {
      ...item,
      addedAt: Number.isFinite(Date.parse(item.publishedAt)) ? dateFormat.format(new Date(item.publishedAt)) : '',
      component: CommunityDesign,
      accent: '#b9a1fa',
    }]));
    return DESIGNS.map((original) => {
      const latest = published.get(original.id);
      if (!latest) return original;
      published.delete(original.id);
      return { ...original, ...latest, addedAt: original.addedAt, accent: original.accent };
    }).concat([...published.values()]);
  }, [community]);

  if (route.view === 'studio') {
    if (route.id && loadingCatalog && isDesignId(route.id)) {
      return <div className="route-loading" role="status">Loading design source…</div>;
    }
    const design = designs.find((item) => item.id === route.id);
    if (route.id && !design) return <main className="route-loading">
      <p>Design not found. <a href="#/">Return to the collection</a></p>
    </main>;
    return <Suspense fallback={<div className="route-loading" role="status">Opening Studio…</div>}>
      <Studio key={route.id ?? 'new'} design={design} onPublished={onPublished} />
    </Suspense>;
  }

  if (route.view === 'design') {
    const design = designs.find((item) => item.id === route.id);
    if (!design && loadingCatalog && isDesignId(route.id)) {
      return <div className="route-loading" role="status">Loading design…</div>;
    }
    const matched = design || DESIGNS[0];
    const DesignPage = matched.component;
    return (
      <Suspense fallback={<div className="route-loading" role="status">Loading {matched.title}…</div>}>
        <DesignPage key={matched.revision ?? matched.id} onNavigateHome={goHome} design={matched} />
      </Suspense>
    );
  }

  return <HomeGallery designs={designs} onOpenDesign={openDesign} />;
}

import { lazy } from 'react';

function WaterTankPreview() {
  return (
    <div className="preview-tank" aria-hidden="true">
      <div className="preview-tank-sky">
        <span className="preview-tank-heading">This page sank</span>
        <span className="preview-tank-sub">WebGL2 fluid · Rigid-body 404</span>
      </div>
      <div className="preview-tank-water">
        <svg className="preview-tank-wave" viewBox="0 0 320 36" preserveAspectRatio="none">
          <path
            d="M0,16 Q40,6 80,16 T160,16 T240,16 T320,16 L320,36 L0,36 Z"
            fill="rgba(22, 128, 146, 0.45)"
          />
          <path
            d="M0,16 Q40,6 80,16 T160,16 T240,16 T320,16"
            fill="none"
            stroke="rgba(205, 248, 255, 0.85)"
            strokeWidth="2"
          />
        </svg>
        <div className="preview-tank-digits">
          <span className="preview-digit preview-digit--left">4</span>
          <span className="preview-digit preview-digit--mid">0</span>
          <span className="preview-digit preview-digit--right">4</span>
        </div>
        <div className="preview-tank-pill">Take me home</div>
        <div className="preview-tank-sand" />
      </div>
    </div>
  );
}

/**
 * Central dynamic registry of all interactive UI designs in the collection.
 *
 * To add a new page in the future:
 * 1. Create your React page component under `src/pages/MyNewPage.jsx`
 *    (it receives `{ onNavigateHome, design }` props).
 * 2. Append an entry to the `DESIGNS` array below — categories, search,
 *    routing (`#/design/<id>`), and cards update automatically.
 */
export const DESIGNS = [
  {
    id: '404-water-tank',
    title: '404 — This page sank',
    category: '404 & Error',
    description:
      'Interactive aquarium 404 page with real-time WebGL2 water refraction, window-shake sloshing, mobile gyroscope tilt, and grabbable Liquid Glass widgets.',
    tags: ['WebGL2', 'Physics', 'Liquid Glass', 'Gyroscope'],
    accent: '#4fd1e8',
    addedAt: 'Dec 2026',
    featured: true,
    preview: WaterTankPreview,
    component: lazy(() => import('../pages/WaterTank404.jsx')),
  },
];

export function getDesignCategories(designs = DESIGNS) {
  const counts = new Map();
  for (const item of designs) {
    counts.set(item.category, (counts.get(item.category) || 0) + 1);
  }
  return [
    { name: 'All', count: designs.length },
    ...Array.from(counts.entries()).map(([name, count]) => ({ name, count })),
  ];
}

export function findDesignById(id) {
  return DESIGNS.find((item) => item.id === id) || null;
}

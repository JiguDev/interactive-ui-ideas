import { useMemo, useRef, useState } from 'react';
import { DESIGNS, getDesignCategories } from '../data/designsRegistry.jsx';

function DefaultDesignPreview({ design }) {
  return (
    <div
      className="preview-fallback"
      style={{ '--card-accent': design.accent || '#4fd1e8' }}
      aria-hidden="true"
    >
      <span className="preview-fallback-badge">{design.category}</span>
      <span className="preview-fallback-title">{design.title}</span>
    </div>
  );
}

export default function HomeGallery({ onOpenDesign }) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const dialogRef = useRef(null);

  const categories = useMemo(() => getDesignCategories(DESIGNS), []);

  const filteredDesigns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DESIGNS.filter((item) => {
      const matchesCat = activeCategory === 'All' || item.category === activeCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [query, activeCategory]);

  const openGuideModal = () => {
    const dlg = dialogRef.current;
    if (dlg && !dlg.open) dlg.showModal();
  };

  const closeGuideModal = () => {
    const dlg = dialogRef.current;
    if (dlg && dlg.open) dlg.close();
  };

  return (
    <div className="gallery-shell">
      <div className="gallery-ambient" aria-hidden="true" />

      <header className="gallery-header">
        <div className="gallery-brand">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="url(#homeBrandGlow)" />
            <path
              d="M7.5 13.5C9.2 10.2 12.2 8.8 15.8 9.2C14.7 12.5 12.1 14.8 7.5 13.5Z"
              fill="#fff7ed"
              fillOpacity="0.92"
            />
            <circle cx="13.4" cy="10.9" r="1" fill="#1c1917" />
            <defs>
              <linearGradient id="homeBrandGlow" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
                <stop stopColor="#ffb347" />
                <stop offset="1" stopColor="#ea580c" />
              </linearGradient>
            </defs>
          </svg>
          <span>Living UI</span>
          <span className="gallery-count">
            {DESIGNS.length} {DESIGNS.length === 1 ? 'Design' : 'Designs'}
          </span>
        </div>

        <button type="button" className="gallery-add-btn" onClick={openGuideModal}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 5V19M5 12H19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span>Add page</span>
        </button>
      </header>

      <main className="gallery-main">
        <section className="gallery-hero">
          <h1 className="gallery-title">Interactive UI Collection</h1>
          <p className="gallery-subtitle">
            A living archive of tactile web experiments, physics sandboxes, and Liquid Glass
            experiences.
          </p>
        </section>

        <section className="gallery-toolbar" aria-label="Filter designs">
          <div className="gallery-filters" role="tablist" aria-label="Categories">
            {categories.map((cat) => {
              const selected = activeCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`filter-pill${selected ? ' is-active' : ''}`}
                  onClick={() => setActiveCategory(cat.name)}
                >
                  <span>{cat.name}</span>
                  <span className="filter-pill-count">{cat.count}</span>
                </button>
              );
            })}
          </div>

          <label className="gallery-search">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.9" />
              <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search designs or tags..."
              aria-label="Search designs or tags"
            />
          </label>
        </section>

        {filteredDesigns.length === 0 ? (
          <div className="gallery-empty">
            <p>No designs match “{query}”.</p>
            <button
              type="button"
              className="filter-pill is-active"
              onClick={() => {
                setQuery('');
                setActiveCategory('All');
              }}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <section className="designs-grid" aria-label="Collection items">
            {filteredDesigns.map((design) => {
              const Preview = design.preview;
              return (
                <article
                  key={design.id}
                  className="design-card"
                  style={{ '--card-accent': design.accent || '#4fd1e8' }}
                >
                  <div className="design-card-media">
                    {Preview ? <Preview design={design} /> : <DefaultDesignPreview design={design} />}
                  </div>

                  <header className="design-card-header">
                    <div className="design-card-meta">
                      <span className="design-card-category">{design.category}</span>
                      <span className="design-card-date">{design.addedAt}</span>
                    </div>
                    <h2 className="design-card-title">
                      <a
                        href={`#/design/${design.id}`}
                        className="card-link"
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenDesign(design.id);
                        }}
                      >
                        {design.title}
                      </a>
                    </h2>
                  </header>

                  <div className="design-card-content">
                    <p className="design-card-desc">{design.description}</p>
                    <ul className="design-card-tags" aria-label="Technologies">
                      {design.tags.map((tag) => (
                        <li key={tag} className="design-tag">
                          {tag}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <footer className="design-card-footer">
                    <span className="design-card-cta">
                      Open interactive page
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path
                          d="M5 12H19M13 6L19 12L13 18"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  </footer>
                </article>
              );
            })}

            <button type="button" className="design-slot-card" onClick={openGuideModal}>
              <span className="slot-plus" aria-hidden="true">
                +
              </span>
              <span className="slot-title">Add your next design</span>
              <span className="slot-sub">
                Register any React page in <code>src/data/designsRegistry.jsx</code>
              </span>
            </button>
          </section>
        )}
      </main>

      <dialog
        ref={dialogRef}
        className="guide-dialog"
        onClick={(e) => {
          if (e.target === dialogRef.current) closeGuideModal();
        }}
      >
        <div className="guide-dialog-inner">
          <div className="guide-dialog-head">
            <h3>Add a new page to the collection</h3>
            <button
              type="button"
              className="guide-close-btn"
              onClick={closeGuideModal}
              aria-label="Close guide"
            >
              ✕
            </button>
          </div>
          <p className="guide-dialog-text">
            Drop your new React component into <code>src/pages/</code> and register it in{' '}
            <code>src/data/designsRegistry.jsx</code>. Categories, search, routing, and cards update
            automatically:
          </p>
          <pre className="guide-code">{`{
  id: 'magnetic-cards',
  title: 'Magnetic Glass Cards',
  category: 'Micro-interactions',
  description: 'Cursor-reactive frosted cards...',
  tags: ['CSS', 'Spring Physics'],
  accent: '#a78bfa',
  addedAt: 'Dec 2026',
  component: lazy(() => import('../pages/MagneticCards.jsx')),
}`}</pre>
        </div>
      </dialog>
    </div>
  );
}

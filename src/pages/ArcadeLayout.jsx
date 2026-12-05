import './Arcade.css';

export default function ArcadeLayout({ theme, title, instructions, children }) {
  return (
    <main className={`arcade arcade--${theme}`}>
      <header className="arcade-header"><a href="#/" className="nav-back-pill">← Collection</a></header>
      <div className="arcade-content">
        <div className="arcade-intro">
          <h1>{title}</h1>
          <p>{instructions}</p>
        </div>
        {children}
      </div>
    </main>
  );
}

export function ArcadeScore({ scores, active }) {
  return (
    <div className="arcade-scores">
      {scores.map((score, index) => (
        <div key={index} className={active === index ? 'is-current' : undefined}>
          <span>Player {index + 1}</span>
          <strong aria-label={`${score} points`}>{score}</strong>
        </div>
      ))}
    </div>
  );
}

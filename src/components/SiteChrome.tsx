import type { ReactNode } from 'react';
import { TOOL_PAGES } from '../seo/pages';
import { PRIVACY_PROMISE } from '../privacyCopy';

export function SiteHeader({
  darkMode,
  onToggleTheme,
  actions,
}: {
  darkMode: boolean;
  onToggleTheme: () => void;
  actions?: ReactNode;
}) {
  return (
    <header className="header">
      <div className="container header-content">
        <a href="/" className="logo" aria-label="What Do They Know? Home">
          <svg className="logo-icon" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <defs>
              <linearGradient id="logoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="45" fill="url(#logoGrad)" />
            <circle cx="50" cy="45" r="18" fill="white" />
            <circle cx="50" cy="45" r="8" fill="#1e1b4b" />
            <path d="M 50 70 Q 50 80 50 85" stroke="white" strokeWidth="6" strokeLinecap="round" />
          </svg>
          What Do They Know?
        </a>
        <div className="header-actions header-actions-desktop">
          {actions}
          <button
            type="button"
            className="btn-icon"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={darkMode}
            title="Switch light or dark mode"
          >
            {darkMode ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="5" />
                <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
        </div>
        <details className="header-menu">
          <summary className="btn btn-secondary">Menu</summary>
          <div className="header-menu-panel">
            {actions}
            <button type="button" className="btn btn-secondary" onClick={onToggleTheme}>
              {darkMode ? 'Light mode' : 'Dark mode'}
            </button>
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="container">
        <p style={{ marginBottom: '0.5rem' }}>
          <strong>Privacy:</strong> {PRIVACY_PROMISE}
        </p>
        <p className="footer-links">
          <a href="/">Full live check</a>
          {TOOL_PAGES.map((page) => (
            <span key={page.path}>
              {' · '}
              <a href={page.path}>{page.h1}</a>
            </span>
          ))}
        </p>
        <p>
          Tom suggested making this. Built with privacy in mind.{' '}
          <a href="https://github.com/andy-broyles/whatdotheyknow-app" target="_blank" rel="noopener noreferrer">
            View source on GitHub
          </a>
          {' · '}
          <a href="https://ko-fi.com/andybroyles" target="_blank" rel="noopener noreferrer">
            Tip the developer
          </a>
        </p>
      </div>
    </footer>
  );
}

export function RelatedChecks({ currentPath }: { currentPath?: string }) {
  return (
    <section className="related-checks" aria-labelledby="related-checks-heading">
      <h2 id="related-checks-heading">Focused checks</h2>
      <p>Each page runs one live check, or explains a limit this site cannot measure, and links back here.</p>
      <ul>
        {currentPath !== '/' && (
          <li>
            <a href="/">What does the internet know about me?</a>
            <span>Full report from one visit</span>
          </li>
        )}
        {TOOL_PAGES.filter((page) => page.path !== currentPath).map((page) => (
          <li key={page.path}>
            <a href={page.path}>{page.h1}</a>
            <span>{page.slug === 'pq' ? 'Plain explanation, no live handshake test' : 'Live check'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
